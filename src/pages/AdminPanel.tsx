import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  PiArrowLeft,
  PiArrowsClockwise,
  PiArrowUpRight,
  PiCaretRight,
  PiCpu,
  PiHardDrives,
  PiKey,
  PiPlay,
  PiGauge,
  PiShieldCheck,
  PiSlidersHorizontal,
  PiTerminalWindow,
  PiWifiHigh,
  PiWifiSlash,
} from 'react-icons/pi'
import { apiFetch, getScannerStatus } from '@/lib/api'
import { AccessCodeManagerPanel } from '@/components/admin/AccessCodeManagerPanel'
import { usePaperBroker } from '@/hooks/usePaperBroker'
import { useStrategyOptimizer } from '@/hooks/useStrategyOptimizer'
import { useAuthStore } from '@/stores/useAuthStore'
import { useOnboardingStore } from '@/stores/useOnboardingStore'
import { useTradingContextStore } from '@/stores/useTradingContextStore'

const ALG_CONFIG = {
  minScore: { prime: 7, standard: 5, aggressive: 4 },
  minConfidence: { prime: 70, standard: 55, aggressive: 45 },
  slBuffer: { primeForex: '0.75x ATR', standardForex: '1.0x ATR', crypto: '+50% on top of base' },
  defaultSlippage: { forex: '0.005%', crypto: '0.1%' },
  rrFallback: { tp1: '1.5R', tp2: '2.5R' },
  obLookback: '20 candles',
  swingLookback: '3 bars',
  i2eMinR: '0.8R (min distance for structure TP)',
}

interface HealthResponse {
  status: string
  twelvedata?: {
    availableKeys: number
    keys?: Array<{ index?: number; id?: string; usedToday?: number; exhausted?: boolean }>
  }
}

type AdminSectionView = 'hub' | 'codes' | 'health' | 'constants'

export default function AdminPanel() {
  const [activeView, setActiveView] = useState<AdminSectionView>('hub')
  const user = useAuthStore((s) => s.user)
  const journal = useTradingContextStore((s) => s.journal)
  const activeStrategies = useOnboardingStore((s) => s.selectedStrategyIds)

  const { account: mt5Account, positions: mt5Positions, refreshAccount } = usePaperBroker()
  const { status: optimizerStatus, refreshStatus: refreshOptimizer } = useStrategyOptimizer()

  const [scannerStatus, setScannerStatus] = useState<{
    status: string
    message: string
    redis?: string
    scanState?: Record<string, unknown>
  } | null>(null)
  const [health, setHealth] = useState<HealthResponse | null>(null)
  const [loading, setLoading] = useState(false)
  const [triggerBusy, setTriggerBusy] = useState(false)
  const [triggerMessage, setTriggerMessage] = useState<string | null>(null)

  const fetchSystemDiagnostics = useCallback(async () => {
    setLoading(true)
    try {
      const [scanRes, healthRes] = await Promise.allSettled([
        getScannerStatus(),
        apiFetch('/health').then((r) => (r.ok ? r.json() : null)),
      ])
      if (scanRes.status === 'fulfilled') {
        setScannerStatus(
          scanRes.value as {
            status: string
            message: string
            redis?: string
            scanState?: Record<string, unknown>
          }
        )
      }
      if (healthRes.status === 'fulfilled' && healthRes.value) {
        setHealth(healthRes.value as HealthResponse)
      }
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    Promise.resolve().then(() => {
      if (!cancelled) void fetchSystemDiagnostics()
    })
    return () => {
      cancelled = true
    }
  }, [fetchSystemDiagnostics])

  const handleManualScan = async () => {
    setTriggerBusy(true)
    setTriggerMessage(null)
    try {
      const res = await apiFetch('/api/scanner/trigger', { method: 'POST' })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const data = await res.json().catch(() => ({}))
      setTriggerMessage(data?.message || 'Manual scan cycle initiated.')
      setTimeout(() => {
        void fetchSystemDiagnostics()
      }, 800)
    } catch (err) {
      setTriggerMessage(
        `Trigger unavailable (${err instanceof Error ? err.message : 'offline'}).`
      )
    } finally {
      setTriggerBusy(false)
    }
  }

  const journalStats = useMemo(() => {
    let wins = 0
    let losses = 0
    let breakeven = 0
    let pending = 0
    let taken = 0
    let netUsd = 0

    for (const j of journal) {
      if (j.taken) taken += 1
      if (j.outcome === 'win') {
        wins += 1
        if (j.taken && j.riskAmount > 0) {
          const riskDist = Math.abs(j.entry - j.sl)
          const rewardDist = Math.abs(j.tp - j.entry)
          const rr = riskDist > 0 ? rewardDist / riskDist : 0
          netUsd += j.riskAmount * rr
        }
      } else if (j.outcome === 'loss') {
        losses += 1
        if (j.taken && j.riskAmount > 0) netUsd -= j.riskAmount
      } else if (j.outcome === 'breakeven') {
        breakeven += 1
      } else if (j.outcome === 'pending') {
        pending += 1
      }
    }
    return { total: journal.length, wins, losses, breakeven, pending, taken, netUsd }
  }, [journal])

  const envChecks = useMemo(() => {
    return [
      { label: 'Firebase Auth Session', ok: Boolean(user?.id), detail: user?.email || 'Not signed in' },
      { label: 'Firebase API Key Configured', ok: Boolean(import.meta.env.VITE_FIREBASE_API_KEY), detail: import.meta.env.VITE_FIREBASE_API_KEY ? 'Present' : 'Missing' },
      { label: 'Express Health Endpoint', ok: health?.status === 'ok', detail: health?.status || 'Offline' },
      { label: 'Redis Signal Cache', ok: scannerStatus?.redis === 'connected' || scannerStatus?.status === 'ok', detail: scannerStatus?.redis || scannerStatus?.status || 'Unknown' },
      {
        label: 'TRAXO Paper Engine',
        ok: Boolean(mt5Account?.connected),
        detail: mt5Account?.connected
          ? `Paper Active (${mt5Positions.length} open)`
          : 'Disconnected',
      },
    ]
  }, [user, health, scannerStatus, mt5Account, mt5Positions])

  const scanState = scannerStatus?.scanState as
    | { running?: boolean; currentSymbol?: string; current?: string; done?: number; total?: number }
    | undefined

  return (
    <div className="min-h-full bg-[#09090B] text-[#FAFAFA] font-sans overflow-x-hidden">
      <div className="max-w-4xl mx-auto px-4 sm:px-8 py-5 sm:py-8 space-y-6">
        {/* Header: Hub vs Focused Sub-Page */}
        {activeView === 'hub' ? (
          <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
            <div className="space-y-1">
              <h1 className="text-[26px] sm:text-[30px] font-semibold tracking-[-0.03em] text-[#FAFAFA] leading-tight">
                Admin Station
              </h1>
              <p className="text-[13.5px] text-[#8E8E93]">
                Access codes, system health, and scanner operations.
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleManualScan}
                disabled={triggerBusy}
                className="flex-1 sm:flex-none min-h-[40px] sm:min-h-0 inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-[#FAFAFA] text-[#09090B] hover:bg-[#E4E4E7] disabled:opacity-50 text-[13px] font-semibold transition-colors"
              >
                <PiPlay className="h-4 w-4 shrink-0" />
                <span>{triggerBusy ? 'Scanning...' : 'Run Scan'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  void fetchSystemDiagnostics()
                  void refreshAccount()
                  void refreshOptimizer()
                }}
                disabled={loading}
                className="min-h-[40px] sm:min-h-0 inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-xl bg-[#18181B] border border-white/[0.07] hover:bg-[#222227] text-[13px] font-medium text-[#FAFAFA] transition-colors"
              >
                <PiArrowsClockwise className={`h-4 w-4 text-[#A1A1AA] shrink-0 ${loading ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <button
              type="button"
              onClick={() => setActiveView('hub')}
              className="inline-flex items-center gap-1.5 text-[13.5px] font-medium text-[#A1A1AA] hover:text-[#FAFAFA] transition-colors py-1"
            >
              <PiArrowLeft className="h-4 w-4" />
              <span>Admin Station</span>
            </button>
            <div className="space-y-1">
              <h1 className="text-[22px] sm:text-[26px] font-semibold tracking-[-0.03em] text-[#FAFAFA] leading-tight">
                {activeView === 'codes'
                  ? 'Access Codes & Lifetime Keys'
                  : activeView === 'health'
                    ? 'System & Environment Health'
                    : 'Algorithm Constants & Telemetry'}
              </h1>
            </div>
          </div>
        )}

        {triggerMessage && (
          <div className="px-4 py-3 rounded-2xl bg-[#111113] border border-white/[0.07] text-[13px] text-[#A1A1AA]">
            {triggerMessage}
          </div>
        )}

        {/* HUB VIEW */}
        {activeView === 'hub' && (
          <div className="space-y-6">
            {/* Operator Identity Strip */}
            <section className="rounded-2xl bg-[#111113] border border-white/[0.07] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="h-11 w-11 rounded-xl bg-[#34D399]/12 flex items-center justify-center shrink-0">
                  <PiShieldCheck className="h-5 w-5 text-[#34D399]" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-[15px] font-semibold text-[#FAFAFA] truncate">
                    {user?.displayName || 'Traxo Admin'}
                  </div>
                  <div className="text-[12.5px] text-[#8E8E93] truncate">
                    {user?.email || 'Admin Session'} · {activeStrategies.length} strategies active
                  </div>
                </div>
              </div>
              <span className="self-start sm:self-center px-3 py-1 rounded-full bg-[#34D399]/15 text-[#34D399] text-[12px] font-medium shrink-0">
                {health?.status === 'ok' ? 'Engine Online' : 'Checking...'}
              </span>
            </section>

            {/* Quick Summary KPI Row */}
            <section className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="rounded-2xl bg-[#111113] border border-white/[0.07] p-4 space-y-1">
                <div className="text-[12px] text-[#8E8E93]">TwelveData Pool</div>
                <div className="text-[20px] font-mono font-semibold tabular-nums text-[#FAFAFA]">
                  {health?.twelvedata?.availableKeys ?? '—'} keys
                </div>
              </div>
              <div className="rounded-2xl bg-[#111113] border border-white/[0.07] p-4 space-y-1">
                <div className="text-[12px] text-[#8E8E93]">Journal Win / Loss</div>
                <div className="text-[20px] font-mono font-semibold tabular-nums">
                  <span className="text-[#34D399]">{journalStats.wins}W</span>
                  <span className="text-[#52525B] mx-1">/</span>
                  <span className="text-[#F87171]">{journalStats.losses}L</span>
                </div>
              </div>
              <div className="rounded-2xl bg-[#111113] border border-white/[0.07] p-4 space-y-1">
                <div className="text-[12px] text-[#8E8E93]">Taken Net P&amp;L</div>
                <div
                  className={`text-[20px] font-mono font-semibold tabular-nums ${
                    journalStats.netUsd > 0
                      ? 'text-[#34D399]'
                      : journalStats.netUsd < 0
                        ? 'text-[#F87171]'
                        : 'text-[#FAFAFA]'
                  }`}
                >
                  {journalStats.netUsd >= 0 ? '+' : '-'}${Math.abs(journalStats.netUsd).toFixed(2)}
                </div>
              </div>
              <div className="rounded-2xl bg-[#111113] border border-white/[0.07] p-4 space-y-1">
                <div className="text-[12px] text-[#8E8E93]">Feedback Engine</div>
                <div
                  className={`text-[17px] font-semibold mt-0.5 ${
                    optimizerStatus?.isFeedbackEngineEnabled ? 'text-[#34D399]' : 'text-[#A1A1AA]'
                  }`}
                >
                  {optimizerStatus
                    ? optimizerStatus.isFeedbackEngineEnabled
                      ? 'Active'
                      : 'Paused'
                    : '—'}
                </div>
              </div>
            </section>

            {/* Grouped Admin Navigation Rows */}
            <div className="space-y-2">
              <div className="px-1 text-[11.5px] font-medium uppercase tracking-[0.06em] text-[#71717A]">
                Administration
              </div>
              <div className="rounded-2xl bg-[#111113] border border-white/[0.07] divide-y divide-white/[0.06] overflow-hidden">
                <button
                  type="button"
                  onClick={() => setActiveView('codes')}
                  className="w-full p-4 sm:px-5 flex items-center justify-between gap-3 text-left hover:bg-white/[0.02] transition-colors group"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="h-9 w-9 rounded-xl bg-[#34D399]/12 text-[#34D399] flex items-center justify-center shrink-0">
                      <PiKey className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-[14.5px] font-medium text-[#FAFAFA]">
                        Access Codes &amp; Lifetime Keys
                      </div>
                      <div className="text-[12.5px] text-[#8E8E93] truncate">
                        Create 5-digit invites, email-bound lifetime keys &amp; revoke access
                      </div>
                    </div>
                  </div>
                  <PiCaretRight className="h-4 w-4 text-[#52525B] group-hover:text-[#FAFAFA] shrink-0" />
                </button>

                <button
                  type="button"
                  onClick={() => setActiveView('health')}
                  className="w-full p-4 sm:px-5 flex items-center justify-between gap-3 text-left hover:bg-white/[0.02] transition-colors group"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="h-9 w-9 rounded-xl bg-white/[0.07] text-[#E4E4E7] flex items-center justify-center shrink-0">
                      <PiHardDrives className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-[14.5px] font-medium text-[#FAFAFA]">
                        System &amp; Environment Health
                      </div>
                      <div className="text-[12.5px] text-[#8E8E93] truncate">
                        Express API, Redis cache, Firebase &amp; scanner heartbeat
                      </div>
                    </div>
                  </div>
                  <PiCaretRight className="h-4 w-4 text-[#52525B] group-hover:text-[#FAFAFA] shrink-0" />
                </button>

                <button
                  type="button"
                  onClick={() => setActiveView('constants')}
                  className="w-full p-4 sm:px-5 flex items-center justify-between gap-3 text-left hover:bg-white/[0.02] transition-colors group"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="h-9 w-9 rounded-xl bg-white/[0.07] text-[#E4E4E7] flex items-center justify-center shrink-0">
                      <PiSlidersHorizontal className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-[14.5px] font-medium text-[#FAFAFA]">
                        Algorithm Constants
                      </div>
                      <div className="text-[12.5px] text-[#8E8E93] truncate">
                        Read-only scoring, SL buffer, slippage &amp; R:R baseline
                      </div>
                    </div>
                  </div>
                  <PiCaretRight className="h-4 w-4 text-[#52525B] group-hover:text-[#FAFAFA] shrink-0" />
                </button>
              </div>
            </div>

            {/* Quick Links */}
            <div className="space-y-2">
              <div className="px-1 text-[11.5px] font-medium uppercase tracking-[0.06em] text-[#71717A]">
                Operations Shortcuts
              </div>
              <div className="rounded-2xl bg-[#111113] border border-white/[0.07] divide-y divide-white/[0.06] overflow-hidden">
                {[
                  {
                    to: '/admin/signals',
                    title: 'Signals & Rejects Archive',
                    desc: 'Live & historical setups + Redis rejections',
                    icon: PiGauge,
                  },
                  {
                    to: '/notifications?tab=telemetry',
                    title: 'Signals & System Status',
                    desc: 'Real-time signal ledger & scanner diagnostics',
                    icon: PiCpu,
                  },
                  {
                    to: '/settings',
                    title: 'Settings & Broker Connections',
                    desc: 'Configure guardrails, brokers & active engines',
                    icon: PiTerminalWindow,
                  },
                ].map((item) => {
                  const Icon = item.icon
                  return (
                    <Link
                      key={item.to}
                      to={item.to}
                      className="w-full p-4 sm:px-5 flex items-center justify-between gap-3 hover:bg-white/[0.02] transition-colors group"
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <div className="h-9 w-9 rounded-xl bg-white/[0.07] text-[#A1A1AA] group-hover:text-[#FAFAFA] flex items-center justify-center shrink-0">
                          <Icon className="h-4 w-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-[14.5px] font-medium text-[#FAFAFA]">{item.title}</div>
                          <div className="text-[12.5px] text-[#8E8E93] truncate">{item.desc}</div>
                        </div>
                      </div>
                      <PiArrowUpRight className="h-4 w-4 text-[#52525B] group-hover:text-[#FAFAFA] shrink-0" />
                    </Link>
                  )
                })}
              </div>
            </div>
          </div>
        )}

        {/* SUB-PAGE: ACCESS CODES */}
        {activeView === 'codes' && <AccessCodeManagerPanel />}

        {/* SUB-PAGE: SYSTEM HEALTH */}
        {activeView === 'health' && (
          <section className="rounded-2xl bg-[#111113] border border-white/[0.07] p-4 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
              <div className="flex items-center gap-2.5">
                <PiHardDrives className="h-5 w-5 text-[#FAFAFA] shrink-0" />
                <h2 className="text-[15px] font-medium text-[#FAFAFA]">
                  System &amp; Environment Matrix
                </h2>
              </div>
              <span className="text-[12px] text-[#71717A]">
                {scanState?.running
                  ? `Scanning: ${scanState.currentSymbol || scanState.current || 'Active'}`
                  : 'Scanner Ready'}
              </span>
            </div>

            <div className="divide-y divide-white/[0.06]">
              {envChecks.map((chk) => (
                <div
                  key={chk.label}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 sm:gap-3 py-3.5 text-[14px]"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {chk.ok ? (
                      <PiWifiHigh className="h-4 w-4 text-[#34D399] shrink-0" />
                    ) : (
                      <PiWifiSlash className="h-4 w-4 text-[#F87171] shrink-0" />
                    )}
                    <span className="text-[#FAFAFA]">{chk.label}</span>
                  </div>
                  <span
                    className={`text-[13px] pl-6 sm:pl-0 break-all sm:break-normal ${
                      chk.ok ? 'text-[#34D399]' : 'text-[#A1A1AA]'
                    }`}
                  >
                    {chk.detail}
                  </span>
                </div>
              ))}
            </div>

            <div className="text-[12px] text-[#71717A] pt-1">
              Scanner status: {scannerStatus?.message || '—'}
            </div>
          </section>
        )}

        {/* SUB-PAGE: ALGORITHM CONSTANTS */}
        {activeView === 'constants' && (
          <section className="rounded-2xl bg-[#111113] border border-white/[0.07] p-4 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <PiSlidersHorizontal className="h-5 w-5 text-[#FAFAFA] shrink-0" />
                <h2 className="text-[15px] font-medium text-[#FAFAFA]">
                  Algorithm Constants
                </h2>
              </div>
              <span className="text-[12px] text-[#71717A] shrink-0">Read-only baseline</span>
            </div>

            <div className="divide-y divide-white/[0.06] text-[13px] sm:text-[13.5px]">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 sm:gap-3 py-3">
                <span className="text-[#71717A]">Min Score (Prime / Std / Aggr)</span>
                <span className="font-mono tabular-nums text-[#FAFAFA]">
                  {ALG_CONFIG.minScore.prime} / {ALG_CONFIG.minScore.standard} /{' '}
                  {ALG_CONFIG.minScore.aggressive}
                </span>
              </div>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 sm:gap-3 py-3">
                <span className="text-[#71717A]">Min Confidence (Prime / Std / Aggr)</span>
                <span className="font-mono tabular-nums text-[#FAFAFA]">
                  {ALG_CONFIG.minConfidence.prime}% / {ALG_CONFIG.minConfidence.standard}% /{' '}
                  {ALG_CONFIG.minConfidence.aggressive}%
                </span>
              </div>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 sm:gap-3 py-3">
                <span className="text-[#71717A]">SL Buffer (FX / Crypto)</span>
                <span className="font-mono tabular-nums text-[#FAFAFA]">
                  {ALG_CONFIG.slBuffer.primeForex} / {ALG_CONFIG.slBuffer.crypto}
                </span>
              </div>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 sm:gap-3 py-3">
                <span className="text-[#71717A]">Default Slippage (FX / Crypto)</span>
                <span className="font-mono tabular-nums text-[#FAFAFA]">
                  {ALG_CONFIG.defaultSlippage.forex} / {ALG_CONFIG.defaultSlippage.crypto}
                </span>
              </div>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 sm:gap-3 py-3">
                <span className="text-[#71717A]">Fallback R:R Targets</span>
                <span className="font-mono tabular-nums text-[#FAFAFA]">
                  {ALG_CONFIG.rrFallback.tp1} / {ALG_CONFIG.rrFallback.tp2}
                </span>
              </div>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 sm:gap-3 py-3">
                <span className="text-[#71717A]">OB / Swing Lookback</span>
                <span className="font-mono tabular-nums text-[#FAFAFA]">
                  {ALG_CONFIG.obLookback} · {ALG_CONFIG.swingLookback}
                </span>
              </div>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 sm:gap-3 py-3">
                <span className="text-[#71717A]">Impulse-to-Entry Min R</span>
                <span className="font-mono tabular-nums text-[#FAFAFA]">{ALG_CONFIG.i2eMinR}</span>
              </div>
            </div>
          </section>
        )}
      </div>
    </div>
  )
}
