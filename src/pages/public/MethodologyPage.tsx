import { Link } from 'react-router'
import { PiArrowRight } from 'react-icons/pi'
import { PublicPageLayout } from './PublicPageLayout'

const PILLARS = [
  {
    index: '01',
    title: 'Tri-Market Institutional Detection',
    summary:
      'Every minute, TRAXO scans Gold (XAUUSD), Forex majors (USDJPY, GBPUSD, EURUSD, AUDUSD), and Nasdaq futures (MNQ) across multi-timeframe structure.',
    bullets: [
      'Supply & Demand institutional displacement zones with automated freshness scoring.',
      'Order Block, Liquidity Sweep, Sovereign Fix, Aurum Fix, and Barrier Grid engines.',
      'Walk-forward validated strategy registry — strategies that lose edge are automatically paused until re-verified.',
    ],
  },
  {
    index: '02',
    title: '9-Point Guarded Mode & 4H Macro Alignment',
    summary:
      'Guarded Mode protects capital from choppy liquidity regimes and counter-trend traps before a single order reaches your broker.',
    bullets: [
      '4H Macro Trend Gate blocks counter-trend entries when higher-timeframe structure disagrees.',
      'Session Window Enforcement removes Asia dead-zone chop (00:00–05:59 UTC), London open fakes, and daily rollover spikes.',
      'Daily Loss Cap, Max Open Positions, Per-Symbol Exposure Lock, and Confidence Floor enforced server-side on every signal.',
    ],
  },
  {
    index: '03',
    title: 'Dynamic Position Management (TP1 → BE → TP2)',
    summary:
      'TRAXO never fires and forgets. Open trades are actively managed with institutional partial-profit and breakeven logic.',
    bullets: [
      'Exact dollar-risk position sizing calculated from live equity and stop-loss distance.',
      'Automatic partial profit lock at TP1 followed by Stop Loss migration to breakeven.',
      'Pending LIMIT orders automatically expire after 4 hours or immediately cancel if price breaches the invalidation Stop Loss.',
    ],
  },
  {
    index: '04',
    title: 'AI-Assisted Regime & Liquidity Calendar',
    summary:
      'Strategy edge depends on market liquidity. TRAXO evaluates every week, day, and UTC/local hour before you deploy capital.',
    bullets: [
      'Flags institutional seasonal regimes including the mid-December desk wind-down, bank holidays, and quarter-end rebalancing.',
      'Maps recurring macro catalysts (NFP 1st Friday, mid-month CPI) alongside TRAXO live intraday telemetry.',
      'Interactive Gemini-powered Regime Brief answers plain-English questions on when to trade, reduce risk, or stand down.',
    ],
  },
  {
    index: '05',
    title: 'Dual Execution Architecture (cTrader OAuth & Native Bridge)',
    summary:
      'Connect your broker through the channel that fits your account — with zero strategy IP exposed on the client side.',
    bullets: [
      'Direct cTrader Open API (OAuth 2.0) for supported brokers — zero VPS and zero passwords stored.',
      'TRAXO Native Execution Bridge (cTrader cBot & MT5 Expert Advisor) for brokers that restrict external API trading, running natively inside your platform.',
      'Built-in TRAXO Paper simulation engine to test guardrails and strategies with zero live risk.',
    ],
  },
]

export default function MethodologyPage() {
  return (
    <PublicPageLayout
      eyebrow="Platform Architecture"
      title="How TRAXO detects, filters, and executes."
      subtitle="An inside look at the signal engines, risk guardrails, AI regime calendar, and broker execution layers powering the TRAXO desk."
      updatedAt="December 2026"
    >
      <div className="space-y-8">
        {PILLARS.map((pillar) => (
          <section
            key={pillar.index}
            className="rounded-2xl bg-[#111114] border border-white/[0.07] p-6 sm:p-8 space-y-4"
          >
            <div className="flex items-center gap-3">
              <span className="text-[11px] font-mono uppercase tracking-[0.18em] text-[#71717A]">
                {pillar.index}
              </span>
              <span className="h-px flex-1 bg-white/[0.06]" />
            </div>
            <h2 className="text-xl sm:text-2xl font-semibold tracking-tight text-[#FAFAFA]">
              {pillar.title}
            </h2>
            <p className="text-sm sm:text-base text-[#A1A1AA] leading-relaxed">
              {pillar.summary}
            </p>
            <ul className="space-y-2.5 pt-2 border-t border-white/[0.06]">
              {pillar.bullets.map((b) => (
                <li key={b} className="flex items-start gap-3 text-sm text-[#D4D4D8] leading-relaxed">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#E4E4E7] mt-2 shrink-0" />
                  <span>{b}</span>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>

      <section className="rounded-2xl bg-[#111114] border border-white/[0.08] p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
        <div className="space-y-1.5">
          <div className="text-base sm:text-lg font-semibold text-[#FAFAFA]">
            Test the full pipeline on TRAXO Paper first.
          </div>
          <p className="text-sm text-[#A1A1AA]">
            Create an account in seconds and inspect live signals, Guarded Mode, and the AI Regime Calendar.
          </p>
        </div>
        <Link
          to="/register"
          className="inline-flex items-center justify-center gap-2 h-11 px-6 rounded-full bg-[#F4F4F5] text-[#09090B] text-sm font-semibold hover:bg-white transition-colors shrink-0"
        >
          <span>Launch Terminal</span>
          <PiArrowRight className="w-4 h-4" />
        </Link>
      </section>
    </PublicPageLayout>
  )
}
