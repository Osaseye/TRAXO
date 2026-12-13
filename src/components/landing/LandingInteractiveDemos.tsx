import { useEffect, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  PiPlayFill,
  PiPauseFill,
  PiSkipForwardFill,
  PiCheck,
  PiSlidersHorizontal,
  PiCalendarBlank,
} from 'react-icons/pi'
import {
  CTraderLogo,
  CTRADER_SUPPORTED_BROKERS,
  SilverGoldIcon,
  SilverForexIcon,
  SilverFuturesIcon,
} from '@/components/brand/BrokerAndMarketIcons'

/* -------------------------------------------------------------------------- */
/* 0. INFINITE TRACKED MARKETS MARQUEE (Hero Bottom Strip)                    */
/* -------------------------------------------------------------------------- */

const MARKET_ITEMS = [
  { symbol: 'XAUUSD', name: 'Spot Gold', kind: 'gold' as const },
  { symbol: 'EURUSD', name: 'Euro / US Dollar', kind: 'fx' as const },
  { symbol: 'GBPUSD', name: 'British Pound / USD', kind: 'fx' as const },
  { symbol: 'USDJPY', name: 'US Dollar / Japanese Yen', kind: 'fx' as const },
  { symbol: 'AUDUSD', name: 'Australian Dollar / USD', kind: 'fx' as const },
  { symbol: 'USDCAD', name: 'US Dollar / Canadian Dollar', kind: 'fx' as const },
  { symbol: 'MNQ', name: 'Micro E-mini Nasdaq-100', kind: 'futures' as const },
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
            {m.kind === 'gold' ? (
              <SilverGoldIcon className="w-5 h-5" />
            ) : m.kind === 'futures' ? (
              <SilverFuturesIcon className="w-5 h-5" />
            ) : (
              <SilverForexIcon className="w-5 h-5" />
            )}
            <div className="flex items-baseline gap-2">
              <span className="text-sm font-mono font-semibold tracking-wide text-[#F4F4F5]">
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
/* Helper: Crisp Monochrome Metallic Candlestick SVG Renderer                 */
/* -------------------------------------------------------------------------- */

interface SimpleCandle {
  o: number
  h: number
  l: number
  c: number
}

function MiniCandleChart({
  candles,
  visibleCount,
  entryY,
  slY,
  tp1Y,
  tp2Y,
  slLabel,
}: {
  candles: SimpleCandle[]
  visibleCount?: number
  entryY?: number
  slY?: number
  tp1Y?: number
  tp2Y?: number
  slLabel?: string
}) {
  const shown = visibleCount != null ? candles.slice(0, visibleCount) : candles
  const step = 420 / Math.max(candles.length, 1)

  return (
    <svg viewBox="0 0 420 190" className="w-full h-[190px] overflow-visible select-none">
      {/* Subtle horizontal grid hairlines */}
      {[38, 76, 114, 152].map((y) => (
        <line key={y} x1="0" y1={y} x2="420" y2={y} stroke="rgba(255,255,255,0.04)" />
      ))}

      {/* Price levels */}
      {tp2Y != null && (
        <>
          <line x1="0" y1={tp2Y} x2="420" y2={tp2Y} stroke="rgba(244,244,245,0.45)" strokeDasharray="3 4" />
          <text x="416" y={tp2Y - 4} textAnchor="end" fill="#E4E4E7" fontSize="9" fontFamily="monospace">
            TP2
          </text>
        </>
      )}
      {tp1Y != null && (
        <>
          <line x1="0" y1={tp1Y} x2="420" y2={tp1Y} stroke="rgba(212,212,216,0.32)" strokeDasharray="3 4" />
          <text x="416" y={tp1Y - 4} textAnchor="end" fill="#A1A1AA" fontSize="9" fontFamily="monospace">
            TP1
          </text>
        </>
      )}
      {entryY != null && (
        <>
          <line x1="0" y1={entryY} x2="420" y2={entryY} stroke="rgba(255,255,255,0.22)" />
          <text x="416" y={entryY - 4} textAnchor="end" fill="#D4D4D8" fontSize="9" fontFamily="monospace">
            ENTRY
          </text>
        </>
      )}
      {slY != null && (
        <motion.g animate={{ y: slY }} transition={{ duration: 0.55, ease: 'easeInOut' }}>
          <line x1="0" y1="0" x2="420" y2="0" stroke="rgba(161,161,170,0.65)" strokeWidth="1.2" />
          <text x="4" y="-5" fill="#E4E4E7" fontSize="9" fontFamily="monospace" fontWeight="600">
            {slLabel || 'SL'}
          </text>
        </motion.g>
      )}

      {/* Real OHLC Candlesticks (Silver Bull / Dark-Zinc Bear) */}
      {shown.map((c, i) => {
        const x = i * step + step * 0.5
        const bull = c.c <= c.o // SVG y is inverted (smaller y = higher price)
        const bodyTop = Math.min(c.o, c.c)
        const bodyH = Math.max(2.5, Math.abs(c.c - c.o))
        const bodyW = Math.max(4, step * 0.52)
        return (
          <g key={i}>
            <line
              x1={x}
              y1={c.h}
              x2={x}
              y2={c.l}
              stroke={bull ? '#D4D4D8' : '#71717A'}
              strokeWidth="1.2"
            />
            <rect
              x={x - bodyW / 2}
              y={bodyTop}
              width={bodyW}
              height={bodyH}
              rx="1"
              fill={bull ? '#E4E4E7' : '#27272A'}
              stroke={bull ? '#F4F4F5' : '#71717A'}
              strokeWidth="0.9"
            />
          </g>
        )
      })}
    </svg>
  )
}

/* -------------------------------------------------------------------------- */
/* 1. LIVE SIGNAL GENERATION ENGINE (Real Terminal Panel + Live Feed)         */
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
      { o: 146, h: 138, l: 154, c: 141 },
      { o: 141, h: 134, l: 148, c: 145 },
      { o: 145, h: 140, l: 156, c: 151 },
      { o: 151, h: 135, l: 158, c: 138 },
      { o: 138, h: 126, l: 142, c: 129 },
      { o: 129, h: 122, l: 135, c: 132 },
      { o: 132, h: 114, l: 136, c: 118 },
      { o: 118, h: 102, l: 122, c: 106 },
      { o: 106, h: 92, l: 110, c: 96 },
      { o: 96, h: 80, l: 100, c: 84 },
      { o: 84, h: 66, l: 88, c: 70 },
      { o: 70, h: 52, l: 74, c: 58 },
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
      { o: 150, h: 142, l: 158, c: 146 },
      { o: 146, h: 136, l: 150, c: 139 },
      { o: 139, h: 132, l: 144, c: 142 },
      { o: 142, h: 128, l: 146, c: 131 },
      { o: 131, h: 118, l: 135, c: 122 },
      { o: 122, h: 114, l: 128, c: 125 },
      { o: 125, h: 108, l: 128, c: 112 },
      { o: 112, h: 98, l: 116, c: 102 },
      { o: 102, h: 86, l: 106, c: 90 },
      { o: 90, h: 74, l: 95, c: 78 },
      { o: 78, h: 64, l: 82, c: 68 },
      { o: 68, h: 50, l: 72, c: 55 },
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
      { o: 58, h: 48, l: 64, c: 52 },
      { o: 52, h: 46, l: 62, c: 60 },
      { o: 60, h: 54, l: 72, c: 68 },
      { o: 68, h: 62, l: 84, c: 80 },
      { o: 80, h: 74, l: 92, c: 76 },
      { o: 76, h: 70, l: 98, c: 94 },
      { o: 94, h: 88, l: 112, c: 108 },
      { o: 108, h: 102, l: 126, c: 122 },
      { o: 122, h: 116, l: 136, c: 132 },
      { o: 132, h: 126, l: 148, c: 144 },
      { o: 144, h: 138, l: 158, c: 152 },
      { o: 152, h: 146, l: 166, c: 160 },
    ],
  },
]

export function LiveSignalEngineDemo() {
  const [selectedIdx, setSelectedIdx] = useState(0)

  useEffect(() => {
    const t = setInterval(() => setSelectedIdx((p) => (p + 1) % LIVE_SETUPS.length), 4500)
    return () => clearInterval(t)
  }, [])

  const active = LIVE_SETUPS[selectedIdx]

  return (
    <div className="w-full font-sans select-none border border-white/[0.08] rounded-xl bg-[#0C0C0F]/80 overflow-hidden">
      {/* Top Bar */}
      <div className="px-5 py-3 border-b border-white/[0.07] flex items-center justify-between text-xs">
        <div className="flex items-center gap-4">
          {LIVE_SETUPS.map((s, idx) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setSelectedIdx(idx)}
              className={`font-mono transition-colors ${
                idx === selectedIdx
                  ? 'text-[#FAFAFA] font-semibold'
                  : 'text-[#71717A] hover:text-[#D4D4D8]'
              }`}
            >
              {s.symbol} <span className="text-[10.5px] opacity-70">{s.tf}</span>
            </button>
          ))}
        </div>
        <span className="text-[11px] font-mono text-[#A1A1AA]">{active.session}</span>
      </div>

      {/* Main Split: Real Candlesticks + Clean Price Specification */}
      <div className="grid grid-cols-1 md:grid-cols-12 divide-y md:divide-y-0 md:divide-x divide-white/[0.07]">
        <div className="md:col-span-7 p-5">
          <MiniCandleChart
            candles={active.candles}
            entryY={active.direction === 'BUY' ? 126 : 68}
            slY={active.direction === 'BUY' ? 156 : 44}
            tp1Y={active.direction === 'BUY' ? 84 : 122}
            tp2Y={active.direction === 'BUY' ? 52 : 160}
          />
        </div>

        <div className="md:col-span-5 p-5 flex flex-col justify-between space-y-5">
          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-mono uppercase tracking-[0.14em] text-[#A1A1AA]">
                {active.direction} Setup
              </span>
              <span className="text-xs font-mono text-[#F4F4F5]">{active.confidence}% Confidence</span>
            </div>
            <div className="text-2xl font-semibold tracking-tight text-[#F4F4F5]">
              {active.symbol}
            </div>
          </div>

          <div className="divide-y divide-white/[0.06] text-xs font-mono">
            <div className="py-2 flex justify-between">
              <span className="text-[#71717A]">Entry</span>
              <span className="text-[#F4F4F5]">{active.entry}</span>
            </div>
            <div className="py-2 flex justify-between">
              <span className="text-[#71717A]">Stop Loss</span>
              <span className="text-[#A1A1AA]">{active.sl}</span>
            </div>
            <div className="py-2 flex justify-between">
              <span className="text-[#71717A]">Target 1</span>
              <span className="text-[#E4E4E7]">{active.tp1}</span>
            </div>
            <div className="py-2 flex justify-between">
              <span className="text-[#71717A]">Target 2 ({active.rr})</span>
              <span className="text-[#FAFAFA] font-semibold">{active.tp2}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

/* -------------------------------------------------------------------------- */
/* 2. AUTONOMOUS AUTO-TRADER + DYNAMIC TP1 / BE / TP2 EXECUTION DESK          */
/* -------------------------------------------------------------------------- */

const AUTO_CANDLES: SimpleCandle[] = [
  { o: 148, h: 142, l: 156, c: 144 },
  { o: 144, h: 138, l: 150, c: 146 },
  { o: 146, h: 132, l: 148, c: 134 },
  { o: 134, h: 120, l: 138, c: 124 },
  { o: 124, h: 112, l: 128, c: 115 },
  { o: 115, h: 102, l: 118, c: 105 },
  { o: 105, h: 90, l: 109, c: 93 },
  { o: 93, h: 78, l: 97, c: 82 },
  { o: 82, h: 66, l: 86, c: 70 },
  { o: 70, h: 52, l: 74, c: 56 },
  { o: 56, h: 36, l: 60, c: 40 },
  { o: 40, h: 28, l: 44, c: 32 },
]

const AUTO_LIFECYCLE = [
  {
    id: 0,
    title: '01 · Order Executed Automatically',
    detail: 'Auto-Trader sizes 0.10 lots to your exact $50 risk and fills at 2,654.40.',
    visibleCandles: 5,
    slY: 156,
    slLabel: 'SL 2,649.10',
    status: 'OPEN',
    pnl: '$0.00',
  },
  {
    id: 1,
    title: '02 · TP1 Filled · SL Locked at Break-Even',
    detail: 'At +1.0R, TRAXO banks partial profit and slides your Stop Loss to Break-Even (+0.1R).',
    visibleCandles: 9,
    slY: 120,
    slLabel: 'SL → BE (+0.1R)',
    status: 'TP1 → BE',
    pnl: '+$68.40',
  },
  {
    id: 2,
    title: '03 · Trailing Runner Captures TP2',
    detail: 'Remaining position trails cleanly into TP2 (+2.4R) and closes automatically.',
    visibleCandles: 12,
    slY: 74,
    slLabel: 'TRAIL +1.0R',
    status: 'TP2 HIT',
    pnl: '+$142.80',
  },
]

export function AutoTraderTpDemo() {
  const [step, setStep] = useState(0)

  useEffect(() => {
    const t = setInterval(() => setStep((p) => (p + 1) % AUTO_LIFECYCLE.length), 3600)
    return () => clearInterval(t)
  }, [])

  const cur = AUTO_LIFECYCLE[step]

  return (
    <div className="w-full font-sans select-none border border-white/[0.08] rounded-xl bg-[#0C0C0F]/80 overflow-hidden">
      <div className="px-5 py-3 border-b border-white/[0.07] flex items-center justify-between text-xs">
        <div className="flex items-center gap-3">
          <span className="font-semibold text-[#F4F4F5]">Auto-Trader</span>
          <span className="font-mono text-[11px] text-[#A1A1AA]">XAUUSD · 0.10 lots</span>
        </div>
        <div className="flex items-center gap-3 font-mono">
          <span className="text-[11px] text-[#A1A1AA]">{cur.status}</span>
          <span className="text-[#F4F4F5] font-semibold">{cur.pnl}</span>
        </div>
      </div>

      <div className="p-5">
        <MiniCandleChart
          candles={AUTO_CANDLES}
          visibleCount={cur.visibleCandles}
          entryY={126}
          slY={cur.slY}
          slLabel={cur.slLabel}
          tp1Y={78}
          tp2Y={34}
        />
      </div>

      {/* Step Selector Footer */}
      <div className="grid grid-cols-1 sm:grid-cols-3 border-t border-white/[0.07] divide-y sm:divide-y-0 sm:divide-x divide-white/[0.07]">
        {AUTO_LIFECYCLE.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setStep(item.id)}
            className={`p-4 text-left transition-colors ${
              step === item.id ? 'bg-white/[0.05]' : 'hover:bg-white/[0.02]'
            }`}
          >
            <div
              className={`text-xs font-medium ${
                step === item.id ? 'text-[#FAFAFA]' : 'text-[#A1A1AA]'
              }`}
            >
              {item.title}
            </div>
            <p className="text-[11.5px] text-[#71717A] mt-1 leading-relaxed">{item.detail}</p>
          </button>
        ))}
      </div>
    </div>
  )
}

/* -------------------------------------------------------------------------- */
/* 3. CTRADER DIRECT BROKER CONNECTION (REAL OFFICIAL LOGOS, ZERO GREEN BARS) */
/* -------------------------------------------------------------------------- */

export function LiveBrokerSyncDemo() {
  return (
    <div className="w-full font-sans select-none border border-white/[0.08] rounded-xl bg-[#0C0C0F]/80 p-6 space-y-6">
      {/* Header Row with REAL cTrader Logo */}
      <div className="flex items-center justify-between gap-4 pb-5 border-b border-white/[0.07]">
        <div className="flex items-center gap-3.5">
          <CTraderLogo className="w-9 h-9" />
          <div>
            <div className="text-base font-semibold text-[#F4F4F5]">cTrader Open API</div>
            <div className="text-xs text-[#8E8E93]">Direct OAuth 2.0 · Live &amp; Demo Accounts</div>
          </div>
        </div>
        <div className="text-right font-mono">
          <div className="text-sm font-semibold text-[#F4F4F5]">$10,885.46</div>
          <div className="text-[11px] text-[#71717A]">Synced Equity</div>
        </div>
      </div>

      {/* Real Official Broker Marks Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        {CTRADER_SUPPORTED_BROKERS.map((b) => (
          <div
            key={b.id}
            className="flex items-center gap-3 py-2.5 px-3 rounded-lg border border-white/[0.06] bg-white/[0.015]"
          >
            {b.renderIcon('w-7 h-7')}
            <div className="min-w-0">
              <div className="text-xs font-medium text-[#F4F4F5] truncate">{b.name}</div>
              <div className="text-[10.5px] text-[#71717A] truncate">cTrader Ready</div>
            </div>
          </div>
        ))}
      </div>

      {/* Clean Factual Footer */}
      <div className="pt-4 border-t border-white/[0.06] grid grid-cols-3 gap-4 text-xs">
        <div>
          <div className="text-[#71717A]">Setup Time</div>
          <div className="text-[#E4E4E7] font-mono mt-0.5">Under 60 seconds</div>
        </div>
        <div>
          <div className="text-[#71717A]">Credentials</div>
          <div className="text-[#E4E4E7] font-mono mt-0.5">OAuth · No Passwords</div>
        </div>
        <div>
          <div className="text-[#71717A]">Infrastructure</div>
          <div className="text-[#E4E4E7] font-mono mt-0.5">Cloud · Zero VPS</div>
        </div>
      </div>
    </div>
  )
}

/* -------------------------------------------------------------------------- */
/* 4. GUARDED VS RAW EXECUTION MODES (Clear Side-by-Side + Interactive Scope) */
/* -------------------------------------------------------------------------- */

export function ExecutionModeSwitcherDemo() {
  const [scope, setScope] = useState<'gold' | 'forex' | 'all'>('gold')

  const scopeLabels: Record<'gold' | 'forex' | 'all', string> = {
    gold: 'XAUUSD (Gold Only)',
    forex: 'USDJPY · GBPUSD · AUDUSD',
    all: 'Gold + FX Majors + MNQ',
  }

  return (
    <div className="w-full font-sans select-none border border-white/[0.08] rounded-xl bg-[#0C0C0F]/80 overflow-hidden">
      {/* Scope Bar */}
      <div className="px-5 py-3 border-b border-white/[0.07] flex flex-wrap items-center justify-between gap-3 text-xs">
        <span className="flex items-center gap-2 text-[#A1A1AA]">
          <PiSlidersHorizontal className="w-4 h-4" />
          Market Scope: <strong className="text-[#F4F4F5] font-mono">{scopeLabels[scope]}</strong>
        </span>
        <div className="flex items-center gap-1.5">
          {(['gold', 'forex', 'all'] as const).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setScope(k)}
              className={`px-2.5 py-1 rounded-full text-[11px] transition-colors ${
                scope === k
                  ? 'bg-[#F4F4F5] text-[#09090B] font-semibold'
                  : 'text-[#A1A1AA] hover:text-white border border-white/[0.1]'
              }`}
            >
              {k === 'gold' ? 'Gold Only' : k === 'forex' ? 'Clean Forex' : 'All Markets'}
            </button>
          ))}
        </div>
      </div>

      {/* True Side-by-Side Comparison */}
      <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-white/[0.07]">
        <div className="p-6 space-y-3">
          <div className="text-[11px] font-mono uppercase tracking-[0.14em] text-[#A1A1AA]">
            Guarded Mode
          </div>
          <div className="text-lg font-semibold text-[#F4F4F5]">
            Disciplined Protection for Prop &amp; Personal Capital
          </div>
          <p className="text-xs text-[#8E8E93] leading-relaxed">
            Built for steady compounding. Automatically blocks trades during wide rollover spreads,
            caps daily drawdown, and sizes positions cleanly to your account tier.
          </p>
          <ul className="space-y-1.5 pt-2 text-xs text-[#D4D4D8]">
            <li className="flex items-center gap-2"><PiCheck className="w-3.5 h-3.5 text-[#A1A1AA]" /> Automatic daily drawdown cap</li>
            <li className="flex items-center gap-2"><PiCheck className="w-3.5 h-3.5 text-[#A1A1AA]" /> Spread &amp; rollover session filter</li>
            <li className="flex items-center gap-2"><PiCheck className="w-3.5 h-3.5 text-[#A1A1AA]" /> Max simultaneous positions control</li>
          </ul>
        </div>

        <div className="p-6 space-y-3">
          <div className="text-[11px] font-mono uppercase tracking-[0.14em] text-[#A1A1AA]">
            RAW Mode
          </div>
          <div className="text-lg font-semibold text-[#F4F4F5]">
            Unthrottled Speed on Your Chosen Markets
          </div>
          <p className="text-xs text-[#8E8E93] leading-relaxed">
            Built for aggressive momentum capture. Fires every valid setup immediately across{' '}
            <span className="text-[#E4E4E7] font-mono">{scopeLabels[scope]}</span> while still
            honoring your market scope and TP1/BE/TP2 exit engine.
          </p>
          <ul className="space-y-1.5 pt-2 text-xs text-[#D4D4D8]">
            <li className="flex items-center gap-2"><PiCheck className="w-3.5 h-3.5 text-[#A1A1AA]" /> Zero signal throttling on breakout runs</li>
            <li className="flex items-center gap-2"><PiCheck className="w-3.5 h-3.5 text-[#A1A1AA]" /> Full respect for your chosen Market Scope</li>
            <li className="flex items-center gap-2"><PiCheck className="w-3.5 h-3.5 text-[#A1A1AA]" /> Automatic TP1 → Break-Even → TP2 trailing</li>
          </ul>
        </div>
      </div>
    </div>
  )
}

/* -------------------------------------------------------------------------- */
/* 5. ANIMATED TRADING JOURNAL: CALENDAR -> DAY DRILLDOWN -> SCROLLABLE LOG   */
/* -------------------------------------------------------------------------- */

const JOURNAL_DAYS: Array<{
  day: number
  label: string
  net: string
  tradesCount: number
  trades: Array<{ time: string; sym: string; dir: string; lots: string; exit: string; pnl: string }>
}> = [
  {
    day: 9,
    label: 'Wed, Dec 9',
    net: '+$1,831.96',
    tradesCount: 4,
    trades: [
      { time: '08:14 UTC', sym: 'XAUUSD', dir: 'BUY', lots: '0.15', exit: 'TP2 HIT', pnl: '+$642.40' },
      { time: '10:32 UTC', sym: 'USDJPY', dir: 'BUY', lots: '0.30', exit: 'TP2 HIT', pnl: '+$488.20' },
      { time: '14:05 UTC', sym: 'GBPUSD', dir: 'SELL', lots: '0.20', exit: 'SL HIT', pnl: '-$140.00' },
      { time: '19:18 UTC', sym: 'XAUUSD', dir: 'BUY', lots: '0.15', exit: 'TP2 HIT', pnl: '+$841.36' },
    ],
  },
  {
    day: 10,
    label: 'Thu, Dec 10',
    net: '+$914.20',
    tradesCount: 4,
    trades: [
      { time: '07:45 UTC', sym: 'XAUUSD', dir: 'BUY', lots: '0.12', exit: 'TP1 → BE', pnl: '+$312.50' },
      { time: '13:20 UTC', sym: 'AUDUSD', dir: 'BUY', lots: '0.35', exit: 'TP2 HIT', pnl: '+$418.90' },
      { time: '15:10 UTC', sym: 'EURUSD', dir: 'SELL', lots: '0.25', exit: 'SL HIT', pnl: '-$115.00' },
      { time: '19:40 UTC', sym: 'XAUUSD', dir: 'BUY', lots: '0.12', exit: 'TRAIL', pnl: '+$297.80' },
    ],
  },
  {
    day: 11,
    label: 'Fri, Dec 11',
    net: '+$2,311.43',
    tradesCount: 4,
    trades: [
      { time: '08:05 UTC', sym: 'XAUUSD', dir: 'BUY', lots: '0.20', exit: 'TP2 HIT', pnl: '+$924.10' },
      { time: '14:12 UTC', sym: 'USDJPY', dir: 'BUY', lots: '0.35', exit: 'TP1 → BE', pnl: '+$465.00' },
      { time: '19:04 UTC', sym: 'XAUUSD', dir: 'BUY', lots: '0.20', exit: 'TP2 HIT', pnl: '+$710.33' },
      { time: '20:42 UTC', sym: 'XAUUSD', dir: 'BUY', lots: '0.10', exit: 'TRAIL', pnl: '+$212.00' },
    ],
  },
]

export function JournalCalendarDemo() {
  const [selectedDayIdx, setSelectedDayIdx] = useState(0)

  useEffect(() => {
    const t = setInterval(() => setSelectedDayIdx((p) => (p + 1) % JOURNAL_DAYS.length), 4600)
    return () => clearInterval(t)
  }, [])

  const activeDay = JOURNAL_DAYS[selectedDayIdx]
  const calendarDays = Array.from({ length: 14 }, (_, i) => i + 1)

  return (
    <div className="w-full font-sans select-none border border-white/[0.08] rounded-xl bg-[#0C0C0F]/80 overflow-hidden">
      <div className="px-5 py-3 border-b border-white/[0.07] flex items-center justify-between text-xs">
        <span className="flex items-center gap-2 font-medium text-[#F4F4F5]">
          <PiCalendarBlank className="w-4 h-4 text-[#A1A1AA]" />
          December Journal · Automated Sync
        </span>
        <span className="font-mono text-[#E4E4E7]">{activeDay.label} · {activeDay.net}</span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 divide-y md:divide-y-0 md:divide-x divide-white/[0.07]">
        {/* Interactive Calendar Grid */}
        <div className="md:col-span-5 p-5 space-y-3">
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
              return (
                <button
                  key={d}
                  type="button"
                  disabled={!hasData}
                  onClick={() => hasData && setSelectedDayIdx(matchIdx)}
                  className={`h-10 rounded-lg font-mono text-xs flex flex-col items-center justify-center transition-all ${
                    isSelected
                      ? 'bg-[#F4F4F5] text-[#09090B] font-semibold'
                      : hasData
                        ? 'border border-white/[0.14] text-[#E4E4E7] hover:border-white/[0.3]'
                        : 'text-[#52525B] cursor-default'
                  }`}
                >
                  <span>{d}</span>
                  {hasData && (
                    <span className={`text-[8.5px] ${isSelected ? 'text-[#27272A]' : 'text-[#8E8E93]'}`}>
                      {JOURNAL_DAYS[matchIdx].tradesCount}tr
                    </span>
                  )}
                </button>
              )
            })}
          </div>
          <p className="text-[11px] text-[#71717A] pt-1">
            Tap any active trading day to drill down into every individual trade logged automatically.
          </p>
        </div>

        {/* Scrollable Day-by-Day Trade List */}
        <div className="md:col-span-7 p-5">
          <div className="flex items-center justify-between pb-2.5 border-b border-white/[0.06] text-[11px] uppercase tracking-[0.12em] text-[#71717A]">
            <span>{activeDay.label} Executions</span>
            <span className="font-mono text-[#E4E4E7]">{activeDay.net}</span>
          </div>

          <AnimatePresence mode="wait">
            <motion.div
              key={activeDay.day}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.22 }}
              className="divide-y divide-white/[0.06] max-h-[200px] overflow-y-auto"
            >
              {activeDay.trades.map((tr, i) => (
                <div key={i} className="py-3 flex items-center justify-between gap-3 text-xs font-mono">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="text-[#71717A] hidden sm:inline">{tr.time}</span>
                    <span className="font-semibold text-[#F4F4F5]">{tr.sym}</span>
                    <span className="text-[#A1A1AA]">{tr.dir}</span>
                    <span className="text-[#71717A]">{tr.lots}</span>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="text-[10.5px] text-[#8E8E93]">{tr.exit}</span>
                    <span className="text-[#F4F4F5] font-semibold">{tr.pnl}</span>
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
/* 6. BAR-BY-BAR TRADE REPLAY & BACKTEST LAB (Previously Missing!)            */
/* -------------------------------------------------------------------------- */

const REPLAY_CANDLES: SimpleCandle[] = [
  { o: 152, h: 146, l: 160, c: 148 },
  { o: 148, h: 140, l: 152, c: 142 },
  { o: 142, h: 136, l: 149, c: 146 },
  { o: 146, h: 134, l: 150, c: 136 },
  { o: 136, h: 124, l: 140, c: 126 },
  { o: 126, h: 118, l: 132, c: 122 },
  { o: 122, h: 108, l: 125, c: 112 },
  { o: 112, h: 98, l: 116, c: 101 },
  { o: 101, h: 88, l: 105, c: 92 },
  { o: 92, h: 78, l: 96, c: 82 },
  { o: 82, h: 68, l: 86, c: 71 },
  { o: 71, h: 54, l: 75, c: 58 },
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
    <div className="w-full font-sans select-none border border-white/[0.08] rounded-xl bg-[#0C0C0F]/80 overflow-hidden">
      <div className="px-5 py-3 border-b border-white/[0.07] flex items-center justify-between text-xs">
        <span className="font-mono text-[#F4F4F5]">
          Trade Replay · XAUUSD 5m · Bar {bar}/{REPLAY_CANDLES.length}
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setPlaying((p) => !p)}
            className="h-7 px-3 rounded-full bg-[#F4F4F5] text-[#09090B] text-[11px] font-semibold inline-flex items-center gap-1.5"
          >
            {playing ? <PiPauseFill className="w-3 h-3" /> : <PiPlayFill className="w-3 h-3" />}
            {playing ? 'Pause' : 'Play'}
          </button>
          <button
            type="button"
            onClick={() => setBar((b) => (b >= REPLAY_CANDLES.length ? 3 : b + 1))}
            className="h-7 px-2.5 rounded-full border border-white/[0.12] text-[#D4D4D8] hover:text-white inline-flex items-center"
            title="Step 1 bar"
          >
            <PiSkipForwardFill className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={() => setSpeed((s) => (s === 1 ? 2 : s === 2 ? 4 : 1))}
            className="h-7 px-2.5 rounded-full border border-white/[0.12] text-[11px] font-mono text-[#D4D4D8] hover:text-white"
          >
            {speed}x
          </button>
        </div>
      </div>

      <div className="p-5">
        <MiniCandleChart
          candles={REPLAY_CANDLES}
          visibleCount={bar}
          entryY={132}
          slY={158}
          tp1Y={82}
          tp2Y={36}
        />
      </div>

      {/* Timeline Scrubber */}
      <div className="px-5 py-3 border-t border-white/[0.07] flex items-center gap-4">
        <div className="flex-1 h-1.5 bg-white/[0.08] rounded-full overflow-hidden">
          <div
            className="h-full bg-[#E4E4E7] transition-all duration-200"
            style={{ width: `${(bar / REPLAY_CANDLES.length) * 100}%` }}
          />
        </div>
        <span className="text-[11px] font-mono text-[#A1A1AA]">
          {bar >= 13 ? 'TP2 Completed' : bar >= 9 ? 'TP1 Reached' : 'Unfolding…'}
        </span>
      </div>
    </div>
  )
}
