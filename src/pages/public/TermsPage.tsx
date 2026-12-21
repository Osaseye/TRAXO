import { PublicPageLayout } from './PublicPageLayout'

const SECTIONS = [
  {
    title: '1. Acceptance of Terms',
    body: 'By creating an account or accessing the TRAXO platform, APIs, Native Bridge scripts, or Telegram bots, you agree to be bound by these Terms of Service and our Risk Disclosure. If you do not agree, do not use the platform.',
  },
  {
    title: '2. Eligibility & Account Security',
    body: 'You must be at least 18 years old and legally permitted to use self-directed trading software in your jurisdiction. You are responsible for maintaining the confidentiality of your login credentials, Telegram chat links, and Native Bridge keys.',
  },
  {
    title: '3. License & Intellectual Property',
    body: 'TRAXO grants you a limited, non-exclusive, non-transferable license to use the web terminal, cTrader cBot, and MT5 Expert Advisor strictly for your own personal or authorized desk accounts. Reverse-engineering, reselling signals, redistributing proprietary strategy logic, or scraping TRAXO endpoints is strictly prohibited.',
  },
  {
    title: '4. Third-Party Brokers & Connectivity',
    body: 'TRAXO is an independent software platform and is not affiliated with, endorsed by, or acting as a broker or custodian for FxPro, Fusion Markets, IC Markets, Exness, Pepperstone, cTrader, or MetaQuotes. All deposits, withdrawals, margin requirements, and order fills are governed solely by your agreement with your chosen broker.',
  },
  {
    title: '5. Limitation of Liability',
    body: 'To the maximum extent permitted by law, TRAXO and its operators shall not be liable for any direct, indirect, incidental, or consequential trading losses, missed signals, broker rejections, slippage, or downtime arising from your use of the software.',
  },
  {
    title: '6. Contact',
    body: 'Questions regarding these Terms of Service may be sent to info@traxo.app.',
  },
]

export default function TermsPage() {
  return (
    <PublicPageLayout
      eyebrow="Legal · Terms of Service"
      title="Terms of Service"
      subtitle="The terms governing access to the TRAXO web terminal, execution bridges, AI Regime Calendar, and Telegram services."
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
