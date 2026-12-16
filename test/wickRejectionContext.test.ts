/* eslint-disable @typescript-eslint/no-explicit-any */
import { getWickRejectionAnchorTimeframe, resolveWickRejectionSession } from '../server/algorithms/wickRejectionContext'
import { analyzeWickRejection } from '../server/algorithms/wickRejection'

function assertEqual(a: any, b: any, msg = '') {
  if (a !== b) throw new Error(`Assertion failed: ${a} !== ${b} ${msg}`)
}

// Anchor timeframe tests
assertEqual(getWickRejectionAnchorTimeframe('1m'), '1H')
assertEqual(getWickRejectionAnchorTimeframe('3m'), '1H')
assertEqual(getWickRejectionAnchorTimeframe('5m'), '1H')
assertEqual(getWickRejectionAnchorTimeframe('15m'), '4H')
assertEqual(getWickRejectionAnchorTimeframe('30m'), '4H')
assertEqual(getWickRejectionAnchorTimeframe('1H'), '4H')
assertEqual(getWickRejectionAnchorTimeframe('4H'), '1D')

// Session resolver tests
const nyOpening = new Date('2026-05-30T13:30:00Z').toISOString() // 09:30 EDT
assertEqual(resolveWickRejectionSession('STOCKS', nyOpening), 'opening_bell')

const oneMinuteAfterOpening = new Date('2026-05-30T13:31:00Z').toISOString()
assertEqual(resolveWickRejectionSession('STOCKS', oneMinuteAfterOpening), 'opening_bell')

const exactTenAm = new Date('2026-05-30T14:00:00Z').toISOString()
assertEqual(resolveWickRejectionSession('STOCKS', exactTenAm), 'normal')

// Forex overlap: 14:00 UTC -> within 13:00-16:00 overlap
const forexOverlap = new Date('2026-05-30T14:00:00Z').toISOString()
assertEqual(resolveWickRejectionSession('FOREX', forexOverlap), 'london_ny_overlap')

const exactOverlapStart = new Date('2026-05-30T13:00:00Z').toISOString()
assertEqual(resolveWickRejectionSession('FOREX', exactOverlapStart), 'london_ny_overlap')

const exactOverlapEnd = new Date('2026-05-30T16:00:00Z').toISOString()
assertEqual(resolveWickRejectionSession('FOREX', exactOverlapEnd), 'off_hours')

// Forex off hours: 06:00 UTC
const forexOff = new Date('2026-05-30T06:00:00Z').toISOString()
assertEqual(resolveWickRejectionSession('FOREX', forexOff), 'off_hours')

assertEqual(resolveWickRejectionSession('CRYPTO', forexOverlap), 'normal')
assertEqual(resolveWickRejectionSession('STOCKS', 'invalid'), 'normal')

// Strategy Execution Tests
const testCandle = {
  open: 1.0846,
  high: 1.0856,
  low: 1.0800,  // long lower wick: 46 pips, body: 8 pips (wick > 2.5x body), close in top 30%
  close: 1.0854,
  volume: 1500,
  timestamp: forexOverlap,
}

// 15m must be rejected by the 1H/4H hard timeframe lock
const blocked15m = analyzeWickRejection({
  symbol: 'EURUSD',
  assetType: 'FOREX',
  timeframe: '15m',
  candle: testCandle,
  atr14: 0.0020,
  volumeMa20: 1000,
  nearestZone: 1.0815,
  htfBias: 'bullish',
  swingLows: [1.0815],
  swingHighs: [1.0940],
})
assertEqual(blocked15m.signal, 'NO_TRADE', '15m must be rejected by 1H/4H lock')

// 1H liquidity sweep + HTF bullish alignment should emit BUY with >= 1.5R
const signal = analyzeWickRejection({
  symbol: 'EURUSD',
  assetType: 'FOREX',
  timeframe: '1H',
  candle: testCandle,
  atr14: 0.0020,
  volumeMa20: 1000,
  nearestZone: 1.0815,
  htfBias: 'bullish',
  swingLows: [1.0815],
  swingHighs: [1.0950],
})

assertEqual(signal.signal, 'BUY', '1H wick rejection sweep should generate BUY signal')
if (signal.confidence_pct < 60) {
  throw new Error(`Expected strong confidence signal (>=60%), got ${signal.confidence_pct}%`)
}

console.log('All wickRejectionContext and strategy tests passed cleanly!')
