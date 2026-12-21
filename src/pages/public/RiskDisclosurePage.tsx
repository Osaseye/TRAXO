import { PublicPageLayout } from './PublicPageLayout'

const SECTIONS = [
  {
    title: '1. High-Risk Investment Warning',
    body: 'Trading foreign exchange (Forex), spot metals (Gold/XAUUSD), indices, and futures on margin carries a high level of risk and may not be suitable for all investors. Leverage can work both for and against you. Before deciding to trade live capital, carefully consider your investment objectives, level of experience, and risk appetite. You could sustain a loss of some or all of your initial investment and should never risk capital you cannot afford to lose.',
  },
  {
    title: '2. Software Tool — Not Financial Advice',
    body: 'TRAXO provides algorithmic market-structure software, historical replay tools, risk-guardrail automation, and AI-assisted liquidity calendars strictly for informational and self-directed execution purposes. Nothing published on TRAXO, its terminal, Telegram notifications, or AI Regime Briefs constitutes personalized investment advice, a fiduciary recommendation, or a solicitation to buy or sell any financial instrument.',
  },
  {
    title: '3. Automated & Algorithmic Execution Risks',
    body: 'Automated trading systems — whether routed via cTrader Open API or the TRAXO Native Execution Bridge (cBot / MT5 EA) — are subject to market gaps, slippage, widened spreads during news or rollover, broker execution rejections, internet disconnections, and third-party API downtime. Guarded Mode, daily loss caps, and stop-loss orders are designed to mitigate risk but cannot guarantee fills at exact prices during extreme market volatility.',
  },
  {
    title: '4. Hypothetical & Historical Performance',
    body: 'Results generated in TRAXO Paper simulation, historical backtests, Trade Replay, or past live sessions are not indicative of future performance. Market regimes change — including seasonal year-end liquidity crunches, central bank policy shifts, and unexpected geopolitical shocks — and past strategy expectancy does not guarantee future profitability.',
  },
  {
    title: '5. User Responsibility & Control',
    body: 'You retain sole responsibility for configuring your risk-per-trade, daily loss caps, allowed symbols, session windows, and broker account funding. You may pause Auto-Trader, revoke OAuth/Bridge keys, or flatten open positions directly through your broker terminal at any time.',
  },
]

export default function RiskDisclosurePage() {
  return (
    <PublicPageLayout
      eyebrow="Legal · Risk Disclosure"
      title="Trading & Automated Execution Risk Disclosure"
      subtitle="Please read this risk disclosure carefully before connecting a live broker or activating autonomous execution on TRAXO."
      updatedAt="December 2026"
    >
      <div className="space-y-6">
        {SECTIONS.map((s) => (
          <section
            key={s.title}
            className="rounded-2xl bg-[#111114] border border-white/[0.07] p-6 space-y-2.5"
          >
            <h2 className="text-base sm:text-lg font-semibold text-[#FAFAFA]">{s.title}</h2>
            <p className="text-sm text-[#A1A1AA] leading-relaxed">{s.body}</p>
          </section>
        ))}
      </div>
    </PublicPageLayout>
  )
}
