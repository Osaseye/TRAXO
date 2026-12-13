import { Link } from 'react-router'
import { PiArrowRight } from 'react-icons/pi'
import { LandingNav } from '@/components/landing/LandingNav'
import { LandingFooter } from '@/components/landing/LandingFooter'
import {
  MarketMarquee,
  LiveSignalEngineDemo,
  AutoTraderTpDemo,
  LiveBrokerSyncDemo,
  ExecutionModeSwitcherDemo,
  JournalCalendarDemo,
  TradeReplayDemo,
} from '@/components/landing/LandingInteractiveDemos'

const SILVER_HEADING =
  'bg-gradient-to-b from-white via-[#E4E4E7] to-[#9CA3AF] bg-clip-text text-transparent'

export default function Landing() {
  return (
    <div className="relative min-h-screen bg-[#09090B] text-[#E4E4E7] font-sans overflow-x-clip selection:bg-white/20 selection:text-white">
      <LandingNav />

      <main className="relative z-10">
        {/* ── CENTERED FULL-WIDTH HERO ── */}
        <section className="min-h-[82vh] flex flex-col justify-between pt-36 sm:pt-44">
          <div className="max-w-4xl mx-auto px-6 sm:px-10 text-center flex flex-col items-center space-y-7 my-auto pb-16">
            <h1
              className={`text-4xl sm:text-6xl lg:text-[72px] font-semibold tracking-[-0.035em] leading-[1.04] ${SILVER_HEADING}`}
            >
              Signals that execute themselves on your live broker.
            </h1>

            <p className="text-base sm:text-lg text-[#A1A1AA] leading-relaxed max-w-2xl">
              TRAXO scans Gold, major Forex pairs, and Nasdaq futures in real time, grades every
              setup with a live confidence score, and routes trades straight to cTrader with
              automatic Break-Even, trailing targets, journaling, and bar-by-bar replay.
            </p>

            <div className="flex flex-wrap items-center justify-center gap-4 pt-2">
              <Link
                to="/register"
                className="inline-flex items-center gap-2 h-12 px-7 rounded-full bg-[#F4F4F5] text-[#09090B] text-sm font-semibold hover:bg-white transition-colors"
              >
                Launch TRAXO
                <PiArrowRight className="w-4 h-4" />
              </Link>
              <Link
                to="/login"
                className="inline-flex items-center gap-2 h-12 px-7 rounded-full border border-white/[0.15] text-sm font-medium text-[#E4E4E7] hover:text-white hover:border-white/30 transition-colors"
              >
                Sign in
              </Link>
            </div>
          </div>

          {/* Continuous Infinite Tracked Markets Marquee */}
          <MarketMarquee />
        </section>

        {/* ── 01 · LIVE SIGNAL ENGINE ── */}
        <section id="signals" className="max-w-[1320px] mx-auto px-6 sm:px-10 lg:px-14 py-24 border-b border-white/[0.06]">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-center">
            <div className="lg:col-span-4 space-y-4">
              <div className="text-[11px] font-mono uppercase tracking-[0.18em] text-[#71717A]">
                01 · Signal Generation Engine
              </div>
              <h2 className={`text-3xl sm:text-4xl font-semibold tracking-tight leading-[1.12] ${SILVER_HEADING}`}>
                Live multi-timeframe setups, graded in real time.
              </h2>
              <p className="text-sm sm:text-base text-[#A1A1AA] leading-relaxed">
                TRAXO scans Gold, Forex majors, and MNQ every minute to detect high-conviction
                price structure—mapping exact Entry, Stop Loss, TP1, and TP2 levels alongside a
                transparent confidence score before you ever place an order.
              </p>
            </div>
            <div className="lg:col-span-8">
              <LiveSignalEngineDemo />
            </div>
          </div>
        </section>

        {/* ── 02 · AUTONOMOUS AUTO-TRADER + DYNAMIC TP1 / BE / TP2 ── */}
        <section id="autotrader" className="max-w-[1320px] mx-auto px-6 sm:px-10 lg:px-14 py-24 border-b border-white/[0.06]">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-center">
            <div className="lg:col-span-8 order-2 lg:order-1">
              <AutoTraderTpDemo />
            </div>
            <div className="lg:col-span-4 order-1 lg:order-2 space-y-4">
              <div className="text-[11px] font-mono uppercase tracking-[0.18em] text-[#71717A]">
                02 · Autonomous Auto-Trader
              </div>
              <h2 className={`text-3xl sm:text-4xl font-semibold tracking-tight leading-[1.12] ${SILVER_HEADING}`}>
                Arm once. TRAXO sizes, enters, and trails every winner.
              </h2>
              <p className="text-sm sm:text-base text-[#A1A1AA] leading-relaxed">
                Turn Auto-Trader on and let TRAXO calculate exact lot volume from your live
                balance, execute instantaneously, lock your Stop Loss at Break-Even the moment
                Target 1 hits, and trail runners cleanly into Target 2.
              </p>
            </div>
          </div>
        </section>

        {/* ── 03 · DIRECT CTRADER BROKER CONNECTIVITY ── */}
        <section id="brokers" className="max-w-[1320px] mx-auto px-6 sm:px-10 lg:px-14 py-24 border-b border-white/[0.06]">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-center">
            <div className="lg:col-span-4 space-y-4">
              <div className="text-[11px] font-mono uppercase tracking-[0.18em] text-[#71717A]">
                03 · Direct Broker Connectivity
              </div>
              <h2 className={`text-3xl sm:text-4xl font-semibold tracking-tight leading-[1.12] ${SILVER_HEADING}`}>
                Connect cTrader in one click. Trade live or demo.
              </h2>
              <p className="text-sm sm:text-base text-[#A1A1AA] leading-relaxed">
                Link your FxPro, Fusion Markets, IC Markets, Pepperstone, FTMO, FundedNext, FP
                Markets, or BlackBull cTrader account over official OAuth 2.0. Your real broker
                balance and open positions sync automatically—no VPS, no passwords shared.
              </p>
            </div>
            <div className="lg:col-span-8">
              <LiveBrokerSyncDemo />
            </div>
          </div>
        </section>

        {/* ── 04 · GUARDED MODE VS RAW MODE ── */}
        <section id="modes" className="max-w-[1320px] mx-auto px-6 sm:px-10 lg:px-14 py-24 border-b border-white/[0.06]">
          <div className="space-y-10">
            <div className="max-w-2xl space-y-3">
              <div className="text-[11px] font-mono uppercase tracking-[0.18em] text-[#71717A]">
                04 · Execution Control
              </div>
              <h2 className={`text-3xl sm:text-4xl font-semibold tracking-tight leading-[1.12] ${SILVER_HEADING}`}>
                Guarded protection or unthrottled RAW speed.
              </h2>
              <p className="text-sm sm:text-base text-[#A1A1AA] leading-relaxed">
                Switch effortlessly between Guarded Mode for steady, protected prop-firm execution
                or RAW Mode to fire every setup on the exact markets you choose.
              </p>
            </div>
            <ExecutionModeSwitcherDemo />
          </div>
        </section>

        {/* ── 05 · AUTOMATED CALENDAR JOURNAL ── */}
        <section id="journal" className="max-w-[1320px] mx-auto px-6 sm:px-10 lg:px-14 py-24 border-b border-white/[0.06]">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-center">
            <div className="lg:col-span-4 space-y-4">
              <div className="text-[11px] font-mono uppercase tracking-[0.18em] text-[#71717A]">
                05 · Automated Trading Journal
              </div>
              <h2 className={`text-3xl sm:text-4xl font-semibold tracking-tight leading-[1.12] ${SILVER_HEADING}`}>
                Every day mapped. Every trade logged automatically.
              </h2>
              <p className="text-sm sm:text-base text-[#A1A1AA] leading-relaxed">
                Track your performance on an interactive monthly calendar, click any trading day to
                inspect every execution line-by-line, and review your true net P&amp;L without
                touching a spreadsheet.
              </p>
            </div>
            <div className="lg:col-span-8">
              <JournalCalendarDemo />
            </div>
          </div>
        </section>

        {/* ── 06 · BAR-BY-BAR TRADE REPLAY & BACKTEST LAB ── */}
        <section id="replay" className="max-w-[1320px] mx-auto px-6 sm:px-10 lg:px-14 py-24 border-b border-white/[0.06]">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-center">
            <div className="lg:col-span-8 order-2 lg:order-1">
              <TradeReplayDemo />
            </div>
            <div className="lg:col-span-4 order-1 lg:order-2 space-y-4">
              <div className="text-[11px] font-mono uppercase tracking-[0.18em] text-[#71717A]">
                06 · Trade Replay &amp; Backtest Lab
              </div>
              <h2 className={`text-3xl sm:text-4xl font-semibold tracking-tight leading-[1.12] ${SILVER_HEADING}`}>
                Replay any trade candle-by-candle.
              </h2>
              <p className="text-sm sm:text-base text-[#A1A1AA] leading-relaxed">
                Step through historical setups at 1x, 2x, or 4x speed to see exactly how entries,
                stops, and Break-Even trailing behaved in real market conditions—before deploying
                real capital.
              </p>
            </div>
          </div>
        </section>

        {/* ── FINAL CENTERED CTA ── */}
        <section className="max-w-4xl mx-auto px-6 sm:px-10 py-28 text-center flex flex-col items-center space-y-6">
          <h2 className={`text-3xl sm:text-5xl font-semibold tracking-tight ${SILVER_HEADING}`}>
            Start trading with TRAXO.
          </h2>
          <p className="text-sm sm:text-base text-[#A1A1AA] max-w-xl">
            Configure TRAXO Paper in seconds or connect your cTrader account directly.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-4 pt-2">
            <Link
              to="/register"
              className="inline-flex items-center gap-2 h-12 px-7 rounded-full bg-[#F4F4F5] text-[#09090B] text-sm font-semibold hover:bg-white transition-colors"
            >
              Create Account
              <PiArrowRight className="w-4 h-4" />
            </Link>
            <Link
              to="/login"
              className="inline-flex items-center gap-2 h-12 px-7 rounded-full border border-white/[0.15] text-sm font-medium text-[#E4E4E7] hover:text-white hover:border-white/30 transition-colors"
            >
              Sign in
            </Link>
          </div>
        </section>
      </main>

      <LandingFooter />
    </div>
  )
}
