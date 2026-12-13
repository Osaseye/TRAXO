import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import {
  PiArrowLeft,
  PiCaretRight,
  PiLightning,
  PiSlidersHorizontal,
} from 'react-icons/pi'
import { AutoTraderWidget } from '@/components/shared/AutoTraderWidget'
import { AdaptiveFeedbackWidget } from '@/components/shared/AdaptiveFeedbackWidget'
import { TRAXO_STRATEGIES } from '@/lib/traxoStrategies'
import { useOnboardingStore } from '@/stores/useOnboardingStore'

type StrategyHubView = 'hub' | 'autotrader' | 'feedback'

// Strategies currently excluded / cut from live catalog
const EXCLUDED_STRATEGY_IDS = new Set<string>([
  'traxo-barrier-grid',
  'traxo-london-apex',
  'traxo-macro-vector',
  'traxo-aurum-sweep',
  'wick-rejection',
  'breakout',
])

export default function StrategyManager() {
  const { selectedStrategyIds, toggleSelectedStrategy, setSelectedStrategy } = useOnboardingStore()
  const [view, setView] = useState<StrategyHubView>('hub')

  const visibleStrategies = useMemo(
    () => TRAXO_STRATEGIES.filter((s) => !EXCLUDED_STRATEGY_IDS.has(s.id) && !EXCLUDED_STRATEGY_IDS.has(s.snakeId)),
    []
  )

  const activeSet = useMemo(() => new Set(selectedStrategyIds), [selectedStrategyIds])

  if (view === 'autotrader') {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        <button
          type="button"
          onClick={() => setView('hub')}
          className="inline-flex items-center gap-2 text-xs font-medium text-[#A1A1AA] hover:text-white transition-colors"
        >
          <PiArrowLeft className="w-4 h-4" />
          Back to Strategies
        </button>

        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight bg-gradient-to-b from-white via-[#E4E4E7] to-[#9CA3AF] bg-clip-text text-transparent">
            Auto-Trader
          </h1>
          <p className="text-xs text-[#8E8E93]">
            Autonomous execution engine and live broker routing
          </p>
        </div>

        <AutoTraderWidget />
      </div>
    )
  }

  if (view === 'feedback') {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        <button
          type="button"
          onClick={() => setView('hub')}
          className="inline-flex items-center gap-2 text-xs font-medium text-[#A1A1AA] hover:text-white transition-colors"
        >
          <PiArrowLeft className="w-4 h-4" />
          Back to Strategies
        </button>

        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight bg-gradient-to-b from-white via-[#E4E4E7] to-[#9CA3AF] bg-clip-text text-transparent">
            Feedback Engine
          </h1>
          <p className="text-xs text-[#8E8E93]">
            Adaptive parameter feedback and calibration status
          </p>
        </div>

        <AdaptiveFeedbackWidget />
      </div>
    )
  }

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-10">
      {/* Floating Metallic-Silver Header */}
      <div className="space-y-1.5">
        <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight bg-gradient-to-b from-white via-[#E4E4E7] to-[#9CA3AF] bg-clip-text text-transparent">
          Strategies
        </h1>
        <p className="text-xs sm:text-sm text-[#8E8E93]">
          Manage autonomous execution and view your personal account history per TRAXO strategy.
        </p>
      </div>

      {/* Section 1: Execution & Feedback Engines (Sleek Row Buttons -> Dedicated Sub-Pages) */}
      <div className="space-y-2">
        <div className="text-[11px] font-medium uppercase tracking-[0.14em] text-[#71717A] px-1">
          Execution Engines
        </div>
        <div className="divide-y divide-white/[0.06] border-y border-white/[0.07]">
          <button
            type="button"
            data-traxo-guide="strategy-autotrader"
            onClick={() => setView('autotrader')}
            className="w-full py-4 px-1 flex items-center justify-between gap-4 text-left hover:bg-white/[0.02] transition-colors group"
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <PiLightning className="w-5 h-5 text-[#D4D4D8] shrink-0" />
              <div className="min-w-0">
                <div className="text-[15px] font-medium text-[#F4F4F5]">Auto-Trader</div>
                <div className="text-xs text-[#8E8E93] truncate">
                  Toggle autonomous execution &amp; view live synced equity
                </div>
              </div>
            </div>
            <PiCaretRight className="w-4 h-4 text-[#52525B] group-hover:text-[#F4F4F5] shrink-0" />
          </button>

          <button
            type="button"
            data-traxo-guide="strategy-feedback"
            onClick={() => setView('feedback')}
            className="w-full py-4 px-1 flex items-center justify-between gap-4 text-left hover:bg-white/[0.02] transition-colors group"
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <PiSlidersHorizontal className="w-5 h-5 text-[#D4D4D8] shrink-0" />
              <div className="min-w-0">
                <div className="text-[15px] font-medium text-[#F4F4F5]">Feedback Engine</div>
                <div className="text-xs text-[#8E8E93] truncate">
                  Adaptive engine tuning &amp; calibration diagnostics
                </div>
              </div>
            </div>
            <PiCaretRight className="w-4 h-4 text-[#52525B] group-hover:text-[#F4F4F5] shrink-0" />
          </button>
        </div>
      </div>

      {/* Section 2: Clean 1-Line-Per-Row Active TRAXO Strategies (Names Only — Zero IP Leak, Zero Bulky Cards) */}
      <div data-traxo-guide="strategy-list" className="space-y-2">
        <div className="flex items-center justify-between px-1">
          <span className="text-[11px] font-medium uppercase tracking-[0.14em] text-[#71717A]">
            TRAXO Strategies ({visibleStrategies.length})
          </span>
          <span className="text-[11px] text-[#71717A]">
            {visibleStrategies.filter((s) => activeSet.has(s.id)).length} active
          </span>
        </div>

        <div className="divide-y divide-white/[0.06] border-y border-white/[0.07]">
          {visibleStrategies.map((strategy) => {
            const isActive = activeSet.has(strategy.id)
            return (
              <div
                key={strategy.id}
                className="py-3.5 px-1 flex items-center justify-between gap-4 hover:bg-white/[0.02] transition-colors"
              >
                <Link
                  to={`/strategies/${strategy.id}`}
                  onClick={() => setSelectedStrategy(strategy.id)}
                  className="flex-1 min-w-0 flex items-center justify-between gap-3 group"
                >
                  <span className="text-[14.5px] font-medium text-[#E4E4E7] group-hover:text-white truncate">
                    {strategy.name}
                  </span>
                  <PiCaretRight className="w-4 h-4 text-[#52525B] group-hover:text-[#F4F4F5] shrink-0" />
                </Link>

                <button
                  type="button"
                  role="switch"
                  aria-checked={isActive}
                  aria-label={`Toggle ${strategy.name}`}
                  onClick={() => toggleSelectedStrategy(strategy.id)}
                  className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                    isActive ? 'bg-[#E4E4E7]' : 'bg-white/[0.12]'
                  }`}
                >
                  <span
                    className={`inline-block h-3.5 w-3.5 rounded-full transition-transform ${
                      isActive ? 'translate-x-4.5 bg-[#09090B]' : 'translate-x-1 bg-[#71717A]'
                    }`}
                  />
                </button>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
