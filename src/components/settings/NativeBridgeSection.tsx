import { useCallback, useEffect, useState } from 'react'
import { PiArrowsClockwise, PiCheck, PiCopy, PiKey, PiPlugsConnected } from 'react-icons/pi'
import { apiFetch } from '@/lib/api'
import { showToast } from '@/stores/useToastStore'

interface BridgeStatus {
  configured: boolean
  online: boolean
  enabled: boolean
  keyPrefix: string | null
  platform: string | null
  brokerName: string | null
  accountLogin: string | null
  environment: string | null
  balance: number | null
  equity: number | null
  currency: string
  leverage: number | null
  openPositionsCount: number
  lastSeenAt: number | null
}

export function NativeBridgeSection() {
  const [status, setStatus] = useState<BridgeStatus | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [freshKey, setFreshKey] = useState<string | null>(null)
  const [copiedKey, setCopiedKey] = useState(false)

  const loadStatus = useCallback(async () => {
    try {
      setLoading(true)
      const res = await apiFetch('/api/bridge/status')
      const data = await res.json().catch(() => null)
      if (data?.ok && data.bridge) {
        setStatus(data.bridge)
      }
    } catch {
      // Non-fatal
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadStatus()
  }, [loadStatus])

  const handleGenerateKey = async () => {
    setBusy(true)
    try {
      const res = await apiFetch('/api/bridge/key/generate', { method: 'POST' })
      const data = await res.json().catch(() => null)
      if (!res.ok || !data?.ok || !data.bridgeKey) {
        throw new Error(data?.error || 'Could not generate Bridge Key.')
      }
      setFreshKey(String(data.bridgeKey))
      setStatus(data.bridge)
      showToast('TRAXO Bridge Key Generated', 'Copy and paste it into your cTrader cBot or MT5 EA.', 'success')
    } catch (err) {
      showToast('Error', err instanceof Error ? err.message : 'Failed to generate key', 'error')
    } finally {
      setBusy(false)
    }
  }

  const handleToggle = async () => {
    if (!status) return
    setBusy(true)
    try {
      const next = !status.enabled
      const res = await apiFetch('/api/bridge/toggle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled: next }),
      })
      const data = await res.json().catch(() => null)
      if (!res.ok || !data?.ok) {
        throw new Error(data?.error || 'Could not update bridge state.')
      }
      setStatus(data.bridge)
      showToast(next ? 'Bridge Routing Resumed' : 'Bridge Routing Paused', next ? 'Approved signals will queue for your cBot/EA.' : 'No new signals will queue for your cBot/EA.', 'info')
    } catch (err) {
      showToast('Error', err instanceof Error ? err.message : 'Toggle failed', 'error')
    } finally {
      setBusy(false)
    }
  }

  const handleCopy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopiedKey(true)
      setTimeout(() => setCopiedKey(false), 1800)
      showToast('Copied', 'Bridge Key copied to clipboard.', 'success')
    } catch {
      showToast('Copy failed', 'Select and copy the key manually.', 'info')
    }
  }

  const platformLabel =
    status?.platform === 'mt5_ea' || status?.platform === 'mt5'
      ? 'MT5 Expert Advisor'
      : status?.platform === 'ctrader_cbot' || status?.platform === 'ctrader'
        ? 'cTrader Cloud cBot'
        : 'cTrader Cloud cBot / MT5 EA'

  return (
    <div className="space-y-4 pt-6 border-t border-white/[0.08]">
      <div className="flex items-start justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <PiPlugsConnected className="w-4 h-4 text-[#E4E4E7]" />
            <span className="text-sm font-semibold text-[#F4F4F5]">
              TRAXO Native Bridge (cTrader Cloud &amp; MT5 EA)
            </span>
          </div>
          <p className="text-xs text-[#8E8E93] leading-relaxed">
            Execute directly inside <strong>FxPro LIVE</strong>, <strong>Exness LIVE/Cent</strong>,
            HFM, or any cTrader/MT5 broker with zero external API blocks. Paste your Bridge Key
            into the cBot or MT5 EA and start.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadStatus()}
          disabled={loading}
          className="p-2 text-[#71717A] hover:text-white transition-colors shrink-0"
          aria-label="Refresh bridge status"
        >
          <PiArrowsClockwise className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {/* Monochrome Live Status Strip */}
      <div className="py-3 border-y border-white/[0.06] flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2">
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              status?.online ? 'bg-[#F4F4F5]' : 'bg-[#52525B]'
            }`}
          />
          <span className="text-[#E4E4E7] font-medium">
            {status?.online
              ? `ONLINE · ${status.brokerName || platformLabel}${status.accountLogin ? ` #${status.accountLogin}` : ''}`
              : status?.configured
                ? 'STANDBY · Waiting for cBot / MT5 EA heartbeat'
                : 'Not configured'}
          </span>
        </div>

        {status?.online && status.balance != null && (
          <div className="font-mono text-[#D4D4D8] tabular-nums">
            Bal ${status.balance.toFixed(2)} · Eq ${(status.equity ?? status.balance).toFixed(2)}{' '}
            {status.currency} · {status.openPositionsCount} open
          </div>
        )}
      </div>

      {/* Freshly Generated Bridge Key Banner (shown once right after generation) */}
      {freshKey && (
        <div className="p-3.5 rounded-xl bg-[#111114] border border-white/[0.14] space-y-2">
          <div className="text-[11px] uppercase tracking-[0.12em] text-[#A1A1AA]">
            Your Personal TRAXO Bridge Key (copy now — shown once)
          </div>
          <div className="flex items-center gap-2">
            <code className="flex-1 text-xs font-mono text-[#FAFAFA] break-all select-all">
              {freshKey}
            </code>
            <button
              type="button"
              onClick={() => void handleCopy(freshKey)}
              className="h-8 px-3 rounded-lg bg-[#F4F4F5] text-[#09090B] text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-white transition-colors shrink-0"
            >
              {copiedKey ? <PiCheck className="w-3.5 h-3.5" /> : <PiCopy className="w-3.5 h-3.5" />}
              <span>{copiedKey ? 'Copied' : 'Copy'}</span>
            </button>
          </div>
        </div>
      )}

      {/* Key Prefix + Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-xs text-[#8E8E93] font-mono">
          {status?.keyPrefix ? `Active Key: ${status.keyPrefix}` : 'No Bridge Key generated yet'}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {status?.configured && (
            <button
              type="button"
              onClick={() => void handleToggle()}
              disabled={busy}
              className="h-9 px-4 rounded-full border border-white/[0.14] text-xs font-medium text-[#E4E4E7] hover:border-white/[0.3] transition-colors disabled:opacity-50"
            >
              {status.enabled ? 'Pause Bridge' : 'Resume Bridge'}
            </button>
          )}
          <button
            type="button"
            onClick={() => void handleGenerateKey()}
            disabled={busy}
            className="h-9 px-4 rounded-full bg-[#F4F4F5] text-[#09090B] text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-white transition-colors disabled:opacity-50"
          >
            <PiKey className="w-3.5 h-3.5" />
            <span>{status?.configured ? 'Rotate Bridge Key' : 'Generate Bridge Key'}</span>
          </button>
        </div>
      </div>

      {/* Bridge Downloads (Stage 2 & Stage 3 files served directly from /bridges/) */}
      <div className="flex flex-wrap items-center gap-3 pt-1 text-xs">
        <a
          href="/bridges/TRAXO_Bridge.cs"
          download="TRAXO_Bridge.cs"
          className="px-3 py-1.5 rounded-lg bg-[#18181B] border border-white/[0.10] hover:border-white/[0.24] text-[#E4E4E7] transition-colors"
        >
          Download cTrader Cloud cBot (.cs)
        </a>
        <a
          href="/bridges/TRAXO_Bridge.mq5"
          download="TRAXO_Bridge.mq5"
          className="px-3 py-1.5 rounded-lg bg-[#18181B] border border-white/[0.10] hover:border-white/[0.24] text-[#E4E4E7] transition-colors"
        >
          Download MT5 Expert Advisor (.mq5)
        </a>
      </div>
    </div>
  )
}
