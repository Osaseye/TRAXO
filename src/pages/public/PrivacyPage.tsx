import { PublicPageLayout } from './PublicPageLayout'

const SECTIONS = [
  {
    title: '1. Information We Collect',
    body: 'We collect only the information needed to operate your trading desk: your email address and authentication profile, your risk/guardrail configuration, trade execution telemetry (entries, exits, journal notes), and revocable broker OAuth tokens or Native Bridge heartbeat metadata.',
  },
  {
    title: '2. What We Never Store',
    body: 'TRAXO never asks for or stores your broker login passwords, banking credentials, or withdrawal PINs. Broker links operate exclusively via official OAuth 2.0 tokens or user-revocable Bridge Keys.',
  },
  {
    title: '3. How Your Data Is Used',
    body: 'Your account telemetry is used strictly to route your authorized trades, enforce your configured risk guardrails, populate your personal Trading Journal and Replay Lab, and personalize your AI Regime Calendar and Telegram notifications. We do not sell your personal data or trading history to third parties.',
  },
  {
    title: '4. AI Features & Privacy',
    body: 'When you request an AI Regime Brief or interact with the TRAXO AI Orb, only the relevant market regime context and your question are sent to our AI inference provider to generate your response. Sensitive credentials and broker tokens are never included in AI prompts.',
  },
  {
    title: '5. Security & Deletion',
    body: 'All traffic is encrypted in transit over HTTPS/TLS. You may disconnect your broker, rotate or revoke your Native Bridge key, or request full account deletion at any time by contacting info@traxo.app.',
  },
]

export default function PrivacyPage() {
  return (
    <PublicPageLayout
      eyebrow="Legal · Privacy Policy"
      title="Privacy Policy"
      subtitle="How TRAXO handles your account data, broker connections, trade telemetry, and AI requests."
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
