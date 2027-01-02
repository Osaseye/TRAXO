import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  PiArrowLeft,
  PiArrowsClockwise,
  PiBell,
  PiCaretRight,
  PiCheck,
  PiCopy,
  PiCpu,
  PiDownloadSimple,
  PiFloppyDisk,
  PiInfo,
  PiLink,
  PiPower,
  PiShieldCheck,
  PiSpeakerHigh,
  PiUser,
  PiWallet,
  PiWrench,
} from 'react-icons/pi'
import { isAdminEmail } from '@/lib/userSignalScope'
import {
  ONBOARDING_STRATEGIES,
  type OnboardingStrategyId,
  useOnboardingStore,
} from '@/stores/useOnboardingStore'
import {
  resolveClientAccountTier,
  useTradingContextStore,
  type AccountTierMode,
  type AutoTradeSessionFilter,
  type ChartSymbol,
  type ChartTimeframe,
} from '@/stores/useTradingContextStore'
import { usePaperBroker } from '@/hooks/usePaperBroker'
import { BrokerIntegrationsSection } from '@/components/settings/BrokerIntegrationsSection'
import {
  CTraderLogo,
  ExnessLogo,
  FxProLogo,
  ICMarketsLogo,
  MetaTrader5Logo,
} from '@/components/brand/BrokerAndMarketIcons'
import { getBrokerConnections, getTradingContext, postTradingContext } from '@/lib/api'
import { useAuthStore } from '@/stores/useAuthStore'
import { showToast } from '@/stores/useToastStore'
import { cn, formatAccountCurrency } from '@/lib/utils'

function formatCurrency(value: number, currency?: string) {
  return formatAccountCurrency(value, currency)
}

const NOTIF_SYMBOL_GROUPS: Array<{ label: string; symbols: ChartSymbol[] }> = [
  {
    label: 'Forex',
    symbols: ['EURUSD', 'GBPUSD', 'USDJPY', 'AUDUSD', 'USDCAD', 'USDCHF', 'NZDUSD', 'EURJPY', 'GBPJPY', 'EURGBP'],
  },
  { label: 'Gold', symbols: ['XAUUSD'] },
  { label: 'Futures', symbols: ['MNQ'] },
]

const NOTIF_TIMEFRAMES: ChartTimeframe[] = ['1m', '5m', '15m', '1H', '4H', '1D']

const ALLOWED_CATEGORIES: Array<{ id: string; label: string }> = [
  { id: 'forex', label: 'Forex Pairs' },
  { id: 'metals', label: 'Gold (XAU/USD)' },
  { id: 'indices', label: 'Futures (MNQ)' },
]

function playTestChime() {
  try {
    const ctx = new AudioContext()
    const gain = ctx.createGain()
    gain.gain.setValueAtTime(0.14, ctx.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.3)
    gain.connect(ctx.destination)
    ;[523.25, 659.25].forEach((freq, idx) => {
      const osc = ctx.createOscillator()
      osc.type = 'sine'
      osc.frequency.setValueAtTime(freq, ctx.currentTime + idx * 0.1)
      osc.connect(gain)
      osc.start(ctx.currentTime + idx * 0.1)
      osc.stop(ctx.currentTime + idx * 0.1 + 0.15)
    })
    setTimeout(() => {
      void ctx.close()
    }, 500)
  } catch {
    // AudioContext unavailable
  }
}

function TogglePill({
  enabled,
  onToggle,
  disabled = false,
  label,
}: {
  enabled: boolean
  onToggle: () => void
  disabled?: boolean
  label?: string
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={enabled}
      disabled={disabled}
      onClick={onToggle}
      aria-label={label}
      className="inline-flex min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0 items-center justify-end sm:justify-center shrink-0 disabled:opacity-40 disabled:cursor-not-allowed"
    >
      <span
        className={cn(
          'relative inline-flex h-7 w-12 sm:h-6 sm:w-11 shrink-0 items-center overflow-hidden rounded-full p-1 transition-colors',
          enabled ? 'bg-[#18181B]' : 'bg-[#18181B]',
        )}
      >
        <span
          className={cn(
            'inline-block h-5 w-5 sm:h-4 sm:w-4 rounded-full transition-transform duration-150',
            enabled ? 'translate-x-5 bg-[#34D399]' : 'translate-x-0 bg-[#71717A]',
          )}
        />
      </span>
    </button>
  )
}

type SettingsSectionView = 'hub' | 'brokers' | 'paper' | 'guardrails' | 'engines' | 'alerts'

const SECTION_META: Record<
  Exclude<SettingsSectionView, 'hub'>,
  { title: string; subtitle: string }
> = {
  brokers: {
    title: 'Broker Connections',
    subtitle: 'Connect cTrader, Tradovate, or custom webhooks for live & demo order routing.',
  },
  paper: {
    title: 'Paper Account & Capital',
    subtitle: 'Manage your isolated virtual balance, starting capital, and auto-sync preferences.',
  },
  guardrails: {
    title: 'Risk & Execution Guardrails',
    subtitle: 'Configure Auto-Trader mode, risk per trade, account tier, daily loss cap, and filters.',
  },
  engines: {
    title: 'Active Strategy Engines',
    subtitle: 'Enable or pause individual TRAXO quantitative strategies across live markets.',
  },
  alerts: {
    title: 'Alerts, Audio & Push',
    subtitle: 'Control in-app toasts, chime audio, browser push alerts, and symbol filters.',
  },
}

const AUTO_TRADE_SYMBOL_OPTIONS = [
  { symbol: 'USDJPY', tag: '#1 Edge' },
  { symbol: 'XAUUSD', tag: 'Gold' },
  { symbol: 'GBPUSD', tag: 'Core' },
  { symbol: 'EURUSD', tag: 'Core' },
  { symbol: 'AUDUSD', tag: 'Opt-in' },
  { symbol: 'USDCAD', tag: 'Drag' },
  { symbol: 'MNQ', tag: 'Futures' },
] as const

const AUTO_TRADE_STRATEGY_FILTER_OPTIONS = [
  { id: 'supply_demand', label: 'Supply & Demand', tag: 'Core' },
  { id: 'traxo_sovereign_fix', label: 'Sovereign Fix', tag: 'Core' },
  { id: 'traxo_aurum_fix', label: 'Aurum Fix', tag: 'Core' },
  { id: 'trend_following', label: 'Trend Following', tag: 'Core' },
  { id: 'traxo_kinetic_nr7', label: 'Kinetic NR7', tag: 'Core' },
  { id: 'traxo_barrier_grid', label: 'Barrier Grid', tag: 'Session' },
  { id: 'traxo_london_apex', label: 'London Apex', tag: 'Session' },
  { id: 'traxo_bullion_strike', label: 'Bullion Strike', tag: 'Gold' },
  { id: 'wick_rejection', label: 'Wick Rejection', tag: 'Off by Default' },
  { id: 'traxo_macro_vector', label: 'Macro Vector', tag: 'Off by Default' },
  { id: 'traxo_aurum_sweep', label: 'Aurum Sweep', tag: 'Off by Default' },
] as const

export default function Settings() {
  const [searchParams, setSearchParams] = useSearchParams()
  const authUser = useAuthStore((s) => s.user)
  const activeUid = authUser?.id ?? null
  const isAdmin = isAdminEmail(authUser?.email)
  const selectedStrategyId = useOnboardingStore((s) => s.selectedStrategyId)
  const selectedStrategyIds = useOnboardingStore((s) => s.selectedStrategyIds)
  const setSelectedStrategies = useOnboardingStore((s) => s.setSelectedStrategies)
  const toggleSelectedStrategy = useOnboardingStore((s) => s.toggleSelectedStrategy)

  const accountBalance = useTradingContextStore((s) => s.accountBalance)
  const setAccountBalance = useTradingContextStore((s) => s.setAccountBalance)
  const riskMode = useTradingContextStore((s) => s.riskMode)
  const setRiskMode = useTradingContextStore((s) => s.setRiskMode)
  const fixedRiskAmount = useTradingContextStore((s) => s.fixedRiskAmount)
  const setFixedRiskAmount = useTradingContextStore((s) => s.setFixedRiskAmount)
  const autoSyncBrokerBalance = useTradingContextStore((s) => s.autoSyncBrokerBalance)
  const setAutoSyncBrokerBalance = useTradingContextStore((s) => s.setAutoSyncBrokerBalance)
  const riskPerTradePct = useTradingContextStore((s) => s.riskPerTradePct)
  const setRiskPerTradePct = useTradingContextStore((s) => s.setRiskPerTradePct)
  const maxDailyLossPct = useTradingContextStore((s) => s.maxDailyLossPct)
  const setMaxDailyLossPct = useTradingContextStore((s) => s.setMaxDailyLossPct)

  const autoTradeGuardrailsEnabled = useTradingContextStore((s) => s.autoTradeGuardrailsEnabled)
  const autoTradeAccountTier = useTradingContextStore((s) => s.autoTradeAccountTier)
  const setAutoTradeAccountTier = useTradingContextStore((s) => s.setAutoTradeAccountTier)
  const autoTradeMinConfidence = useTradingContextStore((s) => s.autoTradeMinConfidence)
  const setAutoTradeMinConfidence = useTradingContextStore((s) => s.setAutoTradeMinConfidence)
  const autoTradeMidTfMinConfidence = useTradingContextStore((s) => s.autoTradeMidTfMinConfidence)
  const setAutoTradeMidTfMinConfidence = useTradingContextStore((s) => s.setAutoTradeMidTfMinConfidence)
  const autoTradeMaxPositions = useTradingContextStore((s) => s.autoTradeMaxPositions)
  const setAutoTradeMaxPositions = useTradingContextStore((s) => s.setAutoTradeMaxPositions)
  const autoTradeMinRR = useTradingContextStore((s) => s.autoTradeMinRR)
  const setAutoTradeMinRR = useTradingContextStore((s) => s.setAutoTradeMinRR)
  const autoTradeSessionFilter = useTradingContextStore((s) => s.autoTradeSessionFilter)
  const setAutoTradeSessionFilter = useTradingContextStore((s) => s.setAutoTradeSessionFilter)
  const autoTradeAllowedCategories = useTradingContextStore((s) => s.autoTradeAllowedCategories)
  const toggleAutoTradeAllowedCategory = useTradingContextStore((s) => s.toggleAutoTradeAllowedCategory)
  const autoTradeAllowedSymbols = useTradingContextStore((s) => s.autoTradeAllowedSymbols)
  const toggleAutoTradeAllowedSymbol = useTradingContextStore((s) => s.toggleAutoTradeAllowedSymbol)
  const autoTradeDisabledStrategies = useTradingContextStore((s) => s.autoTradeDisabledStrategies)
  const toggleAutoTradeDisabledStrategy = useTradingContextStore((s) => s.toggleAutoTradeDisabledStrategy)
  const resetAutoTradeGuardrailsToDefault = useTradingContextStore((s) => s.resetAutoTradeGuardrailsToDefault)
  const applySmallAccountSafePreset = useTradingContextStore((s) => s.applySmallAccountSafePreset)
  const autoTradeCooldownOnLoss = useTradingContextStore((s) => s.autoTradeCooldownOnLoss)
  const setAutoTradeCooldownOnLoss = useTradingContextStore((s) => s.setAutoTradeCooldownOnLoss)
  const autoTradeCorrelationShield = useTradingContextStore((s) => s.autoTradeCorrelationShield)
  const setAutoTradeCorrelationShield = useTradingContextStore((s) => s.setAutoTradeCorrelationShield)
  const autoTradeNewsFilter = useTradingContextStore((s) => s.autoTradeNewsFilter)
  const setAutoTradeNewsFilter = useTradingContextStore((s) => s.setAutoTradeNewsFilter)
  const autoTradeSpreadCapPips = useTradingContextStore((s) => s.autoTradeSpreadCapPips)
  const setAutoTradeSpreadCapPips = useTradingContextStore((s) => s.setAutoTradeSpreadCapPips)

  const notifToastEnabled = useTradingContextStore((s) => s.notifToastEnabled)
  const setNotifToastEnabled = useTradingContextStore((s) => s.setNotifToastEnabled)
  const notifSoundEnabled = useTradingContextStore((s) => s.notifSoundEnabled)
  const setNotifSoundEnabled = useTradingContextStore((s) => s.setNotifSoundEnabled)
  const notifPushEnabled = useTradingContextStore((s) => s.notifPushEnabled)
  const setNotifPushEnabled = useTradingContextStore((s) => s.setNotifPushEnabled)
  const notifMinConfidencePct = useTradingContextStore((s) => s.notifMinConfidencePct)
  const setNotifMinConfidencePct = useTradingContextStore((s) => s.setNotifMinConfidencePct)
  const notifSymbolFilters = useTradingContextStore((s) => s.notifSymbolFilters)
  const setNotifSymbolFilters = useTradingContextStore((s) => s.setNotifSymbolFilters)
  const toggleNotifSymbolFilter = useTradingContextStore((s) => s.toggleNotifSymbolFilter)
  const notifTimeframeFilters = useTradingContextStore((s) => s.notifTimeframeFilters)
  const setNotifTimeframeFilters = useTradingContextStore((s) => s.setNotifTimeframeFilters)
  const toggleNotifTimeframeFilter = useTradingContextStore((s) => s.toggleNotifTimeframeFilter)
  const notifStrategyFilters = useTradingContextStore((s) => s.notifStrategyFilters)
  const setNotifStrategyFilters = useTradingContextStore((s) => s.setNotifStrategyFilters)
  const toggleNotifStrategyFilter = useTradingContextStore((s) => s.toggleNotifStrategyFilter)

  const {
    account: paperAccount,
    positions: paperPositions,
    autoTradeEnabled,
    loading: paperLoading,
    toggleAutoTrade,
    resetPaperBalance,
    refreshAccount,
    refreshPositions,
  } = usePaperBroker()

  const [pushPermission, setPushPermission] = useState<NotificationPermission>('default')
  const [maxConsecutiveLossCap, setMaxConsecutiveLossCap] = useState<number>(3)
  const [capitalInput, setCapitalInput] = useState<string>('10000')
  const [clearPaperLedger, setClearPaperLedger] = useState<boolean>(false)
  const [resettingPaper, setResettingPaper] = useState<boolean>(false)
  const [savingSettings, setSavingSettings] = useState(false)
  const [settingsSavedState, setSettingsSavedState] = useState<'idle' | 'saved' | 'error'>('idle')
  const [connectedBrokerLabel, setConnectedBrokerLabel] = useState<string | null>(null)
  const [bridgeGuideTab, setBridgeGuideTab] = useState<'mt5' | 'ctrader'>('mt5')
  const [copiedBridgeUrl, setCopiedBridgeUrl] = useState(false)

  const TRAXO_BRIDGE_SERVER_URL = 'https://traxo-backend-oemf.onrender.com'

  async function handleCopyBridgeServerUrl() {
    try {
      await navigator.clipboard.writeText(TRAXO_BRIDGE_SERVER_URL)
      setCopiedBridgeUrl(true)
      setTimeout(() => setCopiedBridgeUrl(false), 1800)
      showToast('Server URL Copied', TRAXO_BRIDGE_SERVER_URL, 'success')
    } catch {
      showToast('Copy failed', 'Select and copy the TRAXO server URL manually.', 'info')
    }
  }

  const resolveInitialSection = (): SettingsSectionView => {
    const sec = searchParams.get('section')
    if (
      sec === 'brokers' ||
      sec === 'paper' ||
      sec === 'guardrails' ||
      sec === 'engines' ||
      sec === 'alerts'
    ) {
      return sec
    }
    if (searchParams.get('broker_connected') || searchParams.get('broker_error')) {
      return 'brokers'
    }
    return 'hub'
  }
  const [activeSection, setActiveSection] = useState<SettingsSectionView>(resolveInitialSection)

  // Sync sub-page when TRAXO AI or external links navigate to /settings?section=...
  useEffect(() => {
    const next = resolveInitialSection()
    setActiveSection((prev) => (prev === next ? prev : next))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams])

  const navigateSection = (next: SettingsSectionView) => {
    setActiveSection(next)
    const params = new URLSearchParams(searchParams)
    if (next === 'hub') {
      params.delete('section')
    } else {
      params.set('section', next)
    }
    setSearchParams(params, { replace: true })
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  useEffect(() => {
    if ('Notification' in window) {
      const t = setTimeout(() => setPushPermission(Notification.permission), 0)
      return () => clearTimeout(t)
    }
  }, [])

  useEffect(() => {
    if (!activeUid) return
    let active = true
    getBrokerConnections()
      .then((res) => {
        if (!active || !res) return
        const oauthList = Array.isArray(res.oauthConnections)
          ? res.oauthConnections
          : Array.isArray(res.oauth)
            ? res.oauth
            : Array.isArray(res.oauthBrokers)
              ? res.oauthBrokers
              : []
        const brokerCards = Array.isArray(res.brokers) ? res.brokers : []
        const activeOAuth =
          oauthList.find(
            (b: any) =>
              b?.connected === true ||
              String(b?.status || '').toLowerCase() === 'connected'
          ) ||
          brokerCards.find(
            (b: any) =>
              b?.id === 'ctrader' &&
              (b?.connected === true || String(b?.status || '').toLowerCase() === 'connected')
          )
        if (activeOAuth) {
          const envTag =
            String(activeOAuth.environment || '').toLowerCase() === 'live' ? 'LIVE' : 'DEMO'
          setConnectedBrokerLabel(`cTrader ${envTag}`)
        } else {
          setConnectedBrokerLabel(null)
        }
      })
      .catch(() => {
        if (active) setConnectedBrokerLabel(null)
      })
    return () => {
      active = false
    }
  }, [activeUid, activeSection])

  useEffect(() => {
    if (!activeUid) return
    let active = true
    getTradingContext(activeUid)
      .then((ctx: Record<string, unknown> | null) => {
        if (!active || !ctx || typeof ctx !== 'object') return
        if (typeof ctx.maxConsecutiveLossCap === 'number' && ctx.maxConsecutiveLossCap > 0) {
          setMaxConsecutiveLossCap(ctx.maxConsecutiveLossCap)
        }

        const patch: Partial<ReturnType<typeof useTradingContextStore.getState>> = {}
        if (typeof ctx.fixedRiskAmount === 'number' && Number.isFinite(ctx.fixedRiskAmount) && ctx.fixedRiskAmount > 0) {
          patch.fixedRiskAmount = ctx.fixedRiskAmount
        }
        if (ctx.riskMode === 'fixedAmount' || ctx.riskMode === 'percentage') {
          patch.riskMode = ctx.riskMode
        }
        if (typeof ctx.autoTradeGuardrailsEnabled === 'boolean') {
          patch.autoTradeGuardrailsEnabled = ctx.autoTradeGuardrailsEnabled
        }
        if (typeof ctx.autoTradeMinConfidence === 'number' && Number.isFinite(ctx.autoTradeMinConfidence)) {
          patch.autoTradeMinConfidence = ctx.autoTradeMinConfidence
        }
        if (
          typeof ctx.autoTradeMidTfMinConfidence === 'number' &&
          Number.isFinite(ctx.autoTradeMidTfMinConfidence)
        ) {
          patch.autoTradeMidTfMinConfidence = ctx.autoTradeMidTfMinConfidence
        }
        if (typeof ctx.autoTradeMinRR === 'number' && Number.isFinite(ctx.autoTradeMinRR)) {
          patch.autoTradeMinRR = ctx.autoTradeMinRR
        }
        if (typeof ctx.autoTradeMaxPositions === 'number' && Number.isFinite(ctx.autoTradeMaxPositions)) {
          patch.autoTradeMaxPositions = ctx.autoTradeMaxPositions
        }
        if (typeof ctx.autoTradeSpreadCapPips === 'number' && Number.isFinite(ctx.autoTradeSpreadCapPips)) {
          patch.autoTradeSpreadCapPips = ctx.autoTradeSpreadCapPips
        }
        if (
          ctx.autoTradeSessionFilter === 'no_rollover' ||
          ctx.autoTradeSessionFilter === 'all' ||
          ctx.autoTradeSessionFilter === 'london_ny_clean' ||
          ctx.autoTradeSessionFilter === 'london_ny' ||
          ctx.autoTradeSessionFilter === 'ny_only' ||
          ctx.autoTradeSessionFilter === 'london_only'
        ) {
          patch.autoTradeSessionFilter = ctx.autoTradeSessionFilter
        }
        if (
          ctx.autoTradeAccountTier === 'auto' ||
          ctx.autoTradeAccountTier === 'micro' ||
          ctx.autoTradeAccountTier === 'standard' ||
          ctx.autoTradeAccountTier === 'prop_funded' ||
          ctx.autoTradeAccountTier === 'cent'
        ) {
          patch.autoTradeAccountTier = ctx.autoTradeAccountTier
        }
        if (Array.isArray(ctx.autoTradeAllowedSymbols)) {
          patch.autoTradeAllowedSymbols = ctx.autoTradeAllowedSymbols.map((s) => String(s).toUpperCase())
        }
        if (Array.isArray(ctx.autoTradeDisabledStrategies)) {
          patch.autoTradeDisabledStrategies = ctx.autoTradeDisabledStrategies.map((s) =>
            String(s).toLowerCase()
          )
        }
        if (typeof ctx.autoTradeCorrelationShield === 'boolean') {
          patch.autoTradeCorrelationShield = ctx.autoTradeCorrelationShield
        }
        if (typeof ctx.autoTradeNewsFilter === 'boolean') {
          patch.autoTradeNewsFilter = ctx.autoTradeNewsFilter
        }
        if (typeof ctx.autoTradeCooldownOnLoss === 'boolean') {
          patch.autoTradeCooldownOnLoss = ctx.autoTradeCooldownOnLoss
        }

        if (Object.keys(patch).length > 0) {
          useTradingContextStore.setState(patch)
        }
      })
      .catch(() => {
        // non-fatal when backend offline
      })
    return () => {
      active = false
    }
  }, [activeUid])

  async function handleApplyPaperCapital() {
    const val = Number(capitalInput)
    if (!Number.isFinite(val) || val < 100) {
      showToast('Invalid Capital', 'Enter a starting capital of at least $100.', 'error')
      return
    }
    setResettingPaper(true)
    try {
      const res = (await resetPaperBalance(val, clearPaperLedger)) as {
        ok?: boolean
        error?: string
      }
      if (res?.ok === false) {
        throw new Error(res.error || 'Could not update paper account balance')
      }
      setAccountBalance(Number(val.toFixed(2)))
      showToast(
        'Paper Account Updated',
        clearPaperLedger
          ? `Paper balance reset to ${formatCurrency(val)} and trade ledger cleared.`
          : `Starting capital updated to ${formatCurrency(val)}.`,
        'success',
      )
    } catch (err) {
      showToast(
        'Reset Failed',
        err instanceof Error ? err.message : 'Could not update paper account capital.',
        'error',
      )
    } finally {
      setResettingPaper(false)
    }
  }

  function handleConsecLossChange(val: number) {
    const safe = Math.max(1, Math.min(10, Math.round(val) || 3))
    setMaxConsecutiveLossCap(safe)
    postTradingContext({ maxConsecutiveLossCap: safe }).catch(() => {})
  }

  async function handleSaveAllSettings() {
    if (savingSettings) return
    setSavingSettings(true)
    setSettingsSavedState('idle')
    try {
      const payload = {
        accountBalance,
        riskMode,
        fixedRiskAmount,
        autoSyncBrokerBalance,
        riskPerTradePct,
        maxDailyLossPct,
        maxConsecutiveLossCap,
        autoTradeGuardrailsEnabled,
        autoTradeAccountTier,
        autoTradeMinConfidence,
        autoTradeMidTfMinConfidence,
        autoTradeMinRR,
        autoTradeMaxPositions,
        autoTradeSpreadCapPips,
        autoTradeSessionFilter,
        autoTradeAllowedCategories,
        autoTradeAllowedSymbols,
        autoTradeDisabledStrategies,
        autoTradeCooldownOnLoss,
        autoTradeCorrelationShield,
        autoTradeNewsFilter,
      }
      await postTradingContext(payload)
      setSettingsSavedState('saved')
      showToast(
        'Settings Synced to Engine',
        autoTradeGuardrailsEnabled
          ? `Min Conf ${autoTradeMinConfidence}% · Min R:R ${autoTradeMinRR.toFixed(1)}R · Max Pos ${autoTradeMaxPositions} · Spread ${autoTradeSpreadCapPips}p`
          : 'RAW SIGNAL MODE — All Auto-Trade guardrails bypassed on backend',
        'success'
      )
      setTimeout(() => setSettingsSavedState('idle'), 3000)
    } catch {
      setSettingsSavedState('error')
      showToast(
        'Sync Failed',
        'Could not reach backend server. Local settings are kept; try saving again when backend is online.',
        'error'
      )
    } finally {
      setSavingSettings(false)
    }
  }

  async function handleApplyRecoveryPath(path: 'A' | 'B') {
    const isPathA = path === 'A'
    const forexSymbols = ['USDJPY', 'GBPUSD', 'EURUSD', 'AUDUSD']
    const nextPatch = {
      autoTradeGuardrailsEnabled: isPathA,
      autoTradeAccountTier: 'micro' as const,
      riskMode: 'fixedAmount' as const,
      fixedRiskAmount: 2,
      riskPerTradePct: 8,
      autoTradeMaxPositions: 3,
      maxDailyLossPct: 20,
      autoTradeSessionFilter: 'london_ny_clean' as const,
      autoTradeAllowedCategories: ['forex'],
      autoTradeAllowedSymbols: forexSymbols,
    }
    useTradingContextStore.setState(nextPatch)
    try {
      await postTradingContext({
        ...nextPatch,
        guardrailsEnabled: isPathA,
      })
      showToast(
        isPathA ? 'Path A · Guarded Recovery Active' : 'Path B · Controlled RAW Active',
        isPathA
          ? 'Guarded ON · Clean Forex · $2 risk · Max 3 open · 20% daily cap.'
          : 'RAW ON · Clean Forex · $2 risk · Pair with Telegram /watch lock.',
        'success',
      )
    } catch (err) {
      showToast(
        'Preset Sync Failed',
        err instanceof Error ? err.message : 'Could not sync Path preset to server.',
        'error',
      )
    }
  }

  const riskBudget =
    riskMode === 'fixedAmount' ? fixedRiskAmount : (accountBalance * riskPerTradePct) / 100
  const effectiveRiskPct = accountBalance > 0 ? (riskBudget / accountBalance) * 100 : 0
  const isOversizedRisk = accountBalance > 0 && effectiveRiskPct > 5.01
  const isRawOnSmallAccount =
    !autoTradeGuardrailsEnabled &&
    autoTradeAccountTier !== 'cent' &&
    accountBalance > 0 &&
    accountBalance < 500
  const needsSafetyReset = isOversizedRisk || isRawOnSmallAccount

  async function handleApplySafeDefaults() {
    const isMicro = accountBalance < 500
    const isStd = accountBalance >= 500 && accountBalance < 5000
    const safePct = isMicro ? 2 : isStd ? 1 : 0.5
    const safeFixed = Math.max(1, Math.round((accountBalance * safePct) / 100))
    const safeTier = (isMicro ? 'micro' : isStd ? 'standard' : 'prop_funded') as
      | 'micro'
      | 'standard'
      | 'prop_funded'
    const safeMaxPos = isMicro ? 3 : isStd ? 6 : 10
    const safeDailyLoss = isMicro ? 10 : isStd ? 8 : 4.5
    const nextPatch = {
      autoTradeGuardrailsEnabled: true,
      autoTradeAccountTier: safeTier,
      riskMode: 'percentage' as const,
      riskPerTradePct: safePct,
      fixedRiskAmount: safeFixed,
      autoTradeMaxPositions: safeMaxPos,
      maxDailyLossPct: safeDailyLoss,
      autoTradeSessionFilter: 'london_ny_clean' as const,
      ...(isMicro ? { autoTradeAllowedSymbols: ['USDJPY', 'GBPUSD', 'EURUSD', 'AUDUSD'] } : {}),
    }
    useTradingContextStore.setState(nextPatch)
    try {
      await postTradingContext({ ...nextPatch, guardrailsEnabled: true })
      showToast(
        'Safe Profile Applied',
        `Guarded ON · ${safePct}% risk ($${safeFixed}) · Max ${safeMaxPos} open · ${safeDailyLoss}% daily cap.`,
        'success'
      )
    } catch (err) {
      showToast(
        'Save Warning',
        err instanceof Error ? err.message : 'Could not sync safe profile to server.',
        'error'
      )
    }
  }
  const dailyLossBudget = (accountBalance * maxDailyLossPct) / 100
  const activeIds =
    selectedStrategyIds && selectedStrategyIds.length > 0 ? selectedStrategyIds : [selectedStrategyId]
  const userDisplayName =
    authUser?.displayName?.trim() || authUser?.fullName?.trim() || authUser?.email?.split('@')[0] || 'Trader'
  const userInitial = userDisplayName.charAt(0).toUpperCase() || 'T'
  const activeTierLabel = resolveClientAccountTier(autoTradeAccountTier, accountBalance).label

  function handleGuardrailsToggle(nextGuardrailsEnabled: boolean) {
    useTradingContextStore.setState({ autoTradeGuardrailsEnabled: nextGuardrailsEnabled })
    void postTradingContext({
      autoTradeGuardrailsEnabled: nextGuardrailsEnabled,
      fixedRiskAmount,
      riskMode,
    }).catch(() => {
      // non-fatal when backend offline
    })
    if (!nextGuardrailsEnabled) {
      showToast(
        'Raw Signal Mode ON',
        'All 9 guardrails disabled; trading every incoming signal',
        'success',
      )
    } else {
      showToast(
        'Execution Guardrails ON',
        'All 9 risk and execution filters enforced.',
        'info',
      )
    }
  }

  return (
    <div className="min-h-full bg-[#09090B] text-[#FAFAFA] font-sans overflow-x-hidden">
      <div className="max-w-3xl mx-auto px-4 sm:px-8 py-5 sm:py-8 space-y-6">
        {/* Top Bar: Hub Header vs Focused Sub-Page Header */}
        {activeSection === 'hub' ? (
          <div className="space-y-1">
            <h1 className="text-[26px] sm:text-[30px] font-semibold tracking-[-0.03em] text-[#FAFAFA] leading-tight">
              Settings
            </h1>
            <p className="text-[13.5px] text-[#8E8E93]">
              Manage your broker connections, trading guardrails, strategies, and preferences.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => navigateSection('hub')}
                className="inline-flex items-center gap-1.5 text-[13.5px] font-medium text-[#A1A1AA] hover:text-[#FAFAFA] transition-colors py-1"
              >
                <PiArrowLeft className="h-4 w-4" />
                <span>Settings</span>
              </button>

              {activeSection !== 'brokers' && (
                <button
                  type="button"
                  onClick={() => void handleSaveAllSettings()}
                  disabled={savingSettings}
                  className={cn(
                    'min-h-[38px] px-4 py-1.5 rounded-xl text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-60',
                    settingsSavedState === 'saved'
                      ? 'bg-[#18181B] border border-white/[0.10] text-[#34D399]'
                      : 'bg-[#FAFAFA] hover:bg-[#E4E4E7] text-[#09090B]',
                  )}
                >
                  {settingsSavedState === 'saved' ? (
                    <PiCheck className="h-4 w-4 shrink-0" />
                  ) : (
                    <PiFloppyDisk className="h-4 w-4 shrink-0" />
                  )}
                  <span>
                    {savingSettings
                      ? 'Saving...'
                      : settingsSavedState === 'saved'
                        ? 'Saved'
                        : 'Save Changes'}
                  </span>
                </button>
              )}
            </div>

            <div className="space-y-1">
              <h1 className="text-[22px] sm:text-[26px] font-semibold tracking-[-0.03em] text-[#FAFAFA] leading-tight">
                {SECTION_META[activeSection].title}
              </h1>
              <p className="text-[13.5px] text-[#8E8E93]">
                {SECTION_META[activeSection].subtitle}
              </p>
            </div>
          </div>
        )}

        {/* HUB VIEW (Native iOS-Style Hierarchy on Both Mobile & Desktop) */}
        {activeSection === 'hub' && (
          <div className="space-y-6">
            {/* User Profile Card */}
            <Link
              to="/profile"
              className="flex items-center justify-between gap-4 p-4 sm:p-5 rounded-2xl bg-[#111113] border border-white/[0.08] hover:border-white/[0.15] transition-colors group"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="h-12 w-12 rounded-full bg-white/[0.08] border border-white/[0.1] flex items-center justify-center text-[18px] font-semibold text-[#FAFAFA] shrink-0">
                  {userInitial}
                </div>
                <div className="min-w-0">
                  <div className="text-[16px] font-semibold text-[#FAFAFA] truncate">
                    {userDisplayName}
                  </div>
                  <div className="text-[13px] text-[#8E8E93] truncate">
                    {authUser?.email || 'TRAXO Account'}
                  </div>
                  <div className="flex items-center gap-2 mt-1 flex-wrap">
                    <span className="inline-flex items-center gap-1.5 text-[11.5px] font-mono text-[#34D399]">
                      <span className="h-1.5 w-1.5 rounded-full bg-[#34D399]" />
                      {formatCurrency(paperAccount?.equity ?? accountBalance, paperAccount?.currency)}
                    </span>
                    <span className="text-[#52525B]">·</span>
                    <span className="text-[11.5px] text-[#A1A1AA]">
                      {autoTradeEnabled ? 'Auto-Trade ON' : 'Auto-Trade OFF'}
                    </span>
                  </div>
                </div>
              </div>
              <PiCaretRight className="h-5 w-5 text-[#52525B] group-hover:text-[#FAFAFA] transition-colors shrink-0" />
            </Link>

            {/* Quick Master Switch */}
            <div className="rounded-2xl bg-[#111113] border border-white/[0.07] p-4 sm:px-5 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3.5 min-w-0">
                <div
                  className={cn(
                    'h-9 w-9 rounded-xl flex items-center justify-center shrink-0',
                    autoTradeEnabled
                      ? 'bg-[#18181B] text-[#34D399]'
                      : 'bg-white/[0.06] text-[#8E8E93]',
                  )}
                >
                  <PiPower className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-[14.5px] font-medium text-[#FAFAFA]">
                    Autonomous Auto-Trader
                  </div>
                  <div className="text-[12.5px] text-[#8E8E93] truncate">
                    {autoTradeEnabled
                      ? `Active · ${!autoTradeGuardrailsEnabled ? 'Raw Mode' : activeTierLabel} · $${fixedRiskAmount || 50}/trade`
                      : 'Paused — signals will not auto-execute'}
                  </div>
                </div>
              </div>
              <TogglePill
                enabled={autoTradeEnabled}
                disabled={paperLoading}
                onToggle={() => void toggleAutoTrade(!autoTradeEnabled)}
                label="Toggle Autonomous Auto-Trader"
              />
            </div>

            {/* Group 1: Trading & Execution */}
            <div className="space-y-2">
              <div className="px-1 text-[11.5px] font-medium uppercase tracking-[0.06em] text-[#71717A]">
                Trading &amp; Execution
              </div>
              <div className="divide-y divide-white/[0.06] border-y border-white/[0.07]">
                <button
                  type="button"
                  data-traxo-guide="settings-brokers"
                  onClick={() => navigateSection('brokers')}
                  className="w-full py-4 px-1 flex items-center justify-between gap-3 text-left hover:bg-white/[0.02] transition-colors group"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <PiLink className="h-5 w-5 text-[#D4D4D8] shrink-0" />
                    <div className="min-w-0">
                      <div className="text-[14.5px] font-medium text-[#F4F4F5]">
                        Broker Connections
                      </div>
                      <div className="text-[12.5px] text-[#8E8E93] truncate">
                        MetaTrader 5 (Exness) &amp; cTrader — FxPro, IC Markets &amp; more
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {connectedBrokerLabel ? (
                      <span className="text-[12px] font-medium text-[#E4E4E7]">
                        cTrader
                      </span>
                    ) : (
                      <span className="text-[12px] text-[#71717A]">Not connected</span>
                    )}
                    <PiCaretRight className="h-4 w-4 text-[#52525B] group-hover:text-[#FAFAFA]" />
                  </div>
                </button>

                <button
                  type="button"
                  data-traxo-guide="settings-guardrails"
                  onClick={() => navigateSection('guardrails')}
                  className="w-full py-4 px-1 flex items-center justify-between gap-3 text-left hover:bg-white/[0.02] transition-colors group"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <PiShieldCheck className="h-5 w-5 text-[#D4D4D8] shrink-0" />
                    <div className="min-w-0">
                      <div className="text-[14.5px] font-medium text-[#F4F4F5]">
                        Risk &amp; Execution Mode
                      </div>
                      <div className="text-[12.5px] text-[#8E8E93] truncate">
                        RAW vs Guarded mode, risk per trade &amp; allowed markets
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[12px] font-medium text-[#E4E4E7]">
                      {!autoTradeGuardrailsEnabled ? 'RAW' : 'Guarded'}
                    </span>
                    <PiCaretRight className="h-4 w-4 text-[#52525B] group-hover:text-[#FAFAFA]" />
                  </div>
                </button>

                <button
                  type="button"
                  data-traxo-guide="settings-paper"
                  onClick={() => navigateSection('paper')}
                  className="w-full py-4 px-1 flex items-center justify-between gap-3 text-left hover:bg-white/[0.02] transition-colors group"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <PiWallet className="h-5 w-5 text-[#D4D4D8] shrink-0" />
                    <div className="min-w-0">
                      <div className="text-[14.5px] font-medium text-[#F4F4F5]">
                        TRAXO Paper &amp; Capital
                      </div>
                      <div className="text-[12.5px] text-[#8E8E93] truncate">
                        Enable Paper trading, set starting balance &amp; reset desk
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[12px] font-mono tabular-nums text-[#E4E4E7]">
                      {formatCurrency(paperAccount?.balance ?? accountBalance, paperAccount?.currency)}
                    </span>
                    <PiCaretRight className="h-4 w-4 text-[#52525B] group-hover:text-[#FAFAFA]" />
                  </div>
                </button>

                <button
                  type="button"
                  data-traxo-guide="settings-engines"
                  onClick={() => navigateSection('engines')}
                  className="w-full py-4 px-1 flex items-center justify-between gap-3 text-left hover:bg-white/[0.02] transition-colors group"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <PiCpu className="h-5 w-5 text-[#D4D4D8] shrink-0" />
                    <div className="min-w-0">
                      <div className="text-[14.5px] font-medium text-[#F4F4F5]">
                        Active Strategy Engines
                      </div>
                      <div className="text-[12.5px] text-[#8E8E93] truncate">
                        Choose which strategies scan live markets
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[12px] font-mono text-[#A1A1AA]">
                      {activeIds.length}/{ONBOARDING_STRATEGIES.length}
                    </span>
                    <PiCaretRight className="h-4 w-4 text-[#52525B] group-hover:text-[#FAFAFA]" />
                  </div>
                </button>
              </div>
            </div>

            {/* Group 2: Preferences & Account */}
            <div className="space-y-2">
              <div className="px-1 text-[11.5px] font-medium uppercase tracking-[0.06em] text-[#71717A]">
                Preferences &amp; Account
              </div>
              <div className="rounded-2xl bg-[#111113] border border-white/[0.07] divide-y divide-white/[0.06] overflow-hidden">
                <button
                  type="button"
                  onClick={() => navigateSection('alerts')}
                  className="w-full p-4 sm:px-5 flex items-center justify-between gap-3 text-left hover:bg-white/[0.02] transition-colors group"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="h-9 w-9 rounded-xl bg-white/[0.07] text-[#E4E4E7] flex items-center justify-center shrink-0">
                      <PiBell className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-[14.5px] font-medium text-[#FAFAFA]">
                        Alerts, Audio &amp; Push
                      </div>
                      <div className="text-[12.5px] text-[#8E8E93] truncate">
                        Signal toasts, sound chimes, browser push &amp; filters
                      </div>
                    </div>
                  </div>
                  <PiCaretRight className="h-4 w-4 text-[#52525B] group-hover:text-[#FAFAFA] shrink-0" />
                </button>

                <Link
                  to="/profile"
                  className="w-full p-4 sm:px-5 flex items-center justify-between gap-3 hover:bg-white/[0.02] transition-colors group"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="h-9 w-9 rounded-xl bg-white/[0.07] text-[#E4E4E7] flex items-center justify-center shrink-0">
                      <PiUser className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-[14.5px] font-medium text-[#FAFAFA]">
                        Profile &amp; Security
                      </div>
                      <div className="text-[12.5px] text-[#8E8E93] truncate">
                        Account details, session info &amp; sign out
                      </div>
                    </div>
                  </div>
                  <PiCaretRight className="h-4 w-4 text-[#52525B] group-hover:text-[#FAFAFA] shrink-0" />
                </Link>

                {isAdmin && (
                  <Link
                    to="/admin"
                    className="w-full p-4 sm:px-5 flex items-center justify-between gap-3 hover:bg-white/[0.02] transition-colors group"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className="h-9 w-9 rounded-xl bg-[#18181B] text-[#34D399] flex items-center justify-center shrink-0">
                        <PiWrench className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-[14.5px] font-medium text-[#FAFAFA]">
                          Admin Station
                        </div>
                        <div className="text-[12.5px] text-[#8E8E93] truncate">
                          Access codes, system health &amp; engine operations
                        </div>
                      </div>
                    </div>
                    <PiCaretRight className="h-4 w-4 text-[#52525B] group-hover:text-[#FAFAFA] shrink-0" />
                  </Link>
                )}
              </div>
            </div>
          </div>
        )}

        {/* 0. Auto-Trader & Raw Signal Execution (inside Guardrails sub-page) */}
        <section className={cn('space-y-3', activeSection !== 'guardrails' && 'hidden')}>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-[17px] sm:text-[18px] font-semibold tracking-[-0.02em] text-[#FAFAFA]">
                Auto-Trader &amp; Raw Signal Execution
              </h2>
              <p className="text-[13px] text-[#71717A]">
                Instant execution controls for autonomous signal routing and per-trade dollar sizing.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span
                className={cn(
                  'px-2.5 py-0.5 rounded-full text-[11.5px] font-medium',
                  autoTradeEnabled
                    ? 'bg-[#18181B] text-[#34D399]'
                    : 'bg-[#18181B] text-[#71717A]',
                )}
              >
                {autoTradeEnabled ? 'Auto-Trade ON' : 'Auto-Trade OFF'}
              </span>
              {!autoTradeGuardrailsEnabled && (
                <span className="px-2.5 py-0.5 rounded-full text-[11.5px] font-mono font-medium bg-[#18181B] text-[#FBBF24]">
                  RAW SIGNAL MODE
                </span>
              )}
            </div>
          </div>

          <div className="rounded-2xl bg-[#111113] border border-white/[0.07] divide-y divide-white/[0.06]">
            {/* Guided Account Safety Check (Monochrome Warning when Risk > 5% or RAW on <$500) */}
            {needsSafetyReset && (
              <div className="p-4 sm:p-5 sm:px-6 bg-[#18181B]/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1 min-w-0 flex-1">
                  <div className="text-[13.5px] font-semibold text-[#F4F4F5]">
                    Account Safety Check Recommended
                  </div>
                  <div className="text-[12.5px] text-[#A1A1AA] leading-relaxed">
                    {isOversizedRisk && (
                      <span>
                        Risk per trade is <strong className="text-[#F4F4F5]">{effectiveRiskPct.toFixed(1)}%</strong> (${riskBudget.toFixed(2)} on ${accountBalance.toFixed(2)}).{' '}
                      </span>
                    )}
                    {isRawOnSmallAccount && (
                      <span>
                        RAW Mode is active on a small (${accountBalance.toFixed(2)}) non-Cent account.{' '}
                      </span>
                    )}
                    Recommended: Guarded Mode with tier-matched risk sizing.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void handleApplySafeDefaults()}
                  className="h-9 px-4 rounded-full bg-[#F4F4F5] text-[#09090B] text-[12px] font-semibold hover:bg-white transition-colors shrink-0"
                >
                  Apply Safe Defaults
                </button>
              </div>
            )}

            {/* Autonomous Auto-Trader */}
            <div className="p-4 sm:p-5 sm:px-6 flex flex-row items-center justify-between gap-4">
              <div className="space-y-0.5 min-w-0 flex-1">
                <div className="text-[14px] font-medium text-[#FAFAFA]">
                  Autonomous Auto-Trader
                </div>
                <div className="text-[13px] text-[#71717A]">
                  {autoTradeEnabled ? 'Active — executing signals' : 'Paused'}
                </div>
              </div>
              <TogglePill
                enabled={autoTradeEnabled}
                disabled={paperLoading}
                onToggle={() => void toggleAutoTrade(!autoTradeEnabled)}
                label="Toggle Autonomous Auto-Trader"
              />
            </div>

            {/* Bypass All Guardrails (Trade Every Signal) */}
            <div className="p-4 sm:p-5 sm:px-6 space-y-3">
              <div className="flex flex-row items-center justify-between gap-4">
                <div className="space-y-0.5 min-w-0 flex-1">
                  <div className="text-[14px] font-medium text-[#FAFAFA]">
                    Bypass All Guardrails (Trade Every Signal)
                  </div>
                  <div className="text-[13px] text-[#71717A]">
                    Disable all 9 execution filters and route every live strategy signal immediately.
                  </div>
                </div>
                <TogglePill
                  enabled={!autoTradeGuardrailsEnabled}
                  onToggle={() => handleGuardrailsToggle(!autoTradeGuardrailsEnabled)}
                  label="Bypass All Guardrails (Trade Every Signal)"
                />
              </div>

              {!autoTradeGuardrailsEnabled && (
                <div className="rounded-xl bg-[#0D0D10] border border-white/[0.10] px-3.5 py-2.5 text-[12.5px] text-[#FBBF24]">
                  RAW SIGNAL MODE ACTIVE — Trading every incoming signal with ${fixedRiskAmount || 50} risk
                </div>
              )}
            </div>

            {/* 1-Tap Execution Profiles: Path A (Guarded Recovery) vs Path B (Controlled RAW) */}
            {(() => {
              const isForexScope =
                autoTradeAllowedSymbols.length === 4 &&
                ['USDJPY', 'GBPUSD', 'EURUSD', 'AUDUSD'].every((s) =>
                  autoTradeAllowedSymbols.includes(s),
                )
              const isPathAActive =
                autoTradeGuardrailsEnabled &&
                Number(fixedRiskAmount) === 2 &&
                Number(autoTradeMaxPositions) === 3 &&
                isForexScope
              const isPathBActive =
                !autoTradeGuardrailsEnabled &&
                Number(fixedRiskAmount) === 2 &&
                isForexScope
              return (
                <div className="p-4 sm:p-5 sm:px-6 space-y-3">
                  <div className="space-y-0.5">
                    <div className="text-[14px] font-medium text-[#FAFAFA]">
                      Quick Execution Profile (Path A / Path B)
                    </div>
                    <div className="text-[13px] text-[#71717A]">
                      1-tap switch between protected micro-account recovery and controlled RAW execution.
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => void handleApplyRecoveryPath('A')}
                      className={cn(
                        'rounded-xl border px-3.5 py-3 text-left transition-colors',
                        isPathAActive
                          ? 'bg-[#F4F4F5] text-[#09090B] border-[#F4F4F5]'
                          : 'bg-[#0D0D10] text-[#E4E4E7] border-white/[0.09] hover:border-white/[0.22]',
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[13px] font-semibold">Path A · Guarded Recovery</span>
                        {isPathAActive && (
                          <span className="text-[10.5px] font-mono uppercase tracking-wider opacity-75">
                            Active
                          </span>
                        )}
                      </div>
                      <div
                        className={cn(
                          'mt-1 text-[11.5px] leading-snug',
                          isPathAActive ? 'text-[#27272A]' : 'text-[#8E8E93]',
                        )}
                      >
                        Guarded ON · Clean Forex · $2 risk · Max 3 open · 20% daily cap
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleApplyRecoveryPath('B')}
                      className={cn(
                        'rounded-xl border px-3.5 py-3 text-left transition-colors',
                        isPathBActive
                          ? 'bg-[#F4F4F5] text-[#09090B] border-[#F4F4F5]'
                          : 'bg-[#0D0D10] text-[#E4E4E7] border-white/[0.09] hover:border-white/[0.22]',
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[13px] font-semibold">Path B · Controlled RAW</span>
                        {isPathBActive && (
                          <span className="text-[10.5px] font-mono uppercase tracking-wider opacity-75">
                            Active
                          </span>
                        )}
                      </div>
                      <div
                        className={cn(
                          'mt-1 text-[11.5px] leading-snug',
                          isPathBActive ? 'text-[#27272A]' : 'text-[#8E8E93]',
                        )}
                      >
                        RAW ON · Clean Forex · $2 risk · Pair with Telegram /watch lock
                      </div>
                    </button>
                  </div>
                </div>
              )
            })()}

            {/* Default Risk Per Trade ($) */}
            <div className="p-4 sm:p-5 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
              <div className="space-y-0.5">
                <div className="text-[14px] font-medium text-[#FAFAFA]">
                  Default Risk Per Trade ($)
                </div>
                <div className="text-[13px] text-[#71717A]">
                  Fixed USD stop-loss risk applied per executed trade and un-executed signal benchmark.
                </div>
              </div>
              <div className="flex flex-col sm:flex-row sm:items-center gap-2 w-full sm:w-auto">
                <div className="grid grid-cols-4 sm:flex items-center gap-1.5">
                  {[10, 25, 50, 100].map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => {
                        if (riskMode !== 'fixedAmount') setRiskMode('fixedAmount')
                        setFixedRiskAmount(amt)
                      }}
                      className={cn(
                        'min-h-[38px] sm:min-h-0 px-2.5 py-1.5 sm:py-1 rounded-lg text-[12px] font-mono tabular-nums transition-colors',
                        fixedRiskAmount === amt
                          ? 'bg-[#FAFAFA] text-[#09090B] font-semibold'
                          : 'bg-[#18181B] text-[#A1A1AA] hover:text-[#FAFAFA]',
                      )}
                    >
                      ${amt}
                    </button>
                  ))}
                </div>
                <input
                  type="number"
                  min={1}
                  max={Math.max(1, accountBalance)}
                  step={5}
                  value={fixedRiskAmount || ''}
                  onChange={(e) => {
                    if (riskMode !== 'fixedAmount') setRiskMode('fixedAmount')
                    const val = e.target.value === '' ? 0 : parseFloat(e.target.value)
                    setFixedRiskAmount(Number.isNaN(val) ? 0 : val)
                  }}
                  aria-label="Default Risk Per Trade USD"
                  className="w-full sm:w-28 min-h-[40px] sm:min-h-0 px-3 py-1.5 rounded-xl bg-[#18181B] border border-white/[0.07] text-[13px] font-mono tabular-nums text-[#FAFAFA] text-right outline-none focus:border-white/[0.2]"
                />
              </div>
            </div>
          </div>
        </section>

        {/* 1. Paper Broker Account (Dedicated Paper Sub-Page) */}
        <section className={cn('space-y-3', activeSection !== 'paper' && 'hidden')}>
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-[17px] sm:text-[18px] font-semibold tracking-[-0.02em] text-[#FAFAFA]">
                Paper Broker Account
              </h2>
              <p className="text-[13px] text-[#71717A]">
                Isolated virtual execution desk, live paper equity, and starting capital controls.
              </p>
            </div>
          </div>

          <div className="rounded-2xl bg-[#111113] border border-white/[0.07] divide-y divide-white/[0.06]">
            {/* Paper Account Master Row */}
            <div className="p-4 sm:p-5 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-2.5 sm:space-y-1 min-w-0">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <span className="text-[14px] font-medium text-[#FAFAFA]">
                    TRAXO Paper Engine
                  </span>
                  <span
                    className={cn(
                      'px-2.5 py-0.5 rounded-full text-[12px] font-medium',
                      paperAccount?.connected
                        ? 'bg-[#18181B] text-[#34D399]'
                        : 'bg-[#18181B] text-[#A1A1AA]',
                    )}
                  >
                    {paperAccount?.connected ? 'TRAXO Paper · Online' : paperAccount?.state || 'Standby'}
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:flex sm:flex-wrap sm:items-center gap-2 sm:gap-x-2 text-[12.5px] sm:text-[13px] text-[#71717A]">
                  <div className="rounded-lg bg-[#161619] px-2.5 py-1.5 sm:bg-transparent sm:p-0">
                    <span className="block sm:inline text-[11px] sm:text-[13px] text-[#71717A]">Balance </span>
                    <span className="font-mono tabular-nums text-[#FAFAFA] sm:text-[#A1A1AA]">
                      {formatCurrency(paperAccount?.balance ?? 0, paperAccount?.currency)}
                    </span>
                  </div>
                  <span className="hidden sm:inline">·</span>
                  <div className="rounded-lg bg-[#161619] px-2.5 py-1.5 sm:bg-transparent sm:p-0">
                    <span className="block sm:inline text-[11px] sm:text-[13px] text-[#71717A]">Equity </span>
                    <span className="font-mono tabular-nums text-[#FAFAFA] sm:text-[#A1A1AA]">
                      {formatCurrency(paperAccount?.equity ?? 0, paperAccount?.currency)}
                    </span>
                  </div>
                  <span className="hidden sm:inline">·</span>
                  <div className="rounded-lg bg-[#161619] px-2.5 py-1.5 sm:bg-transparent sm:p-0">
                    <span className="block sm:inline text-[11px] sm:text-[13px] text-[#71717A]">Open </span>
                    <span className="font-mono tabular-nums text-[#FAFAFA] sm:text-[#A1A1AA]">
                      {paperPositions.length}/{autoTradeMaxPositions}
                    </span>
                  </div>
                  <span className="hidden sm:inline">·</span>
                  <div className="rounded-lg bg-[#161619] px-2.5 py-1.5 sm:bg-transparent sm:p-0">
                    <span className="block sm:inline text-[11px] sm:text-[13px] text-[#71717A] sm:hidden">Leverage </span>
                    <span className="font-mono tabular-nums text-[#FAFAFA] sm:text-[#A1A1AA]">
                      1:{paperAccount?.leverage ?? 100}
                    </span>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:flex items-center gap-2.5 w-full sm:w-auto shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    void refreshAccount()
                    void refreshPositions()
                  }}
                  disabled={paperLoading}
                  className="min-h-[44px] sm:min-h-0 px-3 py-2.5 sm:py-2 rounded-xl bg-[#18181B] hover:bg-[#222227] text-[13px] font-medium text-[#FAFAFA] inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
                >
                  <PiArrowsClockwise className={cn('h-4 w-4 text-[#A1A1AA]', paperLoading && 'animate-spin')} />
                  <span>Sync</span>
                </button>

                <button
                  type="button"
                  data-traxo-guide="settings-paper-autotrade"
                  onClick={() => void toggleAutoTrade(!autoTradeEnabled)}
                  disabled={paperLoading}
                  className={cn(
                    'min-h-[44px] sm:min-h-0 px-3.5 py-2.5 sm:py-2 rounded-xl text-[13px] font-medium inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50',
                    autoTradeEnabled
                      ? 'bg-[#18181B] text-[#34D399] hover:bg-white/[0.08]'
                      : 'bg-[#18181B] text-[#F87171] hover:bg-white/[0.08]',
                  )}
                >
                  <PiPower className="h-4 w-4 shrink-0" />
                  <span className="truncate">{autoTradeEnabled ? 'Auto-Trade On' : 'Auto-Trade Off'}</span>
                </button>
              </div>
            </div>

            {/* Starting Capital / Reset Paper Account */}
            <div data-traxo-guide="settings-paper-capital" className="p-4 sm:p-5 sm:px-6 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="text-[14px] font-medium text-[#FAFAFA]">
                    Starting Capital / Reset Paper Account
                  </div>
                  <div className="text-[13px] text-[#71717A]">
                    Set your virtual starting equity and optionally clear historical paper trades.
                  </div>
                </div>
                <div className="grid grid-cols-4 sm:flex items-center gap-1.5">
                  {[10000, 25000, 50000, 100000].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setCapitalInput(String(preset))}
                      className={cn(
                        'min-h-[38px] sm:min-h-0 px-2.5 py-1.5 sm:py-1 rounded-lg text-[12px] font-mono tabular-nums transition-colors',
                        Number(capitalInput) === preset
                          ? 'bg-[#FAFAFA] text-[#09090B] font-semibold'
                          : 'bg-[#18181B] text-[#A1A1AA] hover:text-[#FAFAFA]',
                      )}
                    >
                      ${(preset / 1000).toFixed(0)}k
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <label className="inline-flex items-center gap-2 text-[13px] text-[#A1A1AA] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={clearPaperLedger}
                    onChange={(e) => setClearPaperLedger(e.target.checked)}
                    className="h-4 w-4 rounded border-white/20 bg-[#18181B] accent-[#FAFAFA]"
                  />
                  <span>Clear trade ledger</span>
                </label>

                <div className="flex items-center gap-2 w-full sm:w-auto">
                  <input
                    type="number"
                    min={100}
                    step={500}
                    value={capitalInput}
                    onChange={(e) => setCapitalInput(e.target.value)}
                    aria-label="Paper Starting Capital USD"
                    className="flex-1 sm:flex-none sm:w-36 min-h-[42px] sm:min-h-0 px-3 py-2 rounded-xl bg-[#18181B] border border-white/[0.07] text-[13px] font-mono tabular-nums text-[#FAFAFA] text-right outline-none focus:border-white/[0.2]"
                  />
                  <button
                    type="button"
                    onClick={() => void handleApplyPaperCapital()}
                    disabled={paperLoading || resettingPaper}
                    className="min-h-[42px] sm:min-h-0 px-4 py-2 rounded-xl bg-[#FAFAFA] hover:bg-[#E4E4E7] text-[#09090B] text-[13px] font-semibold transition-colors disabled:opacity-50 shrink-0"
                  >
                    {resettingPaper ? 'Applying...' : 'Apply'}
                  </button>
                </div>
              </div>
            </div>

            {/* Auto-Sync Balance */}
            <div className="p-4 sm:p-5 sm:px-6 flex flex-row items-center justify-between gap-4">
              <div className="space-y-0.5 min-w-0 flex-1">
                <div className="text-[14px] font-medium text-[#FAFAFA]">Auto-Sync Balance</div>
                <div className="text-[13px] text-[#71717A]">
                  Continuously match sizing baseline to live Paper Broker equity.
                </div>
              </div>
              <TogglePill
                enabled={autoSyncBrokerBalance}
                onToggle={() => setAutoSyncBrokerBalance(!autoSyncBrokerBalance)}
                label="Toggle Auto-Sync Balance"
              />
            </div>
          </div>
        </section>

        {/* 1B. External Broker Bridges (Dedicated Brokers Sub-Page) */}
        {activeSection === 'brokers' && (
          <div className="space-y-8">
            <BrokerIntegrationsSection visible />

            {/* Step-by-Step Native Bridge Connection Guide (Monochrome Obsidian & Silver) */}
            <section className="rounded-2xl bg-[#111114] border border-white/[0.08] overflow-hidden">
              <div className="p-4 sm:p-6 border-b border-white/[0.07] space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="text-[11px] font-medium uppercase tracking-[0.14em] text-[#71717A]">
                      Native Bridge Setup Guide
                    </div>
                    <h2 className="text-[16px] sm:text-[17px] font-semibold tracking-[-0.02em] text-[#F4F4F5]">
                      Step-by-Step Terminal Connection
                    </h2>
                    <p className="text-[12.5px] text-[#8E8E93]">
                      Follow the checklist for your trading terminal to sync live balance, quotes, and automated execution.
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <ExnessLogo className="w-7 h-7" />
                    <MetaTrader5Logo className="w-7 h-7" />
                    <CTraderLogo className="w-7 h-7" />
                  </div>
                </div>

                {/* Monochrome Platform Switcher */}
                <div
                  role="tablist"
                  aria-label="Native Bridge platform setup guide"
                  className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 rounded-xl bg-[#09090B] border border-white/[0.07] p-1"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={bridgeGuideTab === 'mt5'}
                    onClick={() => setBridgeGuideTab('mt5')}
                    className={cn(
                      'min-h-[42px] px-3.5 py-2 rounded-lg text-[12.5px] font-medium inline-flex items-center justify-center gap-2 transition-colors',
                      bridgeGuideTab === 'mt5'
                        ? 'bg-[#F4F4F5] text-[#09090B] font-semibold'
                        : 'text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#18181B]',
                    )}
                  >
                    <ExnessLogo className="w-5 h-5" />
                    <MetaTrader5Logo className="w-5 h-5" />
                    <span className="truncate">MetaTrader 5 (Exness &amp; Any MT5)</span>
                  </button>

                  <button
                    type="button"
                    role="tab"
                    aria-selected={bridgeGuideTab === 'ctrader'}
                    onClick={() => setBridgeGuideTab('ctrader')}
                    className={cn(
                      'min-h-[42px] px-3.5 py-2 rounded-lg text-[12.5px] font-medium inline-flex items-center justify-center gap-2 transition-colors',
                      bridgeGuideTab === 'ctrader'
                        ? 'bg-[#F4F4F5] text-[#09090B] font-semibold'
                        : 'text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#18181B]',
                    )}
                  >
                    <CTraderLogo className="w-5 h-5" />
                    <span className="truncate">cTrader Desktop (FxPro / IC Markets)</span>
                  </button>
                </div>
              </div>

              {bridgeGuideTab === 'mt5' ? (
                <div className="p-4 sm:p-6 space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/[0.06]">
                    <div className="flex items-center gap-2.5">
                      <ExnessLogo className="w-6 h-6" />
                      <MetaTrader5Logo className="w-6 h-6" />
                      <span className="text-[13px] font-medium text-[#E4E4E7]">
                        Exness · IC Markets · HFM · Any MT5 Broker
                      </span>
                    </div>
                    <span className="text-[11px] font-mono uppercase tracking-[0.12em] text-[#71717A]">
                      6-Step Checklist
                    </span>
                  </div>

                  <ol className="space-y-4">
                    {/* Step 1 */}
                    <li className="flex items-start gap-3.5">
                      <span className="w-6 h-6 rounded-full bg-[#18181B] border border-white/[0.14] text-[11.5px] font-mono font-semibold text-[#F4F4F5] flex items-center justify-center shrink-0 mt-0.5">
                        1
                      </span>
                      <div className="space-y-2 min-w-0 flex-1">
                        <div className="text-[13.5px] font-semibold text-[#F4F4F5]">
                          Download the MT5 Expert Advisor (<code className="font-mono text-[#E4E4E7]">TRAXO_Bridge.mq5</code>)
                        </div>
                        <p className="text-[12.5px] text-[#8E8E93] leading-relaxed">
                          Save the official TRAXO MetaTrader 5 bridge file to your computer.
                        </p>
                        <div>
                          <a
                            href="/bridges/TRAXO_Bridge.mq5"
                            download="TRAXO_Bridge.mq5"
                            className="inline-flex items-center gap-2 h-9 px-4 rounded-lg bg-[#F4F4F5] hover:bg-white text-[#09090B] text-[12.5px] font-semibold transition-colors"
                          >
                            <PiDownloadSimple className="w-4 h-4 shrink-0" />
                            <span>Download TRAXO_Bridge.mq5</span>
                          </a>
                        </div>
                      </div>
                    </li>

                    {/* Step 2 */}
                    <li className="flex items-start gap-3.5">
                      <span className="w-6 h-6 rounded-full bg-[#18181B] border border-white/[0.14] text-[11.5px] font-mono font-semibold text-[#F4F4F5] flex items-center justify-center shrink-0 mt-0.5">
                        2
                      </span>
                      <div className="space-y-1 min-w-0 flex-1">
                        <div className="text-[13.5px] font-semibold text-[#F4F4F5]">
                          Install into Exness MetaTrader 5
                        </div>
                        <p className="text-[12.5px] text-[#8E8E93] leading-relaxed">
                          Open MT5 → <span className="text-[#E4E4E7] font-medium">File → Open Data Folder → MQL5 → Experts</span> → paste{' '}
                          <code className="px-1.5 py-0.5 rounded bg-[#18181B] border border-white/[0.08] font-mono text-[11.5px] text-[#E4E4E7]">
                            TRAXO_Bridge.mq5
                          </code>{' '}
                          → right-click <span className="text-[#E4E4E7] font-medium">Expert Advisors</span> in the Navigator panel and click{' '}
                          <span className="text-[#E4E4E7] font-medium">Refresh</span> (or open the file in MetaEditor and press{' '}
                          <code className="px-1.5 py-0.5 rounded bg-[#18181B] border border-white/[0.08] font-mono text-[11.5px] text-[#E4E4E7]">
                            F7
                          </code>{' '}
                          to compile).
                        </p>
                      </div>
                    </li>

                    {/* Step 3 */}
                    <li className="flex items-start gap-3.5">
                      <span className="w-6 h-6 rounded-full bg-[#18181B] border border-white/[0.14] text-[11.5px] font-mono font-semibold text-[#F4F4F5] flex items-center justify-center shrink-0 mt-0.5">
                        3
                      </span>
                      <div className="space-y-2.5 min-w-0 flex-1">
                        <div className="text-[13.5px] font-semibold text-[#F4F4F5]">
                          Whitelist TRAXO Server URL (Required by MT5)
                        </div>
                        <p className="text-[12.5px] text-[#8E8E93] leading-relaxed">
                          Go to <span className="text-[#E4E4E7] font-medium">Tools → Options → Expert Advisors</span> → check{' '}
                          <span className="text-[#E4E4E7] font-medium">Allow Algorithmic Trading</span> and{' '}
                          <span className="text-[#E4E4E7] font-medium">Allow WebRequest for listed URL</span> → add this exact URL:
                        </p>
                        <div className="flex flex-col sm:flex-row sm:items-center gap-2 p-2.5 rounded-xl bg-[#09090B] border border-white/[0.09]">
                          <code className="flex-1 text-[12px] font-mono text-[#F4F4F5] break-all select-all px-1">
                            {TRAXO_BRIDGE_SERVER_URL}
                          </code>
                          <button
                            type="button"
                            onClick={() => void handleCopyBridgeServerUrl()}
                            className="h-8 px-3 rounded-lg bg-[#18181B] hover:bg-[#27272A] border border-white/[0.12] text-[#F4F4F5] text-[12px] font-medium inline-flex items-center justify-center gap-1.5 transition-colors shrink-0"
                          >
                            {copiedBridgeUrl ? (
                              <PiCheck className="w-3.5 h-3.5 shrink-0" />
                            ) : (
                              <PiCopy className="w-3.5 h-3.5 shrink-0" />
                            )}
                            <span>{copiedBridgeUrl ? 'Copied URL' : 'Copy URL'}</span>
                          </button>
                        </div>
                      </div>
                    </li>

                    {/* Step 4 */}
                    <li className="flex items-start gap-3.5">
                      <span className="w-6 h-6 rounded-full bg-[#18181B] border border-white/[0.14] text-[11.5px] font-mono font-semibold text-[#F4F4F5] flex items-center justify-center shrink-0 mt-0.5">
                        4
                      </span>
                      <div className="space-y-1 min-w-0 flex-1">
                        <div className="text-[13.5px] font-semibold text-[#F4F4F5]">
                          Enable Algo Trading
                        </div>
                        <p className="text-[12.5px] text-[#8E8E93] leading-relaxed">
                          Click the <span className="text-[#E4E4E7] font-medium">Algo Trading</span> button in MetaTrader 5&apos;s top toolbar so it turns active.
                        </p>
                      </div>
                    </li>

                    {/* Step 5 */}
                    <li className="flex items-start gap-3.5">
                      <span className="w-6 h-6 rounded-full bg-[#18181B] border border-white/[0.14] text-[11.5px] font-mono font-semibold text-[#F4F4F5] flex items-center justify-center shrink-0 mt-0.5">
                        5
                      </span>
                      <div className="space-y-2.5 min-w-0 flex-1">
                        <div className="text-[13.5px] font-semibold text-[#F4F4F5]">
                          Attach to Any Chart &amp; Paste Your Bridge Key
                        </div>
                        <p className="text-[12.5px] text-[#8E8E93] leading-relaxed">
                          Drag <code className="px-1.5 py-0.5 rounded bg-[#18181B] border border-white/[0.08] font-mono text-[11.5px] text-[#E4E4E7]">TRAXO_Bridge</code> onto any chart (e.g.,{' '}
                          <code className="font-mono text-[#E4E4E7]">EURUSD</code> or <code className="font-mono text-[#E4E4E7]">XAUUSDm</code> on Exness) → paste your{' '}
                          <code className="font-mono text-[#E4E4E7]">traxo_br_...</code> key from above into{' '}
                          <code className="px-1.5 py-0.5 rounded bg-[#18181B] border border-white/[0.08] font-mono text-[11.5px] text-[#E4E4E7]">TraxoBridgeKey</code> and confirm{' '}
                          <code className="px-1.5 py-0.5 rounded bg-[#18181B] border border-white/[0.08] font-mono text-[11.5px] text-[#E4E4E7]">TraxoServerUrl</code> is{' '}
                          <code className="font-mono text-[#E4E4E7]">{TRAXO_BRIDGE_SERVER_URL}</code>.
                        </p>

                        <div className="p-3 rounded-xl bg-[#09090B] border border-white/[0.09] flex items-start gap-2.5">
                          <PiInfo className="w-4 h-4 text-[#A1A1AA] shrink-0 mt-0.5" />
                          <div className="text-[12px] text-[#A1A1AA] leading-relaxed">
                            <span className="text-[#F4F4F5] font-medium">Exness Symbol Suffix Tip:</span> If your Exness Standard or Cent account uses an{' '}
                            <code className="font-mono text-[#E4E4E7]">m</code> suffix (such as <code className="font-mono text-[#E4E4E7]">XAUUSDm</code> or{' '}
                            <code className="font-mono text-[#E4E4E7]">EURUSDm</code>), set{' '}
                            <code className="px-1.5 py-0.5 rounded bg-[#18181B] border border-white/[0.08] font-mono text-[11.5px] text-[#F4F4F5]">
                              SymbolSuffix = &quot;m&quot;
                            </code>{' '}
                            in the EA Inputs tab so TRAXO maps every symbol cleanly.
                          </div>
                        </div>
                      </div>
                    </li>

                    {/* Step 6 */}
                    <li className="flex items-start gap-3.5">
                      <span className="w-6 h-6 rounded-full bg-[#18181B] border border-white/[0.14] text-[11.5px] font-mono font-semibold text-[#F4F4F5] flex items-center justify-center shrink-0 mt-0.5">
                        6
                      </span>
                      <div className="space-y-1 min-w-0 flex-1">
                        <div className="text-[13.5px] font-semibold text-[#F4F4F5]">
                          Verify Live Sync
                        </div>
                        <p className="text-[12.5px] text-[#8E8E93] leading-relaxed">
                          Within 5 seconds your Exness MT5 balance, equity, live quotes, and open positions appear automatically in TRAXO and the bridge status above switches to{' '}
                          <span className="text-[#F4F4F5] font-medium">ONLINE</span>.
                        </p>
                      </div>
                    </li>
                  </ol>
                </div>
              ) : (
                <div className="p-4 sm:p-6 space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/[0.06]">
                    <div className="flex items-center gap-2.5">
                      <CTraderLogo className="w-6 h-6" />
                      <FxProLogo className="w-6 h-6" />
                      <ICMarketsLogo className="w-6 h-6" />
                      <span className="text-[13px] font-medium text-[#E4E4E7]">
                        FxPro · IC Markets · Fusion · Any cTrader Broker
                      </span>
                    </div>
                    <span className="text-[11px] font-mono uppercase tracking-[0.12em] text-[#71717A]">
                      4-Step Checklist
                    </span>
                  </div>

                  <ol className="space-y-4">
                    <li className="flex items-start gap-3.5">
                      <span className="w-6 h-6 rounded-full bg-[#18181B] border border-white/[0.14] text-[11.5px] font-mono font-semibold text-[#F4F4F5] flex items-center justify-center shrink-0 mt-0.5">
                        1
                      </span>
                      <div className="space-y-2 min-w-0 flex-1">
                        <div className="text-[13.5px] font-semibold text-[#F4F4F5]">
                          Download the cTrader Cloud cBot (<code className="font-mono text-[#E4E4E7]">TRAXO_Bridge.cs</code>)
                        </div>
                        <p className="text-[12.5px] text-[#8E8E93] leading-relaxed">
                          Download the TRAXO cTrader cBot source file for desktop or cTrader Cloud execution.
                        </p>
                        <div>
                          <a
                            href="/bridges/TRAXO_Bridge.cs"
                            download="TRAXO_Bridge.cs"
                            className="inline-flex items-center gap-2 h-9 px-4 rounded-lg bg-[#F4F4F5] hover:bg-white text-[#09090B] text-[12.5px] font-semibold transition-colors"
                          >
                            <PiDownloadSimple className="w-4 h-4 shrink-0" />
                            <span>Download TRAXO_Bridge.cs</span>
                          </a>
                        </div>
                      </div>
                    </li>

                    <li className="flex items-start gap-3.5">
                      <span className="w-6 h-6 rounded-full bg-[#18181B] border border-white/[0.14] text-[11.5px] font-mono font-semibold text-[#F4F4F5] flex items-center justify-center shrink-0 mt-0.5">
                        2
                      </span>
                      <div className="space-y-1 min-w-0 flex-1">
                        <div className="text-[13.5px] font-semibold text-[#F4F4F5]">
                          Create &amp; Build in cTrader Automate
                        </div>
                        <p className="text-[12.5px] text-[#8E8E93] leading-relaxed">
                          Open cTrader Desktop → go to <span className="text-[#E4E4E7] font-medium">Automate → cBots → New</span> → paste the contents of{' '}
                          <code className="px-1.5 py-0.5 rounded bg-[#18181B] border border-white/[0.08] font-mono text-[11.5px] text-[#E4E4E7]">
                            TRAXO_Bridge.cs
                          </code>{' '}
                          → click <span className="text-[#E4E4E7] font-medium">Build</span>.
                        </p>
                      </div>
                    </li>

                    <li className="flex items-start gap-3.5">
                      <span className="w-6 h-6 rounded-full bg-[#18181B] border border-white/[0.14] text-[11.5px] font-mono font-semibold text-[#F4F4F5] flex items-center justify-center shrink-0 mt-0.5">
                        3
                      </span>
                      <div className="space-y-2.5 min-w-0 flex-1">
                        <div className="text-[13.5px] font-semibold text-[#F4F4F5]">
                          Configure Your Bridge Key &amp; Server URL
                        </div>
                        <p className="text-[12.5px] text-[#8E8E93] leading-relaxed">
                          Add an instance to any chart, paste your <code className="font-mono text-[#E4E4E7]">traxo_br_...</code> key into{' '}
                          <code className="px-1.5 py-0.5 rounded bg-[#18181B] border border-white/[0.08] font-mono text-[11.5px] text-[#E4E4E7]">TraxoBridgeKey</code>, and confirm{' '}
                          <code className="px-1.5 py-0.5 rounded bg-[#18181B] border border-white/[0.08] font-mono text-[11.5px] text-[#E4E4E7]">TraxoServerUrl</code>:
                        </p>
                        <div className="flex flex-col sm:flex-row sm:items-center gap-2 p-2.5 rounded-xl bg-[#09090B] border border-white/[0.09]">
                          <code className="flex-1 text-[12px] font-mono text-[#F4F4F5] break-all select-all px-1">
                            {TRAXO_BRIDGE_SERVER_URL}
                          </code>
                          <button
                            type="button"
                            onClick={() => void handleCopyBridgeServerUrl()}
                            className="h-8 px-3 rounded-lg bg-[#18181B] hover:bg-[#27272A] border border-white/[0.12] text-[#F4F4F5] text-[12px] font-medium inline-flex items-center justify-center gap-1.5 transition-colors shrink-0"
                          >
                            {copiedBridgeUrl ? (
                              <PiCheck className="w-3.5 h-3.5 shrink-0" />
                            ) : (
                              <PiCopy className="w-3.5 h-3.5 shrink-0" />
                            )}
                            <span>{copiedBridgeUrl ? 'Copied URL' : 'Copy URL'}</span>
                          </button>
                        </div>
                      </div>
                    </li>

                    <li className="flex items-start gap-3.5">
                      <span className="w-6 h-6 rounded-full bg-[#18181B] border border-white/[0.14] text-[11.5px] font-mono font-semibold text-[#F4F4F5] flex items-center justify-center shrink-0 mt-0.5">
                        4
                      </span>
                      <div className="space-y-1 min-w-0 flex-1">
                        <div className="text-[13.5px] font-semibold text-[#F4F4F5]">
                          Start Locally or Deploy to cTrader Cloud
                        </div>
                        <p className="text-[12.5px] text-[#8E8E93] leading-relaxed">
                          Click <span className="text-[#E4E4E7] font-medium">Start</span> (or deploy to cTrader Cloud for 24/7 execution). Within 5 seconds your live FxPro / IC Markets balance, equity, and positions sync automatically in TRAXO.
                        </p>
                      </div>
                    </li>
                  </ol>
                </div>
              )}
            </section>
          </div>
        )}

        {/* 2. Risk & Execution Guardrails (Dedicated Guardrails Sub-Page) */}
        <section className={cn('space-y-3', activeSection !== 'guardrails' && 'hidden')}>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-[17px] sm:text-[18px] font-semibold tracking-[-0.02em] text-[#FAFAFA]">
                Risk &amp; Execution Guardrails
              </h2>
              <p className="text-[13px] text-[#71717A]">
                Synced with your trading context and enforced atomically before order routing.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void handleSaveAllSettings()}
              disabled={savingSettings}
              className={cn(
                'min-h-[40px] sm:min-h-0 px-3.5 py-2 rounded-xl text-[12.5px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors shrink-0 disabled:opacity-60',
                settingsSavedState === 'saved'
                  ? 'bg-[#18181B] border border-white/[0.10] text-[#34D399]'
                  : 'bg-[#18181B] hover:bg-[#222227] border border-white/[0.1] text-[#FAFAFA]'
              )}
            >
              {settingsSavedState === 'saved' ? (
                <PiCheck className="h-3.5 w-3.5 shrink-0" />
              ) : (
                <PiFloppyDisk className="h-3.5 w-3.5 shrink-0 text-[#34D399]" />
              )}
              <span>
                {savingSettings
                  ? 'Saving Rules...'
                  : settingsSavedState === 'saved'
                    ? 'Rules Saved'
                    : 'Save Guardrails'}
              </span>
            </button>
          </div>

          <div className="rounded-2xl bg-[#111113] border border-white/[0.07] divide-y divide-white/[0.06]">
            {/* Master Guardrails Switch (Raw Signal Mode) */}
            <div data-traxo-guide="settings-raw-toggle" className="p-4 sm:p-5 sm:px-6 flex flex-col gap-3 bg-[#141418]/80">
              <div className="flex flex-row items-center justify-between gap-4">
                <div className="space-y-0.5 min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[14px] font-semibold text-[#FAFAFA]">
                      Enforce Auto-Trade Guardrails
                    </span>
                    <span
                      className={cn(
                        'px-2 py-0.5 rounded-full text-[11px] font-mono font-medium',
                        autoTradeGuardrailsEnabled
                          ? 'bg-[#18181B] text-[#34D399]'
                          : 'bg-[#18181B] text-[#FBBF24]'
                      )}
                    >
                      {autoTradeGuardrailsEnabled ? 'GUARDED' : 'RAW SIGNAL MODE'}
                    </span>
                  </div>
                  <div className="text-[13px] text-[#71717A]">
                    Turn OFF to disable all 9 execution guardrails at once and auto-trade every raw signal directly as it arrives.
                  </div>
                </div>
                <TogglePill
                  enabled={autoTradeGuardrailsEnabled}
                  onToggle={() => handleGuardrailsToggle(!autoTradeGuardrailsEnabled)}
                  label="Toggle all Auto-Trade guardrails"
                />
              </div>

              {!autoTradeGuardrailsEnabled && (
                <div className="rounded-xl bg-[#0D0D10] border border-white/[0.10] px-3.5 py-2.5 text-[12.5px] text-[#FBBF24]">
                  All execution filters (Min Confidence, Min R:R, Max Positions, Spread Cap, Session, News Freeze, Correlation Shield, Daily Loss &amp; Loss Cooldown) are currently bypassed. Every incoming signal will be auto-traded and recorded in your Trading Journal.
                </div>
              )}
            </div>

            {/* Position Sizing Mode */}
            <div className="p-4 sm:p-5 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
              <div className="space-y-0.5">
                <div className="text-[14px] font-medium text-[#FAFAFA]">Position Sizing Mode</div>
                <div className="text-[13px] text-[#71717A]">
                  Calculate lot sizes from a fixed dollar risk or percentage of equity.
                </div>
              </div>
              <div className="grid grid-cols-2 sm:inline-flex items-center rounded-xl bg-[#18181B] p-1 w-full sm:w-auto">
                <button
                  type="button"
                  onClick={() => setRiskMode('fixedAmount')}
                  className={cn(
                    'min-h-[40px] sm:min-h-0 px-3.5 py-2 sm:py-1.5 rounded-lg text-[13px] font-medium transition-colors',
                    riskMode === 'fixedAmount'
                      ? 'bg-[#FAFAFA] text-[#09090B]'
                      : 'text-[#A1A1AA] hover:text-[#FAFAFA]',
                  )}
                >
                  Fixed Risk ($)
                </button>
                <button
                  type="button"
                  onClick={() => setRiskMode('percentage')}
                  className={cn(
                    'min-h-[40px] sm:min-h-0 px-3.5 py-2 sm:py-1.5 rounded-lg text-[13px] font-medium transition-colors',
                    riskMode === 'percentage'
                      ? 'bg-[#FAFAFA] text-[#09090B]'
                      : 'text-[#A1A1AA] hover:text-[#FAFAFA]',
                  )}
                >
                  Percentage (%)
                </button>
              </div>
            </div>

            {/* Account Baseline */}
            <div className="p-4 sm:p-5 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
              <div className="space-y-0.5">
                <div className="text-[14px] font-medium text-[#FAFAFA]">Account Baseline ($)</div>
                <div className="text-[13px] text-[#71717A]">
                  Active sizing equity baseline (
                  <span className="font-mono tabular-nums text-[#A1A1AA]">
                    {formatCurrency(accountBalance)}
                  </span>
                  ).
                  {paperAccount?.connected && typeof paperAccount.balance === 'number' && (
                    <>
                      {' '}
                      <button
                        type="button"
                        onClick={() => setAccountBalance(Number(paperAccount.balance?.toFixed(2)))}
                        className="text-[#34D399] hover:underline font-medium"
                      >
                        Sync {formatCurrency(paperAccount.balance, paperAccount.currency)}
                      </button>
                    </>
                  )}
                </div>
              </div>
              <input
                type="number"
                value={accountBalance}
                onChange={(e) => setAccountBalance(Number(e.target.value))}
                className="w-full sm:w-44 min-h-[44px] sm:min-h-0 px-3.5 py-2.5 sm:py-2 rounded-xl bg-[#18181B] border border-white/[0.07] text-[13px] font-mono tabular-nums text-[#FAFAFA] text-right outline-none focus:border-white/[0.2]"
              />
            </div>

            {/* Per-Trade Risk */}
            <div data-traxo-guide="settings-risk-amount" className="p-4 sm:p-5 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
              <div className="space-y-0.5">
                <div className="text-[14px] font-medium text-[#FAFAFA]">
                  {riskMode === 'fixedAmount' ? 'Fixed Risk Per Trade ($)' : 'Risk Per Trade (%)'}
                </div>
                <div className="text-[13px] text-[#71717A]">
                  Maximum capital risked per signal (budget:{' '}
                  <span className="font-mono tabular-nums text-[#34D399]">
                    {formatCurrency(riskBudget)}
                  </span>
                  ).
                </div>
              </div>
              {riskMode === 'fixedAmount' ? (
                <div className="flex flex-col sm:items-end gap-2 w-full sm:w-auto">
                  <input
                    type="number"
                    min={1}
                    max={Math.max(1, accountBalance)}
                    step={5}
                    value={fixedRiskAmount || ''}
                    onChange={(e) => {
                      const val = e.target.value === '' ? 0 : parseFloat(e.target.value)
                      setFixedRiskAmount(Number.isNaN(val) ? 0 : val)
                    }}
                    className="w-full sm:w-44 min-h-[44px] sm:min-h-0 px-3.5 py-2.5 sm:py-2 rounded-xl bg-[#18181B] border border-white/[0.07] text-[13px] font-mono tabular-nums text-[#FAFAFA] text-right outline-none focus:border-white/[0.2]"
                  />
                  <div className="grid grid-cols-3 sm:flex sm:flex-wrap gap-1.5">
                    {[10, 25, 50, 100, 250, 500].map((amt) => (
                      <button
                        key={amt}
                        type="button"
                        onClick={() => setFixedRiskAmount(amt)}
                        className={cn(
                          'min-h-[38px] sm:min-h-0 px-2.5 py-1.5 sm:py-1 rounded-lg text-[12px] font-mono tabular-nums transition-colors',
                          fixedRiskAmount === amt
                            ? 'bg-[#FAFAFA] text-[#09090B] font-medium'
                            : 'bg-[#18181B] text-[#A1A1AA] hover:text-[#FAFAFA]',
                        )}
                      >
                        ${amt}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <input
                  type="number"
                  min={0.1}
                  max={10}
                  step={0.1}
                  value={riskPerTradePct}
                  onChange={(e) => setRiskPerTradePct(Number(e.target.value))}
                  className="w-full sm:w-44 min-h-[44px] sm:min-h-0 px-3.5 py-2.5 sm:py-2 rounded-xl bg-[#18181B] border border-white/[0.07] text-[13px] font-mono tabular-nums text-[#FAFAFA] text-right outline-none focus:border-white/[0.2]"
                />
              )}
            </div>

            {!autoTradeGuardrailsEnabled && (
              <div className="px-4 sm:px-6 py-2.5 flex items-center justify-between gap-2 bg-[#141418]/50">
                <span className="text-[12px] text-[#71717A]">
                  Individual rule thresholds &amp; filters below
                </span>
                <span className="px-2.5 py-0.5 rounded-full bg-[#18181B] text-[#FBBF24] text-[11px] font-mono font-medium">
                  Bypassed in Raw Signal Mode
                </span>
              </div>
            )}

            <div className={cn('divide-y divide-white/[0.06] transition-opacity', !autoTradeGuardrailsEnabled && 'opacity-45')}>
            {/* Account-Tier Auto-Awareness Profile */}
            <div className="p-4 sm:p-5 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
              <div className="space-y-0.5">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[14px] font-medium text-[#FAFAFA]">
                    Account Tier Profile
                  </span>
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-mono font-medium bg-[#18181B] text-[#34D399]">
                    {autoTradeAccountTier === 'auto'
                      ? `Auto → ${resolveClientAccountTier('auto', accountBalance).label}`
                      : resolveClientAccountTier(autoTradeAccountTier, accountBalance).label}
                  </span>
                </div>
                <div className="text-[13px] text-[#71717A]">
                  Auto-scales max positions, net daily loss cap, and min-lot risk protection ({resolveClientAccountTier(autoTradeAccountTier, accountBalance).minLotRiskCapPct}% max SL per min-lot) to your account size.
                </div>
              </div>
              <select
                value={autoTradeAccountTier}
                onChange={(e) => setAutoTradeAccountTier(e.target.value as AccountTierMode)}
                aria-label="Account Tier Profile"
                className="w-full sm:w-80 min-h-[44px] sm:min-h-0 px-3.5 py-2.5 sm:py-2 rounded-xl bg-[#18181B] border border-white/[0.07] text-[13px] text-[#FAFAFA] outline-none focus:border-white/[0.2]"
              >
                <option value="auto">Auto-Detect from Balance (Recommended)</option>
                <option value="micro">Micro (&lt; $1,000) · Max 4 Pos · 5% Min-Lot Cap · -10% D.1</option>
                <option value="standard">Standard ($1k–$4,999) · Max 10 Pos · 4% Cap · -8% D.1</option>
                <option value="prop_funded">Prop Firm / Funded ($5k+) · Max 25 Pos · -4.5% D.1</option>
                <option value="cent">Exness Cent Account · Max 10 Pos · 4% Cap · -8% D.1</option>
              </select>
            </div>

            {/* Rule D.1 Daily Loss Cap */}
            <div className="p-4 sm:p-5 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
              <div className="space-y-0.5">
                <div className="text-[14px] font-medium text-[#FAFAFA]">Daily Loss Cap (Rule D.1)</div>
                <div className="text-[13px] text-[#71717A]">
                  Hard daily drawdown circuit breaker at{' '}
                  <span className="font-mono tabular-nums text-[#F87171]">
                    {formatCurrency(dailyLossBudget)}
                  </span>
                  .
                </div>
              </div>
              <div className="flex items-center gap-2 w-full sm:w-auto">
                <input
                  type="number"
                  min={0.5}
                  max={20}
                  step={0.5}
                  value={maxDailyLossPct}
                  onChange={(e) => setMaxDailyLossPct(Number(e.target.value))}
                  className="flex-1 sm:flex-none sm:w-28 min-h-[44px] sm:min-h-0 px-3.5 py-2.5 sm:py-2 rounded-xl bg-[#18181B] border border-white/[0.07] text-[13px] font-mono tabular-nums text-[#FAFAFA] text-right outline-none focus:border-white/[0.2]"
                />
                <span className="text-[13px] font-mono text-[#71717A] shrink-0">%</span>
              </div>
            </div>

            {/* Rule A.1 Min Confidence */}
            <div className="p-4 sm:p-5 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
              <div className="space-y-0.5">
                <div className="text-[14px] font-medium text-[#FAFAFA]">
                  Minimum Confidence (Rule A.1)
                </div>
                <div className="text-[13px] text-[#71717A]">
                  Reject signals below this conviction score before Paper Broker order dispatch.
                </div>
              </div>
              <div className="flex flex-col sm:items-end gap-2 w-full sm:w-auto">
                <div className="flex items-center gap-2 w-full sm:w-auto">
                  <input
                    type="number"
                    min={50}
                    max={95}
                    value={autoTradeMinConfidence}
                    onChange={(e) => setAutoTradeMinConfidence(Number(e.target.value))}
                    className="flex-1 sm:flex-none sm:w-24 min-h-[44px] sm:min-h-0 px-3.5 py-2.5 sm:py-2 rounded-xl bg-[#18181B] border border-white/[0.07] text-[13px] font-mono tabular-nums text-[#FAFAFA] text-right outline-none focus:border-white/[0.2]"
                  />
                  <span className="text-[13px] font-mono text-[#71717A] shrink-0">%</span>
                </div>
                <div className="grid grid-cols-5 sm:flex sm:flex-wrap gap-1.5">
                  {[50, 55, 60, 70, 80].map((v) => (
                    <button
                      key={v}
                      type="button"
                      onClick={() => setAutoTradeMinConfidence(v)}
                      className={cn(
                        'min-h-[38px] sm:min-h-0 px-2.5 py-1.5 sm:py-1 rounded-lg text-[12px] font-mono tabular-nums transition-colors',
                        autoTradeMinConfidence === v
                          ? 'bg-[#FAFAFA] text-[#09090B] font-medium'
                          : 'bg-[#18181B] text-[#A1A1AA] hover:text-[#FAFAFA]',
                      )}
                    >
                      {v}%
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Rule A.1 Mid-Timeframe (5m / 15m) Confidence Floor */}
            <div className="p-4 sm:p-5 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
              <div className="space-y-0.5">
                <div className="text-[14px] font-medium text-[#FAFAFA]">
                  5m / 15m Confidence Floor
                </div>
                <div className="text-[13px] text-[#71717A]">
                  Conviction floor for 5m &amp; 15m setups (default 50% — no artificial choke on high-expectancy intraday scalps).
                </div>
              </div>
              <div className="flex flex-col sm:items-end gap-2 w-full sm:w-auto">
                <div className="grid grid-cols-5 sm:flex sm:flex-wrap gap-1.5">
                  {[50, 55, 60, 65, 70].map((v) => (
                    <button
                      key={v}
                      type="button"
                      onClick={() => setAutoTradeMidTfMinConfidence(v)}
                      className={cn(
                        'min-h-[38px] sm:min-h-0 px-2.5 py-1.5 sm:py-1 rounded-lg text-[12px] font-mono tabular-nums transition-colors',
                        autoTradeMidTfMinConfidence === v
                          ? 'bg-[#FAFAFA] text-[#09090B] font-medium'
                          : 'bg-[#18181B] text-[#A1A1AA] hover:text-[#FAFAFA]',
                      )}
                    >
                      {v}%
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Rule A.2 Min R:R */}
            <div className="p-4 sm:p-5 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
              <div className="space-y-0.5">
                <div className="text-[14px] font-medium text-[#FAFAFA]">
                  Minimum Risk:Reward (Rule A.2)
                </div>
                <div className="text-[13px] text-[#71717A]">
                  Enforce asymmetric payoff floor and reject sub-threshold R:R setups.
                </div>
              </div>
              <div className="flex flex-col sm:items-end gap-2 w-full sm:w-auto">
                <div className="flex items-center gap-2 w-full sm:w-auto">
                  <input
                    type="number"
                    min={1.0}
                    max={4.0}
                    step={0.1}
                    value={autoTradeMinRR}
                    onChange={(e) => setAutoTradeMinRR(Number(e.target.value))}
                    className="flex-1 sm:flex-none sm:w-24 min-h-[44px] sm:min-h-0 px-3.5 py-2.5 sm:py-2 rounded-xl bg-[#18181B] border border-white/[0.07] text-[13px] font-mono tabular-nums text-[#FAFAFA] text-right outline-none focus:border-white/[0.2]"
                  />
                  <span className="text-[13px] font-mono text-[#71717A] shrink-0">R</span>
                </div>
                <div className="grid grid-cols-5 sm:flex sm:flex-wrap gap-1.5">
                  {[1.2, 1.5, 1.8, 2.0, 2.5].map((v) => (
                    <button
                      key={v}
                      type="button"
                      onClick={() => setAutoTradeMinRR(v)}
                      className={cn(
                        'min-h-[38px] sm:min-h-0 px-2 py-1.5 sm:px-2.5 sm:py-1 rounded-lg text-[12px] font-mono tabular-nums transition-colors',
                        Math.abs(autoTradeMinRR - v) < 0.05
                          ? 'bg-[#FAFAFA] text-[#09090B] font-medium'
                          : 'bg-[#18181B] text-[#A1A1AA] hover:text-[#FAFAFA]',
                      )}
                    >
                      {v.toFixed(1)}R
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Rule B.4 Max Open Positions */}
            <div className="p-4 sm:p-5 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
              <div className="space-y-0.5">
                <div className="text-[14px] font-medium text-[#FAFAFA]">
                  Max Open Positions (Rule B.4)
                </div>
                <div className="text-[13px] text-[#71717A]">
                  Hard cap on simultaneous open Paper Broker positions across all pairs.
                </div>
              </div>
              <div className="flex flex-col sm:items-end gap-2 w-full sm:w-auto">
                <input
                  type="number"
                  min={1}
                  max={500}
                  value={autoTradeMaxPositions}
                  onChange={(e) => {
                    const val = parseInt(e.target.value, 10)
                    if (!Number.isNaN(val) && val >= 1) setAutoTradeMaxPositions(val)
                  }}
                  className="w-full sm:w-24 min-h-[44px] sm:min-h-0 px-3.5 py-2.5 sm:py-2 rounded-xl bg-[#18181B] border border-white/[0.07] text-[13px] font-mono tabular-nums text-[#FAFAFA] text-right outline-none focus:border-white/[0.2]"
                />
                <div className="grid grid-cols-5 sm:flex sm:flex-wrap gap-1.5">
                  {[4, 10, 15, 25, 50].map((pos) => (
                    <button
                      key={pos}
                      type="button"
                      onClick={() => setAutoTradeMaxPositions(pos)}
                      className={cn(
                        'min-h-[38px] sm:min-h-0 px-2.5 py-1.5 sm:py-1 rounded-lg text-[12px] font-mono tabular-nums transition-colors',
                        autoTradeMaxPositions === pos
                          ? 'bg-[#FAFAFA] text-[#09090B] font-medium'
                          : 'bg-[#18181B] text-[#A1A1AA] hover:text-[#FAFAFA]',
                      )}
                    >
                      {pos}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Rule C.9 Max Spread Cap */}
            <div className="p-4 sm:p-5 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
              <div className="space-y-0.5">
                <div className="text-[14px] font-medium text-[#FAFAFA]">
                  Max Spread Cap (Rule C.9)
                </div>
                <div className="text-[13px] text-[#71717A]">
                  Abort entry if live broker bid/ask spread exceeds this pip ceiling.
                </div>
              </div>
              <div className="flex flex-col sm:items-end gap-2 w-full sm:w-auto">
                <div className="flex items-center gap-2 w-full sm:w-auto">
                  <input
                    type="number"
                    min={0.5}
                    max={15}
                    step={0.5}
                    value={autoTradeSpreadCapPips}
                    onChange={(e) => setAutoTradeSpreadCapPips(Number(e.target.value))}
                    className="flex-1 sm:flex-none sm:w-24 min-h-[44px] sm:min-h-0 px-3.5 py-2.5 sm:py-2 rounded-xl bg-[#18181B] border border-white/[0.07] text-[13px] font-mono tabular-nums text-[#FAFAFA] text-right outline-none focus:border-white/[0.2]"
                  />
                  <span className="text-[13px] text-[#71717A] shrink-0">pips</span>
                </div>
                <div className="grid grid-cols-4 sm:flex sm:flex-wrap gap-1.5">
                  {[1.5, 2.5, 3.5, 5.0].map((pips) => (
                    <button
                      key={pips}
                      type="button"
                      onClick={() => setAutoTradeSpreadCapPips(pips)}
                      className={cn(
                        'min-h-[38px] sm:min-h-0 px-2.5 py-1.5 sm:py-1 rounded-lg text-[12px] font-mono tabular-nums transition-colors',
                        autoTradeSpreadCapPips === pips
                          ? 'bg-[#FAFAFA] text-[#09090B] font-medium'
                          : 'bg-[#18181B] text-[#A1A1AA] hover:text-[#FAFAFA]',
                      )}
                    >
                      {pips}p
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Rule C.10 Session Window */}
            <div className="p-4 sm:p-5 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
              <div className="space-y-0.5">
                <div className="text-[14px] font-medium text-[#FAFAFA]">
                  Session Window (Rule C.10)
                </div>
                <div className="text-[13px] text-[#71717A]">
                  Restrict automated execution to peak institutional liquidity windows (UTC).
                </div>
              </div>
              <select
                value={autoTradeSessionFilter}
                onChange={(e) =>
                  setAutoTradeSessionFilter(e.target.value as AutoTradeSessionFilter)
                }
                aria-label="Session Window"
                className="w-full sm:w-80 min-h-[44px] sm:min-h-0 px-3.5 py-2.5 sm:py-2 rounded-xl bg-[#18181B] border border-white/[0.07] text-[13px] text-[#FAFAFA] outline-none focus:border-white/[0.2]"
              >
                <option value="no_rollover">24/5 Open · Block Dead Rollover (21–24 UTC) + Holidays</option>
                <option value="london_ny_clean">Clean Institutional (07–21 UTC · Excl. 15 &amp; 19 NY Chop + Holidays)</option>
                <option value="london_ny">London + NY (07–20 UTC)</option>
                <option value="ny_only">New York Only (12–21 UTC)</option>
                <option value="london_only">London Only (07–16 UTC)</option>
                <option value="all">24/7 All Sessions (Still Auto-Pauses Major Holidays)</option>
              </select>
            </div>

            {/* Rule D.2 Loss Streak Cooldown */}
            <div className="p-4 sm:p-5 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
              <div className="space-y-0.5">
                <div className="text-[14px] font-medium text-[#FAFAFA]">
                  Loss Streak Cooldown (Rule D.2)
                </div>
                <div className="text-[13px] text-[#71717A]">
                  Pause automated trading after consecutive resolved losses reach the ceiling.
                </div>
              </div>
              <div className="flex items-center justify-between sm:justify-end gap-3 w-full sm:w-auto">
                <div className="flex items-center gap-1.5">
                  {[2, 3, 4, 5].map((cap) => (
                    <button
                      key={cap}
                      type="button"
                      onClick={() => handleConsecLossChange(cap)}
                      className={cn(
                        'w-10 h-10 sm:w-8 sm:h-8 rounded-xl text-[12px] font-mono tabular-nums transition-colors',
                        maxConsecutiveLossCap === cap
                          ? 'bg-[#FAFAFA] text-[#09090B] font-medium'
                          : 'bg-[#18181B] text-[#A1A1AA] hover:text-[#FAFAFA]',
                      )}
                    >
                      {cap}
                    </button>
                  ))}
                </div>
                <TogglePill
                  enabled={autoTradeCooldownOnLoss}
                  onToggle={() => setAutoTradeCooldownOnLoss(!autoTradeCooldownOnLoss)}
                  label="Toggle Loss Streak Cooldown"
                />
              </div>
            </div>

            {/* Rule B.7 USD Correlation Shield */}
            <div className="p-4 sm:p-5 sm:px-6 flex flex-row items-center justify-between gap-4">
              <div className="space-y-0.5 min-w-0 flex-1">
                <div className="text-[14px] font-medium text-[#FAFAFA]">
                  USD Correlation Shield (Rule B.7)
                </div>
                <div className="text-[13px] text-[#71717A]">
                  Prevents stacking 2+ directional positions carrying identical net USD exposure.
                </div>
              </div>
              <TogglePill
                enabled={autoTradeCorrelationShield}
                onToggle={() => setAutoTradeCorrelationShield(!autoTradeCorrelationShield)}
                label="Toggle USD Correlation Shield"
              />
            </div>

            {/* Rule D.3 Tier-1 News Freeze */}
            <div className="p-4 sm:p-5 sm:px-6 flex flex-row items-center justify-between gap-4">
              <div className="space-y-0.5 min-w-0 flex-1">
                <div className="text-[14px] font-medium text-[#FAFAFA]">
                  Tier-1 News Freeze (Rule D.3)
                </div>
                <div className="text-[13px] text-[#71717A]">
                  Blocks entries ahead of scheduled high-impact CPI, NFP, and FOMC releases.
                </div>
              </div>
              <TogglePill
                enabled={autoTradeNewsFilter}
                onToggle={() => setAutoTradeNewsFilter(!autoTradeNewsFilter)}
                label="Toggle Tier-1 News Freeze"
              />
            </div>

            {/* Execution Asset Universe */}
            <div className="p-4 sm:p-5 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
              <div className="space-y-0.5">
                <div className="text-[14px] font-medium text-[#FAFAFA]">
                  Execution Asset Universe
                </div>
                <div className="text-[13px] text-[#71717A]">
                  Restrict automated execution to selected market classes.
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {ALLOWED_CATEGORIES.map((cat) => {
                  const active = autoTradeAllowedCategories.includes(cat.id)
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => toggleAutoTradeAllowedCategory(cat.id)}
                      className={cn(
                        'min-h-[40px] sm:min-h-0 px-3.5 py-2 sm:px-3 sm:py-1.5 rounded-xl text-[13px] font-medium transition-colors',
                        active
                          ? 'bg-[#FAFAFA] text-[#09090B]'
                          : 'bg-[#18181B] text-[#A1A1AA] hover:text-[#FAFAFA]',
                      )}
                    >
                      {cat.label}
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Allowed Auto-Trade Symbols */}
            <div className="p-4 sm:p-5 sm:px-6 flex flex-col gap-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[14px] font-medium text-[#FAFAFA]">
                      Allowed Auto-Trade Symbols
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-[#18181B] text-[11px] font-medium text-[#34D399]">
                      Active even in RAW Mode
                    </span>
                  </div>
                  <div className="text-[13px] text-[#71717A]">
                    Choose which markets this account trades—respected in both Guarded and RAW modes.
                  </div>
                </div>
              </div>

              {/* 1-Tap Market Scope Presets */}
              <div data-traxo-guide="settings-market-scope" className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    useTradingContextStore.setState({
                      autoTradeAllowedSymbols: ['XAUUSD'],
                      autoTradeAllowedCategories: ['forex', 'metals', 'indices'],
                    })
                    showToast('Market Scope: Gold Only', 'Account restricted to XAUUSD only. Click Save Changes to sync.', 'info')
                  }}
                  className={cn(
                    'min-h-[36px] sm:min-h-0 px-3 py-1.5 rounded-xl text-[12px] font-medium transition-colors border',
                    (autoTradeAllowedSymbols || []).length === 1 && (autoTradeAllowedSymbols || [])[0] === 'XAUUSD'
                      ? 'bg-[#18181B] text-[#FBBF24] border-white/[0.10]'
                      : 'bg-[#18181B] text-[#E4E4E7] border-white/[0.08] hover:border-white/[0.18]',
                  )}
                >
                  🥇 Gold Only (XAUUSD)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    useTradingContextStore.setState({
                      autoTradeAllowedSymbols: ['USDJPY', 'GBPUSD', 'AUDUSD'],
                      autoTradeAllowedCategories: ['forex', 'metals', 'indices'],
                    })
                    showToast('Market Scope: Clean Forex', 'Account set to USDJPY, GBPUSD, AUDUSD. Click Save Changes to sync.', 'info')
                  }}
                  className={cn(
                    'min-h-[36px] sm:min-h-0 px-3 py-1.5 rounded-xl text-[12px] font-medium transition-colors border',
                    (autoTradeAllowedSymbols || []).length === 3 &&
                      ['USDJPY', 'GBPUSD', 'AUDUSD'].every((s) => (autoTradeAllowedSymbols || []).includes(s))
                      ? 'bg-[#18181B] text-[#34D399] border-white/[0.10]'
                      : 'bg-[#18181B] text-[#E4E4E7] border-white/[0.08] hover:border-white/[0.18]',
                  )}
                >
                  💱 Clean Forex (USDJPY, GBPUSD, AUDUSD)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    useTradingContextStore.setState({
                      autoTradeAllowedSymbols: ['USDJPY', 'XAUUSD', 'GBPUSD', 'EURUSD', 'AUDUSD', 'MNQ'],
                      autoTradeAllowedCategories: ['forex', 'metals', 'indices'],
                    })
                    showToast('Market Scope: All Markets', 'All 6 active markets enabled (USDCAD banned). Click Save Changes to sync.', 'info')
                  }}
                  className={cn(
                    'min-h-[36px] sm:min-h-0 px-3 py-1.5 rounded-xl text-[12px] font-medium transition-colors border',
                    (autoTradeAllowedSymbols || []).length >= 6 &&
                      !(autoTradeAllowedSymbols || []).includes('USDCAD')
                      ? 'bg-[#FAFAFA] text-[#09090B] border-transparent'
                      : 'bg-[#18181B] text-[#E4E4E7] border-white/[0.08] hover:border-white/[0.18]',
                  )}
                >
                  🌐 All Markets (Excl. USDCAD)
                </button>
              </div>
              <div className="flex flex-wrap gap-2">
                {AUTO_TRADE_SYMBOL_OPTIONS.map((item) => {
                  const active = (autoTradeAllowedSymbols || []).includes(item.symbol)
                  return (
                    <button
                      key={item.symbol}
                      type="button"
                      onClick={() => toggleAutoTradeAllowedSymbol(item.symbol)}
                      className={cn(
                        'min-h-[38px] sm:min-h-0 px-3 py-1.5 rounded-xl text-[12px] font-mono transition-colors flex items-center gap-1.5 border',
                        active
                          ? 'bg-[#FAFAFA] text-[#09090B] border-transparent font-medium'
                          : 'bg-[#18181B] text-[#A1A1AA] border-white/[0.06] hover:text-[#FAFAFA]',
                      )}
                    >
                      <span>{item.symbol}</span>
                      <span className={cn('text-[10px]', active ? 'text-[#52525B]' : 'text-[#71717A]')}>
                        {item.tag}
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Auto-Trade Strategy Filter */}
            <div className="p-4 sm:p-5 sm:px-6 flex flex-col gap-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[14px] font-medium text-[#FAFAFA]">
                      Auto-Trade Strategy Filter
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-[#18181B] text-[11px] font-medium text-[#34D399]">
                      Active even in RAW Mode
                    </span>
                  </div>
                  <div className="text-[13px] text-[#71717A]">
                    Consistent drag strategies (Wick Rejection, Macro Vector, Aurum Sweep, Barrier Grid, London Apex) are paused by default — click any strategy to toggle ON/OFF.
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {AUTO_TRADE_STRATEGY_FILTER_OPTIONS.map((strat) => {
                  const enabled = !(autoTradeDisabledStrategies || []).includes(strat.id)
                  return (
                    <button
                      key={strat.id}
                      type="button"
                      onClick={() => toggleAutoTradeDisabledStrategy(strat.id)}
                      className={cn(
                        'min-h-[38px] sm:min-h-0 px-3 py-1.5 rounded-xl text-[12px] transition-colors flex items-center gap-1.5 border',
                        enabled
                          ? 'bg-[#FAFAFA] text-[#09090B] border-transparent font-medium'
                          : 'bg-[#18181B] text-[#71717A] border-white/[0.06] line-through hover:text-[#FAFAFA]',
                      )}
                    >
                      <span>{strat.label}</span>
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Reset Guardrails / $100 Live Safe Preset */}
            <div className="p-4 sm:p-5 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#141418]/40">
              <div className="space-y-0.5">
                <div className="text-[13px] font-medium text-[#FAFAFA]">
                  Quick Guardrail Presets
                </div>
                <div className="text-[12px] text-[#71717A]">
                  Apply calibrated standard defaults ($1k–$10k) or the $100 Live Safe Preset (FX-Only USDJPY/EURUSD/GBPUSD, $1.50 risk, max 4 pos).
                </div>
              </div>
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full sm:w-auto">
                <button
                  type="button"
                  onClick={() => {
                    applySmallAccountSafePreset()
                    showToast(
                      '$100 Live Safe Preset Applied',
                      'FX-Only (USDJPY, EURUSD, GBPUSD) · $1.50 risk · Max 4 pos · Gold/MNQ min-lot traps blocked.',
                      'success'
                    )
                  }}
                  className="px-3.5 py-2 rounded-xl bg-[#18181B] border border-white/[0.10] text-[12px] font-semibold text-[#34D399] hover:bg-white/[0.08] transition-colors"
                >
                  $100 Live Safe Preset
                </button>
                <button
                  type="button"
                  onClick={() => {
                    resetAutoTradeGuardrailsToDefault()
                    showToast(
                      'Guardrails Reset to Default',
                      'Noise-Filter + Account-Tier defaults restored: 50%/50% conf, 1.2R, 24/5 (no rollover), core symbols & drag strategies filtered.',
                      'success'
                    )
                  }}
                  className="px-3.5 py-2 rounded-xl bg-[#18181B] border border-white/[0.1] text-[12px] font-medium text-[#FAFAFA] hover:bg-[#27272A] transition-colors"
                >
                  Reset to Default
                </button>
              </div>
            </div>
            </div>
          </div>
        </section>

        {/* 3. Active Strategy Engines (Dedicated Engines Sub-Page) */}
        <section className={cn('space-y-3', activeSection !== 'engines' && 'hidden')}>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-[17px] sm:text-[18px] font-semibold tracking-[-0.02em] text-[#FAFAFA]">
                Active Strategy Engines
              </h2>
              <p className="text-[13px] text-[#71717A]">
                All 5 quantitative engines are unlocked for concurrent monitoring and execution.
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                setSelectedStrategies(ONBOARDING_STRATEGIES.map((s) => s.id as OnboardingStrategyId))
              }
              className="w-full sm:w-auto min-h-[44px] sm:min-h-0 px-3.5 py-2.5 sm:py-2 rounded-xl bg-[#18181B] border border-white/[0.07] hover:bg-[#222227] text-[13px] font-medium text-[#FAFAFA] text-center transition-colors"
            >
              Enable All 5 Engines
            </button>
          </div>

          <div className="rounded-2xl bg-[#111113] border border-white/[0.07] divide-y divide-white/[0.06]">
            {ONBOARDING_STRATEGIES.map((strategy) => {
              const isSelected = activeIds.includes(strategy.id)
              return (
                <div
                  key={strategy.id}
                  className="p-4 sm:p-5 sm:px-6 flex flex-row items-center justify-between gap-4"
                >
                  <div className="space-y-0.5 min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="text-[14px] font-medium text-[#FAFAFA] truncate">
                        {strategy.name}
                      </span>
                      {isSelected && <PiCheck className="h-4 w-4 text-[#34D399] shrink-0" />}
                    </div>
                    <p className="text-[12.5px] sm:text-[13px] text-[#71717A]">
                      Historical target{' '}
                      <span className="font-mono tabular-nums text-[#A1A1AA]">
                        {strategy.winRate}
                      </span>{' '}
                      win rate · ~
                      <span className="font-mono tabular-nums text-[#A1A1AA]">
                        {strategy.signalsPerDay}
                      </span>{' '}
                      setups/day
                    </p>
                  </div>

                  <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
                    <span
                      className={cn(
                        'hidden sm:inline text-[12px] font-medium',
                        isSelected ? 'text-[#34D399]' : 'text-[#71717A]',
                      )}
                    >
                      {isSelected ? 'Active' : 'Standby'}
                    </span>
                    <TogglePill
                      enabled={isSelected}
                      onToggle={() => toggleSelectedStrategy(strategy.id)}
                      label={`Toggle ${strategy.name}`}
                    />
                  </div>
                </div>
              )
            })}
          </div>
        </section>

        {/* 4. Alerts & Audio (Dedicated Alerts Sub-Page) */}
        <section className={cn('space-y-3', activeSection !== 'alerts' && 'hidden')}>
          <div>
            <h2 className="text-[17px] sm:text-[18px] font-semibold tracking-[-0.02em] text-[#FAFAFA]">
              Alerts &amp; Audio
            </h2>
            <p className="text-[13px] text-[#71717A]">
              Control in-terminal signal toasts, Web Audio chime synthesis, OS push alerts, and routing filters.
            </p>
          </div>

          <div className="rounded-2xl bg-[#111113] border border-white/[0.07] divide-y divide-white/[0.06]">
            {/* In-App Toasts */}
            <div className="p-4 sm:p-5 sm:px-6 flex flex-row items-center justify-between gap-4">
              <div className="space-y-0.5 min-w-0 flex-1">
                <div className="text-[14px] font-medium text-[#FAFAFA]">In-App Signal Toasts</div>
                <div className="text-[13px] text-[#71717A]">
                  Non-blocking setup cards inside the trading workspace.
                </div>
              </div>
              <TogglePill
                enabled={notifToastEnabled}
                onToggle={() => setNotifToastEnabled(!notifToastEnabled)}
                label="Toggle In-App Signal Toasts"
              />
            </div>

            {/* Audio Chime */}
            <div className="p-4 sm:p-5 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
              <div className="space-y-0.5">
                <div className="text-[14px] font-medium text-[#FAFAFA]">Audio Chime</div>
                <div className="text-[13px] text-[#71717A]">
                  Directional Web Audio tone when a live signal triggers.
                </div>
              </div>
              <div className="flex items-center justify-between sm:justify-end gap-3 w-full sm:w-auto">
                <button
                  type="button"
                  onClick={playTestChime}
                  className="min-h-[40px] sm:min-h-0 px-3.5 py-2 sm:px-3 sm:py-1.5 rounded-xl bg-[#18181B] hover:bg-[#222227] text-[12px] font-medium text-[#A1A1AA] hover:text-[#FAFAFA] inline-flex items-center gap-1.5 transition-colors"
                >
                  <PiSpeakerHigh className="h-3.5 w-3.5" />
                  <span>Test Chime</span>
                </button>
                <TogglePill
                  enabled={notifSoundEnabled}
                  onToggle={() => setNotifSoundEnabled(!notifSoundEnabled)}
                  label="Toggle Audio Chime"
                />
              </div>
            </div>

            {/* OS Push Notifications */}
            <div className="p-4 sm:p-5 sm:px-6 flex flex-row items-center justify-between gap-4">
              <div className="space-y-0.5 min-w-0 flex-1">
                <div className="text-[14px] font-medium text-[#FAFAFA]">OS Push Notifications</div>
                <div className="text-[13px] text-[#71717A]">
                  System notifications when TRAXO is backgrounded.
                  {pushPermission === 'denied' && (
                    <span className="block text-[#F87171] mt-0.5">
                      Browser notification permission is currently blocked.
                    </span>
                  )}
                </div>
              </div>
              <TogglePill
                enabled={notifPushEnabled && pushPermission === 'granted'}
                disabled={pushPermission === 'denied'}
                label="Toggle OS Push Notifications"
                onToggle={() => {
                  const next = !notifPushEnabled
                  setNotifPushEnabled(next)
                  if (next && pushPermission === 'default' && 'Notification' in window) {
                    void Notification.requestPermission().then((result) => {
                      setPushPermission(result)
                      if (result !== 'granted') setNotifPushEnabled(false)
                    })
                  }
                }}
              />
            </div>

            {/* Confidence Floor */}
            <div className="p-4 sm:p-5 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
              <div className="space-y-0.5">
                <div className="text-[14px] font-medium text-[#FAFAFA]">Alert Confidence Floor</div>
                <div className="text-[13px] text-[#71717A]">
                  Minimum conviction score required to fire alert notifications.
                </div>
              </div>
              <div className="flex items-center gap-3 w-full sm:w-64 min-h-[44px] sm:min-h-0">
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={1}
                  value={notifMinConfidencePct}
                  onChange={(e) => setNotifMinConfidencePct(Number(e.target.value))}
                  aria-label="Alert confidence floor"
                  className="flex-1 accent-[#FAFAFA] h-2 sm:h-1.5 bg-[#18181B] rounded-full appearance-none outline-none cursor-pointer"
                />
                <span className="w-12 text-right text-[13px] font-mono font-medium tabular-nums text-[#FAFAFA]">
                  {notifMinConfidencePct}%
                </span>
              </div>
            </div>

            {/* Timeframe Filters */}
            <div className="p-4 sm:p-5 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
              <div className="space-y-0.5">
                <div className="text-[14px] font-medium text-[#FAFAFA]">Timeframe Filters</div>
                <div className="text-[13px] text-[#71717A]">
                  Leave unselected to receive alerts on all chart timeframes.
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setNotifTimeframeFilters([])}
                  className={cn(
                    'min-h-[38px] sm:min-h-0 px-3 py-1.5 rounded-xl text-[12px] font-medium transition-colors',
                    notifTimeframeFilters.length === 0
                      ? 'bg-[#FAFAFA] text-[#09090B]'
                      : 'bg-[#18181B] text-[#A1A1AA] hover:text-[#FAFAFA]',
                  )}
                >
                  All
                </button>
                {NOTIF_TIMEFRAMES.map((tf) => {
                  const active = notifTimeframeFilters.includes(tf)
                  return (
                    <button
                      key={tf}
                      type="button"
                      onClick={() => toggleNotifTimeframeFilter(tf)}
                      className={cn(
                        'min-h-[38px] sm:min-h-0 px-3 py-1.5 rounded-xl text-[12px] font-medium transition-colors',
                        active
                          ? 'bg-[#FAFAFA] text-[#09090B]'
                          : 'bg-[#18181B] text-[#A1A1AA] hover:text-[#FAFAFA]',
                      )}
                    >
                      {tf}
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Strategy Filters */}
            <div className="p-4 sm:p-5 sm:px-6 flex flex-col sm:flex-row sm:items-start justify-between gap-3 sm:gap-4">
              <div className="space-y-0.5">
                <div className="text-[14px] font-medium text-[#FAFAFA]">Strategy Filters</div>
                <div className="text-[13px] text-[#71717A]">
                  Filter incoming alerts to specific strategy engines.
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 sm:max-w-md sm:justify-end">
                <button
                  type="button"
                  onClick={() => setNotifStrategyFilters([])}
                  className={cn(
                    'min-h-[38px] sm:min-h-0 px-3 py-1.5 rounded-xl text-[12px] font-medium transition-colors',
                    notifStrategyFilters.length === 0
                      ? 'bg-[#FAFAFA] text-[#09090B]'
                      : 'bg-[#18181B] text-[#A1A1AA] hover:text-[#FAFAFA]',
                  )}
                >
                  All Engines
                </button>
                {ONBOARDING_STRATEGIES.map((st) => {
                  const active = notifStrategyFilters.includes(st.id)
                  return (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => toggleNotifStrategyFilter(st.id)}
                      className={cn(
                        'min-h-[38px] sm:min-h-0 px-3 py-1.5 rounded-xl text-[12px] font-medium transition-colors',
                        active
                          ? 'bg-[#FAFAFA] text-[#09090B]'
                          : 'bg-[#18181B] text-[#A1A1AA] hover:text-[#FAFAFA]',
                      )}
                    >
                      {st.name}
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Instrument Filters */}
            <div className="p-4 sm:p-5 sm:px-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="text-[14px] font-medium text-[#FAFAFA]">Instrument Filters</div>
                  <div className="text-[13px] text-[#71717A]">
                    Select specific pairs to monitor or keep all markets active.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setNotifSymbolFilters([])}
                  className={cn(
                    'w-full sm:w-auto min-h-[40px] sm:min-h-0 px-3 py-2 sm:py-1.5 rounded-xl text-[12px] font-medium transition-colors',
                    notifSymbolFilters.length === 0
                      ? 'bg-[#FAFAFA] text-[#09090B]'
                      : 'bg-[#18181B] text-[#A1A1AA] hover:text-[#FAFAFA]',
                  )}
                >
                  All Markets
                </button>
              </div>

              <div className="space-y-3">
                {NOTIF_SYMBOL_GROUPS.map((group) => (
                  <div key={group.label} className="space-y-1.5">
                    <span className="text-[12px] font-medium text-[#71717A] block">
                      {group.label}
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {group.symbols.map((symbol) => {
                        const active = notifSymbolFilters.includes(symbol)
                        return (
                          <button
                            key={symbol}
                            type="button"
                            onClick={() => toggleNotifSymbolFilter(symbol)}
                            className={cn(
                              'min-h-[36px] sm:min-h-0 px-2.5 py-1.5 sm:py-1 rounded-lg text-[12px] font-medium transition-colors',
                              active
                                ? 'bg-[#FAFAFA] text-[#09090B]'
                                : 'bg-[#18181B] text-[#A1A1AA] hover:text-[#FAFAFA]',
                            )}
                          >
                            {symbol}
                          </button>
                        )
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  )
}
