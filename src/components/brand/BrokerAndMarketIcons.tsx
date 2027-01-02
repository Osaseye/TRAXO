import React from 'react'

export interface BrokerBrandInfo {
  id: string
  name: string
  tagline: string
  logoSrc: string
  renderIcon: (className?: string) => React.ReactNode
}

function makeBrokerLogo(src: string, alt: string) {
  return function BrokerLogo({ className = 'w-6 h-6' }: { className?: string }) {
    return (
      <img
        src={src}
        alt={alt}
        loading="lazy"
        className={`${className} rounded-md object-contain shrink-0`}
      />
    )
  }
}

export const CTraderLogo = makeBrokerLogo('/brokers/ctrader.png', 'cTrader')
export const FxProLogo = makeBrokerLogo('/brokers/fxpro.png', 'FxPro')
export const FusionMarketsLogo = makeBrokerLogo('/brokers/fusion.png', 'Fusion Markets')
export const ICMarketsLogo = makeBrokerLogo('/brokers/icmarkets.png', 'IC Markets')
export const PepperstoneLogo = makeBrokerLogo('/brokers/pepperstone.png', 'Pepperstone')
export const FTMOLogo = makeBrokerLogo('/brokers/ftmo.png', 'FTMO')
export const FundedNextLogo = makeBrokerLogo('/brokers/fundednext.png', 'FundedNext')
export const FPMarketsLogo = makeBrokerLogo('/brokers/fpmarkets.png', 'FP Markets')
export const BlackBullLogo = makeBrokerLogo('/brokers/blackbull.png', 'BlackBull Markets')
export const ExnessLogo = makeBrokerLogo('/brokers/exness.png', 'Exness')
export const MetaTrader5Logo = makeBrokerLogo('/brokers/mt5.png', 'MetaTrader 5')
export const MetaTraderLogo = MetaTrader5Logo

export const CTRADER_SUPPORTED_BROKERS: BrokerBrandInfo[] = [
  { id: 'fxpro', name: 'FxPro', tagline: 'Global FX & Gold ECN', logoSrc: '/brokers/fxpro.png', renderIcon: (c) => <FxProLogo className={c} /> },
  { id: 'fusion', name: 'Fusion Markets', tagline: 'Ultra-Low Spread · 1:500', logoSrc: '/brokers/fusion.png', renderIcon: (c) => <FusionMarketsLogo className={c} /> },
  { id: 'icmarkets', name: 'IC Markets', tagline: 'Raw Spread Institutional', logoSrc: '/brokers/icmarkets.png', renderIcon: (c) => <ICMarketsLogo className={c} /> },
  { id: 'pepperstone', name: 'Pepperstone', tagline: 'Razor cTrader Execution', logoSrc: '/brokers/pepperstone.png', renderIcon: (c) => <PepperstoneLogo className={c} /> },
  { id: 'ftmo', name: 'FTMO', tagline: 'Funded Prop Accounts', logoSrc: '/brokers/ftmo.png', renderIcon: (c) => <FTMOLogo className={c} /> },
  { id: 'fundednext', name: 'FundedNext', tagline: 'Prop Firm cTrader', logoSrc: '/brokers/fundednext.png', renderIcon: (c) => <FundedNextLogo className={c} /> },
  { id: 'fpmarkets', name: 'FP Markets', tagline: 'Raw ECN Pricing', logoSrc: '/brokers/fpmarkets.png', renderIcon: (c) => <FPMarketsLogo className={c} /> },
  { id: 'blackbull', name: 'BlackBull', tagline: 'Institutional Liquidity', logoSrc: '/brokers/blackbull.png', renderIcon: (c) => <BlackBullLogo className={c} /> },
]

/**
 * Metallic Silver SVG Market Icons (Gold, FX Majors, Nasdaq Futures)
 */
export function SilverGoldIcon({ className = 'w-5 h-5' }: { className?: string }) {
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

export function SilverForexIcon({ className = 'w-5 h-5' }: { className?: string }) {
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

export function SilverFuturesIcon({ className = 'w-5 h-5' }: { className?: string }) {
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
