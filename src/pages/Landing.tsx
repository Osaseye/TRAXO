import { Link } from 'react-router'
import { PiArrowRight } from 'react-icons/pi'
import { LandingNav } from '@/components/landing/LandingNav'
import { LandingFooter } from '@/components/landing/LandingFooter'
import {
  LiveSignalEngineDemo,
  AutoTraderTpDemo,
  LiveBrokerSyncDemo,
  ExecutionModeSwitcherDemo,
  RiskAndJournalDemo,
} from '@/components/landing/LandingInteractiveDemos'
import {
  CTraderLogo,
  CTRADER_SUPPORTED_BROKERS,
  SilverGoldIcon,
  SilverForexIcon,
  SilverFuturesIcon,
} from '@/components/brand/BrokerAndMarketIcons'

const SILVER_HEADING =
  'bg-gradient-to-b from-white via-[#E4E4E7] to-[#9CA3AF] bg-clip-text text-transparent'

export default function Landing() {
  return (
    <div className="relative min-h-screen bg-[#09090B] text-[#E4E4E7] font-sans overflow-x-clip selection:bg-white/20 selection:text-white">
      <LandingNav />

      <main className="relative z-10">
        {/* ── HERO: Pure Floating Typography, Metallic Silver, Zero Bulky Cards ── */}
        <section className="max-w-5xl mx-auto px-5 sm:px-8 pt-32 sm:pt-40 pb-20 sm:pb-28">
          <div className="max-w-3xl space-y-6">
            <div className="inline-flex items-center gap-2.5 text-[11.5px] font-medium uppercase tracking-[0.18em] text-[#A1A1AA]">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              Autonomous Execution for Gold, Forex &amp; Futures
            </div>

            <h1
              className={`text-4xl sm:text-6xl lg:text-[64px] font-semibold tracking-[-0.03em] leading-[1.06] ${SILVER_HEADING}`}
            >
              Signals that execute themselves on your live broker.
            </h1>

            <p className="text-base sm:text-lg text-[#A1A1AA] leading-relaxed max-w-2xl">
              TRAXO scans Gold, major Forex pairs, and Nasdaq futures in real time, grades every
              setup with a clear confidence score, and routes trades straight to your cTrader broker
              with automatic Break-Even and trailing targets.
            </p>

            <div className="flex flex-wrap items-center gap-4 pt-3">
              <Link
                to="/register"
                className="inline-flex items-center gap-2 h-11 px-6 rounded-full bg-[#F4F4F5] text-[#09090B] text-sm font-semibold hover:bg-white transition-colors"
              >
                Launch TRAXO
                <PiArrowRight className="w-4 h-4" />
              </Link>
              <Link
                to="/login"
                className="inline-flex items-center gap-2 h-11 px-6 rounded-full border border-white/[0.14] text-sm font-medium text-[#D4D4D8] hover:text-white hover:border-white/30 transition-colors"
              >
                Sign in
              </Link>
            </div>
          </div>

          {/* Floating Metallic-Silver Markets + Full-Color Broker Strip */}
          <div className="mt-16 pt-8 border-t border-white/[0.07] grid grid-cols-1 md:grid-cols-2 gap-8 items-start">
            <div className="space-y-3">
              <div className="text-[11px] uppercase tracking-[0.16em] text-[#71717A]">
                Tracked Markets
              </div>
              <div className="flex flex-wrap items-center gap-6">
                <div className="flex items-center gap-2.5">
                  <SilverGoldIcon className="w-6 h-6" />
                  <div>
                    <div className="text-sm font-medium text-[#E4E4E7]">Gold</div>
                    <div className="text-[11px] font-mono text-[#71717A]">XAUUSD</div>
                  </div>
                </div>
                <div className="flex items-center gap-2.5">
                  <SilverForexIcon className="w-6 h-6" />
                  <div>
                    <div className="text-sm font-medium text-[#E4E4E7]">FX Majors</div>
                    <div className="text-[11px] font-mono text-[#71717A]">USDJPY · GBPUSD · EURUSD · AUDUSD</div>
                  </div>
                </div>
                <div className="flex items-center gap-2.5">
                  <SilverFuturesIcon className="w-6 h-6" />
                  <div>
                    <div className="text-sm font-medium text-[#E4E4E7]">Futures</div>
                    <div className="text-[11px] font-mono text-[#71717A]">MNQ</div>
                  </div>
                </div>
              </div>
            </div>

            <div className="space-y-3">
              <div className="text-[11px] uppercase tracking-[0.16em] text-[#71717A] flex items-center gap-2">
                <span>Direct Live Execution via</span>
                <CTraderLogo className="w-4 h-4 inline-block" />
                <span className="text-[#D4D4D8] font-semibold">cTrader</span>
              </div>
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2.5">
                {CTRADER_SUPPORTED_BROKERS.slice(0, 6).map((b) => (
                  <div key={b.id} className="flex items-center gap-2">
                    {b.renderIcon('w-5 h-5')}
                    <span className="text-xs text-[#D4D4D8]">{b.name}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* ── FEATURE 1: LIVE SIGNAL GENERATION ENGINE (SEPARATE PILLAR) ── */}
        <section id="signals" className="max-w-5xl mx-auto px-5 sm:px-8 py-20 border-t border-white/[0.06]">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
            <div className="lg:col-span-5 space-y-4">
              <div className="text-[11px] uppercase tracking-[0.18em] text-[#71717A]">
                01 · Signal Generation Engine
              </div>
              <h2 className={`text-3xl sm:text-4xl font-semibold tracking-tight leading-tight ${SILVER_HEADING}`}>
                Real-time setups, graded by confidence.
              </h2>
              <p className="text-sm sm:text-base text-[#A1A1AA] leading-relaxed">
                Every minute, TRAXO scans multiple timeframes for institutional price structure,
                assigns a live confidence score, and plots exact Entry, Stop Loss, and dual Take
                Profit targets—ready for manual traders or instant automation.
              </p>
            </div>
            <div className="lg:col-span-7">
              <LiveSignalEngineDemo />
            </div>
          </div>
        </section>

        {/* ── FEATURE 2: AUTONOMOUS AUTO-TRADER + DYNAMIC TP1/BE/TP2 (SEPARATE PILLAR) ── */}
        <section id="autotrader" className="max-w-5xl mx-auto px-5 sm:px-8 py-20 border-t border-white/[0.06]">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
            <div className="lg:col-span-7 order-2 lg:order-1">
              <AutoTraderTpDemo />
            </div>
            <div className="lg:col-span-5 order-1 lg:order-2 space-y-4">
              <div className="text-[11px] uppercase tracking-[0.18em] text-[#71717A]">
                02 · Autonomous Auto-Trader &amp; Exit Engine
              </div>
              <h2 className={`text-3xl sm:text-4xl font-semibold tracking-tight leading-tight ${SILVER_HEADING}`}>
                Flip one switch. Let TRAXO manage the entire trade.
              </h2>
              <p className="text-sm sm:text-base text-[#A1A1AA] leading-relaxed">
                Turn Auto-Trader on and TRAXO sizes every position to your exact dollar risk,
                places your order automatically, moves your Stop Loss to Break-Even at Target 1,
                and trails winners into Target 2—without you watching charts all day.
              </p>
            </div>
          </div>
        </section>

        {/* ── FEATURE 3: 1-CLICK LIVE BROKER CONNECTION (CTRADER) ── */}
        <section id="brokers" className="max-w-5xl mx-auto px-5 sm:px-8 py-20 border-t border-white/[0.06]">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
            <div className="lg:col-span-5 space-y-4">
              <div className="text-[11px] uppercase tracking-[0.18em] text-[#71717A]">
                03 · Direct Broker Connectivity
              </div>
              <h2 className={`text-3xl sm:text-4xl font-semibold tracking-tight leading-tight ${SILVER_HEADING}`}>
                Connect cTrader in one click. Trade live or demo.
              </h2>
              <p className="text-sm sm:text-base text-[#A1A1AA] leading-relaxed">
                Link your existing FxPro, Fusion Markets, IC Markets, Pepperstone, FTMO, or
                FundedNext cTrader account via official OAuth 2.0. Your real broker balance and open
                positions sync automatically—zero VPS, zero passwords shared.
              </p>
            </div>
            <div className="lg:col-span-7">
              <LiveBrokerSyncDemo />
            </div>
          </div>
        </section>

        {/* ── FEATURE 4: GUARDED VS. RAW EXECUTION MODES ── */}
        <section id="modes" className="max-w-5xl mx-auto px-5 sm:px-8 py-20 border-t border-white/[0.06]">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
            <div className="lg:col-span-7 order-2 lg:order-1">
              <ExecutionModeSwitcherDemo />
            </div>
            <div className="lg:col-span-5 order-1 lg:order-2 space-y-4">
              <div className="text-[11px] uppercase tracking-[0.18em] text-[#71717A]">
                04 · Guarded vs. RAW Control
              </div>
              <h2 className={`text-3xl sm:text-4xl font-semibold tracking-tight leading-tight ${SILVER_HEADING}`}>
                Trade with smart protection—or full speed.
              </h2>
              <p className="text-sm sm:text-base text-[#A1A1AA] leading-relaxed">
                Switch anytime between Guarded Mode for steady, protected execution or RAW Mode to
                capture every high-momentum burst on the exact markets you choose.
              </p>
            </div>
          </div>
        </section>

        {/* ── FEATURE 5: AUTOMATED RISK ENGINE & LIVE JOURNAL ── */}
        <section id="journal" className="max-w-5xl mx-auto px-5 sm:px-8 py-20 border-t border-white/[0.06]">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
            <div className="lg:col-span-5 space-y-4">
              <div className="text-[11px] uppercase tracking-[0.18em] text-[#71717A]">
                05 · Risk Sizing &amp; Auto-Journal
              </div>
              <h2 className={`text-3xl sm:text-4xl font-semibold tracking-tight leading-tight ${SILVER_HEADING}`}>
                Every trade sized, tracked, and journaled for you.
              </h2>
              <p className="text-sm sm:text-base text-[#A1A1AA] leading-relaxed">
                Stop calculating lot sizes by hand or filling spreadsheets. TRAXO automatically
                computes exact position volume from your live balance and records every fill,
                exit, and net result in your personal trading journal.
              </p>
            </div>
            <div className="lg:col-span-7">
              <RiskAndJournalDemo />
            </div>
          </div>
        </section>

        {/* ── FINAL FLOATING CTA (NO PAYWALL) ── */}
        <section className="max-w-5xl mx-auto px-5 sm:px-8 py-24 border-t border-white/[0.06]">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-8">
            <div className="space-y-3 max-w-xl">
              <h2 className={`text-3xl sm:text-4xl font-semibold tracking-tight ${SILVER_HEADING}`}>
                Ready to see TRAXO run live?
              </h2>
              <p className="text-sm sm:text-base text-[#A1A1AA]">
                Start on built-in Paper Trading or connect your cTrader demo/live broker in under 60
                seconds.
              </p>
            </div>
            <div className="flex items-center gap-4 shrink-0">
              <Link
                to="/register"
                className="inline-flex items-center gap-2 h-11 px-6 rounded-full bg-[#F4F4F5] text-[#09090B] text-sm font-semibold hover:bg-white transition-colors"
              >
                Create Account
                <PiArrowRight className="w-4 h-4" />
              </Link>
              <Link
                to="/login"
                className="inline-flex items-center gap-2 h-11 px-5 rounded-full border border-white/[0.14] text-sm font-medium text-[#D4D4D8] hover:text-white hover:border-white/30 transition-colors"
              >
                Sign in
              </Link>
            </div>
          </div>
        </section>
      </main>

      <LandingFooter />
    </div>
  )
}
