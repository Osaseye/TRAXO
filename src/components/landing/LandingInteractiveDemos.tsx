import { useEffect, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  PiPlayFill,
  PiPauseFill,
  PiSkipForwardFill,
  PiCalendarBlank,
  PiCheckCircle,
  PiProhibit,
} from 'react-icons/pi'
import {
  CTraderLogo,
  CTRADER_SUPPORTED_BROKERS,
} from '@/components/brand/BrokerAndMarketIcons'

/* -------------------------------------------------------------------------- */
/* 0. MARKET LOGOS & INFINITE MARQUEE (Real Emblem Badges, Clean Sans Font)   */
/* -------------------------------------------------------------------------- */

function MarketBadgeIcon({ symbol }: { symbol: string }) {
  if (symbol === 'XAUUSD') {
    return (
      <img
        src="/markets/gold.svg"
        alt="Gold XAUUSD"
        className="w-6 h-6 rounded-full object-cover shrink-0"
      />
    )
  }
  if (symbol === 'MNQ') {
    return (
      <img
        src="/markets/nasdaq.svg"
        alt="Nasdaq-100 MNQ"
        className="w-6 h-6 rounded-full object-cover shrink-0"
      />
    )
  }

  const pairFlags: Record<string, [string, string]> = {
    EURUSD: ['/markets/eu.svg', '/markets/us.svg'],
    GBPUSD: ['/markets/gb.svg', '/markets/us.svg'],
    USDJPY: ['/markets/us.svg', '/markets/jp.svg'],
    AUDUSD: ['/markets/au.svg', '/markets/us.svg'],
    USDCAD: ['/markets/us.svg', '/markets/ca.svg'],
  }
  const [baseFlag, quoteFlag] = pairFlags[symbol] || ['/markets/eu.svg', '/markets/us.svg']

  return (
    <div className="relative w-8 h-6 shrink-0 flex items-center" aria-label={symbol}>
      <img
        src={baseFlag}
        alt=""
        className="w-5 h-5 rounded-full object-cover ring-1 ring-[#09090B] z-10"
      />
      <img
        src={quoteFlag}
        alt=""
        className="w-5 h-5 rounded-full object-cover ring-1 ring-[#09090B] -ml-2"
      />
    </div>
  )
}

const MARKET_ITEMS = [
  { symbol: 'XAUUSD', name: 'Spot Gold' },
  { symbol: 'EURUSD', name: 'Euro / US Dollar' },
  { symbol: 'GBPUSD', name: 'British Pound / USD' },
  { symbol: 'USDJPY', name: 'US Dollar / Japanese Yen' },
  { symbol: 'AUDUSD', name: 'Australian Dollar / USD' },
  { symbol: 'USDCAD', name: 'US Dollar / Canadian Dollar' },
  { symbol: 'MNQ', name: 'Nasdaq-100 Futures' },
]

export function MarketMarquee() {
  const doubled = [...MARKET_ITEMS, ...MARKET_ITEMS]
  return (
    <div className="relative w-full overflow-hidden py-5 border-y border-white/[0.07]">
      <div className="pointer-events-none absolute inset-y-0 left-0 w-24 z-10 bg-gradient-to-r from-[#09090B] to-transparent" />
      <div className="pointer-events-none absolute inset-y-0 right-0 w-24 z-10 bg-gradient-to-l from-[#09090B] to-transparent" />
      <motion.div
        className="flex items-center gap-12 w-max"
        animate={{ x: ['0%', '-50%'] }}
        transition={{ duration: 28, repeat: Infinity, ease: 'linear' }}
      >
        {doubled.map((m, i) => (
          <div key={`${m.symbol}-${i}`} className="flex items-center gap-3 shrink-0 select-none">
            <MarketBadgeIcon symbol={m.symbol} />
            <div className="flex items-baseline gap-2 font-sans">
              <span className="text-sm font-semibold tracking-tight text-[#F4F4F5]">
                {m.symbol}
              </span>
              <span className="text-xs text-[#71717A]">{m.name}</span>
            </div>
          </div>
        ))}
      </motion.div>
    </div>
  )
}

/* -------------------------------------------------------------------------- */
/* Helper: TradingView-Style Colored Candlestick Chart + Shaded SL/TP1/TP2    */
/* -------------------------------------------------------------------------- */

interface SimpleCandle {
  o: number
  h: number
  l: number
  c: number
}

function TradingViewCandleChart({
  candles,
  visibleCount,
  entryY,
  slY,
  tp1Y,
  tp2Y,
  zoneStartX = 72,
}: {
  candles: SimpleCandle[]
  visibleCount?: number
  entryY: number
  slY: number
  tp1Y: number
  tp2Y?: number
  zoneStartX?: number
}) {
  const shown = visibleCount != null ? candles.slice(0, visibleCount) : candles
  const step = 440 / Math.max(candles.length, 1)
  const zoneW = 440 - zoneStartX

  const slTop = Math.min(entryY, slY)
  const slH = Math.max(4, Math.abs(slY - entryY))

  const tp1Top = Math.min(entryY, tp1Y)
  const tp1H = Math.max(4, Math.abs(tp1Y - entryY))

  const hasTp2 = tp2Y != null
  const tp2Top = hasTp2 ? Math.min(tp1Y, tp2Y!) : 0
  const tp2H = hasTp2 ? Math.max(4, Math.abs(tp2Y! - tp1Y)) : 0

  return (
    <svg viewBox="0 0 440 210" className="w-full h-[210px] sm:h-[230px] overflow-visible select-none">
      {/* Subtle horizontal grid */}
      {[42, 84, 126, 168].map((y) => (
        <line key={y} x1="0" y1={y} x2="440" y2={y} stroke="rgba(255,255,255,0.045)" />
      ))}

      {/* TradingView Shaded Risk/Reward Position Rectangles */}
      {/* Stop Loss Red Box */}
      <rect
        x={zoneStartX}
        y={slTop}
        width={zoneW}
        height={slH}
        fill="rgba(239, 83, 80, 0.16)"
        stroke="rgba(239, 83, 80, 0.45)"
        strokeWidth="1"
      />
      <text x="434" y={slY - 4} textAnchor="end" fill="#F87171" fontSize="9.5" fontWeight="600" fontFamily="monospace">
        SL
      </text>

      {/* TP1 Green Box */}
      <rect
        x={zoneStartX}
        y={tp1Top}
        width={zoneW}
        height={tp1H}
        fill="rgba(38, 166, 154, 0.18)"
        stroke="rgba(52, 211, 153, 0.48)"
        strokeWidth="1"
      />
      <text x="434" y={tp1Y - 4} textAnchor="end" fill="#34D399" fontSize="9.5" fontWeight="600" fontFamily="monospace">
        TP1
      </text>

      {/* TP2 Blue Runner Box */}
      {hasTp2 && (
        <>
          <rect
            x={zoneStartX}
            y={tp2Top}
            width={zoneW}
            height={tp2H}
            fill="rgba(56, 189, 248, 0.14)"
            stroke="rgba(56, 189, 248, 0.45)"
            strokeWidth="1"
            strokeDasharray="3 3"
          />
          <text x="434" y={tp2Y! - 4} textAnchor="end" fill="#38BDF8" fontSize="9.5" fontWeight="600" fontFamily="monospace">
            TP2
          </text>
        </>
      )}

      {/* Entry Sky-Blue Baseline */}
      <line x1={zoneStartX} y1={entryY} x2="440" y2={entryY} stroke="#38BDF8" strokeWidth="1.4" />
      <text x={zoneStartX + 4} y={entryY - 5} fill="#38BDF8" fontSize="9.5" fontWeight="600" fontFamily="monospace">
        ENTRY
      </text>

      {/* Real TradingView Colored OHLC Candlesticks (Green Bull / Red Bear) */}
      {shown.map((c, i) => {
        const x = i * step + step * 0.5
        const bull = c.c <= c.o
        const bodyTop = Math.min(c.o, c.c)
        const bodyH = Math.max(3, Math.abs(c.c - c.o))
        const bodyW = Math.max(5, step * 0.54)
        const color = bull ? '#26A69A' : '#EF5350'
        return (
          <g key={i}>
            <line x1={x} y1={c.h} x2={x} y2={c.l} stroke={color} strokeWidth="1.4" />
            <rect
              x={x - bodyW / 2}
              y={bodyTop}
              width={bodyW}
              height={bodyH}
              rx="1"
              fill={color}
            />
          </g>
        )
      })}
    </svg>
  )
}

/* -------------------------------------------------------------------------- */
/* 1. SIGNAL GENERATION ENGINE (Zero Cards, TradingView Colored Zones)        */
/* -------------------------------------------------------------------------- */

const LIVE_SETUPS = [
  {
    id: 'xau',
    symbol: 'XAUUSD',
    tf: '5m',
    direction: 'BUY',
    confidence: 86,
    entry: '2,654.40',
    sl: '2,649.10',
    tp1: '2,665.00',
    tp2: '2,674.80',
    rr: '2.0R',
    session: 'London Open',
    candles: [
      { o: 162, h: 152, l: 170, c: 156 },
      { o: 156, h: 148, l: 164, c: 160 },
      { o: 160, h: 152, l: 174, c: 168 },
      { o: 168, h: 146, l: 172, c: 148 },
      { o: 148, h: 132, l: 152, c: 136 },
      { o: 136, h: 126, l: 144, c: 140 },
      { o: 140, h: 118, l: 144, c: 122 },
      { o: 122, h: 104, l: 126, c: 108 },
      { o: 108, h: 90, l: 112, c: 94 },
      { o: 94, h: 76, l: 98, c: 82 },
      { o: 82, h: 60, l: 86, c: 64 },
      { o: 64, h: 42, l: 68, c: 48 },
    ],
  },
  {
    id: 'jpy',
    symbol: 'USDJPY',
    tf: '15m',
    direction: 'BUY',
    confidence: 82,
    entry: '152.480',
    sl: '152.190',
    tp1: '153.060',
    tp2: '153.450',
    rr: '2.0R',
    session: 'NY Overlap',
    candles: [
      { o: 166, h: 156, l: 174, c: 160 },
      { o: 160, h: 148, l: 164, c: 152 },
      { o: 152, h: 144, l: 158, c: 156 },
      { o: 156, h: 138, l: 160, c: 140 },
      { o: 140, h: 124, l: 144, c: 128 },
      { o: 128, h: 120, l: 134, c: 132 },
      { o: 132, h: 114, l: 136, c: 118 },
      { o: 118, h: 100, l: 122, c: 104 },
      { o: 104, h: 86, l: 108, c: 90 },
      { o: 90, h: 72, l: 94, c: 76 },
      { o: 76, h: 58, l: 80, c: 62 },
      { o: 62, h: 44, l: 66, c: 48 },
    ],
  },
  {
    id: 'gbp',
    symbol: 'GBPUSD',
    tf: '15m',
    direction: 'SELL',
    confidence: 79,
    entry: '1.27420',
    sl: '1.27640',
    tp1: '1.26980',
    tp2: '1.26650',
    rr: '2.0R',
    session: 'London Impulse',
    candles: [
      { o: 58, h: 46, l: 66, c: 50 },
      { o: 50, h: 42, l: 62, c: 58 },
      { o: 58, h: 52, l: 74, c: 70 },
      { o: 70, h: 64, l: 88, c: 84 },
      { o: 84, h: 76, l: 96, c: 78 },
      { o: 78, h: 72, l: 104, c: 98 },
      { o: 98, h: 92, l: 120, c: 114 },
      { o: 114, h: 108, l: 136, c: 130 },
      { o: 130, h: 124, l: 148, c: 142 },
      { o: 142, h: 136, l: 162, c: 156 },
      { o: 156, h: 148, l: 174, c: 168 },
      { o: 168, h: 160, l: 184, c: 178 },
    ],
  },
]

export function LiveSignalEngineDemo() {
  const [selectedIdx, setSelectedIdx] = useState(0)

  useEffect(() => {
    const t = setInterval(() => setSelectedIdx((p) => (p + 1) % LIVE_SETUPS.length), 4600)
    return () => clearInterval(t)
  }, [])

  const active = LIVE_SETUPS[selectedIdx]

  return (
    <div className="w-full font-sans select-none space-y-6">
      {/* Floating Pair Switcher */}
      <div className="flex items-center justify-between pb-3 border-b border-white/[0.08]">
        <div className="flex items-center gap-6">
          {LIVE_SETUPS.map((s, idx) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setSelectedIdx(idx)}
              className={`flex items-center gap-2 text-sm pb-1 -mb-[13px] border-b-2 transition-colors ${
                idx === selectedIdx
                  ? 'text-[#FAFAFA] font-semibold border-[#E4E4E7]'
                  : 'text-[#71717A] border-transparent hover:text-[#D4D4D8]'
              }`}
            >
              <MarketBadgeIcon symbol={s.symbol} />
              <span>{s.symbol}</span>
              <span className="text-[11px] text-[#71717A]">{s.tf}</span>
            </button>
          ))}
        </div>
        <span className="text-xs text-[#A1A1AA] hidden sm:inline">{active.session}</span>
      </div>

      {/* Floating TradingView-Colored Chart */}
      <TradingViewCandleChart
        candles={active.candles}
        entryY={active.direction === 'BUY' ? 140 : 70}
        slY={active.direction === 'BUY' ? 174 : 42}
        tp1Y={active.direction === 'BUY' ? 92 : 134}
        tp2Y={active.direction === 'BUY' ? 46 : 180}
        zoneStartX={90}
      />

      {/* Floating Price Levels Strip — Zero Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-4 pt-3 border-t border-white/[0.07]">
        <div>
          <div className="text-[11px] text-[#71717A]">Direction</div>
          <div className={`text-sm font-semibold mt-0.5 ${active.direction === 'BUY' ? 'text-[#34D399]' : 'text-[#F87171]'}`}>
            {active.direction} · {active.confidence}%
          </div>
        </div>
        <div>
          <div className="text-[11px] text-[#38BDF8]/80">Entry</div>
          <div className="text-sm font-mono text-[#38BDF8] mt-0.5">{active.entry}</div>
        </div>
        <div>
          <div className="text-[11px] text-[#F87171]/80">Stop Loss</div>
          <div className="text-sm font-mono text-[#F87171] mt-0.5">{active.sl}</div>
        </div>
        <div>
          <div className="text-[11px] text-[#34D399]/80">Target 1</div>
          <div className="text-sm font-mono text-[#34D399] mt-0.5">{active.tp1}</div>
        </div>
        <div>
          <div className="text-[11px] text-[#38BDF8]/80">Target 2 ({active.rr})</div>
          <div className="text-sm font-mono text-[#38BDF8] mt-0.5">{active.tp2}</div>
        </div>
      </div>
    </div>
  )
}

/* -------------------------------------------------------------------------- */
/* 2. AUTONOMOUS AUTO-TRADER (1-Click Arming -> Routes to cTrader / Paper)    */
/* -------------------------------------------------------------------------- */

const AUTO_CANDLES: SimpleCandle[] = [
  { o: 162, h: 154, l: 170, c: 158 },
  { o: 158, h: 150, l: 166, c: 161 },
  { o: 161, h: 146, l: 165, c: 148 },
  { o: 148, h: 134, l: 152, c: 138 },
  { o: 138, h: 124, l: 142, c: 128 },
  { o: 128, h: 112, l: 132, c: 116 },
  { o: 116, h: 100, l: 120, c: 104 },
  { o: 104, h: 86, l: 108, c: 90 },
  { o: 90, h: 72, l: 94, c: 76 },
  { o: 76, h: 56, l: 80, c: 60 },
  { o: 60, h: 42, l: 64, c: 46 },
]

export function AutoTraderTpDemo() {
  const [armed, setArmed] = useState(true)
  const [venue, setVenue] = useState<'ctrader' | 'paper'>('ctrader')

  return (
    <div className="w-full font-sans select-none space-y-6">
      {/* Top 1-Click Auto-Trader Control Bar (Floating, No Card) */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-white/[0.08]">
        <div className="flex items-center gap-3.5">
          <button
            type="button"
            role="switch"
            aria-checked={armed}
            onClick={() => setArmed((v) => !v)}
            className={`relative inline-flex h-7 w-13 items-center rounded-full transition-colors ${
              armed ? 'bg-[#34D399]' : 'bg-white/[0.14]'
            }`}
          >
            <span
              className={`inline-block h-5 w-5 rounded-full bg-[#09090B] transition-transform ${
                armed ? 'translate-x-7' : 'translate-x-1'
              }`}
            />
          </button>
          <div>
            <div className="text-sm font-semibold text-[#F4F4F5]">
              Auto-Trader {armed ? 'Armed' : 'Standby'}
            </div>
            <div className="text-xs text-[#8E8E93]">
              {armed
                ? 'Automatically locking in every valid trade without manual clicks'
                : 'Flip ON to arm autonomous trade execution'}
            </div>
          </div>
        </div>

        {/* Venue Switcher: Real cTrader Logo vs TRAXO Paper Logo */}
        <div className="flex items-center gap-4 text-xs">
          <button
            type="button"
            onClick={() => setVenue('ctrader')}
            className={`flex items-center gap-2 pb-1 border-b-2 transition-colors ${
              venue === 'ctrader'
                ? 'border-[#E4E4E7] text-[#F4F4F5] font-medium'
                : 'border-transparent text-[#71717A] hover:text-[#D4D4D8]'
            }`}
          >
            <CTraderLogo className="w-5 h-5" />
            <span>cTrader Live</span>
          </button>
          <button
            type="button"
            onClick={() => setVenue('paper')}
            className={`flex items-center gap-2 pb-1 border-b-2 transition-colors ${
              venue === 'paper'
                ? 'border-[#E4E4E7] text-[#F4F4F5] font-medium'
                : 'border-transparent text-[#71717A] hover:text-[#D4D4D8]'
            }`}
          >
            <img src="/brand/traxo-mark.png" alt="TRAXO Paper" className="w-5 h-5 object-contain" />
            <span>TRAXO Paper</span>
          </button>
        </div>
      </div>

      {/* TradingView-Colored Chart Showing Locked-In Trade */}
      <TradingViewCandleChart
        candles={AUTO_CANDLES}
        visibleCount={armed ? AUTO_CANDLES.length : 4}
        entryY={144}
        slY={176}
        tp1Y={92}
        tp2Y={44}
        zoneStartX={96}
      />

      {/* Live Execution Strip — Floating, Zero Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-3 border-t border-white/[0.07] text-xs">
        <div>
          <div className="text-[#71717A]">Execution Venue</div>
          <div className="text-[#F4F4F5] font-medium mt-0.5 flex items-center gap-1.5">
            {venue === 'ctrader' ? (
              <>
                <CTraderLogo className="w-4 h-4" /> cTrader Open API
              </>
            ) : (
              <>
                <img src="/brand/traxo-mark.png" alt="TRAXO" className="w-4 h-4 object-contain" /> TRAXO Paper
              </>
            )}
          </div>
        </div>
        <div>
          <div className="text-[#71717A]">Position Sizing</div>
          <div className="text-[#E4E4E7] font-mono mt-0.5">Auto · 0.10 lots ($50 risk)</div>
        </div>
        <div>
          <div className="text-[#71717A]">Order Status</div>
          <div className={`font-mono font-semibold mt-0.5 ${armed ? 'text-[#34D399]' : 'text-[#71717A]'}`}>
            {armed ? 'LOCKED IN · 148ms' : 'PAUSED'}
          </div>
        </div>
        <div>
          <div className="text-[#71717A]">Unrealized P&amp;L</div>
          <div className={`font-mono font-semibold mt-0.5 ${armed ? 'text-[#34D399]' : 'text-[#71717A]'}`}>
            {armed ? '+$142.80' : '$0.00'}
          </div>
        </div>
      </div>
    </div>
  )
}

/* -------------------------------------------------------------------------- */
/* 3. DIRECT BROKER CONNECTIVITY (Zero Cards, Zero Boxes — Pure Floating)     */
/* -------------------------------------------------------------------------- */

export function LiveBrokerSyncDemo() {
  return (
    <div className="w-full font-sans select-none space-y-8">
      <div className="flex items-center justify-between gap-4 pb-5 border-b border-white/[0.08]">
        <div className="flex items-center gap-4">
          <CTraderLogo className="w-10 h-10" />
          <div>
            <div className="text-lg font-semibold text-[#F4F4F5]">cTrader Open API</div>
            <div className="text-xs text-[#8E8E93]">
              Official OAuth 2.0 · Live &amp; Demo Accounts · Zero Passwords Stored
            </div>
          </div>
        </div>
        <div className="text-right font-mono hidden sm:block">
          <div className="text-base font-semibold text-[#F4F4F5]">$10,885.46</div>
          <div className="text-[11px] text-[#71717A]">Synced Live Balance</div>
        </div>
      </div>

      {/* Real Official Broker Marks — Floating Directly on Canvas, Zero Boxes */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-x-8 gap-y-6">
        {CTRADER_SUPPORTED_BROKERS.map((b) => (
          <div key={b.id} className="flex items-center gap-3">
            {b.renderIcon('w-8 h-8')}
            <div className="min-w-0">
              <div className="text-sm font-medium text-[#F4F4F5] truncate">{b.name}</div>
              <div className="text-[11px] text-[#71717A] truncate">{b.tagline}</div>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

/* -------------------------------------------------------------------------- */
/* 4. GUARDED VS RAW VISUAL EXECUTION FILTER PIPELINE (Zero Cards)            */
/* -------------------------------------------------------------------------- */

const SAMPLE_SIGNAL_FLOW = [
  { sym: 'XAUUSD', label: 'London Open Breakout', spread: '1.4p', session: '08:15 UTC', guarded: 'EXECUTED', raw: 'EXECUTED' },
  { sym: 'XAUUSD', label: 'Momentum Burst #2', spread: '1.6p', session: '08:22 UTC', guarded: 'EXECUTED', raw: 'EXECUTED' },
  { sym: 'XAUUSD', label: 'Momentum Burst #3 (Stack)', spread: '1.8p', session: '08:29 UTC', guarded: 'FILTERED (Cap)', raw: 'EXECUTED' },
  { sym: 'USDJPY', label: 'Rollover Spike', spread: '4.9p', session: '22:05 UTC', guarded: 'BLOCKED (Spread)', raw: 'EXECUTED' },
  { sym: 'GBPUSD', label: 'NY Overlap Continuation', spread: '0.9p', session: '14:10 UTC', guarded: 'EXECUTED', raw: 'EXECUTED' },
]

export function ExecutionModeSwitcherDemo() {
  const [mode, setMode] = useState<'guarded' | 'raw'>('guarded')

  return (
    <div className="w-full font-sans select-none space-y-6">
      {/* Clean Underline Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-3 border-b border-white/[0.08]">
        <div className="flex items-center gap-8">
          <button
            type="button"
            onClick={() => setMode('guarded')}
            className={`text-sm pb-1 -mb-[13px] border-b-2 transition-colors ${
              mode === 'guarded'
                ? 'border-[#E4E4E7] text-[#FAFAFA] font-semibold'
                : 'border-transparent text-[#71717A] hover:text-[#D4D4D8]'
            }`}
          >
            Guarded Mode (Protected)
          </button>
          <button
            type="button"
            onClick={() => setMode('raw')}
            className={`text-sm pb-1 -mb-[13px] border-b-2 transition-colors ${
              mode === 'raw'
                ? 'border-[#E4E4E7] text-[#FAFAFA] font-semibold'
                : 'border-transparent text-[#71717A] hover:text-[#D4D4D8]'
            }`}
          >
            RAW Mode (Full Speed)
          </button>
        </div>

        <span className="text-xs text-[#8E8E93]">
          {mode === 'guarded'
            ? 'Protects funded & personal accounts from wide spreads and over-stacking'
            : 'Fires every valid signal immediately on your chosen markets'}
        </span>
      </div>

      {/* Live Visual Signal Filter Decision Table — Zero Cards */}
      <div className="divide-y divide-white/[0.06]">
        {SAMPLE_SIGNAL_FLOW.map((item, idx) => {
          const decision = mode === 'guarded' ? item.guarded : item.raw
          const passed = decision === 'EXECUTED'
          return (
            <div key={idx} className="py-3.5 flex items-center justify-between gap-4 text-xs sm:text-sm">
              <div className="flex items-center gap-3.5 min-w-0">
                <MarketBadgeIcon symbol={item.sym} />
                <div className="min-w-0">
                  <div className="font-medium text-[#F4F4F5] truncate">
                    {item.sym} · {item.label}
                  </div>
                  <div className="text-[11px] text-[#71717A] font-mono">
                    {item.session} · Spread {item.spread}
                  </div>
                </div>
              </div>

              <div
                className={`flex items-center gap-1.5 font-mono text-xs shrink-0 ${
                  passed ? 'text-[#34D399]' : 'text-[#F87171]'
                }`}
              >
                {passed ? <PiCheckCircle className="w-4 h-4" /> : <PiProhibit className="w-4 h-4" />}
                <span>{decision}</span>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

/* -------------------------------------------------------------------------- */
/* 5. AUTOMATED CALENDAR JOURNAL (Zero Cards + Rich Green/Red P&L Colors)     */
/* -------------------------------------------------------------------------- */

const JOURNAL_DAYS: Array<{
  day: number
  label: string
  net: string
  positive: boolean
  tradesCount: number
  trades: Array<{ time: string; sym: string; dir: 'BUY' | 'SELL'; lots: string; exit: string; pnl: string; win: boolean }>
}> = [
  {
    day: 8,
    label: 'Tue, Dec 8',
    net: '-$310.40',
    positive: false,
    tradesCount: 3,
    trades: [
      { time: '04:10 UTC', sym: 'XAUUSD', dir: 'BUY', lots: '0.10', exit: 'SL HIT', pnl: '-$185.00', win: false },
      { time: '09:20 UTC', sym: 'GBPUSD', dir: 'SELL', lots: '0.15', exit: 'SL HIT', pnl: '-$165.40', win: false },
      { time: '14:40 UTC', sym: 'USDJPY', dir: 'BUY', lots: '0.20', exit: 'TP1 HIT', pnl: '+$40.00', win: true },
    ],
  },
  {
    day: 9,
    label: 'Wed, Dec 9',
    net: '+$1,831.96',
    positive: true,
    tradesCount: 4,
    trades: [
      { time: '08:14 UTC', sym: 'XAUUSD', dir: 'BUY', lots: '0.15', exit: 'TP2 HIT', pnl: '+$642.40', win: true },
      { time: '10:32 UTC', sym: 'USDJPY', dir: 'BUY', lots: '0.30', exit: 'TP2 HIT', pnl: '+$488.20', win: true },
      { time: '14:05 UTC', sym: 'GBPUSD', dir: 'SELL', lots: '0.20', exit: 'SL HIT', pnl: '-$140.00', win: false },
      { time: '19:18 UTC', sym: 'XAUUSD', dir: 'BUY', lots: '0.15', exit: 'TP2 HIT', pnl: '+$841.36', win: true },
    ],
  },
  {
    day: 10,
    label: 'Thu, Dec 10',
    net: '+$914.20',
    positive: true,
    tradesCount: 4,
    trades: [
      { time: '07:45 UTC', sym: 'XAUUSD', dir: 'BUY', lots: '0.12', exit: 'TP1 → BE', pnl: '+$312.50', win: true },
      { time: '13:20 UTC', sym: 'AUDUSD', dir: 'BUY', lots: '0.35', exit: 'TP2 HIT', pnl: '+$418.90', win: true },
      { time: '15:10 UTC', sym: 'EURUSD', dir: 'SELL', lots: '0.25', exit: 'SL HIT', pnl: '-$115.00', win: false },
      { time: '19:40 UTC', sym: 'XAUUSD', dir: 'BUY', lots: '0.12', exit: 'TRAIL', pnl: '+$297.80', win: true },
    ],
  },
  {
    day: 11,
    label: 'Fri, Dec 11',
    net: '+$2,311.43',
    positive: true,
    tradesCount: 4,
    trades: [
      { time: '08:05 UTC', sym: 'XAUUSD', dir: 'BUY', lots: '0.20', exit: 'TP2 HIT', pnl: '+$924.10', win: true },
      { time: '14:12 UTC', sym: 'USDJPY', dir: 'BUY', lots: '0.35', exit: 'TP1 → BE', pnl: '+$465.00', win: true },
      { time: '19:04 UTC', sym: 'XAUUSD', dir: 'BUY', lots: '0.20', exit: 'TP2 HIT', pnl: '+$710.33', win: true },
      { time: '20:42 UTC', sym: 'XAUUSD', dir: 'BUY', lots: '0.10', exit: 'TRAIL', pnl: '+$212.00', win: true },
    ],
  },
]

export function JournalCalendarDemo() {
  const [selectedDayIdx, setSelectedDayIdx] = useState(1)

  useEffect(() => {
    const t = setInterval(() => setSelectedDayIdx((p) => (p + 1) % JOURNAL_DAYS.length), 4600)
    return () => clearInterval(t)
  }, [])

  const activeDay = JOURNAL_DAYS[selectedDayIdx]
  const calendarDays = Array.from({ length: 14 }, (_, i) => i + 1)

  return (
    <div className="w-full font-sans select-none space-y-6">
      <div className="flex items-center justify-between pb-3 border-b border-white/[0.08] text-xs">
        <span className="flex items-center gap-2 font-medium text-[#F4F4F5]">
          <PiCalendarBlank className="w-4 h-4 text-[#A1A1AA]" />
          December Journal · Tap any day to inspect
        </span>
        <span className={`font-mono font-semibold ${activeDay.positive ? 'text-[#34D399]' : 'text-[#F87171]'}`}>
          {activeDay.label} · {activeDay.net}
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-8">
        {/* Interactive Colored Calendar Grid — No Outer Card */}
        <div className="md:col-span-5 space-y-3">
          <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-mono text-[#71717A]">
            {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => (
              <span key={i}>{d}</span>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-1.5">
            {calendarDays.map((d) => {
              const matchIdx = JOURNAL_DAYS.findIndex((jd) => jd.day === d)
              const isSelected = matchIdx === selectedDayIdx
              const hasData = matchIdx !== -1
              const isPos = hasData && JOURNAL_DAYS[matchIdx].positive
              return (
                <button
                  key={d}
                  type="button"
                  disabled={!hasData}
                  onClick={() => hasData && setSelectedDayIdx(matchIdx)}
                  className={`h-11 rounded-lg font-mono text-xs flex flex-col items-center justify-center transition-all ${
                    isSelected
                      ? isPos
                        ? 'bg-[#34D399]/20 text-[#34D399] border border-[#34D399]/60 font-semibold'
                        : 'bg-[#F87171]/20 text-[#F87171] border border-[#F87171]/60 font-semibold'
                      : hasData
                        ? isPos
                          ? 'text-[#34D399]/80 hover:bg-[#34D399]/10 border border-[#34D399]/20'
                          : 'text-[#F87171]/80 hover:bg-[#F87171]/10 border border-[#F87171]/20'
                        : 'text-[#52525B] cursor-default'
                  }`}
                >
                  <span>{d}</span>
                  {hasData && (
                    <span className="text-[8.5px] opacity-80">
                      {JOURNAL_DAYS[matchIdx].tradesCount}tr
                    </span>
                  )}
                </button>
              )
            })}
          </div>
        </div>

        {/* Scrollable Day-by-Day Trade List */}
        <div className="md:col-span-7">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeDay.day}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.22 }}
              className="divide-y divide-white/[0.06] max-h-[210px] overflow-y-auto"
            >
              {activeDay.trades.map((tr, i) => (
                <div key={i} className="py-3 flex items-center justify-between gap-3 text-xs font-mono">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="text-[#71717A] hidden sm:inline">{tr.time}</span>
                    <span className="font-sans font-semibold text-[#F4F4F5]">{tr.sym}</span>
                    <span className={tr.dir === 'BUY' ? 'text-[#34D399]' : 'text-[#F87171]'}>
                      {tr.dir}
                    </span>
                    <span className="text-[#71717A]">{tr.lots}</span>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="text-[10.5px] text-[#8E8E93]">{tr.exit}</span>
                    <span className={tr.win ? 'text-[#34D399] font-semibold' : 'text-[#F87171] font-semibold'}>
                      {tr.pnl}
                    </span>
                  </div>
                </div>
              ))}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </div>
  )
}

/* -------------------------------------------------------------------------- */
/* 6. BAR-BY-BAR TRADE REPLAY (Zero Cards + TradingView Colors)               */
/* -------------------------------------------------------------------------- */

const REPLAY_CANDLES: SimpleCandle[] = [
  { o: 164, h: 156, l: 174, c: 160 },
  { o: 160, h: 152, l: 166, c: 154 },
  { o: 154, h: 146, l: 162, c: 158 },
  { o: 158, h: 144, l: 164, c: 146 },
  { o: 146, h: 132, l: 150, c: 136 },
  { o: 136, h: 126, l: 142, c: 130 },
  { o: 130, h: 116, l: 134, c: 118 },
  { o: 118, h: 102, l: 122, c: 106 },
  { o: 106, h: 90, l: 110, c: 94 },
  { o: 94, h: 80, l: 98, c: 84 },
  { o: 84, h: 68, l: 88, c: 72 },
  { o: 72, h: 54, l: 76, c: 58 },
  { o: 58, h: 42, l: 62, c: 46 },
  { o: 46, h: 32, l: 50, c: 36 },
]

export function TradeReplayDemo() {
  const [playing, setPlaying] = useState(true)
  const [speed, setSpeed] = useState<1 | 2 | 4>(2)
  const [bar, setBar] = useState(5)

  useEffect(() => {
    if (!playing) return
    const ms = speed === 4 ? 320 : speed === 2 ? 600 : 1000
    const t = setInterval(() => {
      setBar((prev) => (prev >= REPLAY_CANDLES.length ? 3 : prev + 1))
    }, ms)
    return () => clearInterval(t)
  }, [playing, speed])

  return (
    <div className="w-full font-sans select-none space-y-5">
      <div className="flex items-center justify-between pb-3 border-b border-white/[0.08] text-xs">
        <span className="font-mono text-[#F4F4F5]">
          XAUUSD 5m · Bar {bar}/{REPLAY_CANDLES.length}
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setPlaying((p) => !p)}
            className="h-7 px-3.5 rounded-full bg-[#F4F4F5] text-[#09090B] text-[11px] font-semibold inline-flex items-center gap-1.5"
          >
            {playing ? <PiPauseFill className="w-3 h-3" /> : <PiPlayFill className="w-3 h-3" />}
            {playing ? 'Pause' : 'Play'}
          </button>
          <button
            type="button"
            onClick={() => setBar((b) => (b >= REPLAY_CANDLES.length ? 3 : b + 1))}
            className="h-7 px-2.5 rounded-full border border-white/[0.14] text-[#D4D4D8] hover:text-white inline-flex items-center"
            title="Step 1 bar"
          >
            <PiSkipForwardFill className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={() => setSpeed((s) => (s === 1 ? 2 : s === 2 ? 4 : 1))}
            className="h-7 px-2.5 rounded-full border border-white/[0.14] text-[11px] font-mono text-[#D4D4D8] hover:text-white"
          >
            {speed}x
          </button>
        </div>
      </div>

      <TradingViewCandleChart
        candles={REPLAY_CANDLES}
        visibleCount={bar}
        entryY={142}
        slY={174}
        tp1Y={90}
        tp2Y={40}
        zoneStartX={92}
      />

      <div className="flex items-center gap-4 pt-2">
        <div className="flex-1 h-1 bg-white/[0.08] rounded-full overflow-hidden">
          <div
            className="h-full bg-[#38BDF8] transition-all duration-200"
            style={{ width: `${(bar / REPLAY_CANDLES.length) * 100}%` }}
          />
        </div>
        <span className="text-xs font-mono text-[#A1A1AA]">
          {bar >= 13 ? 'TP2 Completed' : bar >= 9 ? 'TP1 Reached' : 'Replaying…'}
        </span>
      </div>
    </div>
  )
}

/* -------------------------------------------------------------------------- */
/* 7. TRAXO AI ORB SHOWCASE (Autonomous Gliding Liquid-Silver Orb Experience) */
/* -------------------------------------------------------------------------- */

const AI_DEMO_STEPS = [
  {
    prompt: '“Where do I connect my live broker?”',
    reply: 'Taking you straight to Broker Connections. Are you linking a Live or Demo cTrader account?',
    route: '/settings?section=brokers',
    choices: ['Live cTrader', 'Demo cTrader'],
    orbTop: 18,
    targetIdx: 0,
  },
  {
    prompt: '“How do I turn on TRAXO Paper and set my balance?”',
    reply: 'Highlighting TRAXO Paper & Capital — tap here to activate Paper and choose your starting capital.',
    route: '/settings?section=paper',
    choices: ['Set $500 Paper', 'Set $10,000 Paper'],
    orbTop: 84,
    targetIdx: 1,
  },
  {
    prompt: '“Where do I switch between Guarded and RAW mode?”',
    reply: 'Circling Risk & Execution Mode — choose protected Guarded execution or full-speed RAW.',
    route: '/settings?section=guardrails',
    choices: ['Guarded Mode', 'RAW Mode'],
    orbTop: 150,
    targetIdx: 2,
  },
]

const AI_TARGETS = [
  { title: 'Broker Connections', sub: 'cTrader Open API — FxPro, Fusion, IC Markets' },
  { title: 'TRAXO Paper & Capital', sub: 'Turn Paper ON, set starting balance & risk' },
  { title: 'Risk & Execution Mode', sub: 'Switch Guarded protection or full-speed RAW' },
]

export function TraxoAIOrbDemo() {
  const [idx, setIdx] = useState(0)

  useEffect(() => {
    const t = setInterval(() => setIdx((p) => (p + 1) % AI_DEMO_STEPS.length), 4400)
    return () => clearInterval(t)
  }, [])

  const cur = AI_DEMO_STEPS[idx]

  return (
    <div className="w-full font-sans select-none space-y-7">
      {/* Top Living Liquid-Silver Orb Prompt Header */}
      <div className="flex items-start gap-4 pb-5 border-b border-white/[0.08]">
        <motion.div
          animate={{ y: [0, -4, 0] }}
          transition={{ duration: 3.6, repeat: Infinity, ease: 'easeInOut' }}
          className="w-11 h-11 rounded-full shrink-0"
          style={{
            background:
              'radial-gradient(circle at 30% 26%, #FFFFFF 0%, #E4E4E7 28%, #A1A1AA 60%, #27272A 100%)',
            boxShadow:
              '0 8px 24px rgba(0,0,0,0.7), inset 0 1px 2px rgba(255,255,255,0.85), 0 0 22px rgba(228,228,231,0.28)',
          }}
        />
        <div className="flex-1 min-w-0 space-y-2.5">
          <AnimatePresence mode="wait">
            <motion.div
              key={idx}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.24 }}
              className="space-y-1.5"
            >
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <span className="text-base font-medium bg-gradient-to-b from-white via-[#E4E4E7] to-[#9CA3AF] bg-clip-text text-transparent">
                  {cur.prompt}
                </span>
                <span className="text-[11px] font-mono text-[#71717A]">{cur.route}</span>
              </div>
              <p className="text-xs sm:text-sm text-[#A1A1AA] leading-relaxed">{cur.reply}</p>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                {cur.choices.map((ch) => (
                  <span
                    key={ch}
                    className="px-3 py-1 rounded-full border border-white/[0.14] text-[11px] text-[#E4E4E7]"
                  >
                    {ch}
                  </span>
                ))}
              </div>
            </motion.div>
          </AnimatePresence>
        </div>
      </div>

      {/* Live Spatial Guidance Stage — The Mini Liquid-Silver Orb Glides Directly to Each Target */}
      <div className="relative pl-12 space-y-3">
        {/* Vertical faint spatial guide rail */}
        <div className="absolute left-4 top-3 bottom-3 w-px bg-gradient-to-b from-white/[0.04] via-white/[0.14] to-white/[0.04]" />

        {/* Autonomous Gliding Mini Liquid-Silver Orb */}
        <motion.div
          animate={{ y: cur.orbTop }}
          transition={{ type: 'spring', stiffness: 210, damping: 24 }}
          className="absolute left-1 top-0 w-6 h-6 rounded-full z-10 pointer-events-none"
          style={{
            background:
              'radial-gradient(circle at 30% 26%, #FFFFFF 0%, #E4E4E7 32%, #A1A1AA 65%, #27272A 100%)',
            boxShadow:
              '0 0 18px rgba(244,244,245,0.45), inset 0 1px 1.5px rgba(255,255,255,0.9)',
          }}
        />

        {AI_TARGETS.map((item, i) => {
          const isLit = i === cur.targetIdx
          return (
            <button
              key={item.title}
              type="button"
              onClick={() => setIdx(i)}
              className={`w-full py-3.5 px-4 rounded-xl flex items-center justify-between gap-4 text-left transition-all ${
                isLit
                  ? 'border border-[#E4E4E7]/85 shadow-[0_0_0_4px_rgba(228,228,231,0.10),0_0_28px_rgba(255,255,255,0.18)]'
                  : 'border border-white/[0.06] opacity-55 hover:opacity-90'
              }`}
            >
              <div className="min-w-0">
                <div className="text-sm font-medium bg-gradient-to-b from-white via-[#E4E4E7] to-[#A1A1AA] bg-clip-text text-transparent">
                  {item.title}
                </div>
                <div className="text-xs text-[#8E8E93] truncate mt-0.5">{item.sub}</div>
              </div>
              <span className="text-[11px] font-mono text-[#D4D4D8] shrink-0">
                {isLit ? 'Guided' : 'Preview'}
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
