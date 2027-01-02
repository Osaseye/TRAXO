import { useCallback, useEffect, useState } from 'react'
import { PiX } from 'react-icons/pi'
import { apiFetch } from '@/lib/api'
import { cn } from '@/lib/utils'

interface MacroEventPayload {
  title: string
  currency: string
  impact: 'HIGH' | 'MEDIUM'
  timestampMs: number
  secondsUntil: number
  freezeArmed: boolean
  freezeActive: boolean
  statusLabel: string
}

const POLL_INTERVAL_MS = 5 * 60 * 1000
const DISMISS_STORAGE_KEY = 'traxo.macroCountdownRibbon.dismissed'

function formatCountdown(totalSeconds: number): string {
  const abs = Math.max(0, Math.floor(Math.abs(totalSeconds)))
  const days = Math.floor(abs / 86400)
  const hours = Math.floor((abs % 86400) / 3600)
  const minutes = Math.floor((abs % 3600) / 60)
  const seconds = abs % 60
  const pad = (n: number) => String(n).padStart(2, '0')

  if (days > 0) {
    return `${days}d ${pad(hours)}:${pad(minutes)}:${pad(seconds)}`
  }
  return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`
}

export function MacroCountdownRibbon() {
  const [event, setEvent] = useState<MacroEventPayload | null>(null)
  const [nowMs, setNowMs] = useState<number>(() => Date.now())
  const [dismissed, setDismissed] = useState<boolean>(() => {
    try {
      return typeof window !== 'undefined' && window.sessionStorage.getItem(DISMISS_STORAGE_KEY) === '1'
    } catch {
      return false
    }
  })

  const fetchNextMacro = useCallback(async () => {
    try {
      const res = await apiFetch('/api/calendar/next-macro')
      if (!res.ok) return
      const data = await res.json()
      if (data?.ok && data?.event && typeof data.event.timestampMs === 'number') {
        setEvent(data.event)
        setNowMs(Date.now())
      }
    } catch {
      // Silent retry on next poll interval
    }
  }, [])

  useEffect(() => {
    if (dismissed) return
    void fetchNextMacro()
    const pollTimer = window.setInterval(() => {
      void fetchNextMacro()
    }, POLL_INTERVAL_MS)
    return () => window.clearInterval(pollTimer)
  }, [dismissed, fetchNextMacro])

  useEffect(() => {
    if (dismissed || !event) return
    const tickTimer = window.setInterval(() => {
      const current = Date.now()
      setNowMs(current)
      // Once the 15-minute post-release window closes, immediately fetch the next event
      if (Math.round((event.timestampMs - current) / 1000) < -900) {
        void fetchNextMacro()
      }
    }, 1000)
    return () => window.clearInterval(tickTimer)
  }, [dismissed, event, fetchNextMacro])

  if (dismissed || !event) {
    return null
  }

  const secondsUntil = Math.round((event.timestampMs - nowMs) / 1000)
  const freezeActive = secondsUntil <= 0 && secondsUntil >= -900
  const freezeArmed = secondsUntil > 0 && secondsUntil <= 3600
  const statusLabel = freezeActive
    ? 'Guarded Freeze Active'
    : freezeArmed
      ? 'Guarded Freeze Armed'
      : 'Scheduled Macro Watch'
  const isElevated = freezeActive || freezeArmed

  const handleDismiss = () => {
    setDismissed(true)
    try {
      window.sessionStorage.setItem(DISMISS_STORAGE_KEY, '1')
    } catch {
      // Ignore storage errors
    }
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="h-[30px] px-3 sm:px-4 bg-[#0D0D10] border-b border-white/[0.06] text-xs text-[#A1A1AA] flex items-center justify-between gap-2 shrink-0 select-none overflow-hidden"
    >
      <div className="flex items-center gap-2 min-w-0 truncate">
        <span
          className={cn(
            'w-1.5 h-1.5 rounded-full shrink-0',
            isElevated ? 'bg-[#E4E4E7] animate-pulse' : 'bg-[#52525B]'
          )}
          aria-hidden="true"
        />

        <span className="text-[#E4E4E7] font-medium truncate">
          {event.title}
        </span>

        {secondsUntil > 0 ? (
          <span className="shrink-0 text-[#A1A1AA]">
            in{' '}
            <span className="font-mono tabular-nums text-[#F4F4F5] font-medium">
              {formatCountdown(secondsUntil)}
            </span>
          </span>
        ) : (
          <span className="shrink-0 font-mono tabular-nums text-[#F4F4F5] font-medium">
            LIVE {formatCountdown(secondsUntil)}
          </span>
        )}

        <span className="text-[#52525B] shrink-0" aria-hidden="true">
          ·
        </span>

        <span
          className={cn(
            'truncate',
            isElevated ? 'text-[#E4E4E7] font-medium' : 'text-[#A1A1AA]'
          )}
        >
          {statusLabel}
        </span>
      </div>

      <button
        type="button"
        onClick={handleDismiss}
        aria-label="Dismiss macro countdown ribbon"
        title="Dismiss for this session"
        className="shrink-0 p-1 rounded text-[#71717A] hover:text-[#E4E4E7] hover:bg-white/[0.05] transition-colors"
      >
        <PiX size={12} />
      </button>
    </div>
  )
}
