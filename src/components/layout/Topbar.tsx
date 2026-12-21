import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router'
import { PiBell, PiList } from 'react-icons/pi'
import { useAuthStore } from '@/stores/useAuthStore'
import { useTradingContextStore } from '@/stores/useTradingContextStore'
import {
  canonicalSignalKey,
  normalizeSignalStatus,
  useAnalysisSignalStore,
} from '@/stores/useAnalysisSignalStore'
import { isTimestampVisibleForUser } from '@/lib/userSignalScope'
import { apiFetch } from '@/lib/api'
import webSocketService from '@/lib/websocket'
import { formatAccountCurrency } from '@/lib/utils'

interface TopbarProps {
  title: string
  subtitle?: string
  onMenuClick?: () => void
}

interface TopbarPaperBalance {
  balance: number
  equity: number
  startingBalance: number
  currency: string
}

interface TopbarAccountPayload {
  uid?: string
  connected?: boolean
  balance?: number
  equity?: number
  startingBalance?: number
  currency?: string
}

export function Topbar({ title, subtitle, onMenuClick }: TopbarProps) {
  const user = useAuthStore((s) => s.user)
  const activeUid = user?.id ?? null
  const displayName =
    user?.displayName || user?.fullName || user?.email || 'Operator'
  const chartSymbol = useTradingContextStore((s) => s.chartSymbol)
  const chartTimeframe = useTradingContextStore((s) => s.chartTimeframe)
  const signals = useAnalysisSignalStore((s) => s.signals)
  const liveSignalCount = useMemo(() => {
    const keys = new Set<string>()
    for (const s of signals) {
      if (normalizeSignalStatus(s.status) !== 'LIVE') continue
      if (!isTimestampVisibleForUser(s.time, user)) continue
      keys.add(canonicalSignalKey(s) || s.id)
    }
    return keys.size
  }, [signals, user])

  const [isLiveCTrader, setIsLiveCTrader] = useState<boolean>(false)
  const [liveVenueLabel, setLiveVenueLabel] = useState<string | null>(null)
  const [paperBalance, setPaperBalance] = useState<TopbarPaperBalance | null>(null)

  useEffect(() => {
    let active = true

    if (!activeUid) {
      const clearTimer = setTimeout(() => {
        if (!active) return
        setIsLiveCTrader(false)
        setPaperBalance(null)
      }, 0)
      return () => {
        active = false
        clearTimeout(clearTimer)
      }
    }

    const uid = activeUid

    async function checkPaperStatus() {
      try {
        const res = await apiFetch(`/api/paper/account?uid=${encodeURIComponent(uid)}`)
        if (!active) return
        if (res.ok) {
          const data = (await res.json()) as TopbarAccountPayload & {
            mode?: string
            platform?: string
            brokerEnvironment?: string
          }
          const isBrokerLive = data?.mode === 'ctrader' || data?.mode === 'bridge'
          setIsLiveCTrader(isBrokerLive)
          setLiveVenueLabel(
            isBrokerLive
              ? (data?.platform || (data?.mode === 'bridge' ? 'Bridge' : 'cTrader'))
              : null
          )
          if (typeof data?.balance === 'number' && Number.isFinite(data.balance)) {
            const nextBalance = data.balance
            const nextEquity =
              typeof data.equity === 'number' && Number.isFinite(data.equity)
                ? data.equity
                : nextBalance
            const nextStarting =
              typeof data.startingBalance === 'number' && Number.isFinite(data.startingBalance)
                ? data.startingBalance
                : nextBalance
            setPaperBalance({
              balance: nextBalance,
              equity: nextEquity,
              startingBalance: nextStarting,
              currency:
                typeof data.currency === 'string' && data.currency.trim()
                  ? data.currency.trim().toUpperCase()
                  : 'USD',
            })
          }
        }
      } catch {
        // Non-fatal
      }
    }

    const initialTimer = setTimeout(() => {
      if (!active) return
      setIsLiveCTrader(false)
      setPaperBalance(null)
      void checkPaperStatus()
    }, 0)

    const timer = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return
      void checkPaperStatus()
    }, 30_000)

    const unsubAccount = webSocketService.subscribe(
      'paper-account-updated',
      (payload?: TopbarAccountPayload) => {
        if (!active || !payload || typeof payload !== 'object') return
        if (!payload.uid || payload.uid !== uid) return

        setPaperBalance((prev) => {
          const nextBalance =
            typeof payload.balance === 'number' && Number.isFinite(payload.balance)
              ? payload.balance
              : prev?.balance
          if (typeof nextBalance !== 'number') return prev
          const nextEquity =
            typeof payload.equity === 'number' && Number.isFinite(payload.equity)
              ? payload.equity
              : prev?.equity ?? nextBalance
          const nextStarting =
            typeof payload.startingBalance === 'number' && Number.isFinite(payload.startingBalance)
              ? payload.startingBalance
              : prev?.startingBalance ?? nextBalance
          return {
            balance: nextBalance,
            equity: nextEquity,
            startingBalance: nextStarting,
            currency:
              typeof payload.currency === 'string' && payload.currency.trim()
                ? payload.currency.trim().toUpperCase()
                : prev?.currency || 'USD',
          }
        })
      },
    )

    return () => {
      active = false
      clearTimeout(initialTimer)
      clearInterval(timer)
      unsubAccount()
    }
  }, [activeUid])

  const hasActivePaper = !isLiveCTrader && Boolean(paperBalance && (paperBalance.balance > 0 || paperBalance.startingBalance > 0))
  const venueLabel = isLiveCTrader ? (liveVenueLabel || 'cTrader') : hasActivePaper ? 'Paper' : null

  return (
    <header
      className="min-h-[56px] md:min-h-[52px] flex items-center justify-between gap-2 px-3 sm:px-6 border-b border-white/[0.06] bg-[#09090B]/95 backdrop-blur-sm shrink-0 select-none"
      style={{ paddingTop: 'env(safe-area-inset-top)' }}
    >
      {/* Left: Mobile Drawer Trigger + Workspace Title */}
      <div className="flex items-center gap-2 sm:gap-3 min-w-0">
        {onMenuClick && (
          <button
            type="button"
            onClick={onMenuClick}
            aria-label={
              liveSignalCount > 0
                ? `Open navigation menu (${liveSignalCount} live signals)`
                : 'Open navigation menu'
            }
            className="md:hidden relative w-11 h-11 -ml-1.5 rounded-xl hover:bg-white/[0.06] flex items-center justify-center text-[#A1A1AA] hover:text-[#FAFAFA] transition-colors shrink-0"
          >
            <PiList size={20} />
            {liveSignalCount > 0 && (
              <span
                className="absolute top-2.5 right-2.5 w-1.5 h-1.5 rounded-full bg-[#D4D4D8]"
                aria-hidden="true"
              />
            )}
          </button>
        )}
        <h1 className="text-[15px] md:text-[14px] font-semibold tracking-[-0.01em] text-[#FAFAFA] truncate">
          {title}
        </h1>
        {subtitle && (
          <span className="hidden lg:inline-flex items-center gap-2 text-[13px] text-[#71717A] truncate">
            <span className="text-white/15">·</span>
            <span className="truncate">{subtitle}</span>
          </span>
        )}
      </div>

      {/* Right: Calm Inline Telemetry, Status Dots & Desktop Links */}
      <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
        {/* Active Symbol & Timeframe Summary (desktop/tablet) */}
        <Link
          to="/dashboard"
          className="hidden md:flex items-center gap-1.5 px-2.5 py-1 rounded-lg hover:bg-white/[0.04] transition-colors"
          title="Open active chart in Terminal"
        >
          <span className="text-[12.5px] font-mono font-medium text-[#FAFAFA] tabular-nums">
            {chartSymbol}
          </span>
          <span className="text-[#52525B]">·</span>
          <span className="text-[12.5px] font-mono text-[#71717A] tabular-nums">
            {chartTimeframe}
          </span>
        </Link>

        <span className="hidden md:block w-px h-3.5 bg-white/[0.08]" aria-hidden="true" />

        {/* Monochrome Metallic-Silver Broker & Balance Strip (Zero WS, Zero Colored Containers/Text) */}
        <div className="flex items-center gap-3 px-1">
          {venueLabel && (
            <Link
              to="/settings"
              className="text-[12px] font-medium tracking-wide text-[#A1A1AA] hover:text-[#F4F4F5] transition-colors"
            >
              {venueLabel}
            </Link>
          )}

          <Link
            to="/settings"
            data-traxo-guide="topbar-balance"
            className="text-[12.5px] font-mono font-medium tabular-nums bg-gradient-to-b from-white via-[#E4E4E7] to-[#9CA3AF] bg-clip-text text-transparent hover:opacity-80 transition-opacity"
            title={
              paperBalance
                ? `Balance: ${formatAccountCurrency(paperBalance.balance, paperBalance.currency)} · Equity: ${formatAccountCurrency(paperBalance.equity, paperBalance.currency)}`
                : 'Set up TRAXO Paper or connect cTrader in Settings'
            }
          >
            {paperBalance
              ? formatAccountCurrency(paperBalance.balance, paperBalance.currency)
              : '$0.00'}
          </Link>
        </div>

        <span className="hidden md:block w-px h-3.5 bg-white/[0.08]" aria-hidden="true" />

        {/* Alert Indicator (desktop; mobile uses drawer Signals & Ops) */}
        <Link
          to="/notifications"
          className="hidden md:flex relative h-8 px-2 rounded-lg hover:bg-white/[0.05] items-center gap-1.5 text-[#A1A1AA] hover:text-[#FAFAFA] transition-colors"
          title={liveSignalCount > 0 ? `${liveSignalCount} live signals` : 'Signals & Ops Alerts'}
          aria-label={liveSignalCount > 0 ? `${liveSignalCount} live signals` : 'Signals & Ops Alerts'}
        >
          <PiBell size={16} />
          {liveSignalCount > 0 && (
            <span className="text-[11px] font-mono font-medium tabular-nums text-[#FAFAFA] bg-white/[0.08] rounded-full px-1.5 py-0.5 leading-none">
              {liveSignalCount > 99 ? '99+' : liveSignalCount}
            </span>
          )}
        </Link>

        {/* Operator Profile (desktop; mobile uses drawer Profile) */}
        <Link
          to="/profile"
          className="hidden md:flex h-8 px-2 rounded-lg hover:bg-white/[0.05] items-center gap-2 text-[#A1A1AA] hover:text-[#FAFAFA] transition-colors"
          title="Operator Profile"
        >
          <span className="w-5 h-5 rounded-full bg-white/[0.08] text-[#FAFAFA] flex items-center justify-center text-[11px] font-medium shrink-0">
            {displayName.charAt(0).toUpperCase()}
          </span>
          <span className="text-[13px] font-medium max-w-[7rem] truncate text-[#E4E4E7]">
            {displayName}
          </span>
        </Link>
      </div>
    </header>
  )
}
