import React from 'react'

export interface BrokerBrandInfo {
  id: string
  name: string
  tagline: string
  renderIcon: (className?: string) => React.ReactNode
}

/**
 * Crisp full-color official-style SVG brand marks for cTrader & supported cTrader brokers.
 * Rendered in authentic brand colors (never monochrome/silver).
 */
export function CTraderLogo({ className = 'w-7 h-7' }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 36" fill="none" className={className} aria-label="cTrader">
      <rect width="36" height="36" rx="9" fill="#0D2235" />
      <path
        d="M23.8 11.4A8.6 8.6 0 1 0 23.8 24.6"
        stroke="#00C48C"
        strokeWidth="3.6"
        strokeLinecap="round"
      />
      <path
        d="M24.5 14.2L29 18L24.5 21.8"
        stroke="#00E5A3"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="18" cy="18" r="2.3" fill="#FFFFFF" />
    </svg>
  )
}

export function FxProLogo({ className = 'w-6 h-6' }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 36" fill="none" className={className} aria-label="FxPro">
      <rect width="36" height="36" rx="8" fill="#E30613" />
      <path d="M8 11h10v3.2h-6.2v2.9h5.3v3.1h-5.3V25H8V11z" fill="#FFFFFF" />
      <path
        d="M19.5 11h5.1c3 0 4.9 1.7 4.9 4.4 0 2.7-1.9 4.5-4.9 4.5h-1.6V25h-3.5V11zm3.5 6h1.3c1.1 0 1.7-.6 1.7-1.6s-.6-1.5-1.7-1.5H23V17z"
        fill="#FFFFFF"
      />
    </svg>
  )
}

export function FusionMarketsLogo({ className = 'w-6 h-6' }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 36" fill="none" className={className} aria-label="Fusion Markets">
      <rect width="36" height="36" rx="8" fill="#0B1F3A" />
      <path d="M10 10h16l-3.2 4.5H14.5v3.2h7.6l-2.6 4.1h-5V26H10V10z" fill="#00D4FF" />
      <circle cx="25.5" cy="23.5" r="3.2" fill="#2563EB" />
    </svg>
  )
}

export function ICMarketsLogo({ className = 'w-6 h-6' }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 36" fill="none" className={className} aria-label="IC Markets">
      <rect width="36" height="36" rx="8" fill="#111827" />
      <rect x="8.5" y="10" width="3.8" height="16" rx="1.2" fill="#22C55E" />
      <path
        d="M27 13.5a7.2 7.2 0 1 0 0 9"
        stroke="#22C55E"
        strokeWidth="3.6"
        strokeLinecap="round"
      />
    </svg>
  )
}

export function PepperstoneLogo({ className = 'w-6 h-6' }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 36" fill="none" className={className} aria-label="Pepperstone">
      <rect width="36" height="36" rx="8" fill="#18181B" />
      <path
        d="M11 25V11h7.2c3.5 0 5.8 2 5.8 5.1 0 3.1-2.3 5.2-5.8 5.2h-3.3V25H11zm3.9-6.9h2.9c1.4 0 2.2-.7 2.2-2s-.8-1.9-2.2-1.9h-2.9v3.9z"
        fill="#F97316"
      />
      <circle cx="25.5" cy="24" r="2.4" fill="#FB923C" />
    </svg>
  )
}

export function FTMOLogo({ className = 'w-6 h-6' }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 36" fill="none" className={className} aria-label="FTMO">
      <rect width="36" height="36" rx="8" fill="#0F172A" />
      <path d="M8 24V12l5.5 6.5L19 12v12h-3.2v-6.2L13.5 21l-2.3-3.2V24H8z" fill="#38BDF8" />
      <circle cx="25.5" cy="18" r="4.5" stroke="#FFFFFF" strokeWidth="2.8" />
    </svg>
  )
}

export function FundedNextLogo({ className = 'w-6 h-6' }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 36" fill="none" className={className} aria-label="FundedNext">
      <rect width="36" height="36" rx="8" fill="#1E1B4B" />
      <path d="M9.5 25V11h10.5v3.3h-6.7v2.9h5.6v3.1h-5.6V25H9.5z" fill="#818CF8" />
      <path d="M21 25l5.5-14h-3.4l-5.5 14H21z" fill="#34D399" />
    </svg>
  )
}

export function FPMarketsLogo({ className = 'w-6 h-6' }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 36" fill="none" className={className} aria-label="FP Markets">
      <rect width="36" height="36" rx="8" fill="#0284C7" />
      <path d="M9 11h9.5v3.2h-5.8v2.8h4.9v3h-4.9V25H9V11z" fill="#FFFFFF" />
      <path
        d="M20 11h4.6c2.8 0 4.6 1.6 4.6 4.2s-1.8 4.3-4.6 4.3h-1.3V25H20V11zm3.3 5.6h1.1c1 0 1.6-.5 1.6-1.4s-.6-1.4-1.6-1.4h-1.1v2.8z"
        fill="#E0F2FE"
      />
    </svg>
  )
}

export function BlackBullLogo({ className = 'w-6 h-6' }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 36" fill="none" className={className} aria-label="BlackBull Markets">
      <rect width="36" height="36" rx="8" fill="#09090B" stroke="#27272A" />
      <path
        d="M10 12c2.5 3 5.2 4.2 8 4.2s5.5-1.2 8-4.2c-1 5-3.2 8.2-8 12.2-4.8-4-7-7.2-8-12.2z"
        fill="#10B981"
      />
      <circle cx="18" cy="18.2" r="2.2" fill="#09090B" />
    </svg>
  )
}

export const CTRADER_SUPPORTED_BROKERS: BrokerBrandInfo[] = [
  { id: 'fxpro', name: 'FxPro', tagline: 'Global FX & Gold ECN', renderIcon: (c) => <FxProLogo className={c} /> },
  { id: 'fusion', name: 'Fusion Markets', tagline: 'Ultra-Low Spread · 1:500', renderIcon: (c) => <FusionMarketsLogo className={c} /> },
  { id: 'icmarkets', name: 'IC Markets', tagline: 'Raw Spread Institutional', renderIcon: (c) => <ICMarketsLogo className={c} /> },
  { id: 'pepperstone', name: 'Pepperstone', tagline: 'Razor cTrader Execution', renderIcon: (c) => <PepperstoneLogo className={c} /> },
  { id: 'ftmo', name: 'FTMO', tagline: 'Funded Prop Accounts', renderIcon: (c) => <FTMOLogo className={c} /> },
  { id: 'fundednext', name: 'FundedNext', tagline: 'Prop Firm cTrader', renderIcon: (c) => <FundedNextLogo className={c} /> },
  { id: 'fpmarkets', name: 'FP Markets', tagline: 'Raw ECN Pricing', renderIcon: (c) => <FPMarketsLogo className={c} /> },
  { id: 'blackbull', name: 'BlackBull', tagline: 'Institutional Liquidity', renderIcon: (c) => <BlackBullLogo className={c} /> },
]

/**
 * Metallic Silver SVG Market Icons (Gold, FX Majors, Nasdaq Futures)
 */
export function SilverGoldIcon({ className = 'w-6 h-6' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" fill="none" className={className} aria-label="Gold XAUUSD">
      <defs>
        <linearGradient id="traxoSilverGold" x1="4" y1="6" x2="28" y2="26" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="48%" stopColor="#D4D4D8" />
          <stop offset="100%" stopColor="#71717A" />
        </linearGradient>
      </defs>
      <path d="M9.5 11.5L12 7h8l2.5 4.5H9.5z" stroke="url(#traxoSilverGold)" strokeWidth="1.6" strokeLinejoin="round" />
      <path d="M5.5 24.5L8.2 15h15.6l2.7 9.5H5.5z" stroke="url(#traxoSilverGold)" strokeWidth="1.6" strokeLinejoin="round" />
      <path d="M12.5 15L11 24.5M19.5 15L21 24.5" stroke="url(#traxoSilverGold)" strokeWidth="1.3" strokeOpacity="0.6" />
    </svg>
  )
}

export function SilverForexIcon({ className = 'w-6 h-6' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" fill="none" className={className} aria-label="Forex Majors">
      <defs>
        <linearGradient id="traxoSilverFx" x1="4" y1="4" x2="28" y2="28" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="50%" stopColor="#D4D4D8" />
          <stop offset="100%" stopColor="#71717A" />
        </linearGradient>
      </defs>
      <circle cx="16" cy="16" r="10.5" stroke="url(#traxoSilverFx)" strokeWidth="1.5" />
      <ellipse cx="16" cy="16" rx="4.8" ry="10.5" stroke="url(#traxoSilverFx)" strokeWidth="1.3" />
      <path d="M6 12.5h20M6 19.5h20" stroke="url(#traxoSilverFx)" strokeWidth="1.3" strokeOpacity="0.75" />
    </svg>
  )
}

export function SilverFuturesIcon({ className = 'w-6 h-6' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" fill="none" className={className} aria-label="Nasdaq Futures MNQ">
      <defs>
        <linearGradient id="traxoSilverFut" x1="4" y1="6" x2="28" y2="26" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="50%" stopColor="#D4D4D8" />
          <stop offset="100%" stopColor="#71717A" />
        </linearGradient>
      </defs>
      <path
        d="M5 22.5L11.5 16l4.2 4.2L26.5 9.5"
        stroke="url(#traxoSilverFut)"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M21 9.5h5.5V15"
        stroke="url(#traxoSilverFut)"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M5 26h22" stroke="url(#traxoSilverFut)" strokeWidth="1.2" strokeOpacity="0.45" strokeLinecap="round" />
    </svg>
  )
}
