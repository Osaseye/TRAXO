import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { PiArrowLeft } from 'react-icons/pi'
import { LandingNav } from '@/components/landing/LandingNav'
import { LandingFooter } from '@/components/landing/LandingFooter'

const SILVER_HEADING =
  'bg-gradient-to-b from-white via-[#E4E4E7] to-[#9CA3AF] bg-clip-text text-transparent'

interface PublicPageLayoutProps {
  eyebrow: string
  title: string
  subtitle: string
  updatedAt?: string
  children: ReactNode
}

export function PublicPageLayout({
  eyebrow,
  title,
  subtitle,
  updatedAt,
  children,
}: PublicPageLayoutProps) {
  return (
    <div className="relative min-h-screen bg-[#09090B] text-[#E4E4E7] font-sans overflow-x-clip selection:bg-white/20 selection:text-white">
      <LandingNav />

      <main className="relative z-10 pt-28 sm:pt-36 pb-24">
        <div className="max-w-4xl mx-auto px-6 sm:px-10">
          <Link
            to="/"
            className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-[0.14em] text-[#71717A] hover:text-[#F4F4F5] transition-colors mb-8"
          >
            <PiArrowLeft className="w-3.5 h-3.5" />
            <span>Back to TRAXO</span>
          </Link>

          <header className="space-y-4 pb-10 border-b border-white/[0.08]">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-[11px] font-mono uppercase tracking-[0.18em] text-[#71717A]">
                {eyebrow}
              </span>
              {updatedAt && (
                <span className="text-[11px] font-mono text-[#52525B]">
                  Last updated · {updatedAt}
                </span>
              )}
            </div>

            <h1
              className={`text-3xl sm:text-5xl font-semibold tracking-[-0.03em] leading-[1.08] ${SILVER_HEADING}`}
            >
              {title}
            </h1>

            <p className="text-sm sm:text-base text-[#A1A1AA] leading-relaxed max-w-2xl">
              {subtitle}
            </p>
          </header>

          <div className="pt-10 space-y-12">{children}</div>
        </div>
      </main>

      <LandingFooter />
    </div>
  )
}
