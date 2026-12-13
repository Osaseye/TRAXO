import { useEffect, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  PiLightningFill,
  PiShieldCheckFill,
  PiFlameFill,
  PiCheckCircleFill,
  PiBroadcastFill,
  PiArrowsClockwise,
} from 'react-icons/pi'
import {
  CTraderLogo,
  CTRADER_SUPPORTED_BROKERS,
} from '@/components/brand/BrokerAndMarketIcons'

/**
 * 1. LIVE SIGNAL GENERATION ENGINE (GitHub-style real DOM live animation)
 * Cycles through real-time multi-timeframe scans, confidence scoring, and Entry/SL/TP mapping.
 */
const SIGNAL_FRAMES = [
  {
    symbol: 'XAUUSD',
    tf: '5m',
    direction: 'BUY',
    confidence: 86,
    entry: '2,654.40',
    sl: '2,649.10',
    tp1: '2,665.00',
    tp2: '2,674.80',
    rr: '2.0R',
    session: 'London Impulse',
  },
  {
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
  },
  {
    symbol: 'GBPUSD',
    tf: '15m',
    direction: 'SELL',
    confidence: 79,
    entry: '1.27420',
    sl: '1.27640',
    tp1: '1.26980',
    tp2: '1.26650',
    rr: '2.0R',
    session: 'London Open',
  },
]

export function LiveSignalEngineDemo() {
  const [idx, setIdx] = useState(0)

  useEffect(() => {
    const t = setInterval(() => setIdx((p) => (p + 1) % SIGNAL_FRAMES.length), 3400)
    return () => clearInterval(t)
  }, [])

  const sig = SIGNAL_FRAMES[idx]

  return (
    <div className="w-full font-sans select-none">
      {/* Floating minimal terminal header */}
      <div className="flex items-center justify-between pb-3 border-b border-white/[0.08] text-[11px] uppercase tracking-[0.14em] text-[#A1A1AA]">
        <span className="flex items-center gap-2">
          <span className="relative flex h-2 w-2">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
            <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-400" />
          </span>
          TRAXO Signal Scanner · Live Feed
        </span>
        <span className="font-mono text-[#D4D4D8]">{sig.session}</span>
      </div>

      <AnimatePresence mode="wait">
        <motion.div
          key={sig.symbol}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -10 }}
          transition={{ duration: 0.3 }}
          className="pt-5 space-y-5"
        >
          <div className="flex items-baseline justify-between flex-wrap gap-3">
            <div className="flex items-center gap-3">
              <span
                className={
                  sig.direction === 'BUY'
                    ? 'text-[11px] font-bold tracking-[0.12em] text-emerald-400'
                    : 'text-[11px] font-bold tracking-[0.12em] text-rose-400'
                }
              >
                {sig.direction}
              </span>
              <span className="text-2xl sm:text-3xl font-semibold tracking-tight bg-gradient-to-b from-white via-[#E4E4E7] to-[#9CA3AF] bg-clip-text text-transparent">
                {sig.symbol}
              </span>
              <span className="text-xs font-mono text-[#71717A]">{sig.tf}</span>
            </div>

            <div className="flex items-center gap-2.5">
              <span className="text-[11px] uppercase tracking-[0.12em] text-[#71717A]">
                Confidence
              </span>
              <span className="text-lg font-mono font-semibold text-[#F4F4F5]">
                {sig.confidence}%
              </span>
            </div>
          </div>

          {/* Animated confidence bar */}
          <div className="h-[3px] w-full bg-white/[0.06] overflow-hidden rounded-full">
            <motion.div
              initial={{ width: 0 }}
              animate={{ width: `${sig.confidence}%` }}
              transition={{ duration: 0.65, ease: 'easeOut' }}
              className="h-full bg-gradient-to-r from-[#71717A] via-[#E4E4E7] to-white"
            />
          </div>

          {/* Clean floating price row — no boxes */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-1">
            <div>
              <div className="text-[10.5px] uppercase tracking-[0.12em] text-[#71717A]">Entry</div>
              <div className="text-sm font-mono text-[#E4E4E7] mt-0.5">{sig.entry}</div>
            </div>
            <div>
              <div className="text-[10.5px] uppercase tracking-[0.12em] text-[#71717A]">Stop Loss</div>
              <div className="text-sm font-mono text-rose-400/90 mt-0.5">{sig.sl}</div>
            </div>
            <div>
              <div className="text-[10.5px] uppercase tracking-[0.12em] text-[#71717A]">Target 1</div>
              <div className="text-sm font-mono text-emerald-400 mt-0.5">{sig.tp1}</div>
            </div>
            <div>
              <div className="text-[10.5px] uppercase tracking-[0.12em] text-[#71717A]">Target 2 ({sig.rr})</div>
              <div className="text-sm font-mono text-emerald-300 mt-0.5">{sig.tp2}</div>
            </div>
          </div>
        </motion.div>
      </AnimatePresence>
    </div>
  )
}

/**
 * 2. AUTONOMOUS AUTO-TRADER + DYNAMIC TP1 / BREAK-EVEN / TP2 ANIMATION
 * Shows live price moving from Entry -> TP1 hit -> Stop Loss sliding to Break-Even -> TP2 runner hit.
 */
const AUTO_STAGES = [
  {
    step: 0,
    label: '1. Auto-Trader Armed · Order Executed',
    sub: 'Instant market fill on XAUUSD · 0.10 lots · Risk $50.00',
    priceY: 118,
    slY: 152,
    slLabel: 'SL 2649.10',
    pnl: '+$0.00',
    progress: 22,
  },
  {
    step: 1,
    label: '2. TP1 Hit (+1.0R) · Stop Loss Moved to Break-Even',
    sub: 'TRAXO locks profit automatically — zero downside risk remaining',
    priceY: 66,
    slY: 114,
    slLabel: 'SL → BE (+0.1R)',
    pnl: '+$68.40',
    progress: 62,
  },
  {
    step: 2,
    label: '3. Trailing Runner Hits TP2 (+2.4R)',
    sub: 'Full target captured while you sleep · Logged to Journal',
    priceY: 26,
    slY: 68,
    slLabel: 'TRAIL +1.0R',
    pnl: '+$142.80',
    progress: 100,
  },
]

export function AutoTraderTpDemo() {
  const [stageIdx, setStageIdx] = useState(0)

  useEffect(() => {
    const t = setInterval(() => setStageIdx((p) => (p + 1) % AUTO_STAGES.length), 3200)
    return () => clearInterval(t)
  }, [])

  const st = AUTO_STAGES[stageIdx]

  return (
    <div className="w-full font-sans select-none">
      <div className="flex items-center justify-between pb-3 border-b border-white/[0.08]">
        <span className="flex items-center gap-2 text-[11px] uppercase tracking-[0.14em] text-[#D4D4D8]">
          <PiLightningFill className="text-emerald-400" />
          Auto-Trader · ON
        </span>
        <span className="text-sm font-mono font-semibold text-emerald-400">{st.pnl}</span>
      </div>

      {/* Live SVG Price & SL/TP Motion Canvas */}
      <div className="relative pt-4">
        <svg viewBox="0 0 420 175" className="w-full h-[175px] overflow-visible">
          {/* TP2 Line */}
          <line x1="0" y1="26" x2="420" y2="26" stroke="#34D399" strokeOpacity="0.4" strokeDasharray="4 4" />
          <text x="416" y="21" textAnchor="end" fill="#6EE7B7" fontSize="9.5" fontFamily="monospace">
            TP2 · 2674.80
          </text>

          {/* TP1 Line */}
          <line x1="0" y1="66" x2="420" y2="66" stroke="#34D399" strokeOpacity="0.25" strokeDasharray="3 4" />
          <text x="416" y="61" textAnchor="end" fill="#A1A1AA" fontSize="9.5" fontFamily="monospace">
            TP1 · 2665.00
          </text>

          {/* Entry Line */}
          <line x1="0" y1="118" x2="420" y2="118" stroke="#E4E4E7" strokeOpacity="0.22" />
          <text x="416" y="113" textAnchor="end" fill="#A1A1AA" fontSize="9.5" fontFamily="monospace">
            ENTRY · 2654.40
          </text>

          {/* Animated Stop Loss Line sliding up to Break-Even / Trail */}
          <motion.g animate={{ y: st.slY }} transition={{ duration: 0.7, ease: 'easeInOut' }}>
            <line
              x1="0"
              y1="0"
              x2="420"
              y2="0"
              stroke={stageIdx === 0 ? '#FB7185' : '#34D399'}
              strokeWidth="1.5"
            />
            <text
              x="4"
              y="-5"
              fill={stageIdx === 0 ? '#FDA4AF' : '#34D399'}
              fontSize="9.5"
              fontFamily="monospace"
              fontWeight="600"
            >
              {st.slLabel}
            </text>
          </motion.g>

          {/* Animated Price Curve */}
          <motion.path
            d="M 10 132 L 55 124 L 95 130 L 140 118 L 190 96 L 235 84 L 275 66 L 325 52 L 385 26"
            fill="none"
            stroke="url(#traxoPriceGrad)"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            initial={{ pathLength: 0.35 }}
            animate={{ pathLength: st.progress / 100 }}
            transition={{ duration: 0.9, ease: 'easeInOut' }}
          />
          <defs>
            <linearGradient id="traxoPriceGrad" x1="0" y1="130" x2="390" y2="26" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#A1A1AA" />
              <stop offset="55%" stopColor="#F4F4F5" />
              <stop offset="100%" stopColor="#34D399" />
            </linearGradient>
          </defs>

          {/* Live price pulse dot */}
          <motion.circle
            r="4.5"
            fill="#34D399"
            animate={{
              cx: stageIdx === 0 ? 140 : stageIdx === 1 ? 275 : 385,
              cy: st.priceY,
            }}
            transition={{ duration: 0.85, ease: 'easeInOut' }}
          />
        </svg>
      </div>

      {/* Floating stage readout */}
      <div className="pt-3 border-t border-white/[0.06] flex items-start justify-between gap-4">
        <div>
          <div className="text-sm font-medium text-[#F4F4F5]">{st.label}</div>
          <div className="text-xs text-[#8E8E93] mt-0.5">{st.sub}</div>
        </div>
        <div className="flex gap-1.5 pt-1 shrink-0">
          {AUTO_STAGES.map((s) => (
            <button
              key={s.step}
              type="button"
              onClick={() => setStageIdx(s.step)}
              aria-label={`Stage ${s.step + 1}`}
              className={`h-1.5 rounded-full transition-all ${
                stageIdx === s.step ? 'w-6 bg-[#E4E4E7]' : 'w-1.5 bg-white/20'
              }`}
            />
          ))}
        </div>
      </div>
    </div>
  )
}

/**
 * 3. 1-CLICK CTRADER LIVE BROKER SYNC ANIMATION
 * Uses full-color official-style broker marks (never silver) syncing balance directly into TRAXO.
 */
export function LiveBrokerSyncDemo() {
  const [step, setStep] = useState(0)

  useEffect(() => {
    const t = setInterval(() => setStep((p) => (p + 1) % 3), 2800)
    return () => clearInterval(t)
  }, [])

  return (
    <div className="w-full font-sans select-none space-y-6">
      {/* Animated Connection Bridge */}
      <div className="flex items-center justify-between gap-3 py-3 border-y border-white/[0.08]">
        <div className="flex items-center gap-2.5">
          <img src="/brand/traxo-mark.png" alt="TRAXO" className="w-7 h-7 object-contain" />
          <div>
            <div className="text-xs font-semibold tracking-[0.14em] uppercase text-[#F4F4F5]">TRAXO</div>
            <div className="text-[11px] text-[#71717A]">Execution Engine</div>
          </div>
        </div>

        <div className="flex-1 flex flex-col items-center px-2">
          <div className="w-full h-[1px] bg-white/[0.1] relative overflow-hidden">
            <motion.div
              animate={{ x: ['-100%', '200%'] }}
              transition={{ duration: 1.8, repeat: Infinity, ease: 'linear' }}
              className="absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-emerald-400 to-transparent"
            />
          </div>
          <span className="text-[10px] font-mono uppercase tracking-[0.12em] text-emerald-400 mt-1.5 flex items-center gap-1">
            <PiCheckCircleFill className="w-3 h-3" />
            {step === 0 ? 'OAuth 2.0 Verified' : step === 1 ? 'Live Equity Synced' : 'Order Routed · 148ms'}
          </span>
        </div>

        <div className="flex items-center gap-2.5">
          <CTraderLogo className="w-7 h-7 shrink-0" />
          <div className="text-right">
            <div className="text-xs font-semibold text-[#F4F4F5]">cTrader</div>
            <div className="text-[11px] text-[#71717A]">Live / Demo</div>
          </div>
        </div>
      </div>

      {/* Live synced figures — floating, no boxes */}
      <div className="grid grid-cols-3 gap-4 text-left">
        <div>
          <div className="text-[10.5px] uppercase tracking-[0.12em] text-[#71717A]">Synced Balance</div>
          <div className="text-base sm:text-lg font-mono text-[#F4F4F5] mt-0.5">$10,885.46</div>
        </div>
        <div>
          <div className="text-[10.5px] uppercase tracking-[0.12em] text-[#71717A]">Connection</div>
          <div className="text-base sm:text-lg font-mono text-emerald-400 mt-0.5">Direct API</div>
        </div>
        <div>
          <div className="text-[10.5px] uppercase tracking-[0.12em] text-[#71717A]">Passwords</div>
          <div className="text-base sm:text-lg font-mono text-[#D4D4D8] mt-0.5">Never Stored</div>
        </div>
      </div>

      {/* Full-color supported broker icons under cTrader */}
      <div className="pt-2">
        <div className="text-[10.5px] uppercase tracking-[0.14em] text-[#71717A] mb-3">
          Supported Brokers via cTrader
        </div>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          {CTRADER_SUPPORTED_BROKERS.map((b) => (
            <div key={b.id} className="flex items-center gap-2">
              {b.renderIcon('w-5 h-5 shrink-0')}
              <span className="text-xs font-medium text-[#D4D4D8]">{b.name}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

/**
 * 4. INTERACTIVE GUARDED VS. RAW MODE SWITCHER (Plain-English, Zero Internal Jargon)
 */
export function ExecutionModeSwitcherDemo() {
  const [mode, setMode] = useState<'guarded' | 'raw'>('guarded')

  return (
    <div className="w-full font-sans select-none space-y-5">
      <div className="flex items-center gap-6 border-b border-white/[0.08] pb-3">
        <button
          type="button"
          onClick={() => setMode('guarded')}
          className={`flex items-center gap-2 text-xs uppercase tracking-[0.14em] pb-1 transition-colors border-b-2 -mb-[13px] ${
            mode === 'guarded'
              ? 'text-[#FAFAFA] border-[#E4E4E7] font-semibold'
              : 'text-[#71717A] border-transparent hover:text-[#D4D4D8]'
          }`}
        >
          <PiShieldCheckFill className={mode === 'guarded' ? 'text-emerald-400' : 'text-[#52525B]'} />
          Guarded Mode
        </button>

        <button
          type="button"
          onClick={() => setMode('raw')}
          className={`flex items-center gap-2 text-xs uppercase tracking-[0.14em] pb-1 transition-colors border-b-2 -mb-[13px] ${
            mode === 'raw'
              ? 'text-[#FAFAFA] border-[#E4E4E7] font-semibold'
              : 'text-[#71717A] border-transparent hover:text-[#D4D4D8]'
          }`}
        >
          <PiFlameFill className={mode === 'raw' ? 'text-amber-400' : 'text-[#52525B]'} />
          RAW Mode
        </button>
      </div>

      <AnimatePresence mode="wait">
        <motion.div
          key={mode}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.22 }}
          className="space-y-3"
        >
          {mode === 'guarded' ? (
            <>
              <div className="text-lg font-medium bg-gradient-to-b from-white via-[#E4E4E7] to-[#9CA3AF] bg-clip-text text-transparent">
                Built-in protection for disciplined account growth.
              </div>
              <p className="text-sm text-[#A1A1AA] leading-relaxed">
                Automatically filters out wide spreads, low-liquidity rollover hours, and oversized lot
                risk—so funded and personal accounts stay protected on choppy days.
              </p>
              <div className="flex flex-wrap gap-x-6 gap-y-2 pt-2 text-xs text-[#D4D4D8]">
                <span>• Daily Loss Protection</span>
                <span>• Spread &amp; Session Control</span>
                <span>• Account-Size Aware Lots</span>
              </div>
            </>
          ) : (
            <>
              <div className="text-lg font-medium bg-gradient-to-b from-white via-[#E4E4E7] to-[#9CA3AF] bg-clip-text text-transparent">
                Direct, unthrottled execution on your chosen markets.
              </div>
              <p className="text-sm text-[#A1A1AA] leading-relaxed">
                Fires every valid signal immediately on the exact instruments you pick—like Gold Only
                or Clean Forex—so you never miss explosive multi-trade momentum bursts.
              </p>
              <div className="flex flex-wrap gap-x-6 gap-y-2 pt-2 text-xs text-[#D4D4D8]">
                <span>• Zero Signal Throttling</span>
                <span>• 1-Tap Market Scope</span>
                <span>• Full Dynamic TP1/BE/TP2</span>
              </div>
            </>
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  )
}

/**
 * 5. AUTOMATED RISK ENGINE & LIVE JOURNAL PREVIEW
 */
export function RiskAndJournalDemo() {
  return (
    <div className="w-full font-sans select-none space-y-4">
      <div className="flex items-center justify-between pb-3 border-b border-white/[0.08] text-[11px] uppercase tracking-[0.14em] text-[#A1A1AA]">
        <span className="flex items-center gap-2">
          <PiBroadcastFill className="text-[#D4D4D8]" />
          Automated Trade Ledger
        </span>
        <span className="flex items-center gap-1.5 text-[#71717A] font-mono">
          <PiArrowsClockwise className="w-3.5 h-3.5" />
          Auto-Synced
        </span>
      </div>

      <div className="divide-y divide-white/[0.06] text-xs sm:text-sm">
        {[
          { sym: 'XAUUSD', dir: 'BUY', lots: '0.12', res: 'TP2 HIT', pnl: '+$148.20', win: true },
          { sym: 'USDJPY', dir: 'BUY', lots: '0.25', res: 'BE TRAIL', pnl: '+$42.60', win: true },
          { sym: 'GBPUSD', dir: 'SELL', lots: '0.18', res: 'SL HIT', pnl: '-$35.00', win: false },
          { sym: 'XAUUSD', dir: 'BUY', lots: '0.12', res: 'TP1 → BE', pnl: '+$96.40', win: true },
        ].map((row, i) => (
          <div key={i} className="py-2.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="font-semibold text-[#F4F4F5] w-16">{row.sym}</span>
              <span className={row.dir === 'BUY' ? 'text-emerald-400 text-xs font-mono' : 'text-rose-400 text-xs font-mono'}>
                {row.dir}
              </span>
              <span className="text-[#71717A] font-mono text-xs">{row.lots} lots</span>
            </div>
            <div className="flex items-center gap-4">
              <span className="text-[11px] font-mono text-[#A1A1AA] hidden sm:inline">{row.res}</span>
              <span className={row.win ? 'font-mono font-semibold text-emerald-400' : 'font-mono text-rose-400'}>
                {row.pnl}
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
