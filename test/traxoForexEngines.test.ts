import {
  TRAXO_FOREX_STRATEGIES,
  traxoLondonApex,
  traxoTokyoYield,
  traxoSovereignFix,
  traxoBarrierGrid,
  traxoMacroVector,
  isTokyoGotobiDate,
  isMonthEndFixWindow,
  findNearestBarrierLevel,
} from '../server/algorithms/traxo/forex';
import type { ITraxoStrategy, TraxoCandle } from '../server/algorithms/traxo/types';

function assert(cond: unknown, msg: string) {
  if (!cond) throw new Error(`Assertion failed: ${msg}`);
}

function assertEqual<T>(actual: T, expected: T, msg: string) {
  if (actual !== expected) {
    throw new Error(`Assertion failed (${msg}): expected ${String(expected)}, got ${String(actual)}`);
  }
}

// ---------------------------------------------------------------------------
// 0. Contract & Registry Compliance
// ---------------------------------------------------------------------------
assertEqual(TRAXO_FOREX_STRATEGIES.length, 5, 'Should export 5 forex strategies');
for (const strat of TRAXO_FOREX_STRATEGIES as ITraxoStrategy[]) {
  assert(typeof strat.id === 'string' && strat.id.length > 0, 'Strategy id present');
  assert(typeof strat.name === 'string' && strat.name.length > 0, 'Strategy name present');
  assertEqual(strat.market, 'FOREX', `${strat.id} market must be FOREX`);
  assert(Array.isArray(strat.supportedSymbols) && strat.supportedSymbols.length > 0, `${strat.id} supportedSymbols`);
  assert(Array.isArray(strat.optimalTimeframes) && strat.optimalTimeframes.length > 0, `${strat.id} optimalTimeframes`);
  assert(typeof strat.evaluate === 'function', `${strat.id} evaluate method`);
}

// ---------------------------------------------------------------------------
// 1. traxoLondonApex — London Judas Swing
// ---------------------------------------------------------------------------
{
  const day = '2026-05-12'; // Tuesday
  const candles: TraxoCandle[] = [];

  // Asian Range (00:00 - 05:30 UTC) on 15m: tight box 1.0840 - 1.0860
  for (let i = 0; i < 12; i++) {
    const hour = Math.floor((i * 30) / 60);
    const min = (i * 30) % 60;
    const ts = `${day}T${String(hour).padStart(2, '0')}:${String(min).padStart(2, '0')}:00Z`;
    const isHighBar = i % 2 === 0;
    candles.push({
      open: isHighBar ? 1.0846 : 1.0854,
      high: isHighBar ? 1.0860 : 1.0857,
      low: isHighBar ? 1.0843 : 1.0840,
      close: isHighBar ? 1.0854 : 1.0846,
      volume: 1000,
      timestamp: ts,
    });
  }

  // Pre-London 06:15, 06:30 UTC inside range
  candles.push({
    open: 1.0850,
    high: 1.0855,
    low: 1.0845,
    close: 1.0852,
    volume: 1050,
    timestamp: `${day}T06:15:00Z`,
  });

  // London Open 07:15-08:00 UTC: Two-Stage Bearish Judas Reversal
  // Bar 1 (07:15): Sweep above Asian High (1.0860) to 1.0872, closes back inside
  // Bar 2 (07:30): Market Structure Shift (MSS) breaking below micro-swing low
  // Bar 3 (07:45): Retest + bearish rejection confirmation
  const bearishSweepCandles: TraxoCandle[] = [
    ...candles,
    {
      open: 1.0853,
      high: 1.0872,
      low: 1.0850,
      close: 1.0854,
      volume: 1850,
      timestamp: `${day}T07:15:00Z`,
    },
    {
      open: 1.0854,
      high: 1.0856,
      low: 1.0836,
      close: 1.0838,
      volume: 1950,
      timestamp: `${day}T07:30:00Z`,
    },
    {
      open: 1.0844,
      high: 1.0858,
      low: 1.0839,
      close: 1.0840,
      volume: 1750,
      timestamp: `${day}T07:45:00Z`,
    },
  ];

  // USDCAD must be excluded
  assertEqual(
    traxoLondonApex.evaluate({ symbol: 'USDCAD', timeframe: '15m', candles: bearishSweepCandles }),
    null,
    'LondonApex must exclude USDCAD'
  );

  // Outside London Open window (11:00 UTC) must return null
  const outOfWindowCandles: TraxoCandle[] = [
    ...candles,
    {
      open: 1.0847,
      high: 1.0855,
      low: 1.0828,
      close: 1.0853,
      volume: 1900,
      timestamp: `${day}T11:00:00Z`,
    },
  ];
  assertEqual(
    traxoLondonApex.evaluate({ symbol: 'EURUSD', timeframe: '15m', candles: outOfWindowCandles }),
    null,
    'LondonApex must return null outside 07:00-10:30 UTC'
  );
}

// ---------------------------------------------------------------------------
// 2. traxoTokyoYield — Tokyo Gotobi Fix Anomaly (USDJPY)
// ---------------------------------------------------------------------------
{
  // Direct Gotobi weekday: 2026-05-15 (Friday, 15th)
  const gotobiDirect = isTokyoGotobiDate(new Date('2026-05-15T00:30:00Z'));
  assertEqual(gotobiDirect.isGotobi, true, '15th weekday is Gotobi');
  assertEqual(gotobiDirect.isWeekendRoll, false, '15th weekday is not weekend roll');
  assertEqual(gotobiDirect.effectiveGotobiDay, 15, 'Effective Gotobi day is 15');

  // Weekend Gotobi roll to preceding Friday:
  // 2026-05-10 is Sunday -> preceding Friday is 2026-05-08
  const gotobiFriRoll = isTokyoGotobiDate(new Date('2026-05-08T00:30:00Z'));
  assertEqual(gotobiFriRoll.isGotobi, true, 'Friday May 8 rolls Sunday May 10 Gotobi');
  assertEqual(gotobiFriRoll.isWeekendRoll, true, 'Weekend roll flag true');
  assertEqual(gotobiFriRoll.effectiveGotobiDay, 10, 'Effective Gotobi day is 10');

  // 2026-04-25 is Saturday -> preceding Friday is 2026-04-24
  const gotobiSatRoll = isTokyoGotobiDate(new Date('2026-04-24T00:25:00Z'));
  assertEqual(gotobiSatRoll.isGotobi, true, 'Friday Apr 24 rolls Saturday Apr 25 Gotobi');
  assertEqual(gotobiSatRoll.isWeekendRoll, true, 'Saturday roll flag true');
  assertEqual(gotobiSatRoll.effectiveGotobiDay, 25, 'Effective Gotobi day is 25');

  // Actual Sunday May 10 has no Tokyo fix -> false
  const sundayCheck = isTokyoGotobiDate(new Date('2026-05-10T00:30:00Z'));
  assertEqual(sundayCheck.isGotobi, false, 'Sunday itself has no Tokyo Fix');

  // Non-Gotobi weekday: 2026-05-12 (Tuesday, 12th)
  const nonGotobi = isTokyoGotobiDate(new Date('2026-05-12T00:30:00Z'));
  assertEqual(nonGotobi.isGotobi, false, '12th Tuesday is not Gotobi');

  // Build USDJPY morning accumulation candles ending at 2026-05-15T00:40:00Z (09:40 JST)
  const jpyCandles: TraxoCandle[] = [];
  for (let i = 0; i < 16; i++) {
    const baseTime = Date.parse('2026-05-14T21:00:00Z') + i * 15 * 60_000;
    const basePrice = 154.2 + i * 0.01;
    jpyCandles.push({
      open: basePrice,
      high: basePrice + 0.07,
      low: basePrice - 0.05,
      close: basePrice + 0.03,
      volume: 1100,
      timestamp: new Date(baseTime).toISOString(),
    });
  }
  // 00:00, 00:15, 00:30, 00:40 UTC on 2026-05-15
  jpyCandles.push(
    { open: 154.36, high: 154.42, low: 154.34, close: 154.39, volume: 1200, timestamp: '2026-05-15T00:00:00Z' },
    { open: 154.39, high: 154.45, low: 154.37, close: 154.43, volume: 1250, timestamp: '2026-05-15T00:15:00Z' },
    { open: 154.43, high: 154.50, low: 154.41, close: 154.48, volume: 1450, timestamp: '2026-05-15T00:40:00Z' }
  );

  const tokyoSig = traxoTokyoYield.evaluate({
    symbol: 'USDJPY',
    timeframe: '15m',
    candles: jpyCandles,
  });
  assert(tokyoSig !== null, 'TokyoYield should trigger on USDJPY Gotobi morning accumulation');
  assertEqual(tokyoSig!.direction, 'BUY', 'TokyoYield direction BUY');
  assertEqual(tokyoSig!.symbol, 'USDJPY', 'TokyoYield symbol USDJPY');

  // Non-USDJPY pair must return null
  assertEqual(
    traxoTokyoYield.evaluate({ symbol: 'EURUSD', timeframe: '15m', candles: jpyCandles }),
    null,
    'TokyoYield only supports USDJPY'
  );

  // Outside 00:00-00:55 UTC (e.g. 01:15 UTC) must return null
  const lateCandles = [
    ...jpyCandles,
    { open: 154.48, high: 154.55, low: 154.45, close: 154.52, volume: 1400, timestamp: '2026-05-15T01:15:00Z' },
  ];
  assertEqual(
    traxoTokyoYield.evaluate({ symbol: 'USDJPY', timeframe: '15m', candles: lateCandles }),
    null,
    'TokyoYield must return null after 00:55 UTC'
  );
}

// ---------------------------------------------------------------------------
// 3. traxoBarrierGrid — Institutional Round Numbers (00, 50)
// ---------------------------------------------------------------------------
{
  const b00 = findNearestBarrierLevel(1.0902, 0.0001, 'EURUSD');
  assertEqual(b00.level, 1.09, 'Nearest barrier to 1.0902 is 1.0900');
  assertEqual(b00.figureType, '00', '1.0900 is 00 figure');

  const b50 = findNearestBarrierLevel(150.48, 0.01, 'USDJPY');
  assertEqual(b50.level, 150.5, 'Nearest barrier to 150.48 is 150.50');
  assertEqual(b50.figureType, '50', '150.50 is 50 figure');

  // Strong trending regime (ADX >= 20) MUST be blocked by hard ADX < 20 lock
  const trendingCandles: TraxoCandle[] = [];
  for (let i = 0; i < 45; i++) {
    const p = 1.0800 + i * 0.0012;
    trendingCandles.push({
      open: p - 0.0002,
      high: p + 0.0005,
      low: p - 0.0003,
      close: p,
      volume: 1200,
      timestamp: new Date(Date.parse('2026-05-12T00:00:00Z') + i * 15 * 60_000).toISOString(),
    });
  }
  assertEqual(
    traxoBarrierGrid.evaluate({ symbol: 'EURUSD', timeframe: '15m', candles: trendingCandles }),
    null,
    'BarrierGrid must return null in trending regime (ADX >= 20)'
  );
  assertEqual(
    traxoBarrierGrid.evaluate({ symbol: 'USDCAD', timeframe: '15m', candles: trendingCandles }),
    null,
    'BarrierGrid must exclude USDCAD'
  );
}

// ---------------------------------------------------------------------------
// 4. traxoMacroVector — Pure 1H / 4H Institutional Impulse Pullback Engine
// ---------------------------------------------------------------------------
{
  const h1Bull: TraxoCandle[] = [];
  for (let i = 0; i < 60; i++) {
    const p = 1.0800 + i * 0.0003;
    h1Bull.push({
      open: p - 0.0002,
      high: p + 0.0004,
      low: p - 0.0003,
      close: p,
      volume: 1500,
      timestamp: new Date(Date.parse('2026-05-01T00:00:00Z') + i * 3600_000).toISOString(),
    });
  }
  // Strong institutional bullish impulse (>= 1.5x ATR) followed by 50% pullback and resumption
  h1Bull.push(
    { open: 1.0980, high: 1.1024, low: 1.0978, close: 1.1022, volume: 3200, timestamp: '2026-05-03T12:00:00Z' },
    { open: 1.1022, high: 1.1023, low: 1.0998, close: 1.1000, volume: 1400, timestamp: '2026-05-03T13:00:00Z' },
    { open: 1.1000, high: 1.1016, low: 1.0997, close: 1.1014, volume: 2400, timestamp: '2026-05-03T14:00:00Z' }
  );

  // Lower timeframe (15m) MUST be rejected by hard 1H/4H lock
  assertEqual(
    traxoMacroVector.evaluate({ symbol: 'EURUSD', timeframe: '15m', candles: h1Bull }),
    null,
    'MacroVector must reject 15m (hard 1H/4H lock)'
  );

  // USDCAD MUST be excluded
  assertEqual(
    traxoMacroVector.evaluate({ symbol: 'USDCAD', timeframe: '1H', candles: h1Bull }),
    null,
    'MacroVector must exclude USDCAD'
  );

  // News blackout must suppress signal
  assertEqual(
    traxoMacroVector.evaluate({
      symbol: 'EURUSD',
      timeframe: '1H',
      candles: h1Bull,
      newsBlackout: true,
    }),
    null,
    'newsBlackout must suppress MacroVector signal'
  );
}

// ---------------------------------------------------------------------------
// 5. traxoSovereignFix — London 16:00 UTC WM/Reuters Fix Snapback
// ---------------------------------------------------------------------------
{
  // Month-end business day checks (May 2026: May 31 Sun, May 30 Sat -> last 2 bdays are May 28 & May 29)
  assertEqual(isMonthEndFixWindow(new Date('2026-05-29T16:00:00Z')), true, 'May 29 2026 is final business day');
  assertEqual(isMonthEndFixWindow(new Date('2026-05-28T16:00:00Z')), true, 'May 28 2026 is 2nd-to-last business day');
  assertEqual(isMonthEndFixWindow(new Date('2026-05-12T16:00:00Z')), false, 'May 12 is mid-month');

  function makeSovereignSeries(datePrefix: string, direction: 'BUY' | 'SELL'): TraxoCandle[] {
    const list: TraxoCandle[] = [];
    // 18 warmup bars from 10:30 to 14:45 UTC (range ~12 pips -> ATR ~0.0012)
    const start = Date.parse(`${datePrefix}T10:30:00Z`);
    for (let i = 0; i < 18; i++) {
      list.push({
        open: 1.0900,
        high: 1.0906,
        low: 1.0894,
        close: 1.0900,
        volume: 1000,
        timestamp: new Date(start + i * 15 * 60_000).toISOString(),
      });
    }
    if (direction === 'SELL') {
      // Pre-fix 15:00-15:45 UTC surges upward >= 0.75 * ATR above equilibrium
      list.push(
        { open: 1.0900, high: 1.0905, low: 1.0898, close: 1.0903, volume: 1100, timestamp: `${datePrefix}T15:00:00Z` },
        { open: 1.0903, high: 1.0910, low: 1.0902, close: 1.0909, volume: 1200, timestamp: `${datePrefix}T15:15:00Z` },
        { open: 1.0909, high: 1.0922, low: 1.0908, close: 1.0920, volume: 1400, timestamp: `${datePrefix}T15:30:00Z` },
        { open: 1.0920, high: 1.0938, low: 1.0918, close: 1.0934, volume: 1650, timestamp: `${datePrefix}T15:45:00Z` },
        // 16:00 UTC Fix lock snapback reversal
        { open: 1.0934, high: 1.0942, low: 1.0924, close: 1.0926, volume: 2100, timestamp: `${datePrefix}T16:00:00Z` }
      );
    } else {
      // Pre-fix 15:00-15:45 UTC flushes downward >= 0.75 * ATR below equilibrium
      list.push(
        { open: 1.0900, high: 1.0902, low: 1.0895, close: 1.0897, volume: 1100, timestamp: `${datePrefix}T15:00:00Z` },
        { open: 1.0897, high: 1.0898, low: 1.0889, close: 1.0891, volume: 1200, timestamp: `${datePrefix}T15:15:00Z` },
        { open: 1.0891, high: 1.0892, low: 1.0878, close: 1.0880, volume: 1400, timestamp: `${datePrefix}T15:30:00Z` },
        { open: 1.0880, high: 1.0882, low: 1.0862, close: 1.0866, volume: 1650, timestamp: `${datePrefix}T15:45:00Z` },
        // 16:00 UTC Fix lock snapback reversal
        { open: 1.0866, high: 1.0876, low: 1.0858, close: 1.0874, volume: 2100, timestamp: `${datePrefix}T16:00:00Z` }
      );
    }
    return list;
  }

  // Use winter GMT dates (Nov 2026) where 16:00 Europe/London === 16:00 UTC
  // (Nov 2026: Nov 30 Mon is final bday, Nov 27 Fri is 2nd-to-last bday; Nov 12 Thu is mid-month)
  const midMonthSell = traxoSovereignFix.evaluate({
    symbol: 'EURUSD',
    timeframe: '15m',
    candles: makeSovereignSeries('2026-11-12', 'SELL'),
  });
  assert(midMonthSell !== null, 'SovereignFix should trigger SELL snapback after pre-fix upward stretch');
  assertEqual(midMonthSell!.direction, 'SELL', 'SovereignFix direction SELL');
  assertEqual(midMonthSell!.metrics?.monthEndWindow, false, 'Mid-month window false');

  const monthEndBuy = traxoSovereignFix.evaluate({
    symbol: 'GBPUSD',
    timeframe: '15m',
    candles: makeSovereignSeries('2026-11-30', 'BUY'),
  });
  assert(monthEndBuy !== null, 'SovereignFix should trigger BUY snapback on month-end fix');
  assertEqual(monthEndBuy!.direction, 'BUY', 'SovereignFix direction BUY');
  assertEqual(monthEndBuy!.metrics?.monthEndWindow, true, 'Month-end window true');

  const midMonthBuy = traxoSovereignFix.evaluate({
    symbol: 'GBPUSD',
    timeframe: '15m',
    candles: makeSovereignSeries('2026-11-12', 'BUY'),
  });
  assert(midMonthBuy !== null, 'Mid-month BUY setup valid for boost comparison');
  assert(
    monthEndBuy!.confidencePct > midMonthBuy!.confidencePct,
    `Month-end fix (${monthEndBuy!.confidencePct}%) must have higher confidence than mid-month (${midMonthBuy!.confidencePct}%)`
  );

  // Outside fix window (e.g. 14:00 UTC in Nov) must return null
  const outWindow = makeSovereignSeries('2026-11-12', 'BUY').slice(0, 14);
  assertEqual(
    traxoSovereignFix.evaluate({ symbol: 'EURUSD', timeframe: '15m', candles: outWindow }),
    null,
    'SovereignFix must return null outside 16:00-16:30 Europe/London window'
  );
}

console.log('All TRAXO Forex Proprietary Engine tests passed cleanly!');
