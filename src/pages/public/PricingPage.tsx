import { Link } from 'react-router'
import { PiArrowRight, PiCheck } from 'react-icons/pi'
import { PublicPageLayout } from './PublicPageLayout'

const TIERS = [
  {
    name: 'Retail Core',
    price: '$97',
    cadence: '/ month',
    tag: 'Paper + Live Signals',
    description:
      'For disciplined traders who want institutional signal detection, TRAXO Paper simulation, and the AI Regime Calendar.',
    features: [
      'Real-time Forex & Gold signal stream',
      'TRAXO Paper broker simulation engine',
      'Automated Daily Journal & Trade Replay',
      'AI-Assisted Regime & Liquidity Calendar',
      'TRAXO AI interactive platform guide',
    ],
    cta: 'Start with Retail Core',
    featured: false,
  },
  {
    name: 'Pro Quantitative',
    price: '$297',
    cadence: '/ month',
    tag: 'Most Popular · Autonomous',
    description:
      'Full autonomous execution across cTrader OAuth & Native Bridge with 9-point Guarded Mode and Telegram command center.',
    features: [
      'Everything in Retail Core',
      'Autonomous Auto-Trader (Guarded & RAW modes)',
      'Direct cTrader Open API (OAuth 2.0) sync',
      'TRAXO Native Bridge (cTrader cBot & MT5 EA)',
      'Dynamic TP1 → Breakeven → TP2 management',
      'Telegram Command Bot & Equity Guard alerts',
    ],
    cta: 'Launch Pro Quantitative',
    featured: true,
  },
  {
    name: 'Institutional / RAW Elite',
    price: '$997',
    cadence: '/ month',
    tag: 'Multi-Account Desk',
    description:
      'Built for prop-firm managers and private desks running multi-account capital allocation with custom guardrail profiles.',
    features: [
      'Everything in Pro Quantitative',
      'Multi-account execution routing & custom risk caps',
      'Priority Gemini AI Regime Brief & telemetry',
      'Walk-forward backtest lab & custom strategy tuning',
      'Dedicated onboarding & bridge deployment support',
    ],
    cta: 'Request Desk Access',
    featured: false,
  },
]

const FAQS = [
  {
    q: 'Can I test TRAXO without risking live capital?',
    a: 'Yes. Every account includes TRAXO Paper — our internal simulation engine with realistic spreads, TP1/BE/TP2 management, and full journaling so you can validate performance before linking a live broker.',
  },
  {
    q: 'Does TRAXO ever store my broker password?',
    a: 'Never. Direct cTrader connections use official OAuth 2.0 tokens, and the TRAXO Native Bridge authenticates using a revocable Bridge Key inside your own cTrader or MT5 terminal.',
  },
  {
    q: 'What happens during low-liquidity weeks like mid-December?',
    a: 'The AI-Assisted Regime Calendar flags low-output weeks, bank holidays, and macro catalysts (NFP/CPI) ahead of time, and Guarded Mode enforces your daily loss cap, session windows, and 4H macro trend filter automatically.',
  },
]

export default function PricingPage() {
  return (
    <PublicPageLayout
      eyebrow="Membership & Access"
      title="Transparent tiers built for serious execution."
      subtitle="Start on TRAXO Paper, upgrade to autonomous broker execution when ready. No hidden performance fees or profit splits."
      updatedAt="December 2026"
    >
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {TIERS.map((tier) => (
          <div
            key={tier.name}
            className={`rounded-2xl p-6 flex flex-col justify-between space-y-6 border ${
              tier.featured
                ? 'bg-[#141418] border-[#F4F4F5]/35 shadow-[0_0_40px_rgba(255,255,255,0.04)]'
                : 'bg-[#111114] border-white/[0.07]'
            }`}
          >
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10.5px] font-mono uppercase tracking-[0.14em] text-[#A1A1AA]">
                  {tier.tag}
                </span>
              </div>

              <div>
                <h2 className="text-lg font-semibold text-[#FAFAFA]">{tier.name}</h2>
                <div className="mt-2 flex items-baseline gap-1.5">
                  <span className="text-3xl sm:text-4xl font-semibold tracking-tight text-white tabular-nums">
                    {tier.price}
                  </span>
                  <span className="text-xs font-mono text-[#71717A]">{tier.cadence}</span>
                </div>
              </div>

              <p className="text-xs sm:text-sm text-[#A1A1AA] leading-relaxed">
                {tier.description}
              </p>

              <ul className="space-y-2.5 pt-4 border-t border-white/[0.06]">
                {tier.features.map((feat) => (
                  <li key={feat} className="flex items-start gap-2.5 text-xs sm:text-[13px] text-[#D4D4D8]">
                    <PiCheck className="w-4 h-4 text-[#F4F4F5] shrink-0 mt-0.5" />
                    <span>{feat}</span>
                  </li>
                ))}
              </ul>
            </div>

            <Link
              to="/register"
              className={`inline-flex items-center justify-center gap-2 h-11 px-5 rounded-full text-xs sm:text-sm font-semibold transition-colors ${
                tier.featured
                  ? 'bg-[#F4F4F5] text-[#09090B] hover:bg-white'
                  : 'bg-white/[0.06] text-[#F4F4F5] border border-white/[0.12] hover:bg-white/[0.12]'
              }`}
            >
              <span>{tier.cta}</span>
              <PiArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        ))}
      </div>

      {/* FAQ */}
      <section className="space-y-4 pt-4">
        <div className="text-[11px] font-mono uppercase tracking-[0.18em] text-[#71717A]">
          Frequently Asked Questions
        </div>
        <div className="divide-y divide-white/[0.07] rounded-2xl bg-[#111114] border border-white/[0.07] px-6">
          {FAQS.map((item) => (
            <div key={item.q} className="py-5 space-y-2">
              <h3 className="text-sm sm:text-base font-semibold text-[#FAFAFA]">{item.q}</h3>
              <p className="text-xs sm:text-sm text-[#A1A1AA] leading-relaxed">{item.a}</p>
            </div>
          ))}
        </div>
      </section>
    </PublicPageLayout>
  )
}
