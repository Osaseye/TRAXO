import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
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
import { cn, formatAccountCurrency } from '@/lib/utils'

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

function subscribeWs(callback: () => void) {
  const socket = webSocketService.getClient()
  if (!socket) return () => {}
  socket.on('connect', callback)
  socket.on('disconnect', callback)
  socket.on('connect_error', callback)
  return () => {
    socket.off('connect', callback)
    socket.off('disconnect', callback)
    socket.off('connect_error', callback)
  }
}

function getWsSnapshot(): boolean {
  return Boolean(webSocketService.getClient()?.connected)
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

  const wsConnected = useSyncExternalStore(subscribeWs, getWsSnapshot, () => false)
  const [paperConnected, setPaperConnected] = useState<boolean>(false)
  const [brokerBadgeLabel, setBrokerBadgeLabel] = useState<string>('Paper')
  const [isLiveCTrader, setIsLiveCTrader] = useState<boolean>(false)
  const [paperBalance, setPaperBalance] = useState<TopbarPaperBalance | null>(null)

  useEffect(() => {
    let active = true

    if (!activeUid) {
      const clearTimer = setTimeout(() => {
        if (!active) return
        setPaperConnected(false)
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
          setPaperConnected(Boolean(data?.connected))
          if (data?.mode === 'ctrader') {
            const envTag = data?.brokerEnvironment === 'live' ? 'LIVE' : 'DEMO'
            setBrokerBadgeLabel(data?.platform || `cTrader ${envTag}`)
            setIsLiveCTrader(true)
          } else {
            setBrokerBadgeLabel('Paper')
            setIsLiveCTrader(false)
          }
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
              currency: typeof data.currency === 'string' && data.currency.trim() ? data.currency.trim().toUpperCase() : 'USD',
            })
          }
        } else {
          setPaperConnected(false)
        }
      } catch {
        if (active) setPaperConnected(false)
      }
    }

    const initialTimer = setTimeout(() => {
      if (!active) return
      setPaperConnected(false)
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

        if (typeof payload.connected === 'boolean') {
          setPaperConnected(payload.connected)
        } else {
          setPaperConnected(true)
        }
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
                className="absolute top-2.5 right-2.5 w-2 h-2 rounded-full bg-[#34D399]"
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

        {/* Active Broker (cTrader / Paper) & WebSocket Connection Status Dots */}
        <div className="flex items-center gap-2.5 sm:gap-3 px-1">
          <span
            className="flex items-center gap-1.5"
            title={paperConnected ? `${brokerBadgeLabel} Active` : `${brokerBadgeLabel} Standby`}
          >
            <span
              className={cn(
                'w-1.5 h-1.5 rounded-full shrink-0',
                paperConnected
                  ? isLiveCTrader
                    ? 'bg-[#38BDF8]'
                    : 'bg-[#34D399]'
                  : 'bg-[#52525B]',
              )}
            />
            <span
              className={cn(
                'text-[11.5px] sm:text-[12px] font-medium',
                isLiveCTrader ? 'text-[#38BDF8]' : 'text-[#A1A1AA]',
              )}
            >
              {brokerBadgeLabel}
            </span>
          </span>

          {paperBalance && (
            <Link
              to="/journal"
              className={cn(
                'hidden sm:inline-flex items-center px-2 py-0.5 rounded-md bg-white/[0.04] border border-white/[0.06] hover:bg-white/[0.08] text-[11.5px] font-mono font-medium tabular-nums transition-colors',
                paperBalance.balance > paperBalance.startingBalance
                  ? 'text-[#34D399]'
                  : paperBalance.balance < paperBalance.startingBalance
                  ? 'text-[#F87171]'
                  : 'text-[#E4E4E7]',
              )}
              title={`Balance: ${formatAccountCurrency(paperBalance.balance, paperBalance.currency)} · Equity: ${formatAccountCurrency(paperBalance.equity, paperBalance.currency)} (${paperBalance.currency})`}
            >
              {formatAccountCurrency(paperBalance.balance, paperBalance.currency)}
            </Link>
          )}

          <span
            className="flex items-center gap-1.5"
            title={wsConnected ? 'WebSocket Stream Live' : 'WebSocket Disconnected'}
          >
            <span
              className={cn(
                'w-1.5 h-1.5 rounded-full shrink-0',
                wsConnected ? 'bg-[#34D399]' : 'bg-[#F87171]',
              )}
            />
            <span className="text-[11.5px] sm:text-[12px] font-medium text-[#A1A1AA]">
              WS
            </span>
          </span>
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
