import { calculateLots } from '../server/src/modules/risk/positionSizing';
import {
  evaluatePreTradeGuardrails,
  resolveAccountTierProfile,
} from '../server/src/modules/risk/guardrails';
import { stripIncompleteFormingCandle } from '../server/src/modules/scanner/signalScanner';
import { runBacktest } from '../server/algorithms/backtesting';

function assert(cond: unknown, msg: string): void {
  if (!cond) throw new Error(`Assertion failed: ${msg}`);
}

function assertEqual<T>(actual: T, expected: T, msg: string): void {
  if (actual !== expected) {
    throw new Error(`Assertion failed (${msg}): expected ${String(expected)}, got ${String(actual)}`);
  }
}

// ---------------------------------------------------------------------------
// 1. Position Sizing & Cent Account Math
// ---------------------------------------------------------------------------
{
  // EURUSD: 5-pip SL (0.0005) with $5 risk -> 0.10 standard lots (no 0.1% distance floor distortion)
  const eurLots = calculateLots('EURUSD', 1.1000, 1.0995, 5);
  assertEqual(eurLots, 0.1, 'EURUSD 5-pip SL $5 risk must be 0.10 lots');

  // USDJPY: dynamic USD-base conversion at 155.00 (10 pips = 0.10, factor = 100000/155 = 645.16)
  // $10 / (0.10 * 645.16) = 0.155 -> 0.15 lots
  const jpyLots = calculateLots('USDJPY', 155.0, 154.9, 10);
  assert(jpyLots >= 0.15 && jpyLots <= 0.16, `USDJPY dynamic lots expected ~0.15-0.16, got ${jpyLots}`);

  // Cent account (USC): 1.00 cent-lot = 0.01 standard lot -> 100x standard lots
  const centEurLots = calculateLots('EURUSD', 1.1000, 1.0995, 5, { isCentAccount: true });
  assertEqual(centEurLots, 10, 'Cent account EURUSD 5-pip SL $5 risk must be 10.00 cent-lots');

  // Account tier resolution for Cent vs Micro
  const centTier = resolveAccountTierProfile('cent', 100);
  assertEqual(centTier.tier, 'cent', 'Explicit cent tier must resolve to cent');
  const microTier = resolveAccountTierProfile('auto', 100);
  assertEqual(microTier.tier, 'micro', '$100 normalized USD balance must resolve to micro, not prop_funded');
}

// ---------------------------------------------------------------------------
// 2. Guardrails: C.9 Spread Cap, D.1 Daily Loss Cap, D.3 News Fail-Closed
// ---------------------------------------------------------------------------
{
  const baseSignal = {
    id: 'sig_test_1',
    symbol: 'EURUSD',
    direction: 'BUY' as const,
    strategyId: 'traxo_macro_vector',
    timeframe: '1H',
    entry: 1.1000,
    sl: 1.0980,
    tp: 1.1040,
    rr: 2.0,
    confidence: 80,
  };

  // D.3 News service unavailable must FAIL CLOSED when newsFilterEnabled = true
  const newsDownRes = evaluatePreTradeGuardrails({
    signal: baseSignal,
    config: {
      guardrailsEnabled: true,
      newsFilterEnabled: true,
      sessionFilter: 'all',
      minConfidence: 50,
      minRR: 1.2,
    },
    openPositions: [],
    quote: { bid: 1.09995, ask: 1.10005 },
    accountBalance: 1000,
    dailyLossUsd: 0,
    newsMinutesAway: null,
    newsServiceUnavailable: true,
    now: new Date('2026-11-12T14:00:00Z'), // Thursday NY prime
  });
  assertEqual(newsDownRes.allowed, false, 'D.3 must fail closed when newsServiceUnavailable=true');
  assert(
    newsDownRes.failedChecks.some((c) => c.code === 'D.3'),
    'D.3 must appear in failedChecks when news service is unavailable'
  );

  // C.9 Spread cap must enforce tighter of caller cap (1.5p) and instrument spec cap
  const wideSpreadRes = evaluatePreTradeGuardrails({
    signal: baseSignal,
    config: {
      guardrailsEnabled: true,
      newsFilterEnabled: false,
      sessionFilter: 'all',
      maxSpreadPips: 1.5,
      minConfidence: 50,
      minRR: 1.2,
    },
    openPositions: [],
    quote: { bid: 1.0998, ask: 1.1001 }, // 3.0 pips > 1.5p cap
    accountBalance: 1000,
    dailyLossUsd: 0,
    now: new Date('2026-11-12T14:00:00Z'),
  });
  assertEqual(wideSpreadRes.allowed, false, 'C.9 must block when live spread exceeds caller cap');
  assert(
    wideSpreadRes.failedChecks.some((c) => c.code === 'C.9'),
    'C.9 must appear in failedChecks on wide spread'
  );

  // D.1 Daily Loss Cap must block at >= 10% on $100 micro account
  const dailyLossRes = evaluatePreTradeGuardrails({
    signal: baseSignal,
    config: {
      guardrailsEnabled: true,
      newsFilterEnabled: false,
      sessionFilter: 'all',
      maxDailyLossPct: 10,
      minConfidence: 50,
      minRR: 1.2,
    },
    openPositions: [],
    quote: { bid: 1.09995, ask: 1.10005 },
    accountBalance: 100,
    dailyLossUsd: 12, // 12% > 10%
    now: new Date('2026-11-12T14:00:00Z'),
  });
  assertEqual(dailyLossRes.allowed, false, 'D.1 must block when daily loss exceeds cap');
  assert(
    dailyLossRes.failedChecks.some((c) => c.code === 'D.1'),
    'D.1 must appear in failedChecks on daily loss breach'
  );
}

// ---------------------------------------------------------------------------
// 3. Closed-Bar Evaluation (No Live Repainting)
// ---------------------------------------------------------------------------
{
  const baseSec = 1_760_000_000;
  const bars = [
    { time: baseSec - 1800, open: 1.1, high: 1.101, low: 1.099, close: 1.1005 },
    { time: baseSec - 900, open: 1.1005, high: 1.102, low: 1.1, close: 1.1015 },
    { time: baseSec, open: 1.1015, high: 1.103, low: 1.101, close: 1.1025 },
  ];

  // At baseSec + 300 (5 mins into a 15m bar), last bar is still forming -> must be stripped
  const stripped = stripIncompleteFormingCandle(bars, '15m', baseSec + 300);
  assertEqual(stripped.length, 2, 'Forming 15m candle must be stripped before strategy evaluation');
  assertEqual(stripped[stripped.length - 1].time, baseSec - 900, 'Last closed bar must be preserved');

  // At baseSec + 900 (bar has closed), all 3 bars must be retained
  const kept = stripIncompleteFormingCandle(bars, '15m', baseSec + 900);
  assertEqual(kept.length, 3, 'Fully closed 15m candle must be retained');
}

// ---------------------------------------------------------------------------
// 4. Backtest Smoke Check (Causal Walk-Forward + Execution Friction)
// ---------------------------------------------------------------------------
{
  const candles = Array.from({ length: 60 }, (_, i) => {
    const p = 1.09 + Math.sin(i / 5) * 0.002;
    return {
      time: 1_760_000_000 + i * 3600,
      open: p,
      high: p + 0.0008,
      low: p - 0.0008,
      close: p + 0.0002,
      volume: 1000,
    };
  });
  const summary = runBacktest(candles, {
    symbol: 'EURUSD',
    timeframe: '1H',
    assetType: 'FOREX',
  });
  assertEqual(summary.symbol, 'EURUSD', 'Backtest summary returns symbol');
  assertEqual(summary.totalCandles, 60, 'Backtest evaluates all 60 candles cleanly');
}

console.log('All Tier 1 & Tier 2 offline regression tests passed cleanly!');
process.exit(0);
