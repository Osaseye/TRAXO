import { Link } from 'react-router'
import { PiArrowRight, PiCheck } from 'react-icons/pi'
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
  TraxoAIOrbDemo,
  RegimeCalendarDemo,
  NativeBridgeInteractiveDemo,
} from '@/components/landing/LandingInteractiveDemos'

const SILVER_HEADING =
  'bg-gradient-to-b from-white via-[#E4E4E7] to-[#9CA3AF] bg-clip-text text-transparent'

export default function Landing() {
  return (
    <div className="relative min-h-screen bg-[#09090B] text-[#E4E4E7] font-sans overflow-x-clip selection:bg-white/20 selection:text-white">
      <LandingNav />

      <main className="relative z-10">
        {/* ── CENTERED FULL-WIDTH HERO (Dead-Center in Viewport) ── */}
        <section className="min-h-[78vh] flex flex-col justify-between pt-24 sm:pt-28">
          <div className="max-w-4xl mx-auto px-6 sm:px-10 text-center flex flex-col items-center space-y-6 my-auto pb-10">
            <h1
              className={`text-4xl sm:text-6xl lg:text-[76px] font-semibold tracking-[-0.035em] leading-[1.03] ${SILVER_HEADING}`}
            >
              Institutional signals. Autonomous execution.
            </h1>

            <p className="text-base sm:text-lg text-[#A1A1AA] leading-relaxed max-w-2xl">
              Real-time trade setups across Gold, Forex, and Nasdaq futures—executed automatically
              on your cTrader broker or TRAXO Paper, journaled by day, and guided by TRAXO AI.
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

          {/* Continuous Infinite Tracked Markets Marquee with Real Market Logos */}
          <MarketMarquee />
        </section>

        {/* ── 01 · LIVE SIGNAL GENERATION ENGINE ── */}
        <section id="signals" className="max-w-[1320px] mx-auto px-6 sm:px-10 lg:px-14 py-24 border-b border-white/[0.06]">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-center">
            <div className="lg:col-span-4 space-y-4">
              <div className="text-[11px] font-mono uppercase tracking-[0.18em] text-[#71717A]">
                01 · Signal Generation Engine
              </div>
              <h2 className={`text-3xl sm:text-4xl font-semibold tracking-tight leading-[1.12] ${SILVER_HEADING}`}>
                Live multi-timeframe setups, mapped with precision.
              </h2>
              <p className="text-sm sm:text-base text-[#A1A1AA] leading-relaxed">
                Every minute, TRAXO scans Gold, Forex majors, and MNQ for institutional structure—
                plotting exact Entry, Stop Loss, TP1, and TP2 zones directly on the chart with a
                clear confidence grade.
              </p>
            </div>
            <div className="lg:col-span-8">
              <LiveSignalEngineDemo />
            </div>
          </div>
        </section>

        {/* ── 02 · AUTONOMOUS AUTO-TRADER ── */}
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
                One switch. Every trade locked in automatically.
              </h2>
              <p className="text-sm sm:text-base text-[#A1A1AA] leading-relaxed">
                Flip Auto-Trader on and TRAXO takes every valid setup for you—sizing volume to your
                exact dollar risk and routing orders straight into your connected cTrader broker or
                TRAXO Paper account without you touching a button.
              </p>
            </div>
          </div>
        </section>

        {/* ── 03 · DIRECT BROKER CONNECTIVITY ── */}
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
                Markets, or BlackBull cTrader account over official OAuth 2.0. Your live balance
                and open positions sync directly—no VPS, no passwords stored.
              </p>
            </div>
            <div className="lg:col-span-8">
              <LiveBrokerSyncDemo />
            </div>
          </div>
        </section>

        {/* ── 04 · GUARDED MODE VS RAW MODE ── */}
        <section id="modes" className="max-w-[1320px] mx-auto px-6 sm:px-10 lg:px-14 py-24 border-b border-white/[0.06]">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-start">
            <div className="lg:col-span-4 space-y-4">
              <div className="text-[11px] font-mono uppercase tracking-[0.18em] text-[#71717A]">
                04 · Guarded vs. RAW Control
              </div>
              <h2 className={`text-3xl sm:text-4xl font-semibold tracking-tight leading-[1.12] ${SILVER_HEADING}`}>
                See exactly what gets filtered—or fired at full speed.
              </h2>
              <p className="text-sm sm:text-base text-[#A1A1AA] leading-relaxed">
                Toggle between Guarded Mode to filter rollover spikes and protect daily drawdown,
                or RAW Mode to fire every valid breakout immediately on your chosen markets.
              </p>
            </div>
            <div className="lg:col-span-8">
              <ExecutionModeSwitcherDemo />
            </div>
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
                Every day color-mapped. Every trade logged.
              </h2>
              <p className="text-sm sm:text-base text-[#A1A1AA] leading-relaxed">
                Review green and red trading days on an interactive monthly calendar, tap any day
                to scroll through every execution, and track your real net performance automatically.
              </p>
            </div>
            <div className="lg:col-span-8">
              <JournalCalendarDemo />
            </div>
          </div>
        </section>

        {/* ── 06 · BAR-BY-BAR TRADE REPLAY ── */}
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
                Scrub through historical setups bar-by-bar at 1x, 2x, or 4x speed to study entries,
                stops, and targets in real market conditions before risking real capital.
              </p>
            </div>
          </div>
        </section>

        {/* ── 07 · TRAXO AI ORB ── */}
        <section id="traxo-ai" className="max-w-[1320px] mx-auto px-6 sm:px-10 lg:px-14 py-24 border-b border-white/[0.06]">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-center">
            <div className="lg:col-span-4 space-y-4">
              <div className="text-[11px] font-mono uppercase tracking-[0.18em] text-[#71717A]">
                07 · TRAXO AI Orb
              </div>
              <h2 className={`text-3xl sm:text-4xl font-semibold tracking-tight leading-[1.12] ${SILVER_HEADING}`}>
                An autonomous guide that moves with you.
              </h2>
              <p className="text-sm sm:text-base text-[#A1A1AA] leading-relaxed">
                Not a static help chat. TRAXO AI is a draggable liquid-silver orb that understands
                the entire platform—taking you straight to the right screen, circling the exact
                button to click, and answering every question in plain English.
              </p>
            </div>
            <div className="lg:col-span-8">
              <TraxoAIOrbDemo />
            </div>
          </div>
        </section>

        {/* ── 08 · AI-ASSISTED TRADING CALENDAR ── */}
        <section id="calendar" className="max-w-[1320px] mx-auto px-6 sm:px-10 lg:px-14 py-24 border-b border-white/[0.06]">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-center">
            <div className="lg:col-span-8 order-2 lg:order-1">
              <RegimeCalendarDemo />
            </div>
            <div className="lg:col-span-4 order-1 lg:order-2 space-y-4">
              <div className="text-[11px] font-mono uppercase tracking-[0.18em] text-[#71717A]">
                08 · AI Trading Calendar
              </div>
              <h2 className={`text-3xl sm:text-4xl font-semibold tracking-tight leading-[1.12] ${SILVER_HEADING}`}>
                Know when to trade—and when to sit out.
              </h2>
              <p className="text-sm sm:text-base text-[#A1A1AA] leading-relaxed">
                Some days and hours pay. Others chop you up. TRAXO&apos;s AI Calendar checks every
                day of the month and tells you in plain English when conditions are clean, when to
                lower your risk, and which hours to skip.
              </p>
            </div>
          </div>
        </section>

        {/* ── 09 · TRAXO NATIVE BRIDGE (MT5 & cTrader) ── */}
        <section id="native-bridge" className="max-w-[1320px] mx-auto px-6 sm:px-10 lg:px-14 py-24 border-b border-white/[0.06]">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-center">
            <div className="lg:col-span-4 space-y-5">
              <div className="text-[11px] font-mono uppercase tracking-[0.18em] text-[#71717A]">
                09 · Native Bridge Execution
              </div>
              <h2 className={`text-3xl sm:text-4xl font-semibold tracking-tight leading-[1.12] ${SILVER_HEADING}`}>
                Connect Exness, MT5 &amp; cTrader in 60 seconds.
              </h2>
              <p className="text-sm sm:text-base text-[#A1A1AA] leading-relaxed">
                Keep full custody of your broker account on your own MetaTrader 5 or cTrader
                terminal while TRAXO dispatches risk-checked entries, protective stops, and live
                sync over an encrypted bridge key.
              </p>

              <ul className="space-y-2.5 pt-1">
                {[
                  'Zero Broker Custody Risk',
                  'Exness "m" / Cent Suffix Ready',
                  'Account-Locked Anti-Duplicate Protection',
                ].map((item) => (
                  <li key={item} className="flex items-center gap-2.5 text-sm text-[#E4E4E7]">
                    <span className="w-5 h-5 rounded-full bg-[#18181B] border border-white/[0.12] flex items-center justify-center shrink-0">
                      <PiCheck className="w-3 h-3 text-[#F4F4F5]" />
                    </span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>

              <div className="pt-2">
                <Link
                  to="/register"
                  className="inline-flex items-center gap-2 h-11 px-6 rounded-full bg-[#F4F4F5] text-[#09090B] text-sm font-semibold hover:bg-white transition-colors"
                >
                  Generate Bridge Key
                  <PiArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </div>
            <div className="lg:col-span-8">
              <NativeBridgeInteractiveDemo />
            </div>
          </div>
        </section>

        {/* ── FINAL CENTERED CTA ── */}
        <section className="max-w-4xl mx-auto px-6 sm:px-10 py-28 text-center flex flex-col items-center space-y-6">
          <h2 className={`text-3xl sm:text-5xl font-semibold tracking-tight ${SILVER_HEADING}`}>
            Start trading with TRAXO.
          </h2>
          <p className="text-sm sm:text-base text-[#A1A1AA] max-w-xl">
            Activate TRAXO Paper in Settings or connect your cTrader broker in under a minute.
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
