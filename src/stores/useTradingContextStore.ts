import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { apiFetch, postJournalEntry, postTradingContext, updateJournalEntry } from '@/lib/api'

export type ChartSymbol =
  | 'EURUSD'
  | 'GBPUSD'
  | 'USDJPY'
  | 'XAUUSD'
  | 'MNQ'
  | 'AUDUSD'
  | 'USDCAD'
  | 'USDCHF'
  | 'NZDUSD'
  | 'EURJPY'
  | 'GBPJPY'
  | 'EURGBP'

export const VALID_CHART_SYMBOLS: readonly ChartSymbol[] = [
  'EURUSD',
  'GBPUSD',
  'USDJPY',
  'XAUUSD',
  'MNQ',
  'AUDUSD',
  'USDCAD',
  'USDCHF',
  'NZDUSD',
  'EURJPY',
  'GBPJPY',
  'EURGBP',
]

export function isValidChartSymbol(value: unknown): value is ChartSymbol {
  return typeof value === 'string' && (VALID_CHART_SYMBOLS as readonly string[]).includes(value)
}

export type AutoTradeSessionFilter =
  | 'no_rollover'
  | 'all'
  | 'london_ny_clean'
  | 'london_ny'
  | 'ny_only'
  | 'london_only'

export type AccountTierMode = 'auto' | 'micro' | 'standard' | 'prop_funded' | 'cent'

export function resolveClientAccountTier(mode: AccountTierMode, balance: number): {
  tier: Exclude<AccountTierMode, 'auto'>
  label: string
  maxPositions: number
  maxDailyLossPct: number
  minLotRiskCapPct: number
} {
  const effective: Exclude<AccountTierMode, 'auto'> =
    mode !== 'auto'
      ? mode
      : balance < 1000
        ? 'micro'
        : balance < 5000
          ? 'standard'
          : 'prop_funded'

  switch (effective) {
    case 'micro':
      return {
        tier: 'micro',
        label: 'Micro (< $1k)',
        maxPositions: 4,
        maxDailyLossPct: 10,
        minLotRiskCapPct: 5,
      }
    case 'cent':
      return {
        tier: 'cent',
        label: 'Exness Cent',
        maxPositions: 10,
        maxDailyLossPct: 8,
        minLotRiskCapPct: 4,
      }
    case 'standard':
      return {
        tier: 'standard',
        label: 'Standard ($1k–$5k)',
        maxPositions: 10,
        maxDailyLossPct: 8,
        minLotRiskCapPct: 4,
      }
    case 'prop_funded':
    default:
      return {
        tier: 'prop_funded',
        label: 'Prop / Funded ($5k+)',
        maxPositions: 25,
        maxDailyLossPct: 4.5,
        minLotRiskCapPct: 3,
      }
  }
}

export const DEFAULT_AUTO_TRADE_SYMBOLS: readonly string[] = ['USDJPY', 'XAUUSD', 'GBPUSD', 'EURUSD']
export const DEFAULT_AUTO_TRADE_DISABLED_STRATEGIES: readonly string[] = [
  'wick_rejection',
  'traxo_macro_vector',
  'traxo_aurum_sweep',
  'traxo_barrier_grid',
  'traxo_london_apex',
]
export const DEFAULT_AUTO_TRADE_MID_TF_MIN_CONFIDENCE = 50

const VALID_ALLOWED_CATEGORIES = ['forex', 'metals', 'indices'] as const

function sanitizeAllowedCategories(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [...VALID_ALLOWED_CATEGORIES]
  const normalized = raw
    .map((item) => (item === 'stocks' ? 'indices' : String(item || '').trim().toLowerCase()))
    .filter((item) => (VALID_ALLOWED_CATEGORIES as readonly string[]).includes(item))
  const unique = Array.from(new Set(normalized))
  return unique.length > 0 ? unique : [...VALID_ALLOWED_CATEGORIES]
}

export type ChartTimeframe = '1m' | '5m' | '15m' | '1H' | '4H' | '1D'

export type JournalOutcome = 'pending' | 'skipped' | 'win' | 'loss' | 'breakeven'
export type JournalRisk = 'Low' | 'Medium' | 'High'

export interface JournalEntry {
  id: string
  suggestionKey: string
  symbol: string
  timeframe: string
  strategy: string
  action: 'BUY' | 'SELL'
  entry: number
  sl: number
  tp: number
  confidence: number
  risk: JournalRisk
  suggestedPosition: number
  riskAmount: number
  taken: boolean
  outcome: JournalOutcome
  createdAt: number
  notes?: string
  attachmentUrl?: string // local object URL only for now
  pnlUsd?: number
  pnlR?: number
  exitPrice?: number | null
  tp2?: number | null
  tradeId?: string
  signalId?: string | null
  mode?: 'paper' | 'ctrader' | 'bridge' | 'metaapi' | 'manual' | 'signal'
  status?: string
  /** True once the user has moved SL to entry (break-even management). */
  breakEvenTriggered?: boolean
  /**
   * Current stop-loss price after any manual adjustments (e.g. break-even).
   * Falls back to the original `sl` field when undefined.
   */
  currentSl?: number
}

export interface TradingContextState {
  ownerUid: string | null
  accountBalance: number
  riskPerTradePct: number
  maxDailyLossPct: number
  chartSymbol: ChartSymbol
  chartTimeframe: ChartTimeframe
  journal: JournalEntry[]

  riskMode: 'fixedAmount' | 'percentage'
  fixedRiskAmount: number
  autoSyncBrokerBalance: boolean

  bindOwnerUid: (uid: string | null) => void
  setAccountBalance: (value: number) => void
  setRiskPerTradePct: (value: number) => void
  setFixedRiskAmount: (value: number) => void
  setRiskMode: (mode: 'fixedAmount' | 'percentage') => void
  setAutoSyncBrokerBalance: (value: boolean) => void
  setMaxDailyLossPct: (value: number) => void
  setChartSymbol: (value: ChartSymbol) => void
  setChartTimeframe: (value: ChartTimeframe) => void
  logSuggestionDecision: (entry: Omit<JournalEntry, 'id' | 'createdAt'>) => void
  setJournalOutcome: (suggestionKey: string, outcome: JournalOutcome) => void
  addJournalEntry: (entry: Omit<JournalEntry, 'id' | 'createdAt'> & { createdAt?: number }) => void
  editJournalEntry: (id: string, updates: Partial<JournalEntry>) => void
  deleteJournalEntry: (id: string) => void
  /** Move SL to entry for a pending trade (break-even management). */
  triggerBreakEven: (id: string) => void

  // --- Auto-Trade Guardrails & Execution Rules ---
  autoTradeGuardrailsEnabled: boolean
  autoTradeAccountTier: AccountTierMode
  autoTradeMinConfidence: number
  autoTradeMidTfMinConfidence: number
  autoTradeMaxPositions: number
  autoTradeMinRR: number
  autoTradeSessionFilter: AutoTradeSessionFilter
  autoTradeAllowedCategories: string[]
  autoTradeAllowedSymbols: string[]
  autoTradeDisabledStrategies: string[]
  autoTradeCooldownOnLoss: boolean
  autoTradeCorrelationShield: boolean
  autoTradeNewsFilter: boolean
  autoTradeSpreadCapPips: number
  setAutoTradeGuardrailsEnabled: (v: boolean) => void
  setAutoTradeAccountTier: (v: AccountTierMode) => void
  setAutoTradeMinConfidence: (v: number) => void
  setAutoTradeMidTfMinConfidence: (v: number) => void
  setAutoTradeMaxPositions: (v: number) => void
  setAutoTradeMinRR: (v: number) => void
  setAutoTradeSessionFilter: (v: AutoTradeSessionFilter) => void
  setAutoTradeAllowedCategories: (cats: string[]) => void
  toggleAutoTradeAllowedCategory: (cat: string) => void
  setAutoTradeAllowedSymbols: (symbols: string[]) => void
  toggleAutoTradeAllowedSymbol: (symbol: string) => void
  setAutoTradeDisabledStrategies: (strategyIds: string[]) => void
  toggleAutoTradeDisabledStrategy: (strategyId: string) => void
  resetAutoTradeGuardrailsToDefault: () => void
  applySmallAccountSafePreset: () => void
  setAutoTradeCooldownOnLoss: (v: boolean) => void
  setAutoTradeCorrelationShield: (v: boolean) => void
  setAutoTradeNewsFilter: (v: boolean) => void
  setAutoTradeSpreadCapPips: (v: number) => void

  // --- Notification preferences ---
  notifToastEnabled: boolean
  notifSoundEnabled: boolean
  notifPushEnabled: boolean
  notifMinConfidencePct: number
  notifSymbolFilters: ChartSymbol[]
  notifTimeframeFilters: ChartTimeframe[]
  notifStrategyFilters: string[]
  setNotifToastEnabled: (v: boolean) => void
  setNotifSoundEnabled: (v: boolean) => void
  setNotifPushEnabled: (v: boolean) => void
  setNotifMinConfidencePct: (v: number) => void
  setNotifSymbolFilters: (symbols: ChartSymbol[]) => void
  toggleNotifSymbolFilter: (symbol: ChartSymbol) => void
  setNotifTimeframeFilters: (timeframes: ChartTimeframe[]) => void
  toggleNotifTimeframeFilter: (timeframe: ChartTimeframe) => void
  setNotifStrategyFilters: (strategyIds: string[]) => void
  toggleNotifStrategyFilter: (strategyId: string) => void
}

export const useTradingContextStore = create<TradingContextState>()(persist((set) => ({
    addJournalEntry: (entry) =>
      set((state) => {
        const newEntry: JournalEntry = {
          ...entry,
          id: `jrnl-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          createdAt: entry.createdAt ?? Date.now(),
        }
        return { journal: [newEntry, ...state.journal].slice(0, 300) }
      }),

    editJournalEntry: (id, updates) =>
      set((state) => {
        const idx = state.journal.findIndex((j) => j.id === id)
        if (idx < 0) return state
        const updated = [...state.journal]
        updated[idx] = { ...updated[idx], ...updates }
        return { journal: updated }
      }),

    deleteJournalEntry: (id) =>
      set((state) => ({
        journal: state.journal.filter((j) => j.id !== id),
      })),

    triggerBreakEven: (id) =>
      set((state) => {
        const idx = state.journal.findIndex((j) => j.id === id)
        if (idx < 0) return state
        const entry = state.journal[idx]
        if (entry.outcome !== 'pending' || entry.breakEvenTriggered) return state
        const updated = [...state.journal]
        updated[idx] = { ...entry, breakEvenTriggered: true, currentSl: entry.entry }
        return { journal: updated }
      }),
  ownerUid: null,
  bindOwnerUid: (uid) =>
    set((state) => {
      if (uid === state.ownerUid) return state
      return {
        ownerUid: uid,
        accountBalance: 10000,
        journal: [],
        fixedRiskAmount: 50,
        riskPerTradePct: 0.5,
        riskMode: 'fixedAmount',
        autoTradeGuardrailsEnabled: true,
      }
    }),
  accountBalance: 10000,
  riskMode: 'fixedAmount',
  fixedRiskAmount: 50,
  autoSyncBrokerBalance: true,
  riskPerTradePct: 0.5,
  maxDailyLossPct: 4.5,
  chartSymbol: 'EURUSD',
  chartTimeframe: '4H',
  journal: [],

  // --- Auto-Trade Defaults & Guardrails (Noise-Filter + Account-Tier-Aware) ---
  autoTradeGuardrailsEnabled: true,
  autoTradeAccountTier: 'auto',
  autoTradeMinConfidence: 50,
  autoTradeMidTfMinConfidence: DEFAULT_AUTO_TRADE_MID_TF_MIN_CONFIDENCE,
  autoTradeMaxPositions: 25,
  autoTradeMinRR: 1.2,
  autoTradeSessionFilter: 'no_rollover',
  autoTradeAllowedCategories: ['forex', 'metals', 'indices'],
  autoTradeAllowedSymbols: [...DEFAULT_AUTO_TRADE_SYMBOLS],
  autoTradeDisabledStrategies: [...DEFAULT_AUTO_TRADE_DISABLED_STRATEGIES],
  autoTradeCooldownOnLoss: false,

  setAutoTradeGuardrailsEnabled: (v) => {
    const enabled = Boolean(v)
    postTradingContext({ autoTradeGuardrailsEnabled: enabled }).catch(() => {})
    set({ autoTradeGuardrailsEnabled: enabled })
  },
  setAutoTradeAccountTier: (v) =>
    set((state) => {
      const profile = resolveClientAccountTier(v, state.accountBalance)
      const patch = {
        autoTradeAccountTier: v,
        autoTradeMaxPositions: profile.maxPositions,
        maxDailyLossPct: profile.maxDailyLossPct,
      }
      postTradingContext(patch).catch(() => {})
      return patch
    }),
  setAutoTradeMinConfidence: (v) => {
    const val = Math.max(50, Math.min(95, Number(v) || 60))
    postTradingContext({ autoTradeMinConfidence: val }).catch(() => {})
    set({ autoTradeMinConfidence: val })
  },
  setAutoTradeMidTfMinConfidence: (v) => {
    const val = Math.max(50, Math.min(95, Number(v) || DEFAULT_AUTO_TRADE_MID_TF_MIN_CONFIDENCE))
    postTradingContext({ autoTradeMidTfMinConfidence: val }).catch(() => {})
    set({ autoTradeMidTfMinConfidence: val })
  },
  setAutoTradeMaxPositions: (v) => {
    const val = Math.max(1, Math.min(500, Number(v) || 1))
    postTradingContext({ autoTradeMaxPositions: val }).catch(() => {})
    set({ autoTradeMaxPositions: val })
  },
  setAutoTradeMinRR: (v) => {
    const val = Math.max(1.0, Math.min(4.0, Number(v) || 1.8))
    postTradingContext({ autoTradeMinRR: val }).catch(() => {})
    set({ autoTradeMinRR: val })
  },
  setAutoTradeSessionFilter: (v) => {
    postTradingContext({ autoTradeSessionFilter: v }).catch(() => {})
    set({ autoTradeSessionFilter: v })
  },
  setAutoTradeAllowedCategories: (cats) => {
    postTradingContext({ autoTradeAllowedCategories: cats }).catch(() => {})
    set({ autoTradeAllowedCategories: cats })
  },
  toggleAutoTradeAllowedCategory: (cat) =>
    set((state) => {
      const next = state.autoTradeAllowedCategories.includes(cat)
        ? state.autoTradeAllowedCategories.filter((c) => c !== cat)
        : [...state.autoTradeAllowedCategories, cat]
      postTradingContext({ autoTradeAllowedCategories: next }).catch(() => {})
      return { autoTradeAllowedCategories: next }
    }),
  setAutoTradeAllowedSymbols: (symbols) => {
    const next = Array.from(new Set(symbols.map((s) => s.trim().toUpperCase()).filter(Boolean)))
    postTradingContext({ autoTradeAllowedSymbols: next }).catch(() => {})
    set({ autoTradeAllowedSymbols: next })
  },
  toggleAutoTradeAllowedSymbol: (symbol) =>
    set((state) => {
      const upper = symbol.trim().toUpperCase()
      const current = Array.isArray(state.autoTradeAllowedSymbols)
        ? state.autoTradeAllowedSymbols
        : [...DEFAULT_AUTO_TRADE_SYMBOLS]
      const next = current.includes(upper)
        ? current.filter((s) => s !== upper)
        : [...current, upper]
      postTradingContext({ autoTradeAllowedSymbols: next }).catch(() => {})
      return { autoTradeAllowedSymbols: next }
    }),
  setAutoTradeDisabledStrategies: (strategyIds) => {
    const next = Array.from(
      new Set(strategyIds.map((s) => s.trim().toLowerCase().replace(/[\s-]+/g, '_')).filter(Boolean))
    )
    postTradingContext({ autoTradeDisabledStrategies: next }).catch(() => {})
    set({ autoTradeDisabledStrategies: next })
  },
  toggleAutoTradeDisabledStrategy: (strategyId) =>
    set((state) => {
      const norm = strategyId.trim().toLowerCase().replace(/[\s-]+/g, '_')
      const current = Array.isArray(state.autoTradeDisabledStrategies)
        ? state.autoTradeDisabledStrategies
        : [...DEFAULT_AUTO_TRADE_DISABLED_STRATEGIES]
      const next = current.includes(norm)
        ? current.filter((s) => s !== norm)
        : [...current, norm]
      postTradingContext({ autoTradeDisabledStrategies: next }).catch(() => {})
      return { autoTradeDisabledStrategies: next }
    }),
  resetAutoTradeGuardrailsToDefault: () =>
    set((state) => {
      const profile = resolveClientAccountTier('auto', state.accountBalance)
      const defaults = {
        autoTradeGuardrailsEnabled: true,
        autoTradeAccountTier: 'auto' as AccountTierMode,
        autoTradeMinConfidence: 50,
        autoTradeMidTfMinConfidence: DEFAULT_AUTO_TRADE_MID_TF_MIN_CONFIDENCE,
        autoTradeMaxPositions: profile.maxPositions,
        maxDailyLossPct: profile.maxDailyLossPct,
        autoTradeMinRR: 1.2,
        autoTradeSessionFilter: 'no_rollover' as AutoTradeSessionFilter,
        autoTradeAllowedCategories: ['forex', 'metals', 'indices'],
        autoTradeAllowedSymbols: [...DEFAULT_AUTO_TRADE_SYMBOLS],
        autoTradeDisabledStrategies: [...DEFAULT_AUTO_TRADE_DISABLED_STRATEGIES],
        autoTradeCooldownOnLoss: false,
        autoTradeCorrelationShield: false,
        autoTradeNewsFilter: true,
        autoTradeSpreadCapPips: 3.5,
      }
      postTradingContext(defaults).catch(() => {})
      return defaults
    }),
  applySmallAccountSafePreset: () => {
    const preset = {
      riskMode: 'fixedAmount' as const,
      fixedRiskAmount: 1.5,
      autoTradeGuardrailsEnabled: true,
      autoTradeAccountTier: 'micro' as AccountTierMode,
      autoTradeMinConfidence: 50,
      autoTradeMidTfMinConfidence: 50,
      autoTradeMaxPositions: 4,
      maxDailyLossPct: 10,
      autoTradeMinRR: 1.2,
      autoTradeSessionFilter: 'no_rollover' as AutoTradeSessionFilter,
      autoTradeAllowedCategories: ['forex'],
      autoTradeAllowedSymbols: ['USDJPY', 'EURUSD', 'GBPUSD'],
      autoTradeDisabledStrategies: [...DEFAULT_AUTO_TRADE_DISABLED_STRATEGIES],
      autoTradeCooldownOnLoss: false,
      autoTradeCorrelationShield: false,
      autoTradeNewsFilter: true,
      autoTradeSpreadCapPips: 3.5,
    }
    postTradingContext(preset).catch(() => {})
    set(preset)
  },
  autoTradeCorrelationShield: false,
  autoTradeNewsFilter: true,
  autoTradeSpreadCapPips: 3.5,

  setAutoTradeCorrelationShield: (v) => {
    postTradingContext({ autoTradeCorrelationShield: v }).catch(() => {})
    set({ autoTradeCorrelationShield: v })
  },
  setAutoTradeNewsFilter: (v) => {
    postTradingContext({ autoTradeNewsFilter: v }).catch(() => {})
    set({ autoTradeNewsFilter: v })
  },
  setAutoTradeSpreadCapPips: (v) => {
    const val = Math.max(0.5, Math.min(15.0, Number(v) || 3.5))
    postTradingContext({ autoTradeSpreadCapPips: val }).catch(() => {})
    set({ autoTradeSpreadCapPips: val })
  },
  setAutoTradeCooldownOnLoss: (v) => {
    postTradingContext({ autoTradeCooldownOnLoss: v }).catch(() => {})
    set({ autoTradeCooldownOnLoss: v })
  },

  notifToastEnabled: true,
  notifSoundEnabled: true,
  notifPushEnabled: false,
  notifMinConfidencePct: 0,
  notifSymbolFilters: [],
  notifTimeframeFilters: [],
  notifStrategyFilters: [],
  setNotifToastEnabled: (v) => set({ notifToastEnabled: v }),
  setNotifSoundEnabled: (v) => set({ notifSoundEnabled: v }),
  setNotifPushEnabled: (v) => set({ notifPushEnabled: v }),
  setNotifMinConfidencePct: (v) => set({ notifMinConfidencePct: Math.max(0, Math.min(100, Number(v) || 0)) }),
  setNotifSymbolFilters: (symbols) => set({ notifSymbolFilters: symbols }),
  toggleNotifSymbolFilter: (symbol) =>
    set((state) => ({
      notifSymbolFilters: state.notifSymbolFilters.includes(symbol)
        ? state.notifSymbolFilters.filter((item) => item !== symbol)
        : [...state.notifSymbolFilters, symbol],
    })),
  setNotifTimeframeFilters: (timeframes) => set({ notifTimeframeFilters: timeframes }),
  toggleNotifTimeframeFilter: (timeframe) =>
    set((state) => ({
      notifTimeframeFilters: state.notifTimeframeFilters.includes(timeframe)
        ? state.notifTimeframeFilters.filter((item) => item !== timeframe)
        : [...state.notifTimeframeFilters, timeframe],
    })),
  setNotifStrategyFilters: (strategyIds) => set({ notifStrategyFilters: strategyIds }),
  toggleNotifStrategyFilter: (strategyId) =>
    set((state) => ({
      notifStrategyFilters: state.notifStrategyFilters.includes(strategyId)
        ? state.notifStrategyFilters.filter((item) => item !== strategyId)
        : [...state.notifStrategyFilters, strategyId],
    })),

  setAccountBalance: (value) => {
    const nextVal = Math.max(0, Number(value) || 0)
    postTradingContext({ accountBalance: nextVal }).catch(() => {})
    set({ accountBalance: nextVal })
  },
  setRiskPerTradePct: (value) => {
    const nextVal = Math.max(0.1, Math.min(10, Number(value) || 1))
    postTradingContext({ riskPerTradePct: nextVal }).catch(() => {})
    set({ riskPerTradePct: nextVal })
  },
  setFixedRiskAmount: (value) => {
    const num = Number(value)
    const nextVal = isNaN(num) ? 0 : Math.max(0, num)
    postTradingContext({ fixedRiskAmount: nextVal }).catch(() => {})
    set({ fixedRiskAmount: nextVal })
  },
  setRiskMode: (mode) => {
    postTradingContext({ riskMode: mode }).catch(() => {})
    set({ riskMode: mode })
  },
  setAutoSyncBrokerBalance: (value) => {
    postTradingContext({ autoSyncBrokerBalance: value }).catch(() => {})
    set({ autoSyncBrokerBalance: value })
  },
  setMaxDailyLossPct: (value) => {
    const nextVal = Math.max(0.5, Math.min(20, Number(value) || 2))
    postTradingContext({ maxDailyLossPct: nextVal }).catch(() => {})
    set({ maxDailyLossPct: nextVal })
  },
  setChartSymbol: (value) => set({ chartSymbol: isValidChartSymbol(value) ? value : 'EURUSD' }),
  setChartTimeframe: (value) => set({ chartTimeframe: value }),

  logSuggestionDecision: (entry) =>
    set((state) => {
      const existingIdx = state.journal.findIndex((j) => j.suggestionKey === entry.suggestionKey)
      const previous = existingIdx >= 0 ? state.journal[existingIdx] : null
      let nextBalance = state.accountBalance

      // Reserve capital only when not auto-syncing with the broker balance.
      if (!state.autoSyncBrokerBalance) {
        if (!previous && entry.taken) {
          nextBalance = Math.max(0, nextBalance - entry.suggestedPosition)
        }

        if (previous && previous.taken !== entry.taken) {
          // Revert reservation if user switches from taken -> not taken before outcome resolution.
          if (previous.taken && !entry.taken && previous.outcome === 'pending') {
            nextBalance = nextBalance + previous.suggestedPosition
          }
          // Reserve capital if user switches from not taken -> taken.
          if (!previous.taken && entry.taken) {
            nextBalance = Math.max(0, nextBalance - entry.suggestedPosition)
          }
        }
      }

      const next: JournalEntry = {
        ...entry,
        id: existingIdx >= 0 ? state.journal[existingIdx].id : `jrnl-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        createdAt: existingIdx >= 0 ? state.journal[existingIdx].createdAt : Date.now(),
      }

      // Sync to backend asynchronously
      postJournalEntry(next).catch(() => {})
      if (!state.autoSyncBrokerBalance) {
        postTradingContext({ accountBalance: nextBalance }).catch(() => {})
      }

      if (existingIdx >= 0) {
        const updated = [...state.journal]
        updated[existingIdx] = next
        return { journal: updated, accountBalance: nextBalance }
      }

      return { journal: [next, ...state.journal].slice(0, 300), accountBalance: nextBalance }
    }),

  setJournalOutcome: (suggestionKey, outcome) =>
    set((state) => {
      const idx = state.journal.findIndex((j) => j.suggestionKey === suggestionKey)
      if (idx < 0) return state

      const target = state.journal[idx]
      const updatedJournal = [...state.journal]

      // Only settle cashflow once when moving from pending to final outcome, and only when not auto-syncing broker balance.
      let nextBalance = state.accountBalance
      const settling = target.outcome === 'pending' && (outcome === 'win' || outcome === 'loss' || outcome === 'breakeven')

      if (!state.autoSyncBrokerBalance && target.taken && settling) {
        const riskDist = Math.abs(target.entry - target.sl)
        const rewardDist = Math.abs(target.tp - target.entry)
        const rr = riskDist > 0 ? rewardDist / riskDist : 0

        if (outcome === 'win') {
          const profit = target.riskAmount * rr
          nextBalance = nextBalance + target.suggestedPosition + profit
        } else if (outcome === 'loss') {
          const capitalReturned = Math.max(0, target.suggestedPosition - target.riskAmount)
          nextBalance = nextBalance + capitalReturned
        } else if (outcome === 'breakeven') {
          nextBalance = nextBalance + target.suggestedPosition
        }
      }

      updatedJournal[idx] = {
        ...target,
        outcome,
      }

      // Sync outcome & updated balance to backend asynchronously
      updateJournalEntry(target.id, { outcome }).catch(() => {})
      if (!state.autoSyncBrokerBalance) {
        postTradingContext({ accountBalance: nextBalance }).catch(() => {})
      }

      if (outcome === 'loss') {
        apiFetch('/api/strategy-optimization/analyze-loss', {
          method: 'POST',
          body: JSON.stringify(target),
        }).catch(() => {})
      }

      return {
        journal: updatedJournal,
        accountBalance: nextBalance,
      }
    }),
}), {
  name: 'traxo-trading-context',
  version: 4,
  migrate: (persistedState, version) => {
    const state = (persistedState ?? {}) as Partial<TradingContextState>
    const nextChartSymbol: ChartSymbol = isValidChartSymbol(state.chartSymbol) ? state.chartSymbol : 'EURUSD'
    const nextNotifSymbols: ChartSymbol[] = Array.isArray(state.notifSymbolFilters)
      ? state.notifSymbolFilters.filter((sym): sym is ChartSymbol => isValidChartSymbol(sym))
      : []

    if (version < 4) {
      return {
        ...state,
        ownerUid: null,
        journal: [],
        accountBalance: 10000,
        fixedRiskAmount: 50,
        riskPerTradePct: 0.5,
        riskMode: 'fixedAmount',
        chartSymbol: nextChartSymbol,
        notifSymbolFilters: nextNotifSymbols,
        autoTradeAllowedCategories: sanitizeAllowedCategories(state.autoTradeAllowedCategories),
      } as TradingContextState
    }

    return {
      ...state,
      ownerUid: typeof state.ownerUid === 'string' ? state.ownerUid : null,
      chartSymbol: nextChartSymbol,
      notifSymbolFilters: nextNotifSymbols,
      autoTradeAllowedCategories: sanitizeAllowedCategories(state.autoTradeAllowedCategories),
    } as TradingContextState
  },
  partialize: (state) => ({
    ownerUid: state.ownerUid,
    accountBalance: state.accountBalance,
    riskPerTradePct: state.riskPerTradePct,
    riskMode: state.riskMode,
    fixedRiskAmount: state.fixedRiskAmount,
    autoSyncBrokerBalance: state.autoSyncBrokerBalance,
    maxDailyLossPct: state.maxDailyLossPct,
    autoTradeGuardrailsEnabled: state.autoTradeGuardrailsEnabled,
    autoTradeAccountTier: state.autoTradeAccountTier,
    autoTradeMinConfidence: state.autoTradeMinConfidence,
    autoTradeMidTfMinConfidence: state.autoTradeMidTfMinConfidence,
    autoTradeMaxPositions: state.autoTradeMaxPositions,
    autoTradeMinRR: state.autoTradeMinRR,
    autoTradeSessionFilter: state.autoTradeSessionFilter,
    autoTradeAllowedCategories: state.autoTradeAllowedCategories,
    autoTradeAllowedSymbols: state.autoTradeAllowedSymbols,
    autoTradeDisabledStrategies: state.autoTradeDisabledStrategies,
    autoTradeCooldownOnLoss: state.autoTradeCooldownOnLoss,
    autoTradeCorrelationShield: state.autoTradeCorrelationShield,
    autoTradeNewsFilter: state.autoTradeNewsFilter,
    autoTradeSpreadCapPips: state.autoTradeSpreadCapPips,
    chartSymbol: state.chartSymbol,
    chartTimeframe: state.chartTimeframe,
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    journal: state.journal.map(({ attachmentUrl: _url, ...j }) => j),
    notifToastEnabled: state.notifToastEnabled,
    notifSoundEnabled: state.notifSoundEnabled,
    notifPushEnabled: state.notifPushEnabled,
    notifMinConfidencePct: state.notifMinConfidencePct,
    notifSymbolFilters: state.notifSymbolFilters,
    notifTimeframeFilters: state.notifTimeframeFilters,
    notifStrategyFilters: state.notifStrategyFilters,
  }),
}))
