import { analyzeBreakout } from '../../../algorithms/breakoutStrategy';
import { analyzeOrderBlock } from '../../../algorithms/orderBlockStrategy';
import { analyzeSupplyDemand } from '../../../algorithms/supplyDemandStrategy';
import { analyzeTrendFollowing } from '../../../algorithms/trendFollowingStrategy';
import { analyzeWickRejection } from '../../../algorithms/wickRejection';
import { getWickRejectionAnchorTimeframe } from '../../../algorithms/wickRejectionContext';
import type { NewsEvent } from '../../../algorithms/orderBlock/types';
import {
  getInstrumentDigits,
  getInstrumentSpec,
  getScannableInstruments,
  normalizeSymbol,
} from '../../config/instruments';
import * as marketDataService from '../market-data/marketDataService';
import * as candleCache from '../market-data/candleCache';
import { getAvailableCount } from '../market-data/keyRotator';
import { newsServiceClient } from '../../services/news/NewsServiceClient';
import { backupRedis } from '../market-data/redisClient';
import { broadcast } from '../websocket/websocketManager';
import {
  dispatchCTraderOrder,
  fetchCTraderLiveSnapshot,
  invalidateCTraderSnapshotCache,
} from '../brokers/adapters/ctraderAdapter';
import {
  evaluateLiveManagedPositionsForSymbol,
  recordOAuthExecutionLog,
  registerLiveManagedPosition,
} from '../brokers/liveTradeManager';
import { getUserOAuthRecord } from '../brokers/oauthBrokerService';

const ctraderDispatchedSignalKeys = new Set<string>();
import { buildLiveStrategyContext, normalizeCandle, type RawCandleInput } from '../algorithms/contextBuilder';
import {
  applySlPaddingWithRRPreservation,
  getParameters,
  processResolvedLoss,
  processResolvedWin,
} from '../optimizer/strategyOptimizer';
import {
  evaluatePreTradeGuardrailsAsync,
  recordGuardrailRejection,
} from '../risk/guardrails';
import { calculateLots } from '../risk/positionSizing';
import {
  getAutoTradeEnabledUsers,
  recordUserTradeResolutionForRisk,
  toGuardrailConfig,
} from '../execution/paperAutoTraderRegistry';
import { paperBrokerService } from '../execution/paperBrokerService';
import { notifyExternalBrokersOnExecution } from '../brokers/brokerRouter';
import { isWinningPaperStatus } from '../execution/executionBroker';
import { evaluateSignalDeterministically } from '../execution/tradeResolutionEngine';
import { queryCandles } from '../storage/sqliteDb';
import * as signalStore from './signalStore';
import { updateScanState } from './globalSignalScanner';
import {
  TRAXO_STRATEGY_LABELS,
  evaluateNinePointConfluence,
  getTraxoStrategiesForSymbol,
  type TraxoSignalResult,
  type TraxoStrategyContext,
} from '../../../algorithms/traxo';

const TIMEFRAME_MAP: Record<string, string> = {
  '1min': '1m',
  '5min': '5m',
  '15min': '15m',
  '30min': '30m',
  '1h': '1H',
  '4h': '4H',
  '1day': '1D',
  '1d': '1D',
};

const FRONTEND_TO_TD_INTERVAL: Record<string, string> = {
  '1m': '1min',
  '5m': '5min',
  '15m': '15min',
  '30m': '30min',
  '1H': '1h',
  '4H': '4h',
  '1D': '1day',
};

export function toFrontendTimeframe(tf: string): string {
  return TIMEFRAME_MAP[tf.toLowerCase()] || tf;
}

function toTwelveDataInterval(tf: string): string {
  return FRONTEND_TO_TD_INTERVAL[tf] || tf.toLowerCase();
}

function riskLabel(confidence: number): 'Low' | 'Medium' | 'High' {
  if (confidence >= 85) return 'Low';
  if (confidence >= 77) return 'Medium';
  return 'High';
}

function stableSignalId(signal: {
  strategyId: string;
  symbol: string;
  timeframe: string;
  direction: string;
  time: number;
}): string {
  return ['sig', signal.strategyId, signal.symbol, signal.timeframe, signal.direction, signal.time].join(':');
}

export const STRATEGY_LABELS: Record<string, string> = {
  breakout: 'Breakout',
  order_block: 'Order Block',
  supply_demand: 'Supply & Demand',
  trend_following: 'Trend Following',
  wick_rejection: 'Wick Rejection',
  ...TRAXO_STRATEGY_LABELS,
};

const API_CALL_DELAY_MS = 2_500;
const TIMEFRAMES = ['1min', '5min', '15min', '1h', '4h', '1day'];

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitForKey(maxWaitMs = 70_000): Promise<void> {
  const started = Date.now();
  while (getAvailableCount() === 0) {
    if (Date.now() - started > maxWaitMs) {
      throw new Error('Timed out waiting for an available TwelveData API key.');
    }
    await sleep(500);
  }
}

export async function getUpcomingNewsContext(
  symbol: string
): Promise<{ minutesAway: number | null; newsEvents: NewsEvent[] }> {
  const ctx = await newsServiceClient.getUpcomingNewsContext(symbol);
  return {
    minutesAway: ctx.minutesAway,
    newsEvents: ctx.newsEvents,
  };
}

export interface RunStrategiesOptions {
  candles: RawCandleInput[];
  symbol: string;
  timeframe: string;
  htfCandles?: RawCandleInput[];
  newsMinutesAway?: number | null;
  newsEvents?: NewsEvent[];
  rollingDrawdownPct?: number;
  consecutiveLosses?: number;
  accountBalance?: number;
  bypassMinConfidence?: boolean;
}

export function runAllStrategies(
  candlesInput: RawCandleInput[],
  symbol: string,
  timeframe: string,
  newsMinutesAway: number | null = null,
  extra: Omit<RunStrategiesOptions, 'candles' | 'symbol' | 'timeframe' | 'newsMinutesAway'> = {}
): { signals: any[]; rejects: Record<string, string[]> } {
  if (!candlesInput || candlesInput.length < 30) {
    return { signals: [], rejects: { system: ['Insufficient candles (< 30)'] } };
  }

  const normalizedCandles = candlesInput.map(normalizeCandle);
  const canonicalSymbol = normalizeSymbol(symbol);
  const frontTimeframe = toFrontendTimeframe(timeframe);
  const lastCandle = normalizedCandles[normalizedCandles.length - 1];
  const lastTime = lastCandle.time;
  const digits = getInstrumentDigits(canonicalSymbol);

  const liveCtx = buildLiveStrategyContext({
    symbol: canonicalSymbol,
    timeframe: frontTimeframe,
    candles: normalizedCandles,
    htfCandles: extra.htfCandles,
    newsMinutesAway,
    newsEvents: extra.newsEvents,
    rollingDrawdownPct: extra.rollingDrawdownPct,
    consecutiveLosses: extra.consecutiveLosses,
    accountBalance: extra.accountBalance,
  });

  const isFuturesInstrument = getInstrumentSpec(canonicalSymbol).assetType === 'FUTURES';
  const latestBarUtcDate = new Date(lastTime * 1000);
  const barUtcMinutes =
    latestBarUtcDate.getUTCHours() * 60 + latestBarUtcDate.getUTCMinutes();
  // NY Cash / CME Equity Futures prime liquidity window: 14:30 - 20:00 UTC (9:30 AM - 3:00 PM EST)
  const inFuturesNyCashSession = barUtcMinutes >= 14 * 60 + 30 && barUtcMinutes < 20 * 60;

  const runners: Array<{ id: string; run: () => any }> = isFuturesInstrument
    ? []
    : [
        { id: 'breakout', run: () => analyzeBreakout(liveCtx.toBreakoutContext()) },
        { id: 'order_block', run: () => analyzeOrderBlock(liveCtx.toOrderBlockContext()) },
        { id: 'supply_demand', run: () => analyzeSupplyDemand(liveCtx.toSupplyDemandContext()) },
        { id: 'trend_following', run: () => analyzeTrendFollowing(liveCtx.toTrendFollowingContext()) },
        { id: 'wick_rejection', run: () => analyzeWickRejection(liveCtx.toWickRejectionContext()) },
      ];

  const signals: any[] = [];
  const rejects: Record<string, string[]> = {};

  for (const runner of runners) {
    const strategyId = runner.id;
    try {
      const params = getParameters(strategyId);
      const raw = runner.run();

      if (!raw || raw.signal === 'NO_TRADE') {
        rejects[strategyId] = raw?.reason || ['No specific reason provided by strategy'];
        continue;
      }

      const conf = Number(raw.confidence_pct || 0);
      if (!extra.bypassMinConfidence && conf < (params.minConfidence || 50)) {
        rejects[strategyId] = [
          `Confidence ${conf}% below AI-tuned threshold of ${params.minConfidence}%`,
        ];
        continue;
      }

      const entry = Number(raw.entry_price || raw.entry_proximal || 0);
      const origSl = Number(raw.sl_price || 0);
      const origTp = Number(raw.tp1_price || 0);
      const direction = raw.signal as 'BUY' | 'SELL';

      // CRITICAL R:R PRESERVATION: scale TP cleanly when atrSlPadding changes SL distance
      const adjusted = applySlPaddingWithRRPreservation({
        direction,
        entryPrice: entry,
        slPrice: origSl,
        tpPrice: origTp,
        atrSlPadding: params.atrSlPadding,
        digits,
      });

      const riskD = Math.abs(entry - adjusted.slPrice);
      const rewardD = Math.abs(adjusted.tpPrice - entry);
      const rr = riskD > 0 ? Number((rewardD / riskD).toFixed(2)) : 0;

      const entryType: 'market' | 'limit' = raw.entry_type === 'limit' ? 'limit' : 'market';
      const limitPrice =
        entryType === 'limit'
          ? Number(raw.limit_entry_price || raw.entry_price || raw.entry_proximal || entry)
          : null;

      signals.push({
        id: stableSignalId({
          strategyId,
          symbol: canonicalSymbol,
          timeframe: frontTimeframe,
          direction,
          time: lastTime,
        }),
        sourceId: raw.id,
        time: lastTime,
        strategyId,
        strategyLabel: STRATEGY_LABELS[strategyId],
        direction,
        entryType,
        entry,
        limitPrice,
        sl: adjusted.slPrice,
        tp: adjusted.tpPrice,
        rr,
        confidence: conf,
        risk: riskLabel(conf),
        reason: raw.reason || [],
        symbol: canonicalSymbol,
        timeframe: frontTimeframe,
        status: 'live',
        htfBias: liveCtx.htfBias,
        nearestZone: liveCtx.nearestZone,
      });
    } catch (err: any) {
      rejects[strategyId] = [`Error executing strategy: ${err.message || err}`];
      console.error(`[scanner] ${strategyId} error on ${canonicalSymbol} ${timeframe}: ${err.message || err}`);
    }
  }

  // TRAXO Proprietary Tri-Market Strategy Engines (Forex, Gold, Futures)
  const traxoCtx: TraxoStrategyContext = liveCtx.toTraxoContext();
  const applicableTraxoStrategies =
    isFuturesInstrument && !inFuturesNyCashSession
      ? []
      : getTraxoStrategiesForSymbol(canonicalSymbol);
  if (isFuturesInstrument && !inFuturesNyCashSession) {
    rejects['futures_ny_session'] = [
      'MNQ futures restricted to NY Cash session (14:30–20:00 UTC)',
    ];
  }

  for (const strategy of applicableTraxoStrategies) {
    try {
      const params = getParameters(strategy.id);
      const rawTraxo: TraxoSignalResult | null = strategy.evaluate(traxoCtx);

      if (!rawTraxo) {
        rejects[strategy.id] = ['Setup criteria not met on current bar'];
        continue;
      }

      const confluence = evaluateNinePointConfluence(rawTraxo, traxoCtx);
      const conf = Number(rawTraxo.confidencePct || 0);
      if (!extra.bypassMinConfidence && conf < (params.minConfidence || 50)) {
        rejects[strategy.id] = [
          `Confidence ${conf}% below AI-tuned threshold of ${params.minConfidence}%`,
        ];
        continue;
      }

      const entry = Number(rawTraxo.entryPrice || 0);
      const origSl = Number(rawTraxo.slPrice || 0);
      const origTp = Number(rawTraxo.tp1Price || 0);
      const direction = rawTraxo.direction;

      const adjusted = applySlPaddingWithRRPreservation({
        direction,
        entryPrice: entry,
        slPrice: origSl,
        tpPrice: origTp,
        atrSlPadding: params.atrSlPadding,
        digits,
      });

      const riskD = Math.abs(entry - adjusted.slPrice);
      const rewardD = Math.abs(adjusted.tpPrice - entry);
      const rr = riskD > 0 ? Number((rewardD / riskD).toFixed(2)) : rawTraxo.riskRewardRatio;
      const entryType: 'market' | 'limit' = rawTraxo.entryType === 'LIMIT' ? 'limit' : 'market';
      const limitPrice = entryType === 'limit' ? entry : null;

      signals.push({
        id: stableSignalId({
          strategyId: rawTraxo.strategyId,
          symbol: canonicalSymbol,
          timeframe: frontTimeframe,
          direction,
          time: lastTime,
        }),
        sourceId: rawTraxo.id,
        time: lastTime,
        strategyId: rawTraxo.strategyId,
        strategyLabel: rawTraxo.strategyName || STRATEGY_LABELS[rawTraxo.strategyId],
        market: rawTraxo.market,
        tier: rawTraxo.tier,
        direction,
        entryType,
        rawEntryType: rawTraxo.entryType,
        entry,
        limitPrice,
        sl: adjusted.slPrice,
        tp: adjusted.tpPrice,
        tp2: rawTraxo.tp2Price,
        rr,
        confidence: conf,
        risk: riskLabel(conf),
        reason: rawTraxo.reasons || [],
        metrics: rawTraxo.metrics,
        confluence,
        symbol: canonicalSymbol,
        timeframe: frontTimeframe,
        status: 'live',
        htfBias: liveCtx.htfBias,
        nearestZone: liveCtx.nearestZone,
      });
    } catch (err: any) {
      rejects[strategy.id] = [`Error executing strategy: ${err?.message || err}`];
      console.error(`[scanner] ${strategy.id} error on ${canonicalSymbol} ${timeframe}: ${err?.message || err}`);
    }
  }

  return { signals, rejects };
}

async function resolveActiveSignalsForCandle(
  frontSymbol: string,
  frontTimeframe: string,
  latestCandle: marketDataService.MarketCandle
): Promise<void> {
  const resolvedSignalIds = new Set<string>();

  // 0. Dynamic Break-Even (+1R) & Trailing Stop (+1.5R/+2.0R) management for live cTrader positions
  void evaluateLiveManagedPositionsForSymbol(frontSymbol, latestCandle.close).catch(() => {});

  // 1. Resolve all open/pending Internal Paper Broker trades deterministically across archived bars
  try {
    const { newlyClosedTrades } = await paperBrokerService.resolveSymbolOnCandle(
      frontSymbol,
      frontTimeframe,
      latestCandle
    );

    for (const trade of newlyClosedTrades) {
      if (trade.status === 'EXPIRED' || trade.status === 'CANCELLED') continue;
      const isWin = isWinningPaperStatus(trade.status);
      const outcome: 'WIN' | 'LOSS' = isWin ? 'WIN' : 'LOSS';

      if (trade.signalId) {
        resolvedSignalIds.add(trade.signalId);
        await signalStore.updateSignalStatus(trade.signalId, outcome, trade.exitPrice).catch(() => {});
        broadcast({
          type: 'SIGNAL_UPDATED',
          payload: {
            id: trade.signalId,
            symbol: trade.symbol,
            timeframe: trade.timeframe,
            strategyId: trade.strategyId,
            status: outcome,
            realizedPnlUsd: trade.realizedPnlUsd,
            realizedR: trade.realizedR,
          },
        });
      }

      const optPayload = {
        id: trade.signalId || trade.id,
        strategyId: trade.strategyId,
        symbol: trade.symbol,
        timeframe: trade.timeframe,
        direction: trade.direction,
        entry: trade.fillPrice ?? trade.requestedEntry,
        sl: trade.slPrice,
        tp: trade.tp1Price,
      };

      if (isWin) {
        await processResolvedWin(optPayload).catch(() => {});
      } else {
        await processResolvedLoss(optPayload).catch(() => {});
      }
      await recordUserTradeResolutionForRisk(
        trade.uid,
        outcome,
        Math.abs(trade.realizedPnlUsd)
      ).catch(() => {});
    }
  } catch (err: any) {
    console.error(`[PaperResolver] Failed resolving ${frontSymbol} ${frontTimeframe}:`, err?.message);
  }

  // 2. Deterministic resolution for un-executed live signals remaining in SQLite/Firestore
  const tfSignals = await signalStore.getActiveLiveSignals(frontSymbol, frontTimeframe);
  const allSymbolSignals =
    frontTimeframe === '1m' ? await signalStore.getActiveLiveSignals(frontSymbol) : [];
  const activeById = new Map<string, any>();
  for (const s of [...tfSignals, ...allSymbolSignals]) {
    if (s && s.id && !resolvedSignalIds.has(String(s.id))) {
      activeById.set(String(s.id), s);
    }
  }
  const activeSignals = Array.from(activeById.values());
  if (!activeSignals.length) return;

  const latestTimeSec =
    latestCandle.time > 1e12 ? Math.floor(latestCandle.time / 1000) : Number(latestCandle.time || 0);
  const archivedTail = queryCandles({
    symbol: frontSymbol,
    timeframe: frontTimeframe,
    toTime: latestTimeSec,
    limit: frontTimeframe === '1m' ? 240 : 60,
  });
  const evalBars = archivedTail.some((b) => b.time === latestTimeSec)
    ? archivedTail
    : [...archivedTail, { ...latestCandle, time: latestTimeSec }].sort((a, b) => a.time - b.time);

  for (const sig of activeSignals) {
    const sigTimeSec = sig.time > 1e12 ? Math.floor(sig.time / 1000) : Number(sig.time || 0);
    if (sigTimeSec > 0 && latestTimeSec > 0 && latestTimeSec <= sigTimeSec) {
      continue;
    }

    const res = evaluateSignalDeterministically({
      signal: {
        ...sig,
        time: sigTimeSec,
        timeframe: frontTimeframe,
      },
      candles: evalBars,
    });

    if (res.outcome) {
      console.log(
        `[Evaluation] Signal ${sig.id} resolved as ${res.outcome} (${res.resolutionMethod || 'candle_ohlc'})`
      );
      await signalStore.updateSignalStatus(sig.id, res.outcome);
      broadcast({
        type: 'SIGNAL_UPDATED',
        payload: { ...sig, status: res.outcome, resolutionMethod: res.resolutionMethod },
      });

      if (res.outcome === 'WIN') {
        await processResolvedWin(sig).catch(() => {});
      } else {
        await processResolvedLoss(sig).catch(() => {});
      }
    }
  }
}

/**
 * Hard weekend market-closure guard (Fri 21:00 UTC -> Sun 22:00 UTC).
 * Prevents stale weekend candles from generating phantom signals or firing Saturday auto-trades.
 */
export function isWeekendMarketClosedUtc(now = new Date()): boolean {
  const day = now.getUTCDay(); // 0=Sun, 5=Fri, 6=Sat
  const hour = now.getUTCHours();
  if (day === 6) return true; // All day Saturday UTC
  if (day === 5 && hour >= 21) return true; // Friday after 21:00 UTC
  if (day === 0 && hour < 22) return true; // Sunday before 22:00 UTC market open
  return false;
}

export async function runScan(): Promise<void> {
  if (isWeekendMarketClosedUtc()) {
    console.log('[Scanner] Markets closed for weekend (Fri 21:00 - Sun 22:00 UTC). Skipping scan.');
    return;
  }
  console.log('Starting signal scan...');
  const instruments = getScannableInstruments();
  const totalPairs = instruments.length * TIMEFRAMES.length;
  let donePairs = 0;

  updateScanState({
    running: true,
    total: totalPairs,
    done: 0,
    current: '',
    lastError: null,
  });

  for (const instrument of instruments) {
    const tdSymbol = instrument.twelveDataSymbol;
    const frontSymbol = instrument.symbol;

    for (const timeframe of TIMEFRAMES) {
      const frontTimeframe = toFrontendTimeframe(timeframe);
      donePairs += 1;
      updateScanState({ current: `${frontSymbol}:${frontTimeframe}`, done: donePairs });

      try {
        let candles = await candleCache.getCachedCandles(tdSymbol, timeframe, 200);
        if (!candles) {
          console.log(`Cache miss for ${tdSymbol}:${timeframe}. Fetching from API...`);
          await waitForKey();
          await sleep(API_CALL_DELAY_MS);
          candles = await marketDataService.fetchCandles(tdSymbol, timeframe, 200);
          if (candles && candles.length > 0) {
            await candleCache.cacheCandles(tdSymbol, timeframe, candles, 200);
          }
        }

        if (!candles || candles.length === 0) continue;

        const latestCandle = candles[candles.length - 1];
        broadcast({
          type: 'NEW_CANDLE',
          payload: {
            ...latestCandle,
            symbol: frontSymbol,
            timeframe: frontTimeframe,
          },
        });

        // 1. Resolution Loop (triggers WIN & LOSS optimizer feedback + D.1/D.2 risk updates)
        await resolveActiveSignalsForCandle(frontSymbol, frontTimeframe, latestCandle);

        // 2. Gather cached HTF candles + news + active per-user auto-traders
        const anchorTf = getWickRejectionAnchorTimeframe(frontTimeframe);
        const anchorTdTf = toTwelveDataInterval(anchorTf);
        const [htfCandles, newsCtx, activeAutoTraders] = await Promise.all([
          candleCache.getCachedCandles(tdSymbol, anchorTdTf, 200).catch(() => null),
          getUpcomingNewsContext(frontSymbol).catch(() => ({ minutesAway: null, newsEvents: [] })),
          getAutoTradeEnabledUsers().catch(() => []),
        ]);

        const anyUserRawMode = activeAutoTraders.some((u) => !u.guardrailsEnabled);

        // 3. Run all strategies globally with neutral risk context (per-user guardrails evaluate below)
        const { signals: found, rejects } = runAllStrategies(
          candles,
          frontSymbol,
          timeframe,
          anyUserRawMode ? null : newsCtx.minutesAway,
          {
            htfCandles: htfCandles || undefined,
            newsEvents: anyUserRawMode ? [] : newsCtx.newsEvents,
            rollingDrawdownPct: 0,
            consecutiveLosses: 0,
            bypassMinConfidence: anyUserRawMode,
          }
        );

        // Preserve any recent guardrail events in scan_rejects while updating strategy rejects (offloaded to backupRedis)
        try {
          const rejectKey = `scan_rejects:${frontSymbol}:${frontTimeframe}`;
          const existingRaw = await backupRedis.get(rejectKey).catch(() => null);
          let prevGuardrailEvents: any[] = [];
          if (existingRaw) {
            try {
              const parsed = JSON.parse(existingRaw);
              if (Array.isArray(parsed._guardrailEvents)) {
                prevGuardrailEvents = parsed._guardrailEvents;
              }
            } catch {}
          }
          const payload =
            prevGuardrailEvents.length > 0
              ? { ...rejects, _guardrailEvents: prevGuardrailEvents }
              : rejects;
          await backupRedis.set(rejectKey, JSON.stringify(payload), 'EX', 7200);
        } catch (err) {
          console.error(`Failed to save scan rejects for ${frontSymbol} to backup Redis:`, err);
        }

        // 4. Deduplicate, store, broadcast, and evaluate per-user pre-trade guardrails
        const todayUtc = new Date().toISOString().slice(0, 10);
        for (const signal of found) {
          const existingLive = await signalStore.getLiveSignal(
            signal.symbol,
            signal.timeframe,
            signal.strategyId
          );
          const existingHistorical = await signalStore.hasHistoricalSignal(signal.id);
          const isNewSignal =
            !(existingLive && existingLive.id === signal.id) && !existingHistorical;

          if (isNewSignal) {
            console.log(
              `New signal found! ${signal.direction} ${signal.symbol} ${signal.timeframe} (${signal.strategyLabel} | ${signal.confidence}%)`
            );
            await signalStore.cacheLiveSignal(signal);
            await signalStore.saveHistoricalSignal(signal);
            broadcast({ type: 'NEW_SIGNAL', payload: signal });
          } else if (!existingLive || existingLive.id !== signal.id) {
            await signalStore.cacheLiveSignal(signal);
          }

          const symCategory = getInstrumentSpec(signal.symbol).category.toLowerCase();

          for (const userCfg of activeAutoTraders) {
            const userRawMode = !userCfg.guardrailsEnabled;
            if (!isNewSignal && !userRawMode) {
              continue;
            }
            if (paperBrokerService.hasTradeForSignal(signal.id, userCfg.uid)) {
              continue;
            }
            if (
              !userRawMode &&
              Array.isArray(userCfg.allowedCategories) &&
              userCfg.allowedCategories.length > 0
            ) {
              const allowedLower = userCfg.allowedCategories.map((c) => String(c).toLowerCase());
              if (!allowedLower.includes(symCategory)) {
                continue;
              }
            }
            if (
              !userRawMode &&
              Array.isArray(userCfg.allowedSymbols) &&
              userCfg.allowedSymbols.length > 0
            ) {
              const symUpper = String(signal.symbol || '').trim().toUpperCase();
              const allowedUpper = userCfg.allowedSymbols.map((s) => String(s).toUpperCase());
              if (!allowedUpper.includes(symUpper)) {
                continue;
              }
            }
            if (
              !userRawMode &&
              Array.isArray(userCfg.disabledStrategies) &&
              userCfg.disabledStrategies.length > 0
            ) {
              const stratNorm = String(signal.strategyId || '')
                .trim()
                .toLowerCase()
                .replace(/[\s-]+/g, '_');
              if (userCfg.disabledStrategies.includes(stratNorm)) {
                continue;
              }
            }

            try {
              const cfg = toGuardrailConfig(userCfg);
              const activeCTrader = await getUserOAuthRecord(userCfg.uid, 'ctrader').catch(() => null);
              const useLiveCTrader = Boolean(
                activeCTrader && activeCTrader.enabled && activeCTrader.accessTokenEncrypted
              );

              if (useLiveCTrader) {
                const dedupeKey = `${userCfg.uid}::${signal.id}`;
                if (ctraderDispatchedSignalKeys.has(dedupeKey)) {
                  continue;
                }
              }

              const quote = await paperBrokerService.getSymbolQuote(signal.symbol, latestCandle.close);
              let openPositions: any[] = [];
              if (useLiveCTrader && activeCTrader) {
                const snap = await fetchCTraderLiveSnapshot(activeCTrader);
                openPositions = snap.positions;
                if (snap.account.balance > 0) {
                  cfg.accountBalance = snap.account.balance;
                  if (userCfg.riskMode === 'percentage') {
                    const pct = Number(userCfg.riskPerTradePct) || 0.5;
                    cfg.riskAmountUsd = Math.max(
                      1,
                      Number(((snap.account.balance * pct) / 100).toFixed(2))
                    );
                  }
                }
              } else {
                openPositions = await paperBrokerService.getOpenPositions(userCfg.uid);
              }

              const userDailyLoss =
                userCfg.dailyLossDate === todayUtc ? Number(userCfg.dailyLossUsd) || 0 : 0;

              const evaluation = await evaluatePreTradeGuardrailsAsync({
                signal,
                config: cfg,
                openPositions,
                quote: quote.ok ? { bid: quote.bid, ask: quote.ask } : null,
                dailyLossUsd: userDailyLoss,
                accountBalance: cfg.accountBalance,
                consecutiveLosses: Number(userCfg.consecutiveLosses) || 0,
                cooldownActiveUntil: userCfg.cooldownUntil ?? null,
                newsMinutesAway: newsCtx.minutesAway,
              });

              if (!evaluation.allowed) {
                console.log(
                  `[AutoTrader:${userCfg.uid}] Guardrails blocked ${signal.symbol} ${signal.direction} (${signal.strategyId}): ${evaluation.reasons.join(' | ')}`
                );
                await recordGuardrailRejection(signal, evaluation);
                continue;
              }

              const riskUsd = cfg.riskAmountUsd || 50;
              const dynamicLots = calculateLots(signal.symbol, signal.entry, signal.sl, riskUsd);
              let entryType: 'market' | 'limit' = signal.entryType === 'limit' ? 'limit' : 'market';
              let execPrice: number | undefined = signal.limitPrice ?? signal.entry;

              // Only send LIMIT if price sits on the favorable side of live market quote
              if (entryType === 'limit' && quote.ok && quote.bid && quote.ask && execPrice) {
                const limitStillValid =
                  signal.direction === 'BUY' ? execPrice < quote.ask : execPrice > quote.bid;
                if (!limitStillValid) {
                  entryType = 'market';
                  execPrice = undefined;
                }
              }

              // Active Broker Mode: when cTrader is connected + Routing ON, dispatch EXCLUSIVELY to cTrader (bypass Paper Engine)
              if (useLiveCTrader && activeCTrader) {
                console.log(
                  `[AutoTrader:${userCfg.uid}:cTrader-${activeCTrader.environment.toUpperCase()}] Executing ${signal.direction} (${entryType.toUpperCase()}) on ${signal.symbol} (${dynamicLots} Lots, $${riskUsd} Risk on $${cfg.accountBalance} bal)...`
                );
                const ctRes = await dispatchCTraderOrder(activeCTrader, {
                  signalId: signal.id,
                  symbol: signal.symbol,
                  action: signal.direction,
                  entryType: entryType === 'limit' ? 'LIMIT' : 'MARKET',
                  price: execPrice ?? signal.entry,
                  sl: signal.sl,
                  tp1: signal.tp,
                  tp2: signal.tp2 ?? undefined,
                  volume: dynamicLots,
                  riskAmountUsd: riskUsd,
                  timeframe: signal.timeframe,
                  strategyId: signal.strategyId,
                  strategyLabel: signal.strategyLabel,
                  confidence: signal.confidence,
                  rr: signal.rr,
                  triggerSource: 'auto',
                });

                recordOAuthExecutionLog({
                  uid: userCfg.uid,
                  provider: 'ctrader',
                  eventType: 'ORDER',
                  symbol: signal.symbol,
                  action: signal.direction,
                  volume: dynamicLots,
                  price: ctRes.executedPrice ?? execPrice ?? signal.entry,
                  sl: signal.sl ?? null,
                  tp: signal.tp ?? null,
                  brokerOrderId: ctRes.brokerOrderId,
                  brokerPositionId: ctRes.brokerPositionId,
                  ok: ctRes.ok,
                  latencyMs: ctRes.latencyMs,
                  error: ctRes.error,
                });

                if (ctRes.ok) {
                  ctraderDispatchedSignalKeys.add(`${userCfg.uid}::${signal.id}`);
                  invalidateCTraderSnapshotCache(userCfg.uid);
                  if (ctRes.brokerPositionId && signal.sl) {
                    registerLiveManagedPosition({
                      uid: userCfg.uid,
                      provider: 'ctrader',
                      brokerPositionId: ctRes.brokerPositionId,
                      symbol: signal.symbol,
                      action: signal.direction,
                      entryPrice: ctRes.executedPrice ?? execPrice ?? signal.entry,
                      initialSl: signal.sl,
                      tp1: signal.tp ?? null,
                      tp2: signal.tp2 ?? null,
                      volume: dynamicLots,
                    });
                  }
                }
                continue;
              }

              console.log(
                `[AutoTrader:${userCfg.uid}] Executing ${signal.direction} (${entryType.toUpperCase()}) on ${signal.symbol} (${dynamicLots} Lots, $${riskUsd} Risk, ${signal.confidence}% Conf)...`
              );

              const execRes = await paperBrokerService.executeTrade({
                uid: userCfg.uid,
                signalId: signal.id,
                symbol: signal.symbol,
                timeframe: signal.timeframe,
                market: signal.market,
                strategyId: signal.strategyId,
                strategyLabel: signal.strategyLabel,
                tier: signal.tier,
                action: signal.direction,
                volume: dynamicLots,
                sl: signal.sl,
                tp: signal.tp,
                tp2: signal.tp2,
                riskAmountUsd: riskUsd,
                rr: signal.rr,
                confidence: signal.confidence,
                entryType,
                rawEntryType: signal.rawEntryType,
                price: execPrice,
                referencePrice: latestCandle.close,
                signalTime: latestCandle.time,
                reasons: signal.reason,
                confluence: signal.confluence,
                comment: `TRAXO ${signal.strategyId || 'Auto'}`.slice(0, 26),
              });

              if (execRes.success) {
                console.log(
                  `[AutoTrader:${userCfg.uid}] Paper trade executed: ${signal.symbol} ${signal.direction} ${dynamicLots}L (${entryType})`
                );
                void notifyExternalBrokersOnExecution(userCfg.uid, {
                  tradeId: execRes.tradeId,
                  signalId: signal.id,
                  symbol: execRes.symbol || signal.symbol,
                  action: signal.direction === 'SELL' ? 'SELL' : 'BUY',
                  entryType: entryType === 'limit' ? 'LIMIT' : 'MARKET',
                  price: execRes.price ?? execPrice ?? signal.entry,
                  sl: execRes.sl ?? signal.sl,
                  tp1: execRes.tp ?? signal.tp,
                  tp2: execRes.tp2 ?? signal.tp2,
                  volume: execRes.volume ?? dynamicLots,
                  riskAmountUsd: riskUsd,
                  timeframe: signal.timeframe,
                  strategyId: signal.strategyId,
                  strategyLabel: signal.strategyLabel,
                  confidence: signal.confidence,
                  rr: signal.rr,
                  triggerSource: 'auto',
                });
              } else if (!execRes.duplicate) {
                console.error(`[AutoTrader:${userCfg.uid}] Trade execution failed: ${execRes.error}`);
              }
            } catch (execErr: any) {
              console.error(`[AutoTrader:${userCfg.uid}] Execution exception: ${execErr.message}`);
            }
          }
        }
      } catch (error: any) {
        console.error(`Error scanning ${frontSymbol} on ${timeframe}:`, error.message || error);
      }
    }
  }

  console.log('Signal scan finished.');
}
