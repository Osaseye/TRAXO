import WebSocket from 'ws';
import { getInstrumentSpec } from '../../../config/instruments';
import { decryptSecret, encryptSecret } from '../credentialVault';
import { saveOAuthRecordDirect } from '../oauthBrokerService';
import type { ExternalTradeDispatchPayload, UserOAuthBrokerRecord } from '../types';

const CTRADER_DEMO_WS = 'wss://demo.ctraderapi.com:5036';
const CTRADER_LIVE_WS = 'wss://live.ctraderapi.com:5036';

// Official Spotware cTrader Open API v2 PayloadType IDs (JSON over WebSocket)
const PT = {
  APPLICATION_AUTH_REQ: 2100,
  APPLICATION_AUTH_RES: 2101,
  ACCOUNT_AUTH_REQ: 2102,
  ACCOUNT_AUTH_RES: 2103,
  NEW_ORDER_REQ: 2106,
  CANCEL_ORDER_REQ: 2108,
  AMEND_POSITION_SLTP_REQ: 2110,
  CLOSE_POSITION_REQ: 2111,
  SYMBOLS_LIST_REQ: 2114,
  SYMBOLS_LIST_RES: 2115,
  TRADER_REQ: 2121,
  TRADER_RES: 2122,
  RECONCILE_REQ: 2124,
  RECONCILE_RES: 2125,
  EXECUTION_EVENT: 2126,
  ORDER_ERROR_EVENT: 2132,
  ERROR_RES: 2142,
  GET_ACCOUNTS_BY_TOKEN_REQ: 2149,
  GET_ACCOUNTS_BY_TOKEN_RES: 2150,
} as const;

export interface CTraderAccountChoice {
  ctidTraderAccountId: string;
  isLive: boolean;
  traderLogin?: string;
  brokerName?: string;
  depositCurrency?: string;
}

export interface CTraderExecutionResult {
  ok: boolean;
  brokerOrderId: string | null;
  brokerPositionId: string | null;
  executedPrice: number | null;
  volumeCents: number;
  latencyMs: number;
  error: string | null;
}

function getCTraderAppCreds(): { clientId: string; clientSecret: string } {
  return {
    clientId: (process.env.CTRADER_CLIENT_ID || '').trim(),
    clientSecret: (process.env.CTRADER_CLIENT_SECRET || '').trim(),
  };
}

/**
 * Refreshes cTrader OAuth access token if it expires within 5 minutes.
 */
export async function refreshCTraderTokenIfNeeded(
  rec: UserOAuthBrokerRecord
): Promise<{ accessToken: string; record: UserOAuthBrokerRecord }> {
  const currentAccess = rec.accessTokenEncrypted ? decryptSecret(rec.accessTokenEncrypted) : '';
  const currentRefresh = rec.refreshTokenEncrypted ? decryptSecret(rec.refreshTokenEncrypted) : '';
  const expiresSoon = Boolean(rec.tokenExpiresAt && Date.now() > rec.tokenExpiresAt - 5 * 60 * 1000);

  if (!expiresSoon || !currentRefresh) {
    return { accessToken: currentAccess, record: rec };
  }

  const { clientId, clientSecret } = getCTraderAppCreds();
  if (!clientId || !clientSecret) {
    return { accessToken: currentAccess, record: rec };
  }

  try {
    const url = new URL('https://openapi.ctrader.com/apps/token');
    url.searchParams.set('grant_type', 'refresh_token');
    url.searchParams.set('refresh_token', currentRefresh);
    url.searchParams.set('client_id', clientId);
    url.searchParams.set('client_secret', clientSecret);

    const resp = await fetch(url.toString(), {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });
    const data: any = await resp.json().catch(() => ({}));
    if (!resp.ok || !data?.accessToken) {
      return { accessToken: currentAccess, record: rec };
    }

    const nextAccess = String(data.accessToken);
    const nextRefresh = String(data.refreshToken || currentRefresh);
    const expiresInSec = Number(data.expiresIn) || 2_628_000;
    const updated: UserOAuthBrokerRecord = {
      ...rec,
      status: 'connected',
      accessTokenEncrypted: encryptSecret(nextAccess),
      refreshTokenEncrypted: encryptSecret(nextRefresh),
      tokenExpiresAt: Date.now() + expiresInSec * 1000,
      lastError: null,
      updatedAt: Date.now(),
    };
    await saveOAuthRecordDirect(updated);
    return { accessToken: nextAccess, record: updated };
  } catch {
    return { accessToken: currentAccess, record: rec };
  }
}

/**
 * Lightweight request/response wrapper over a short-lived cTrader Open API JSON WebSocket.
 */
async function withCTraderSocket<T>(
  environment: 'demo' | 'live',
  fn: (sendAndWait: (payloadType: number, payload: Record<string, any>, expectedTypes: number[], timeoutMs?: number) => Promise<any>) => Promise<T>
): Promise<T> {
  const endpoint = environment === 'live' ? CTRADER_LIVE_WS : CTRADER_DEMO_WS;
  return new Promise<T>((resolve, reject) => {
    const ws = new WebSocket(endpoint);
    let settled = false;
    let msgCounter = 1;
    const pending = new Map<
      string,
      { expectedTypes: Set<number>; resolve: (v: any) => void; reject: (e: Error) => void; timer: NodeJS.Timeout }
    >();

    const cleanup = () => {
      for (const p of pending.values()) {
        clearTimeout(p.timer);
      }
      pending.clear();
      try {
        if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) {
          ws.close();
        }
      } catch {}
    };

    const failAll = (err: Error) => {
      for (const p of pending.values()) {
        clearTimeout(p.timer);
        p.reject(err);
      }
      pending.clear();
      if (!settled) {
        settled = true;
        cleanup();
        reject(err);
      }
    };

    const connectTimer = setTimeout(() => {
      failAll(new Error(`Timed out connecting to cTrader ${environment.toUpperCase()} Open API`));
    }, 12_000);

    ws.on('message', (raw) => {
      let msg: any;
      try {
        msg = JSON.parse(String(raw));
      } catch {
        return;
      }
      const pType = Number(msg?.payloadType);
      const clientMsgId = msg?.clientMsgId ? String(msg.clientMsgId) : '';

      // Match by clientMsgId first, then by expected payloadType
      const entry =
        (clientMsgId && pending.get(clientMsgId)) ||
        Array.from(pending.values()).find(
          (item) =>
            item.expectedTypes.has(pType) ||
            pType === PT.ERROR_RES ||
            pType === PT.ORDER_ERROR_EVENT
        );

      if (!entry) return;

      // Remove from pending map
      for (const [k, v] of pending.entries()) {
        if (v === entry) {
          pending.delete(k);
          break;
        }
      }
      clearTimeout(entry.timer);

      if (pType === PT.ERROR_RES || pType === PT.ORDER_ERROR_EVENT) {
        const desc = msg?.payload?.description || msg?.payload?.errorCode || 'cTrader Open API error';
        entry.reject(new Error(String(desc)));
        return;
      }
      entry.resolve(msg);
    });

    ws.on('error', (err) => {
      clearTimeout(connectTimer);
      failAll(new Error(err?.message || 'cTrader WebSocket error'));
    });

    ws.on('close', () => {
      clearTimeout(connectTimer);
      if (!settled) {
        failAll(new Error('cTrader WebSocket closed unexpectedly'));
      }
    });

    ws.on('open', async () => {
      clearTimeout(connectTimer);
      const sendAndWait = (
        payloadType: number,
        payload: Record<string, any>,
        expectedTypes: number[],
        timeoutMs = 12_000
      ): Promise<any> => {
        return new Promise((res, rej) => {
          const clientMsgId = `traxo_${Date.now()}_${msgCounter++}`;
          const timer = setTimeout(() => {
            pending.delete(clientMsgId);
            rej(new Error(`cTrader request ${payloadType} timed out after ${timeoutMs}ms`));
          }, timeoutMs);
          pending.set(clientMsgId, {
            expectedTypes: new Set(expectedTypes),
            resolve: res,
            reject: rej,
            timer,
          });
          ws.send(
            JSON.stringify({
              clientMsgId,
              payloadType,
              payload,
            })
          );
        });
      };

      try {
        const out = await fn(sendAndWait);
        if (!settled) {
          settled = true;
          cleanup();
          resolve(out);
        }
      } catch (err: any) {
        failAll(err instanceof Error ? err : new Error(String(err)));
      }
    });
  });
}

function normalizeSymbolForMatch(raw: string): string {
  return String(raw || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
}

function matchBrokerSymbolId(symbols: any[], canonicalSymbol: string): number | null {
  const target = normalizeSymbolForMatch(canonicalSymbol);
  const aliases = target === 'XAUUSD' ? ['XAUUSD', 'GOLD', 'XAUUSDm', 'XAUUSDraw', 'XAUUSDpro'] : [target];

  // 1. Exact cleaned match
  for (const sym of symbols) {
    const cleaned = normalizeSymbolForMatch(sym?.symbolName || '');
    if (aliases.some((a) => normalizeSymbolForMatch(a) === cleaned)) {
      return Number(sym.symbolId);
    }
  }
  // 2. Prefix match (e.g. EURUSD.raw, EURUSDm, XAUUSD.pro)
  for (const sym of symbols) {
    const cleaned = normalizeSymbolForMatch(sym?.symbolName || '');
    if (cleaned.startsWith(target)) {
      return Number(sym.symbolId);
    }
  }
  return null;
}

/**
 * Convert TRAXO standard lots (e.g. 0.01) to cTrader Open API volume (cents of units).
 * Forex: 1.00 lot = 100,000 units = 10,000,000 cents. So 0.01 lot = 100,000.
 * Gold (XAUUSD): 1.00 lot = 100 oz = 10,000 cents. So 0.01 lot = 100.
 */
export function lotsToCTraderVolumeCents(symbol: string, lots: number): number {
  const spec = getInstrumentSpec(symbol);
  const safeLots = Math.max(0.01, Number(lots) || 0.01);
  const units = safeLots * (spec.contractSize || 100_000);
  const cents = Math.round(units * 100);
  return Math.max(100, cents);
}

/**
 * Discovers all cTrader demo/live trading accounts linked to the user's OAuth token.
 */
export async function discoverCTraderAccounts(
  rec: UserOAuthBrokerRecord
): Promise<CTraderAccountChoice[]> {
  const { clientId, clientSecret } = getCTraderAppCreds();
  if (!clientId || !clientSecret) {
    throw new Error('CTRADER_CLIENT_ID and CTRADER_CLIENT_SECRET are not configured on the server.');
  }
  const { accessToken } = await refreshCTraderTokenIfNeeded(rec);
  if (!accessToken) {
    throw new Error('cTrader OAuth access token is missing. Please reconnect.');
  }

  return withCTraderSocket(rec.environment, async (sendAndWait) => {
    await sendAndWait(
      PT.APPLICATION_AUTH_REQ,
      { clientId, clientSecret },
      [PT.APPLICATION_AUTH_RES]
    );
    const res = await sendAndWait(
      PT.GET_ACCOUNTS_BY_TOKEN_REQ,
      { accessToken },
      [PT.GET_ACCOUNTS_BY_TOKEN_RES]
    );
    const rawList = Array.isArray(res?.payload?.ctidTraderAccount)
      ? res.payload.ctidTraderAccount
      : [];
    return rawList.map((a: any) => ({
      ctidTraderAccountId: String(a.ctidTraderAccountId),
      isLive: Boolean(a.isLive),
      traderLogin: a.traderLogin ? String(a.traderLogin) : undefined,
      brokerName: a.brokerTitleShort || a.brokerName || undefined,
      depositCurrency: a.depositCurrency || 'USD',
    }));
  });
}

/**
 * Dispatches a live Market or Limit order to the user's connected cTrader account.
 */
export async function dispatchCTraderOrder(
  rec: UserOAuthBrokerRecord,
  payload: ExternalTradeDispatchPayload
): Promise<CTraderExecutionResult> {
  const startedAt = Date.now();
  const { clientId, clientSecret } = getCTraderAppCreds();
  if (!clientId || !clientSecret) {
    return {
      ok: false,
      brokerOrderId: null,
      brokerPositionId: null,
      executedPrice: null,
      volumeCents: 0,
      latencyMs: Date.now() - startedAt,
      error: 'cTrader app credentials not configured on server',
    };
  }

  const { accessToken, record: freshRec } = await refreshCTraderTokenIfNeeded(rec);
  if (!accessToken) {
    return {
      ok: false,
      brokerOrderId: null,
      brokerPositionId: null,
      executedPrice: null,
      volumeCents: 0,
      latencyMs: Date.now() - startedAt,
      error: 'Missing cTrader OAuth access token',
    };
  }

  const volumeCents = lotsToCTraderVolumeCents(payload.symbol, payload.volume);

  try {
    return await withCTraderSocket(freshRec.environment, async (sendAndWait) => {
      await sendAndWait(
        PT.APPLICATION_AUTH_REQ,
        { clientId, clientSecret },
        [PT.APPLICATION_AUTH_RES]
      );

      let ctidAccountId = freshRec.accountId ? Number(freshRec.accountId) : 0;
      if (!ctidAccountId) {
        const acctRes = await sendAndWait(
          PT.GET_ACCOUNTS_BY_TOKEN_REQ,
          { accessToken },
          [PT.GET_ACCOUNTS_BY_TOKEN_RES]
        );
        const list = Array.isArray(acctRes?.payload?.ctidTraderAccount)
          ? acctRes.payload.ctidTraderAccount
          : [];
        const matchEnv = list.find((a: any) => Boolean(a.isLive) === (freshRec.environment === 'live')) || list[0];
        if (!matchEnv?.ctidTraderAccountId) {
          throw new Error('No cTrader trading account found on this cTrader ID.');
        }
        ctidAccountId = Number(matchEnv.ctidTraderAccountId);
        await saveOAuthRecordDirect({
          ...freshRec,
          accountId: String(ctidAccountId),
          accountLabel: `${matchEnv.brokerTitleShort || 'cTrader'} #${matchEnv.traderLogin || ctidAccountId} (${freshRec.environment.toUpperCase()})`,
          updatedAt: Date.now(),
        });
      }

      await sendAndWait(
        PT.ACCOUNT_AUTH_REQ,
        { ctidTraderAccountId: ctidAccountId, accessToken },
        [PT.ACCOUNT_AUTH_RES]
      );

      const symRes = await sendAndWait(
        PT.SYMBOLS_LIST_REQ,
        { ctidTraderAccountId: ctidAccountId, includeArchivedSymbols: false },
        [PT.SYMBOLS_LIST_RES]
      );
      const brokerSymbols = Array.isArray(symRes?.payload?.symbol) ? symRes.payload.symbol : [];
      const symbolId = matchBrokerSymbolId(brokerSymbols, payload.symbol);
      if (!symbolId) {
        throw new Error(`Symbol ${payload.symbol} not found on connected cTrader broker.`);
      }

      const orderType = payload.entryType === 'LIMIT' ? 2 : 1; // 1 = MARKET, 2 = LIMIT
      const tradeSide = payload.action === 'BUY' ? 1 : 2; // 1 = BUY, 2 = SELL
      const orderReq: Record<string, any> = {
        ctidTraderAccountId: ctidAccountId,
        symbolId,
        orderType,
        tradeSide,
        volume: volumeCents,
        comment: `TRAXO:${(payload.strategyId || 'auto').slice(0, 24)}`,
        label: 'TRAXO',
      };
      if (orderType === 2 && Number.isFinite(payload.price)) {
        orderReq.limitPrice = payload.price;
      }
      if (payload.sl && Number.isFinite(payload.sl)) {
        orderReq.stopLoss = payload.sl;
      }
      if (payload.tp1 && Number.isFinite(payload.tp1)) {
        orderReq.takeProfit = payload.tp1;
      }

      const execEvent = await sendAndWait(
        PT.NEW_ORDER_REQ,
        orderReq,
        [PT.EXECUTION_EVENT],
        15_000
      );

      const p = execEvent?.payload || {};
      const brokerOrderId = p.order?.orderId ? String(p.order.orderId) : null;
      const brokerPositionId = p.position?.positionId
        ? String(p.position.positionId)
        : p.order?.positionId
          ? String(p.order.positionId)
          : null;
      const executedPrice =
        Number(p.position?.price || p.order?.executionPrice || payload.price) || null;

      return {
        ok: true,
        brokerOrderId,
        brokerPositionId,
        executedPrice,
        volumeCents,
        latencyMs: Date.now() - startedAt,
        error: null,
      };
    });
  } catch (err: any) {
    return {
      ok: false,
      brokerOrderId: null,
      brokerPositionId: null,
      executedPrice: null,
      volumeCents,
      latencyMs: Date.now() - startedAt,
      error: err?.message || 'cTrader order dispatch failed',
    };
  }
}

export interface CTraderLiveSnapshot {
  account: Record<string, any>;
  positions: Array<Record<string, any>>;
  orders: Array<Record<string, any>>;
  fetchedAt: number;
}

const SNAPSHOT_CACHE_TTL_MS = 15_000;
const snapshotCacheByUid = new Map<string, CTraderLiveSnapshot>();

export function invalidateCTraderSnapshotCache(uid: string): void {
  snapshotCacheByUid.delete(uid);
}

function brokerSymbolToCanonical(rawName: string): string {
  const cleaned = normalizeSymbolForMatch(rawName);
  if (cleaned === 'GOLD' || cleaned.startsWith('XAUUSD')) return 'XAUUSD';
  for (const base of ['EURUSD', 'GBPUSD', 'USDJPY', 'AUDUSD', 'USDCAD', 'USDCHF', 'NZDUSD', 'EURJPY', 'GBPJPY', 'EURGBP']) {
    if (cleaned.startsWith(base)) return base;
  }
  return cleaned || rawName;
}

function ctraderVolumeCentsToLots(symbol: string, volumeCents: number): number {
  const spec = getInstrumentSpec(symbol);
  const contractUnits = spec.contractSize || 100_000;
  const units = Number(volumeCents || 0) / 100;
  return Number(Math.max(0.01, units / contractUnits).toFixed(2));
}

/**
 * Fetches live cTrader balance, equity, margin, open positions, and pending orders.
 * Cached for 15s per user to keep UI responsive and bandwidth low.
 */
export async function fetchCTraderLiveSnapshot(
  rec: UserOAuthBrokerRecord,
  options?: { forceRefresh?: boolean; quoteLookup?: (symbol: string) => Promise<{ bid?: number; ask?: number } | null> }
): Promise<CTraderLiveSnapshot> {
  const cached = snapshotCacheByUid.get(rec.uid);
  if (!options?.forceRefresh && cached && Date.now() - cached.fetchedAt < SNAPSHOT_CACHE_TTL_MS) {
    return cached;
  }

  const { clientId, clientSecret } = getCTraderAppCreds();
  if (!clientId || !clientSecret) {
    throw new Error('CTRADER_CLIENT_ID and CTRADER_CLIENT_SECRET are not configured on the server.');
  }
  const { accessToken, record: freshRec } = await refreshCTraderTokenIfNeeded(rec);
  if (!accessToken) {
    throw new Error('Missing cTrader OAuth access token.');
  }

  const snapshot = await withCTraderSocket(freshRec.environment, async (sendAndWait) => {
    await sendAndWait(
      PT.APPLICATION_AUTH_REQ,
      { clientId, clientSecret },
      [PT.APPLICATION_AUTH_RES]
    );

    let ctidAccountId = freshRec.accountId ? Number(freshRec.accountId) : 0;
    let depositCurrency = 'USD';
    let brokerShortName = 'cTrader';
    let traderLoginStr = freshRec.accountId || '';

    if (!ctidAccountId) {
      const acctRes = await sendAndWait(
        PT.GET_ACCOUNTS_BY_TOKEN_REQ,
        { accessToken },
        [PT.GET_ACCOUNTS_BY_TOKEN_RES]
      );
      const list = Array.isArray(acctRes?.payload?.ctidTraderAccount)
        ? acctRes.payload.ctidTraderAccount
        : [];
      const matchEnv =
        list.find((a: any) => Boolean(a.isLive) === (freshRec.environment === 'live')) || list[0];
      if (!matchEnv?.ctidTraderAccountId) {
        throw new Error('No cTrader trading account found on this cTrader ID.');
      }
      ctidAccountId = Number(matchEnv.ctidTraderAccountId);
      depositCurrency = matchEnv.depositCurrency || 'USD';
      brokerShortName = matchEnv.brokerTitleShort || matchEnv.brokerName || 'cTrader';
      traderLoginStr = String(matchEnv.traderLogin || ctidAccountId);
      await saveOAuthRecordDirect({
        ...freshRec,
        accountId: String(ctidAccountId),
        accountLabel: `${brokerShortName} #${traderLoginStr} (${freshRec.environment.toUpperCase()})`,
        updatedAt: Date.now(),
      });
    }

    await sendAndWait(
      PT.ACCOUNT_AUTH_REQ,
      { ctidTraderAccountId: ctidAccountId, accessToken },
      [PT.ACCOUNT_AUTH_RES]
    );

    const [traderRes, reconcileRes, symRes] = await Promise.all([
      sendAndWait(PT.TRADER_REQ, { ctidTraderAccountId: ctidAccountId }, [PT.TRADER_RES]),
      sendAndWait(PT.RECONCILE_REQ, { ctidTraderAccountId: ctidAccountId }, [PT.RECONCILE_RES]),
      sendAndWait(
        PT.SYMBOLS_LIST_REQ,
        { ctidTraderAccountId: ctidAccountId, includeArchivedSymbols: false },
        [PT.SYMBOLS_LIST_RES]
      ),
    ]);

    const trader = traderRes?.payload?.trader || {};
    const moneyDigits = Number.isFinite(Number(trader.moneyDigits)) ? Number(trader.moneyDigits) : 2;
    const divisor = Math.pow(10, moneyDigits);
    const balance = Number((Number(trader.balance || 0) / divisor).toFixed(2));
    const leverage = trader.leverageInCents ? Math.round(Number(trader.leverageInCents) / 100) : 100;
    const login = trader.traderLogin ? String(trader.traderLogin) : traderLoginStr;

    const symbolById = new Map<number, string>();
    const rawSymbols = Array.isArray(symRes?.payload?.symbol) ? symRes.payload.symbol : [];
    for (const s of rawSymbols) {
      if (s?.symbolId != null && s?.symbolName) {
        symbolById.set(Number(s.symbolId), brokerSymbolToCanonical(String(s.symbolName)));
      }
    }

    const rawPositions = Array.isArray(reconcileRes?.payload?.position)
      ? reconcileRes.payload.position
      : [];
    const rawOrders = Array.isArray(reconcileRes?.payload?.order)
      ? reconcileRes.payload.order
      : [];

    let totalFloatingPnl = 0;
    let totalUsedMargin = 0;
    const positions: Array<Record<string, any>> = [];

    for (const p of rawPositions) {
      const td = p.tradeData || {};
      const sym = symbolById.get(Number(td.symbolId)) || `SYM_${td.symbolId}`;
      const isSell = Number(td.tradeSide) === 2;
      const side = isSell ? 'SELL' : 'BUY';
      const volumeCents = Number(td.volume || 0);
      const lots = ctraderVolumeCentsToLots(sym, volumeCents);
      const openPrice = Number(p.price || 0);
      const usedMargin = Number((Number(p.usedMargin || 0) / divisor).toFixed(2));
      totalUsedMargin += usedMargin;

      let currentPrice = openPrice;
      if (options?.quoteLookup) {
        const q = await options.quoteLookup(sym).catch(() => null);
        if (q) {
          currentPrice = isSell
            ? Number(q.ask ?? q.bid ?? openPrice)
            : Number(q.bid ?? q.ask ?? openPrice);
        }
      }

      const spec = getInstrumentSpec(sym);
      const priceDiff = isSell ? openPrice - currentPrice : currentPrice - openPrice;
      const swap = Number(p.swap || 0) / divisor;
      const comm = (Number(p.commission || 0) * 2) / divisor;
      const rawProfit = priceDiff * lots * (spec.riskPerUnitFactor || 100_000) + swap + comm;
      const profit = Number(rawProfit.toFixed(2));
      totalFloatingPnl += profit;

      positions.push({
        id: String(p.positionId),
        symbol: sym,
        type: isSell ? 'POSITION_TYPE_SELL' : 'POSITION_TYPE_BUY',
        side,
        volume: lots,
        volumeCents,
        openPrice,
        currentPrice,
        stopLoss: p.stopLoss != null ? Number(p.stopLoss) : null,
        takeProfit: p.takeProfit != null ? Number(p.takeProfit) : null,
        profit,
        unrealizedProfit: profit,
        swap: Number(swap.toFixed(2)),
        commission: Number(comm.toFixed(2)),
        margin: usedMargin,
        time: td.openTimestamp ? new Date(Number(td.openTimestamp)).toISOString() : new Date().toISOString(),
        comment: td.comment || 'cTrader',
        broker: 'ctrader',
      });
    }

    const orders: Array<Record<string, any>> = rawOrders.map((o: any) => {
      const td = o.tradeData || {};
      const sym = symbolById.get(Number(td.symbolId)) || `SYM_${td.symbolId}`;
      const isSell = Number(td.tradeSide) === 2;
      const lots = ctraderVolumeCentsToLots(sym, Number(td.volume || 0));
      return {
        id: String(o.orderId),
        symbol: sym,
        type: isSell ? 'ORDER_TYPE_SELL_LIMIT' : 'ORDER_TYPE_BUY_LIMIT',
        side: isSell ? 'SELL' : 'BUY',
        volume: lots,
        openPrice: Number(o.limitPrice || o.stopPrice || 0),
        stopLoss: o.stopLoss != null ? Number(o.stopLoss) : null,
        takeProfit: o.takeProfit != null ? Number(o.takeProfit) : null,
        time: o.utcLastUpdateTimestamp
          ? new Date(Number(o.utcLastUpdateTimestamp)).toISOString()
          : new Date().toISOString(),
        broker: 'ctrader',
      };
    });

    const equity = Number((balance + totalFloatingPnl).toFixed(2));
    const freeMargin = Number(Math.max(0, equity - totalUsedMargin).toFixed(2));
    const marginLevel = totalUsedMargin > 0 ? Number(((equity / totalUsedMargin) * 100).toFixed(2)) : 0;
    const envLabel = freshRec.environment === 'live' ? 'LIVE' : 'DEMO';

    return {
      account: {
        connected: true,
        mode: 'ctrader',
        broker: 'ctrader',
        brokerEnvironment: freshRec.environment,
        state: 'CONNECTED',
        platform: `cTrader ${envLabel}`,
        accountId: String(ctidAccountId),
        login,
        accountLabel: freshRec.accountLabel || `${brokerShortName} #${login} (${envLabel})`,
        currency: depositCurrency,
        leverage,
        startingBalance: balance,
        balance,
        equity,
        margin: Number(totalUsedMargin.toFixed(2)),
        usedMargin: Number(totalUsedMargin.toFixed(2)),
        freeMargin,
        marginLevel,
        floatingPnl: Number(totalFloatingPnl.toFixed(2)),
        realizedPnl: 0,
        openPositionsCount: positions.length,
        openOrdersCount: orders.length,
      },
      positions,
      orders,
      fetchedAt: Date.now(),
    };
  });

  snapshotCacheByUid.set(rec.uid, snapshot);
  return snapshot;
}

/**
 * Closes an open position directly on the user's connected cTrader account.
 */
export async function closeCTraderPosition(
  rec: UserOAuthBrokerRecord,
  positionId: string,
  volumeCents?: number
): Promise<{ success: boolean; positionId: string; error?: string }> {
  const { clientId, clientSecret } = getCTraderAppCreds();
  if (!clientId || !clientSecret) {
    return { success: false, positionId, error: 'cTrader credentials not configured on server' };
  }
  const { accessToken, record: freshRec } = await refreshCTraderTokenIfNeeded(rec);
  if (!accessToken) {
    return { success: false, positionId, error: 'Missing cTrader access token' };
  }

  let resolvedVol = volumeCents && volumeCents > 0 ? Math.round(volumeCents) : 0;
  if (!resolvedVol) {
    const snap = await fetchCTraderLiveSnapshot(freshRec, { forceRefresh: true });
    const pos = snap.positions.find((p) => String(p.id) === String(positionId));
    if (!pos) {
      return { success: false, positionId, error: `cTrader position ${positionId} not found` };
    }
    resolvedVol = Number(pos.volumeCents || lotsToCTraderVolumeCents(pos.symbol, pos.volume));
  }

  try {
    await withCTraderSocket(freshRec.environment, async (sendAndWait) => {
      await sendAndWait(
        PT.APPLICATION_AUTH_REQ,
        { clientId, clientSecret },
        [PT.APPLICATION_AUTH_RES]
      );
      await sendAndWait(
        PT.ACCOUNT_AUTH_REQ,
        { ctidTraderAccountId: Number(freshRec.accountId), accessToken },
        [PT.ACCOUNT_AUTH_RES]
      );
      await sendAndWait(
        PT.CLOSE_POSITION_REQ,
        {
          ctidTraderAccountId: Number(freshRec.accountId),
          positionId: Number(positionId),
          volume: resolvedVol,
        },
        [PT.EXECUTION_EVENT],
        15_000
      );
    });
    invalidateCTraderSnapshotCache(freshRec.uid);
    return { success: true, positionId };
  } catch (err: any) {
    return { success: false, positionId, error: err?.message || 'Failed to close cTrader position' };
  }
}

/**
 * Cancels a pending order directly on the user's connected cTrader account.
 */
export async function cancelCTraderOrder(
  rec: UserOAuthBrokerRecord,
  orderId: string
): Promise<{ success: boolean; orderId: string; error?: string }> {
  const { clientId, clientSecret } = getCTraderAppCreds();
  if (!clientId || !clientSecret || !rec.accountId) {
    return { success: false, orderId, error: 'Missing cTrader credentials or accountId' };
  }
  const { accessToken, record: freshRec } = await refreshCTraderTokenIfNeeded(rec);
  try {
    await withCTraderSocket(freshRec.environment, async (sendAndWait) => {
      await sendAndWait(
        PT.APPLICATION_AUTH_REQ,
        { clientId, clientSecret },
        [PT.APPLICATION_AUTH_RES]
      );
      await sendAndWait(
        PT.ACCOUNT_AUTH_REQ,
        { ctidTraderAccountId: Number(freshRec.accountId), accessToken },
        [PT.ACCOUNT_AUTH_RES]
      );
      await sendAndWait(
        PT.CANCEL_ORDER_REQ,
        {
          ctidTraderAccountId: Number(freshRec.accountId),
          orderId: Number(orderId),
        },
        [PT.EXECUTION_EVENT],
        12_000
      );
    });
    invalidateCTraderSnapshotCache(freshRec.uid);
    return { success: true, orderId };
  } catch (err: any) {
    return { success: false, orderId, error: err?.message || 'Failed to cancel cTrader order' };
  }
}

/**
 * Amends live SL / TP on an open cTrader position (powers Dynamic Break-Even & Trailing Stops).
 */
export async function amendCTraderPositionSlTp(
  rec: UserOAuthBrokerRecord,
  positionId: string,
  stopLoss: number,
  takeProfit?: number | null
): Promise<{ ok: boolean; error: string | null }> {
  const { clientId, clientSecret } = getCTraderAppCreds();
  if (!clientId || !clientSecret || !rec.accountId) {
    return { ok: false, error: 'Missing cTrader credentials or accountId' };
  }
  const { accessToken, record: freshRec } = await refreshCTraderTokenIfNeeded(rec);
  if (!accessToken) {
    return { ok: false, error: 'Missing cTrader access token' };
  }

  try {
    await withCTraderSocket(freshRec.environment, async (sendAndWait) => {
      await sendAndWait(
        PT.APPLICATION_AUTH_REQ,
        { clientId, clientSecret },
        [PT.APPLICATION_AUTH_RES]
      );
      await sendAndWait(
        PT.ACCOUNT_AUTH_REQ,
        { ctidTraderAccountId: Number(freshRec.accountId), accessToken },
        [PT.ACCOUNT_AUTH_RES]
      );
      const reqPayload: Record<string, any> = {
        ctidTraderAccountId: Number(freshRec.accountId),
        positionId: Number(positionId),
        stopLoss,
      };
      if (takeProfit && Number.isFinite(takeProfit)) {
        reqPayload.takeProfit = takeProfit;
      }
      await sendAndWait(PT.AMEND_POSITION_SLTP_REQ, reqPayload, [PT.EXECUTION_EVENT], 12_000);
    });
    return { ok: true, error: null };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Failed to amend cTrader SL/TP' };
  }
}
