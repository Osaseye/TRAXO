import { useMemo } from 'react'
import { Link, useParams } from 'react-router'
import { PiArrowLeft } from 'react-icons/pi'
import {
  TRAXO_STRATEGIES,
  TRAXO_STRATEGY_MAP,
  normalizeTraxoStrategyId,
  type TraxoCatalogStrategyId,
} from '@/lib/traxoStrategies'
import { useOnboardingStore } from '@/stores/useOnboardingStore'
import { useTradingContextStore } from '@/stores/useTradingContextStore'

const LEGACY_NAMES: Record<string, string> = {
  'wick-rejection': 'Wick Rejection',
  'supply-demand': 'Supply & Demand',
  'trend-following': 'Trend Following',
  breakout: 'Breakout',
  'order-block': 'Order Block',
}

export default function StrategyDetail() {
  const { id } = useParams<{ id: string }>()
  const { selectedStrategyIds, toggleSelectedStrategy } = useOnboardingStore()
  const journal = useTradingContextStore((s) => s.journal)

  const resolvedStrategy = useMemo(() => {
    const raw = String(id || '').trim()
    const normalized = normalizeTraxoStrategyId(raw)
    if (normalized && TRAXO_STRATEGY_MAP[normalized]) {
      return {
        id: normalized as TraxoCatalogStrategyId,
        name: TRAXO_STRATEGY_MAP[normalized].name,
      }
    }
    const found = TRAXO_STRATEGIES.find(
      (s) => s.id === raw || s.snakeId === raw
    )
    if (found) {
      return { id: found.id, name: found.name }
    }
    if (LEGACY_NAMES[raw]) {
      return { id: raw as any, name: LEGACY_NAMES[raw] }
    }
    return null
  }, [id])

  const accountHistory = useMemo(() => {
    if (!resolvedStrategy) return []
    const targetNorm = normalizeTraxoStrategyId(resolvedStrategy.id)
    const targetLower = resolvedStrategy.name.toLowerCase()
    return journal
      .filter((entry) => {
        const entryNorm = normalizeTraxoStrategyId(entry.strategy)
        if (targetNorm && entryNorm === targetNorm) return true
        return String(entry.strategy || '').toLowerCase() === targetLower
      })
      .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
  }, [journal, resolvedStrategy])

  if (!resolvedStrategy) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-10 space-y-4">
        <Link
          to="/strategies"
          className="inline-flex items-center gap-2 text-xs font-medium text-[#A1A1AA] hover:text-white transition-colors"
        >
          <PiArrowLeft className="w-4 h-4" />
          Back to Strategies
        </Link>
        <div className="text-lg font-medium text-[#E4E4E7]">Strategy not found.</div>
      </div>
    )
  }

  const isActive = selectedStrategyIds.includes(resolvedStrategy.id)
  const netPnl = accountHistory.reduce(
    (sum, t) => {
      const val = Number((t as any).pnlUsd ?? (t as any).pnlDollar ?? (t as any).realizedPnlUsd ?? 0)
      return sum + (Number.isFinite(val) ? val : 0)
    },
    0
  )

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-8">
      <Link
        to="/strategies"
        className="inline-flex items-center gap-2 text-xs font-medium text-[#A1A1AA] hover:text-white transition-colors"
      >
        <PiArrowLeft className="w-4 h-4" />
        Back to Strategies
      </Link>

      {/* Clean Floating Header — Strategy Name Only (No Proprietary Logic Exposed) */}
      <div className="flex items-center justify-between gap-4 pb-6 border-b border-white/[0.07]">
        <div className="space-y-1 min-w-0">
          <div className="text-[11px] uppercase tracking-[0.14em] text-[#71717A]">
            TRAXO Proprietary Strategy
          </div>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight bg-gradient-to-b from-white via-[#E4E4E7] to-[#9CA3AF] bg-clip-text text-transparent truncate">
            {resolvedStrategy.name}
          </h1>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={isActive}
          onClick={() => toggleSelectedStrategy(resolvedStrategy.id)}
          className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
            isActive ? 'bg-[#E4E4E7]' : 'bg-white/[0.12]'
          }`}
        >
          <span
            className={`inline-block h-4 w-4 rounded-full transition-transform ${
              isActive ? 'translate-x-6 bg-[#09090B]' : 'translate-x-1 bg-[#71717A]'
            }`}
          />
        </button>
      </div>

      {/* Personal Account History for This Strategy */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-medium uppercase tracking-[0.14em] text-[#71717A]">
            Your Account History ({accountHistory.length})
          </span>
          {accountHistory.length > 0 && (
            <span
              className={`text-sm font-mono font-medium ${
                netPnl >= 0 ? 'text-emerald-400' : 'text-rose-400'
              }`}
            >
              {netPnl >= 0 ? '+' : '-'}${Math.abs(netPnl).toFixed(2)}
            </span>
          )}
        </div>

        {accountHistory.length === 0 ? (
          <div className="py-14 text-center border-y border-white/[0.06] space-y-1.5">
            <div className="text-sm font-medium text-[#D4D4D8]">No history for now</div>
            <p className="text-xs text-[#71717A]">
              Trades executed by {resolvedStrategy.name} on your account will appear here automatically.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-white/[0.06] border-y border-white/[0.07]">
            {accountHistory.map((trade) => {
              const pnl = Number((trade as any).pnlUsd ?? (trade as any).pnlDollar ?? (trade as any).realizedPnlUsd ?? 0)
              const isWin = trade.outcome === 'win' || pnl > 0
              const isLoss = trade.outcome === 'loss' || pnl < 0
              const dt = trade.createdAt
                ? new Date(trade.createdAt).toLocaleDateString(undefined, {
                    month: 'short',
                    day: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                  })
                : '—'
              return (
                <div
                  key={trade.id}
                  className="py-3.5 px-1 flex items-center justify-between gap-4 text-sm"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="font-semibold text-[#F4F4F5]">{trade.symbol}</span>
                    <span
                      className={`text-xs font-mono ${
                        trade.action === 'BUY' ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {trade.action}
                    </span>
                    <span className="text-xs text-[#71717A] truncate">{dt}</span>
                  </div>

                  <div className="flex items-center gap-3 shrink-0 font-mono text-xs sm:text-sm">
                    <span className="uppercase text-[11px] text-[#71717A]">
                      {trade.outcome || 'open'}
                    </span>
                    <span
                      className={
                        isWin
                          ? 'text-emerald-400 font-medium'
                          : isLoss
                            ? 'text-rose-400 font-medium'
                            : 'text-[#A1A1AA]'
                      }
                    >
                      {pnl >= 0 ? '+' : '-'}${Math.abs(pnl).toFixed(2)}
                    </span>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
