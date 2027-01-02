import { useEffect, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  PiPlayFill,
  PiPauseFill,
  PiSkipBackFill,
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
/* 0. OFFICIAL TRADINGVIEW MARKET & COUNTRY FLAG ICONS + INFINITE MARQUEE     */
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
/* Helper: Realistic 44-Bar TRAXO Candlestick Engine (Matches Real Terminal)  */
/* -------------------------------------------------------------------------- */

interface Candle {
  o: number
  h: number
  l: number
  c: number
}

// Deterministic realistic OHLC generator from price closes + realistic wicks/dojis
function buildRealisticSeries(closes: number[], seedOffset = 0): Candle[] {
  const out: Candle[] = []
  for (let i = 0; i < closes.length; i++) {
    const prev = i === 0 ? closes[0] + 2 : closes[i - 1]
    const c = closes[i]
    const o = prev
    const body = Math.abs(c - o)
    const hash = Math.abs(Math.sin((i + 1 + seedOffset) * 12.9898) * 43758.5453) % 1
    const hash2 = Math.abs(Math.sin((i + 7 + seedOffset) * 78.233) * 19341.123) % 1
    const upperWick = body < 1.5 ? 2 + hash * 6 : 1 + hash * (body * 0.65 + 4)
    const lowerWick = body < 1.5 ? 2 + hash2 * 6 : 1 + hash2 * (body * 0.75 + 4)
    const top = Math.min(o, c)
    const bot = Math.max(o, c)
    out.push({
      o,
      c,
      h: Math.max(8, top - upperWick),
      l: Math.min(222, bot + lowerWick),
    })
  }
  return out
}

// Realistic XAUUSD BUY: range -> selloff -> liquidity sweep wick -> doji base -> impulse -> pullback -> TP1 -> consolidation -> TP2
const XAU_REAL_CANDLES = buildRealisticSeries([
  112, 118, 121, 121, 116, 111, 113, 119, 134, 134, 127, 131, 116, 108, 115, 115,
  106, 120, 128, 144, 145, 146, 145, 149, 166, 178, 190, 188, 189, 174, 185, 184,
  176, 168, 168, 173, 170, 160, 146, 141, 142, 134, 118, 112, 115, 98, 86, 89,
  74, 66, 54, 46,
], 1)

// Realistic USDJPY BUY: chop -> dip into demand -> retest -> stairstep breakout
const JPY_REAL_CANDLES = buildRealisticSeries([
  138, 142, 139, 144, 148, 147, 152, 158, 156, 162, 168, 166, 172, 179, 177, 170,
  174, 164, 158, 162, 154, 150, 153, 146, 148, 138, 132, 136, 128, 122, 125, 118,
  112, 116, 108, 102, 106, 98, 92, 95, 86, 80, 82, 74, 66, 68, 60, 52,
], 4)

// Realistic GBPUSD SELL: rally -> double-top sweep -> breakdown -> retest -> selloff
const GBP_REAL_CANDLES = buildRealisticSeries([
  122, 116, 112, 115, 108, 102, 104, 96, 88, 91, 82, 74, 76, 68, 62, 64,
  58, 54, 60, 56, 64, 72, 68, 78, 86, 84, 94, 90, 102, 110, 106, 118,
  124, 122, 134, 140, 136, 148, 154, 150, 162, 168, 164, 174, 180, 176, 186, 192,
], 9)

function RealTraxoChart({
  candles,
  visibleCount,
  entryY,
  slY,
  tp1Y,
  tp2Y,
  entryBarIdx,
  symbol,
  tf,
  direction,
  entryLabel,
  slLabel,
  tp1Label,
}: {
  candles: Candle[]
  visibleCount?: number
  entryY: number
  slY: number
  tp1Y: number
  tp2Y?: number
  entryBarIdx: number
  symbol?: string
  tf?: string
  direction?: 'BUY' | 'SELL'
  entryLabel?: string
  slLabel?: string
  tp1Label?: string
}) {
  const total = candles.length
  const shown = visibleCount != null ? candles.slice(0, visibleCount) : candles
  const hasTp2 = tp2Y != null

  const slTop = Math.min(entryY, slY)
  const slH = Math.max(6, Math.abs(slY - entryY))
  const tp1Top = Math.min(entryY, tp1Y)
  const tp1H = Math.max(6, Math.abs(tp1Y - entryY))
  const tp2Top = hasTp2 ? Math.min(tp1Y, tp2Y!) : 0
  const tp2H = hasTp2 ? Math.max(6, Math.abs(tp2Y! - tp1Y)) : 0

  const lastCandle = shown[shown.length - 1]
  const liveY = lastCandle ? lastCandle.c : entryY
  const liveBull = lastCandle ? lastCandle.c <= lastCandle.o : true

  // Shared SVG renderer supporting both full desktop width (680x236) and zoomed crisp mobile width (380x236)
  const renderSvg = (W: number, H: number, sliceStart: number, isMobile: boolean) => {
    const mobileTotal = Math.max(1, total - sliceStart)
    const mobileShown = shown.slice(sliceStart)
    const step = W / mobileTotal
    const adjEntryIdx = Math.max(0, entryBarIdx - sliceStart)
    const zoneStartX = adjEntryIdx * step
    const zoneW = Math.max(44, W - zoneStartX)
    const fontSz = isMobile ? 11 : 10
    const tagW = isMobile ? 46 : 42
    const tagH = isMobile ? 17 : 15

    return (
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className={
          isMobile
            ? 'w-full h-[236px] block sm:hidden select-none'
            : 'w-full h-[260px] hidden sm:block select-none'
        }
      >
        {/* Crisp Chart Grid */}
        {[38, 78, 118, 158, 198].map((y) => (
          <line key={`h-${y}`} x1="0" y1={y} x2={W} y2={y} stroke="rgba(255,255,255,0.05)" />
        ))}
        {(isMobile ? [76, 152, 228, 304] : [85, 170, 255, 340, 425, 510, 595]).map((x) => (
          <line key={`v-${x}`} x1={x} y1="0" x2={x} y2={H} stroke="rgba(255,255,255,0.04)" />
        ))}

        {/* Shaded Risk / Reward Position Zones */}
        {shown.length > entryBarIdx && (
          <>
            <rect
              x={zoneStartX}
              y={slTop}
              width={zoneW}
              height={slH}
              fill="rgba(248, 113, 113, 0.16)"
              stroke="rgba(248, 113, 113, 0.50)"
              strokeWidth={isMobile ? '1.2' : '1'}
            />
            <rect
              x={W - tagW - 4}
              y={Math.max(4, Math.min(H - tagH - 4, slY - tagH / 2))}
              width={tagW}
              height={tagH}
              rx="4"
              fill="#18181B"
              stroke="rgba(248,113,113,0.55)"
              strokeWidth="0.9"
            />
            <text
              x={W - tagW / 2 - 4}
              y={Math.max(4, Math.min(H - tagH - 4, slY - tagH / 2)) + tagH * 0.72}
              textAnchor="middle"
              fill="#F87171"
              fontSize={fontSz}
              fontWeight="700"
              fontFamily="monospace"
            >
              SL
            </text>

            <rect
              x={zoneStartX}
              y={tp1Top}
              width={zoneW}
              height={tp1H}
              fill="rgba(52, 211, 153, 0.17)"
              stroke="rgba(52, 211, 153, 0.52)"
              strokeWidth={isMobile ? '1.2' : '1'}
            />
            <rect
              x={W - tagW - 4}
              y={Math.max(4, Math.min(H - tagH - 4, tp1Y - tagH / 2))}
              width={tagW}
              height={tagH}
              rx="4"
              fill="#18181B"
              stroke="rgba(52,211,153,0.55)"
              strokeWidth="0.9"
            />
            <text
              x={W - tagW / 2 - 4}
              y={Math.max(4, Math.min(H - tagH - 4, tp1Y - tagH / 2)) + tagH * 0.72}
              textAnchor="middle"
              fill="#34D399"
              fontSize={fontSz}
              fontWeight="700"
              fontFamily="monospace"
            >
              TP1
            </text>

            {hasTp2 && (
              <>
                <rect
                  x={zoneStartX}
                  y={tp2Top}
                  width={zoneW}
                  height={tp2H}
                  fill="rgba(228, 228, 231, 0.08)"
                  stroke="rgba(228, 228, 231, 0.36)"
                  strokeWidth={isMobile ? '1.1' : '0.9'}
                  strokeDasharray="4 3"
                />
                <rect
                  x={W - tagW - 4}
                  y={Math.max(4, Math.min(H - tagH - 4, tp2Y! - tagH / 2))}
                  width={tagW}
                  height={tagH}
                  rx="4"
                  fill="#18181B"
                  stroke="rgba(228,228,231,0.4)"
                  strokeWidth="0.9"
                />
                <text
                  x={W - tagW / 2 - 4}
                  y={Math.max(4, Math.min(H - tagH - 4, tp2Y! - tagH / 2)) + tagH * 0.72}
                  textAnchor="middle"
                  fill="#E4E4E7"
                  fontSize={fontSz}
                  fontWeight="700"
                  fontFamily="monospace"
                >
                  TP2
                </text>
              </>
            )}

            <line
              x1={zoneStartX}
              y1={entryY}
              x2={W}
              y2={entryY}
              stroke="#E4E4E7"
              strokeWidth={isMobile ? '1.5' : '1.25'}
            />
            <rect
              x={Math.max(4, zoneStartX + 4)}
              y={Math.max(4, entryY - tagH - 3)}
              width={isMobile ? 54 : 48}
              height={tagH}
              rx="4"
              fill="#18181B"
              stroke="rgba(228,228,231,0.45)"
              strokeWidth="0.9"
            />
            <text
              x={Math.max(4, zoneStartX + 4) + (isMobile ? 27 : 24)}
              y={Math.max(4, entryY - tagH - 3) + tagH * 0.72}
              textAnchor="middle"
              fill="#FAFAFA"
              fontSize={fontSz - 0.5}
              fontWeight="700"
              fontFamily="monospace"
            >
              ENTRY
            </text>
          </>
        )}

        {/* Live Price Horizontal Guide */}
        <line
          x1="0"
          y1={liveY}
          x2={W}
          y2={liveY}
          stroke={liveBull ? 'rgba(52,211,153,0.55)' : 'rgba(248,113,113,0.55)'}
          strokeWidth={isMobile ? '1.2' : '1'}
          strokeDasharray="3 3"
        />

        {/* Bold, High-Definition OHLC Candlesticks */}
        {mobileShown.map((c, i) => {
          const x = i * step + step * 0.5
          const bull = c.c <= c.o
          const bodyTop = Math.min(c.o, c.c)
          const bodyH = Math.max(isMobile ? 3 : 2, Math.abs(c.c - c.o))
          const bodyW = isMobile ? Math.max(8, step * 0.64) : Math.max(5.5, step * 0.62)
          const color = bull ? '#34D399' : '#F87171'
          return (
            <g key={i}>
              <line
                x1={x}
                y1={c.h}
                x2={x}
                y2={c.l}
                stroke={color}
                strokeWidth={isMobile ? '1.75' : '1.25'}
              />
              <rect
                x={x - bodyW / 2}
                y={bodyTop}
                width={bodyW}
                height={bodyH}
                rx="1.2"
                fill={color}
              />
            </g>
          )
        })}
      </svg>
    )
  }

  // On mobile, zoom in cleanly around the signal entry bar so candles are 2x larger and crystal clear
  const mobileSliceStart = Math.max(0, Math.min(total - 20, entryBarIdx - 5))

  return (
    <div className="rounded-xl bg-[#0A0A0D] border border-white/[0.08] overflow-hidden">
      {(symbol || entryLabel) && (
        <div className="px-3 py-2 border-b border-white/[0.06] flex items-center justify-between gap-2 text-[11px] font-mono">
          <div className="flex items-center gap-2 min-w-0">
            {symbol && <span className="font-semibold text-[#FAFAFA]">{symbol}</span>}
            {tf && <span className="text-[#71717A]">{tf}</span>}
            {direction && (
              <span className={direction === 'BUY' ? 'text-[#34D399] font-semibold' : 'text-[#F87171] font-semibold'}>
                {direction}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2.5 text-[10.5px] text-[#A1A1AA] shrink-0">
            {entryLabel && <span>E {entryLabel}</span>}
            {slLabel && <span className="text-[#F87171]">SL {slLabel}</span>}
            {tp1Label && <span className="text-[#34D399] hidden xs:inline sm:inline">TP {tp1Label}</span>}
          </div>
        </div>
      )}
      <div className="px-1.5 py-2 sm:px-2">
        {renderSvg(380, 236, mobileSliceStart, true)}
        {renderSvg(680, 236, 0, false)}
      </div>
    </div>
  )
}

/* -------------------------------------------------------------------------- */
/* 1. SIGNAL GENERATION ENGINE (Realistic 52-Bar Chart, Zero Cards)           */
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
    candles: XAU_REAL_CANDLES,
    entryBarIdx: 32,
    entryY: 162,
    slY: 196,
    tp1Y: 96,
    tp2Y: 46,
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
    candles: JPY_REAL_CANDLES,
    entryBarIdx: 17,
    entryY: 158,
    slY: 186,
    tp1Y: 96,
    tp2Y: 52,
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
    candles: GBP_REAL_CANDLES,
    entryBarIdx: 20,
    entryY: 72,
    slY: 44,
    tp1Y: 138,
    tp2Y: 188,
  },
]

export function LiveSignalEngineDemo() {
  const [selectedIdx, setSelectedIdx] = useState(0)

  useEffect(() => {
    const t = setInterval(() => setSelectedIdx((p) => (p + 1) % LIVE_SETUPS.length), 5200)
    return () => clearInterval(t)
  }, [])

  const active = LIVE_SETUPS[selectedIdx]

  return (
    <div className="w-full font-sans select-none space-y-5">
      <div className="flex items-center justify-between gap-3 border-b border-white/[0.08]">
        <div className="flex-1 min-w-0 overflow-x-auto no-scrollbar">
          <div className="flex items-center gap-5 sm:gap-6 min-w-max pr-4">
            {LIVE_SETUPS.map((s, idx) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setSelectedIdx(idx)}
                className={`flex items-center gap-2 text-xs sm:text-sm pb-3 border-b-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer touch-manipulation ${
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
        </div>
        <span className="text-xs text-[#A1A1AA] hidden sm:inline shrink-0 pb-3">{active.session}</span>
      </div>

      <RealTraxoChart
        candles={active.candles}
        entryBarIdx={active.entryBarIdx}
        entryY={active.entryY}
        slY={active.slY}
        tp1Y={active.tp1Y}
        tp2Y={active.tp2Y}
        symbol={active.symbol}
        tf={active.tf}
        direction={active.direction as 'BUY' | 'SELL'}
        entryLabel={active.entry}
        slLabel={active.sl}
        tp1Label={active.tp1}
      />

      <div className="grid grid-cols-2 sm:grid-cols-5 gap-4 pt-3 border-t border-white/[0.07]">
        <div>
          <div className="text-[11px] text-[#71717A]">Signal</div>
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
/* 2. AUTONOMOUS AUTO-TRADER (Always-On Live Animation — NO Toggle Button!)   */
/* -------------------------------------------------------------------------- */

export function AutoTraderTpDemo() {
  const [venue, setVenue] = useState<'ctrader' | 'paper'>('ctrader')
  const [bar, setBar] = useState(33)

  useEffect(() => {
    const t = setInterval(() => {
      setBar((prev) => (prev >= XAU_REAL_CANDLES.length ? 30 : prev + 1))
    }, 340)
    return () => clearInterval(t)
  }, [])

  const isLocked = bar >= 33
  const progressRatio = Math.max(0, Math.min(1, (bar - 32) / (XAU_REAL_CANDLES.length - 32)))
  const livePnl = isLocked ? `+$${(progressRatio * 142.8).toFixed(2)}` : '$0.00'

  return (
    <div className="w-full font-sans select-none space-y-5">
      {/* Venue Switcher Only — Zero On/Off Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-3 border-b border-white/[0.08]">
        <div className="flex items-center gap-3">
          <MarketBadgeIcon symbol="XAUUSD" />
          <span className="text-sm font-semibold text-[#F4F4F5]">XAUUSD · 5m</span>
          <span className="text-xs font-mono text-[#34D399]">
            {isLocked ? 'Auto-Executed · Locked In' : 'Scanning Setup…'}
          </span>
        </div>

        <div className="flex items-center gap-5 text-xs">
          <button
            type="button"
            onClick={() => setVenue('ctrader')}
            className={`flex items-center gap-2 pb-1 -mb-[13px] border-b-2 transition-colors ${
              venue === 'ctrader'
                ? 'border-[#E4E4E7] text-[#F4F4F5] font-medium'
                : 'border-transparent text-[#71717A] hover:text-[#D4D4D8]'
            }`}
          >
            <CTraderLogo className="w-4 h-4" />
            <span>cTrader</span>
          </button>
          <button
            type="button"
            onClick={() => setVenue('paper')}
            className={`flex items-center gap-2 pb-1 -mb-[13px] border-b-2 transition-colors ${
              venue === 'paper'
                ? 'border-[#E4E4E7] text-[#F4F4F5] font-medium'
                : 'border-transparent text-[#71717A] hover:text-[#D4D4D8]'
            }`}
          >
            <img src="/brand/traxo-mark.png" alt="TRAXO Paper" className="w-4 h-4 object-contain" />
            <span>TRAXO Paper</span>
          </button>
        </div>
      </div>

      <RealTraxoChart
        candles={XAU_REAL_CANDLES}
        visibleCount={bar}
        entryBarIdx={32}
        entryY={162}
        slY={196}
        tp1Y={96}
        tp2Y={46}
      />

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-3 border-t border-white/[0.07] text-xs">
        <div>
          <div className="text-[#71717A]">Routed To</div>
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
          <div className="text-[#71717A]">Auto Lot Size</div>
          <div className="text-[#E4E4E7] font-mono mt-0.5">0.10 lots ($50 risk)</div>
        </div>
        <div>
          <div className="text-[#71717A]">Execution Speed</div>
          <div className="text-[#E4E4E7] font-mono mt-0.5">148ms Direct Fill</div>
        </div>
        <div>
          <div className="text-[#71717A]">Floating P&amp;L</div>
          <div className="text-[#34D399] font-mono font-semibold mt-0.5">{livePnl}</div>
        </div>
      </div>
    </div>
  )
}

/* -------------------------------------------------------------------------- */
/* 3. DIRECT BROKER CONNECTIVITY (Zero Cards, Real Official Broker Logos)     */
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
/* 4. GUARDED VS RAW VISUAL EXECUTION FILTER PIPELINE                         */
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
/* 5. AUTOMATED CALENDAR JOURNAL                                              */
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
/* 6. BAR-BY-BAR TRADE REPLAY (Realistic 52-Bar Chart + Pro Transport Dock)   */
/* -------------------------------------------------------------------------- */

export function TradeReplayDemo() {
  const [playing, setPlaying] = useState(true)
  const [speed, setSpeed] = useState<1 | 2 | 4>(2)
  const [bar, setBar] = useState(26)

  const total = XAU_REAL_CANDLES.length

  useEffect(() => {
    if (!playing) return
    const ms = speed === 4 ? 180 : speed === 2 ? 360 : 650
    const t = setInterval(() => {
      setBar((prev) => (prev >= total ? 18 : prev + 1))
    }, ms)
    return () => clearInterval(t)
  }, [playing, speed, total])

  const stageLabel =
    bar >= 50
      ? 'TP2 Completed (+2.4R)'
      : bar >= 44
        ? 'TP1 Hit (+1.0R)'
        : bar >= 32
          ? 'In Trade · Unfolding'
          : 'Pre-Entry Structure'

  return (
    <div className="w-full font-sans select-none space-y-5">
      <div className="flex items-center justify-between pb-3 border-b border-white/[0.08] text-xs">
        <div className="flex items-center gap-2.5">
          <MarketBadgeIcon symbol="XAUUSD" />
          <span className="font-semibold text-[#F4F4F5]">XAUUSD · 5m Replay</span>
        </div>
        <span className="font-mono text-[#34D399]">{stageLabel}</span>
      </div>

      <RealTraxoChart
        candles={XAU_REAL_CANDLES}
        visibleCount={bar}
        entryBarIdx={32}
        entryY={162}
        slY={196}
        tp1Y={96}
        tp2Y={46}
      />

      {/* Sleek Pro Replay Transport Dock */}
      <div className="pt-3 border-t border-white/[0.08] flex flex-wrap items-center justify-between gap-4">
        <div className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.04] border border-white/[0.1] px-2 py-1">
          <button
            type="button"
            onClick={() => setBar((b) => Math.max(10, b - 1))}
            className="w-7 h-7 rounded-full hover:bg-white/[0.08] text-[#D4D4D8] hover:text-white flex items-center justify-center transition-colors"
            title="Step back 1 bar"
          >
            <PiSkipBackFill className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setPlaying((p) => !p)}
            className="h-7 px-3.5 rounded-full bg-[#F4F4F5] text-[#09090B] text-[11.5px] font-semibold inline-flex items-center gap-1.5 hover:bg-white transition-colors"
          >
            {playing ? <PiPauseFill className="w-3 h-3" /> : <PiPlayFill className="w-3 h-3" />}
            {playing ? 'Pause' : 'Play'}
          </button>
          <button
            type="button"
            onClick={() => setBar((b) => (b >= total ? 18 : b + 1))}
            className="w-7 h-7 rounded-full hover:bg-white/[0.08] text-[#D4D4D8] hover:text-white flex items-center justify-center transition-colors"
            title="Step forward 1 bar"
          >
            <PiSkipForwardFill className="w-3.5 h-3.5" />
          </button>
          <span className="w-px h-4 bg-white/[0.1] mx-1" />
          {([1, 2, 4] as const).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setSpeed(s)}
              className={`px-2 py-0.5 rounded-full text-[11px] font-mono transition-colors ${
                speed === s ? 'bg-white/[0.14] text-white font-semibold' : 'text-[#71717A] hover:text-[#D4D4D8]'
              }`}
            >
              {s}x
            </button>
          ))}
        </div>

        {/* Interactive Scrubber */}
        <div className="flex-1 min-w-[160px] flex items-center gap-3">
          <input
            type="range"
            min={10}
            max={total}
            value={bar}
            onChange={(e) => {
              setPlaying(false)
              setBar(Number(e.target.value))
            }}
            className="w-full accent-[#E4E4E7] h-1 bg-white/[0.1] rounded-full cursor-pointer"
          />
          <span className="text-[11px] font-mono text-[#A1A1AA] tabular-nums shrink-0">
            {bar}/{total}
          </span>
        </div>
      </div>
    </div>
  )
}

/* -------------------------------------------------------------------------- */
/* 7. TRAXO AI ORB SHOWCASE (Clean Visual Page-to-Page Guide — Zero Raw Routes) */
/* -------------------------------------------------------------------------- */

const AI_PAGES = [
  {
    id: 'terminal',
    tab: 'Connect Broker',
    pageTitle: 'Broker Connections',
    prompt: '“How do I connect my live broker?”',
    reply: 'Opened Broker Connections and highlighted Connect cTrader — click to link via OAuth 2.0.',
    rows: [
      { label: 'cTrader Open API', detail: 'FxPro · Fusion Markets · IC Markets · Pepperstone', lit: false },
      { label: 'Connect cTrader (LIVE / DEMO)', detail: 'One-click OAuth 2.0 · Zero passwords stored', lit: true },
      { label: 'Auto-Routing Status', detail: 'Syncs balance & open positions automatically', lit: false },
    ],
  },
  {
    id: 'strategies',
    tab: 'Auto-Trader',
    pageTitle: 'Strategies',
    prompt: '“Where do I turn on Auto-Trader?”',
    reply: 'Jumped to Strategies and highlighted Auto-Trader — click to arm autonomous execution.',
    rows: [
      { label: 'Auto-Trader', detail: 'Arm autonomous execution & view live equity', lit: true },
      { label: 'Feedback Engine', detail: 'Adaptive engine tuning & calibration status', lit: false },
      { label: 'TRAXO Strategies', detail: 'Personal trade history per strategy', lit: false },
    ],
  },
  {
    id: 'paper',
    tab: 'TRAXO Paper',
    pageTitle: 'TRAXO Paper & Capital',
    prompt: '“How do I set up a virtual balance?”',
    reply: 'Switched to TRAXO Paper & Capital and highlighted Starting Capital — set any balance to practice.',
    rows: [
      { label: 'TRAXO Paper Engine', detail: 'Internal simulation · Dynamic TP1/BE/TP2 exits', lit: false },
      { label: 'Starting Capital / Reset Desk', detail: 'Set virtual equity ($10k – $100k) in one click', lit: true },
      { label: 'Risk & Guardrails', detail: 'Choose Guarded or RAW execution mode', lit: false },
    ],
  },
]

function SilverTraxoOrb({ sizeClass = 'w-11 h-11', markClass = 'w-5 h-5' }: { sizeClass?: string; markClass?: string }) {
  return (
    <div
      className={`${sizeClass} rounded-full flex items-center justify-center shrink-0`}
      style={{
        background:
          'radial-gradient(circle at 30% 26%, #FFFFFF 0%, #E4E4E7 28%, #A1A1AA 60%, #27272A 100%)',
        boxShadow:
          '0 8px 24px rgba(0,0,0,0.7), inset 0 1px 2px rgba(255,255,255,0.85), 0 0 22px rgba(228,228,231,0.28)',
      }}
    >
      <img
        src="/TRAXO-icon.png"
        alt="TRAXO"
        draggable={false}
        className={`${markClass} object-contain select-none pointer-events-none opacity-75`}
        style={{
          filter: 'brightness(0) drop-shadow(0 1px 0 rgba(255,255,255,0.65))',
        }}
      />
    </div>
  )
}

export function TraxoAIOrbDemo() {
  const [pageIdx, setPageIdx] = useState(0)

  useEffect(() => {
    const t = setInterval(() => setPageIdx((p) => (p + 1) % AI_PAGES.length), 4600)
    return () => clearInterval(t)
  }, [])

  const cur = AI_PAGES[pageIdx]

  return (
    <div className="w-full font-sans select-none space-y-5">
      {/* Compact Prompt Selector + Live AI Answer */}
      <div className="flex items-start gap-3.5 pb-4 border-b border-white/[0.08]">
        <motion.div
          animate={{ y: [0, -3, 0] }}
          transition={{ duration: 3.6, repeat: Infinity, ease: 'easeInOut' }}
        >
          <SilverTraxoOrb sizeClass="w-10 h-10" markClass="w-5 h-5" />
        </motion.div>

        <div className="flex-1 min-w-0 space-y-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {AI_PAGES.map((p, i) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setPageIdx(i)}
                className={`px-3 py-1 rounded-full text-[11px] font-medium transition-colors border ${
                  i === pageIdx
                    ? 'bg-[#F4F4F5] text-[#09090B] border-white/20'
                    : 'bg-transparent text-[#A1A1AA] border-white/[0.12] hover:text-white hover:border-white/[0.26]'
                }`}
              >
                {p.tab}
              </button>
            ))}
          </div>

          <AnimatePresence mode="wait">
            <motion.div
              key={cur.id}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.2 }}
              className="space-y-1"
            >
              <div className="text-sm font-medium text-[#F4F4F5]">{cur.prompt}</div>
              <p className="text-xs text-[#A1A1AA] leading-relaxed">{cur.reply}</p>
            </motion.div>
          </AnimatePresence>
        </div>
      </div>

      {/* Live Mini-Screen Transition: Shows TRAXO Jumping to the Page & Highlighting the Exact Button */}
      <div className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <span className="text-xs font-medium text-[#E4E4E7]">{cur.pageTitle}</span>
          <span className="text-[11px] text-[#71717A]">Guided automatically</span>
        </div>

        <AnimatePresence mode="wait">
          <motion.div
            key={cur.id}
            initial={{ opacity: 0, x: 14 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -14 }}
            transition={{ duration: 0.26 }}
            className="space-y-2"
          >
            {cur.rows.map((row) => (
              <div
                key={row.label}
                className={`py-3 px-4 rounded-xl flex items-center justify-between gap-4 transition-all ${
                  row.lit
                    ? 'border border-[#F4F4F5]/85 shadow-[0_0_0_4px_rgba(244,244,245,0.10),0_0_24px_rgba(255,255,255,0.16)]'
                    : 'border border-white/[0.06] opacity-45'
                }`}
              >
                <div className="min-w-0">
                  <div className="text-sm font-medium text-[#F4F4F5]">{row.label}</div>
                  <div className="text-xs text-[#8E8E93] truncate mt-0.5">{row.detail}</div>
                </div>
                {row.lit && (
                  <span className="text-[11px] font-medium text-[#F4F4F5] shrink-0">
                    Click here
                  </span>
                )}
              </div>
            ))}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  )
}

/* -------------------------------------------------------------------------- */
/* 8. AI TRADING CALENDAR (Simple, Plain-English Day & Session Guide)         */
/* -------------------------------------------------------------------------- */

const REGIME_DEMO_DAYS: Array<{
  id: string
  tab: string
  verdict: string
  action: string
  summary: string
  sessions: Array<{ name: string; window: string; status: 'Best Time' | 'Be Careful' | 'Skip'; fill: number }>
}> = [
  {
    id: 'good-day',
    tab: 'Good Day to Trade',
    verdict: 'TRADE NORMALLY',
    action: 'Normal Risk · Guarded Mode',
    summary:
      'Clean mid-week market with strong volume and no major news traps. Great conditions for Gold and Forex majors.',
    sessions: [
      { name: 'Morning (London)', window: '09:00 – 12:00', status: 'Best Time', fill: 80 },
      { name: 'Afternoon (New York)', window: '13:00 – 17:00', status: 'Best Time', fill: 96 },
      { name: 'Late Night (Asia)', window: '22:00 – 05:00', status: 'Skip', fill: 20 },
    ],
  },
  {
    id: 'holiday-week',
    tab: 'Slow Holiday Week',
    verdict: 'SIT OUT TODAY',
    action: 'Pause Auto-Trader or Paper Only',
    summary:
      'Banks are winding down for the holidays. Thin volume causes random spikes that hit stop-losses—best to protect your capital.',
    sessions: [
      { name: 'Morning (London)', window: '09:00 – 12:00', status: 'Skip', fill: 22 },
      { name: 'Afternoon (New York)', window: '13:00 – 17:00', status: 'Be Careful', fill: 45 },
      { name: 'Late Night (Asia)', window: '22:00 – 05:00', status: 'Skip', fill: 14 },
    ],
  },
  {
    id: 'news-day',
    tab: 'Big News Day',
    verdict: 'WAIT FOR NEWS TO PASS',
    action: 'Half Risk · Avoid Release Hour',
    summary:
      'Major US jobs report drops today. Skip the chaotic release hour and let TRAXO trade once direction settles.',
    sessions: [
      { name: 'Morning (London)', window: '09:00 – 12:00', status: 'Be Careful', fill: 52 },
      { name: 'Afternoon (Post-News NY)', window: '14:00 – 17:00', status: 'Best Time', fill: 84 },
      { name: 'Late Night (Weekend Close)', window: '19:00 – 23:00', status: 'Skip', fill: 18 },
    ],
  },
]

export function RegimeCalendarDemo() {
  const [dayIdx, setDayIdx] = useState(0)

  useEffect(() => {
    const t = setInterval(() => setDayIdx((p) => (p + 1) % REGIME_DEMO_DAYS.length), 5200)
    return () => clearInterval(t)
  }, [])

  const cur = REGIME_DEMO_DAYS[dayIdx]

  return (
    <div className="w-full font-sans select-none space-y-5">
      {/* Simple Scenario Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-white/[0.08]">
        <div className="flex flex-wrap items-center gap-1.5">
          {REGIME_DEMO_DAYS.map((d, i) => (
            <button
              key={d.id}
              type="button"
              onClick={() => setDayIdx(i)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-medium transition-colors border ${
                i === dayIdx
                  ? 'bg-[#F4F4F5] text-[#09090B] border-white/20'
                  : 'bg-transparent text-[#A1A1AA] border-white/[0.12] hover:text-white hover:border-white/[0.26]'
              }`}
            >
              {d.tab}
            </button>
          ))}
        </div>
        <span className="text-[11px] font-mono text-[#71717A]">TRAXO AI Verdict</span>
      </div>

      <AnimatePresence mode="wait">
        <motion.div
          key={cur.id}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.22 }}
          className="space-y-4"
        >
          {/* Plain-English Verdict Card */}
          <div className="rounded-xl bg-[#111114] border border-white/[0.07] p-5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm sm:text-base font-semibold tracking-tight text-[#FAFAFA]">
                {cur.verdict}
              </span>
              <span className="text-xs font-mono text-[#A1A1AA]">{cur.action}</span>
            </div>
            <p className="text-sm text-[#A1A1AA] leading-relaxed">{cur.summary}</p>
          </div>

          {/* Clean 3-Session Guide */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {cur.sessions.map((s) => {
              const barColor =
                s.status === 'Best Time'
                  ? 'bg-[#F4F4F5]'
                  : s.status === 'Be Careful'
                    ? 'bg-[#71717A]'
                    : 'bg-[#3F3F46]'
              const statusColor =
                s.status === 'Best Time'
                  ? 'text-[#FAFAFA]'
                  : s.status === 'Be Careful'
                    ? 'text-[#A1A1AA]'
                    : 'text-[#71717A]'
              return (
                <div
                  key={s.name}
                  className="rounded-xl bg-[#111114] border border-white/[0.07] p-4 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-[#E4E4E7]">{s.name}</span>
                  </div>
                  <div className="text-[11px] font-mono text-[#71717A]">{s.window}</div>
                  <div className="h-1.5 w-full rounded-full bg-white/[0.06] overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${barColor}`}
                      style={{ width: `${s.fill}%` }}
                    />
                  </div>
                  <div className={`text-xs font-medium ${statusColor}`}>{s.status}</div>
                </div>
              )
            })}
          </div>
        </motion.div>
      </AnimatePresence>
    </div>
  )
}

/* -------------------------------------------------------------------------- */
/* 9. TRAXO NATIVE BRIDGE (MT5 & cTrader — Strict Obsidian & Silver Craft)    */
/* -------------------------------------------------------------------------- */

function ExnessMonoMark({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <rect x="2" y="2" width="20" height="20" rx="5" stroke="currentColor" strokeWidth="1.4" opacity="0.45" />
      <path d="M6.5 9.2h4.2M6.5 12h3.4M6.5 14.8h4.2" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M13.3 9.2l4.2 5.6M17.5 9.2l-4.2 5.6" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  )
}

function MT5MonoMark({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <polygon points="12,2.5 20.5,7.3 20.5,16.7 12,21.5 3.5,16.7 3.5,7.3" stroke="currentColor" strokeWidth="1.4" opacity="0.5" />
      <path d="M8.5 15.2V8.8l3.5 3.4 3.5-3.4v6.4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function CTraderMonoMark({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path
        d="M17.2 8.1A6.6 6.6 0 1 0 17.2 15.9"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <circle cx="13.2" cy="12" r="2.1" fill="currentColor" />
    </svg>
  )
}

function FxProMonoMark({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <rect x="2.5" y="4" width="19" height="16" rx="3.5" stroke="currentColor" strokeWidth="1.4" opacity="0.45" />
      <path d="M7 15V9h4.2M7 12h3.2" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M13.5 9.8l3.5 5.2M17 9.8l-3.5 5.2" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  )
}

function ICMarketsMonoMark({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path d="M5.5 7v10" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M16.8 8.3A5.2 5.2 0 1 0 16.8 15.7" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <circle cx="18.8" cy="12" r="1.2" fill="currentColor" opacity="0.7" />
    </svg>
  )
}

const BRIDGE_COMPAT_LOGOS = [
  { id: 'exness', label: 'Exness', Mark: ExnessMonoMark },
  { id: 'mt5', label: 'MetaTrader 5', Mark: MT5MonoMark },
  { id: 'ctrader', label: 'cTrader', Mark: CTraderMonoMark },
  { id: 'fxpro', label: 'FxPro', Mark: FxProMonoMark },
  { id: 'icmarkets', label: 'IC Markets', Mark: ICMarketsMonoMark },
] as const

type BridgePlatformId = 'mt5' | 'ctrader'

interface BridgeTelemetryStep {
  step: string
  title: string
  detail: string
  badge: string
}

interface BridgePlatformConfig {
  id: BridgePlatformId
  tabLabel: string
  bridgeKey: string
  terminalTitle: string
  terminalSubtitle: string
  latency: string
  symbolMapped: string
  steps: BridgeTelemetryStep[]
}

const BRIDGE_PLATFORMS: Record<BridgePlatformId, BridgePlatformConfig> = {
  mt5: {
    id: 'mt5',
    tabLabel: 'MetaTrader 5 (Exness)',
    bridgeKey: 'traxo_br_8f2a...91d',
    terminalTitle: 'Local MT5 Terminal',
    terminalSubtitle: 'Exness-MT5Real7 · EA Active',
    latency: '14ms',
    symbolMapped: 'XAUUSD → XAUUSDm',
    steps: [
      {
        step: '01',
        title: 'Account & Environment Verified',
        detail: 'Exness MT5 · Account #841022 · Suffix "m"',
        badge: 'LOCKED',
      },
      {
        step: '02',
        title: 'Live Broker Spread Checked',
        detail: 'Bid/Ask verified · Spread 0.8p · F01 Pass',
        badge: 'VERIFIED',
      },
      {
        step: '03',
        title: 'Idempotent Order Filled',
        detail: 'Unique commandId locked · SL/TP attached · 0 duplicates',
        badge: 'FILLED',
      },
    ],
  },
  ctrader: {
    id: 'ctrader',
    tabLabel: 'cTrader Desktop (FxPro)',
    bridgeKey: 'traxo_br_4c9e...3a7',
    terminalTitle: 'Local cTrader Terminal',
    terminalSubtitle: 'FxPro-Live · Bridge cBot',
    latency: '11ms',
    symbolMapped: 'XAUUSD → XAUUSD',
    steps: [
      {
        step: '01',
        title: 'Account & Environment Verified',
        detail: 'FxPro cTrader · Account #519408 · Live cBot',
        badge: 'LOCKED',
      },
      {
        step: '02',
        title: 'Live Broker Spread Checked',
        detail: 'Bid/Ask verified · Spread 0.6p · F01 Pass',
        badge: 'VERIFIED',
      },
      {
        step: '03',
        title: 'Idempotent Order Filled',
        detail: 'Unique commandId locked · SL/TP attached · 0 duplicates',
        badge: 'FILLED',
      },
    ],
  },
}

function SilverPulseRail({ delay = 0 }: { delay?: number }) {
  return (
    <div className="hidden md:flex items-center justify-center relative h-6 w-full">
      <div className="w-full h-px bg-white/[0.12] relative overflow-hidden">
        <motion.div
          className="absolute top-1/2 -translate-y-1/2 h-[2px] w-12 rounded-full"
          style={{
            background:
              'linear-gradient(90deg, rgba(244,244,245,0) 0%, rgba(244,244,245,0.95) 55%, rgba(255,255,255,1) 100%)',
            boxShadow: '0 0 10px rgba(244,244,245,0.65)',
          }}
          initial={{ x: '-120%' }}
          animate={{ x: '260%' }}
          transition={{
            duration: 1.9,
            delay,
            repeat: Infinity,
            repeatDelay: 0.9,
            ease: 'easeInOut',
          }}
        />
      </div>
      <div className="w-1.5 h-1.5 rounded-full bg-[#E4E4E7]/70 shrink-0 -ml-1" />
    </div>
  )
}

function MobileSilverPulseRail({ delay = 0 }: { delay?: number }) {
  return (
    <div className="flex md:hidden justify-center py-0.5">
      <div className="w-px h-6 bg-white/[0.12] relative overflow-hidden">
        <motion.div
          className="absolute left-1/2 -translate-x-1/2 w-[2px] h-4 rounded-full bg-[#F4F4F5]"
          style={{ boxShadow: '0 0 8px rgba(244,244,245,0.65)' }}
          initial={{ y: '-120%' }}
          animate={{ y: '220%' }}
          transition={{
            duration: 1.6,
            delay,
            repeat: Infinity,
            repeatDelay: 0.8,
            ease: 'easeInOut',
          }}
        />
      </div>
    </div>
  )
}

export function NativeBridgeInteractiveDemo() {
  const [platform, setPlatform] = useState<BridgePlatformId>('mt5')
  const [stepIdx, setStepIdx] = useState(0)

  useEffect(() => {
    const t = setInterval(() => {
      setStepIdx((prev) => (prev + 1) % 3)
    }, 3200)
    return () => clearInterval(t)
  }, [platform])

  const active = BRIDGE_PLATFORMS[platform]
  const currentStep = active.steps[stepIdx]

  return (
    <div className="w-full font-sans select-none space-y-5">
      {/* Top Bar: 2-Tab Platform Switcher + Mapping Pill */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-white/[0.08]">
        <div className="flex flex-wrap items-center gap-2">
          {(['mt5', 'ctrader'] as const).map((id) => {
            const cfg = BRIDGE_PLATFORMS[id]
            const isActive = platform === id
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setPlatform(id)
                  setStepIdx(0)
                }}
                className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-medium transition-colors border cursor-pointer ${
                  isActive
                    ? 'bg-[#F4F4F5] text-[#09090B] border-[#F4F4F5]'
                    : 'bg-[#111114] text-[#A1A1AA] border-white/[0.1] hover:text-[#F4F4F5] hover:border-white/[0.24]'
                }`}
              >
                {id === 'mt5' ? (
                  <MT5MonoMark className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <CTraderMonoMark className="w-3.5 h-3.5 shrink-0" />
                )}
                <span>{cfg.tabLabel}</span>
              </button>
            )
          })}
        </div>

        <div className="flex items-center gap-2.5 text-[11px] font-mono text-[#71717A]">
          <span className="text-[#A1A1AA]">{active.symbolMapped}</span>
          <span className="text-white/20">·</span>
          <span>{active.latency}</span>
        </div>
      </div>

      {/* Animated 3-Node Execution Pipeline */}
      <div className="rounded-2xl bg-[#111114] border border-white/[0.08] p-5 sm:p-6 space-y-5">
        <div className="flex items-center justify-between text-[11px] font-mono uppercase tracking-[0.14em] text-[#71717A]">
          <span>Encrypted Dispatch Pipeline</span>
          <span className="text-[#A1A1AA]">Zero Password Custody</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-[1fr_52px_1fr_52px_1fr] items-center gap-1 md:gap-0">
          {/* Node 1: TRAXO Engine */}
          <div
            className={`rounded-xl bg-[#18181B] border p-4 transition-colors ${
              stepIdx === 0 ? 'border-[#E4E4E7]/45' : 'border-white/[0.08]'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-mono uppercase tracking-[0.14em] text-[#71717A]">
                Node 01
              </span>
              <span className="w-1.5 h-1.5 rounded-full bg-[#F4F4F5]" />
            </div>
            <div className="text-sm font-semibold text-[#F4F4F5] mt-2">TRAXO Engine</div>
            <div className="text-xs text-[#A1A1AA] mt-0.5 leading-snug">
              Risk-sized setup &amp; SL/TP
            </div>
          </div>

          <SilverPulseRail delay={0} />
          <MobileSilverPulseRail delay={0} />

          {/* Node 2: Encrypted Bridge */}
          <div
            className={`rounded-xl bg-[#18181B] border p-4 transition-colors ${
              stepIdx === 1 ? 'border-[#E4E4E7]/45' : 'border-white/[0.08]'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-mono uppercase tracking-[0.14em] text-[#71717A]">
                Node 02
              </span>
              <span className="text-[10px] font-mono text-[#A1A1AA]">TLS 1.3</span>
            </div>
            <div className="text-sm font-semibold text-[#F4F4F5] mt-2">Encrypted Bridge</div>
            <div className="text-[11px] font-mono text-[#A1A1AA] mt-0.5 truncate">
              {active.bridgeKey}
            </div>
          </div>

          <SilverPulseRail delay={0.65} />
          <MobileSilverPulseRail delay={0.55} />

          {/* Node 3: Local MT5 / cTrader Terminal */}
          <div
            className={`rounded-xl bg-[#18181B] border p-4 transition-colors ${
              stepIdx === 2 ? 'border-[#E4E4E7]/45' : 'border-white/[0.08]'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-mono uppercase tracking-[0.14em] text-[#71717A]">
                Node 03
              </span>
              {platform === 'mt5' ? (
                <MT5MonoMark className="w-3.5 h-3.5 text-[#E4E4E7]" />
              ) : (
                <CTraderMonoMark className="w-3.5 h-3.5 text-[#E4E4E7]" />
              )}
            </div>
            <div className="text-sm font-semibold text-[#F4F4F5] mt-2">{active.terminalTitle}</div>
            <div className="text-xs text-[#A1A1AA] mt-0.5 truncate">{active.terminalSubtitle}</div>
          </div>
        </div>

        {/* Live-Cycling 3-Step Monochrome Telemetry Card */}
        <div className="rounded-xl bg-[#09090B] border border-white/[0.08] p-4 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {active.steps.map((s, idx) => (
                <button
                  key={s.step}
                  type="button"
                  onClick={() => setStepIdx(idx)}
                  className={`px-2.5 py-1 rounded-md text-[10.5px] font-mono transition-colors border cursor-pointer ${
                    idx === stepIdx
                      ? 'bg-[#18181B] text-[#F4F4F5] border-white/[0.22]'
                      : 'bg-transparent text-[#71717A] border-white/[0.06] hover:text-[#D4D4D8]'
                  }`}
                >
                  Step {s.step}
                </button>
              ))}
            </div>
            <span className="text-[10.5px] font-mono uppercase tracking-[0.14em] text-[#71717A]">
              Live Bridge Safeguards
            </span>
          </div>

          <AnimatePresence mode="wait">
            <motion.div
              key={`${platform}-${currentStep.step}`}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.22 }}
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1"
            >
              <div className="space-y-1 min-w-0">
                <div className="flex items-center gap-2">
                  <PiCheckCircle className="w-4 h-4 text-[#E4E4E7] shrink-0" />
                  <span className="text-sm font-medium text-[#F4F4F5]">{currentStep.title}</span>
                </div>
                <p className="text-xs font-mono text-[#A1A1AA] pl-6 leading-relaxed">
                  {currentStep.detail}
                </p>
              </div>
              <span className="self-start sm:self-center shrink-0 px-2.5 py-1 rounded-md bg-[#18181B] border border-white/[0.12] text-[10.5px] font-mono tracking-[0.12em] text-[#E4E4E7]">
                {currentStep.badge}
              </span>
            </motion.div>
          </AnimatePresence>
        </div>
      </div>

      {/* Compatible Terminals & Brokers Bar */}
      <div className="rounded-xl bg-[#111114] border border-white/[0.07] px-4 py-3.5 space-y-3">
        <div className="text-[10.5px] font-mono uppercase tracking-[0.16em] text-[#71717A]">
          Compatible Terminals &amp; Brokers
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {BRIDGE_COMPAT_LOGOS.map(({ id, label, Mark }) => (
            <div
              key={id}
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#18181B] border border-white/[0.08] text-xs font-medium text-[#E4E4E7]"
            >
              <Mark className="w-4 h-4 text-[#D4D4D8] shrink-0" />
              <span>{label}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
