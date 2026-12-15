import { useCallback, useEffect, useState } from 'react'
import { PiArrowsClockwise, PiCheckCircle, PiWarningCircle } from 'react-icons/pi'
import {
  disconnectOAuthBrokerApi,
  getBrokerConnections,
  startOAuthBrokerConnect,
  toggleOAuthBroker,
} from '@/lib/api'
import { showToast } from '@/stores/useToastStore'
import {
  CTraderLogo,
  CTRADER_SUPPORTED_BROKERS,
} from '@/components/brand/BrokerAndMarketIcons'
import { NativeBridgeSection } from '@/components/settings/NativeBridgeSection'

interface PublicOAuthBrokerSummary {
  provider: 'ctrader' | 'tradovate'
  name: string
  markets: string
  supportedBrokers: string
  serverConfigured: boolean
  redirectUri: string
  requiredEnvVars: string[]
  connected: boolean
  enabled: boolean
  environment: 'demo' | 'live'
  status: 'disconnected' | 'connected' | 'expired' | 'error'
  accountId: string | null
  accountLabel: string | null
  tokenExpiresAt: number | null
  lastError: string | null
  updatedAt: number | null
}

export function BrokerIntegrationsSection({ visible }: { visible: boolean }) {
  const [loading, setLoading] = useState(false)
  const [ctrader, setCtrader] = useState<PublicOAuthBrokerSummary | null>(null)
  const [busy, setBusy] = useState(false)
  const [envChoice, setEnvChoice] = useState<'demo' | 'live'>('demo')
  const [error, setError] = useState<string | null>(null)

  const loadConnections = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = (await getBrokerConnections()) as {
        oauthConnections?: PublicOAuthBrokerSummary[]
      }
      const list = Array.isArray(res?.oauthConnections) ? res.oauthConnections : []
      const ct = list.find((b) => b.provider === 'ctrader') || null
      setCtrader(ct)
      if (ct?.environment === 'live' || ct?.environment === 'demo') {
        setEnvChoice(ct.environment)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load broker connection status.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (visible) {
      void loadConnections()
    }
  }, [visible, loadConnections])

  if (!visible) return null

  const isConnected = Boolean(ctrader?.connected || ctrader?.status === 'connected')
  const isRoutingEnabled = Boolean(ctrader?.enabled)

  const handleConnect = async () => {
    setBusy(true)
    setError(null)
    try {
      const res = (await startOAuthBrokerConnect('ctrader', envChoice)) as {
        authorizeUrl?: string
        authUrl?: string
        url?: string
        error?: string
      }
      const targetUrl = res?.authorizeUrl || res?.authUrl || res?.url
      if (!targetUrl) {
        throw new Error(res?.error || 'Could not start cTrader OAuth flow.')
      }
      window.location.href = targetUrl
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to start cTrader OAuth.'
      setError(msg)
      showToast('Connection failed', msg, 'error')
      setBusy(false)
    }
  }

  const handleToggleRouting = async () => {
    setBusy(true)
    try {
      await toggleOAuthBroker('ctrader', !isRoutingEnabled)
      showToast(
        !isRoutingEnabled ? 'cTrader Routing Enabled' : 'cTrader Routing Paused',
        !isRoutingEnabled
          ? 'TRAXO will now route trades directly to your cTrader account.'
          : 'Live broker routing paused.',
        'success'
      )
      await loadConnections()
    } catch (err) {
      showToast(
        'Update failed',
        err instanceof Error ? err.message : 'Unable to toggle cTrader routing.',
        'error'
      )
    } finally {
      setBusy(false)
    }
  }

  const handleDisconnect = async () => {
    setBusy(true)
    try {
      await disconnectOAuthBrokerApi('ctrader')
      showToast('cTrader Disconnected', 'Your cTrader account has been unlinked.', 'info')
      await loadConnections()
    } catch (err) {
      showToast(
        'Disconnect failed',
        err instanceof Error ? err.message : 'Unable to disconnect cTrader.',
        'error'
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-8">
      {/* cTrader Primary Headline — No Colored Cards, Clean Floating Layout */}
      <div className="pb-6 border-b border-white/[0.08] space-y-5">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <CTraderLogo className="w-10 h-10 shrink-0" />
            <div>
              <div className="flex items-center gap-2.5 flex-wrap">
                <h2 className="text-lg font-semibold tracking-tight bg-gradient-to-b from-white via-[#E4E4E7] to-[#9CA3AF] bg-clip-text text-transparent">
                  cTrader Open API
                </h2>
                {isConnected ? (
                  <span className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[#E4E4E7]">
                    <PiCheckCircle className="w-3.5 h-3.5 text-[#D4D4D8]" />
                    Connected
                  </span>
                ) : (
                  <span className="text-[11.5px] text-[#71717A]">Not connected</span>
                )}
              </div>
              <p className="text-xs text-[#8E8E93] mt-0.5">
                Official OAuth 2.0 connection — TRAXO&apos;s direct live &amp; demo broker engine. No
                passwords stored.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void loadConnections()}
            disabled={loading}
            className="p-2 text-[#8E8E93] hover:text-white transition-colors"
            title="Refresh status"
          >
            <PiArrowsClockwise className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>

        {error && (
          <div className="flex items-center gap-2 text-xs text-rose-400">
            <PiWarningCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {isConnected ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 py-3 border-y border-white/[0.06] text-xs">
              <div>
                <span className="text-[#71717A]">Account: </span>
                <span className="font-mono text-[#E4E4E7]">
                  {ctrader?.accountLabel || ctrader?.accountId || 'cTrader Linked'}
                </span>
              </div>
              <div>
                <span className="text-[#71717A]">Auto-Routing: </span>
                <span className={isRoutingEnabled ? 'text-[#F4F4F5] font-medium' : 'text-[#71717A]'}>
                  {isRoutingEnabled ? 'ACTIVE' : 'PAUSED'}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                data-traxo-guide="ctrader-connect-btn"
                onClick={handleToggleRouting}
                disabled={busy}
                className="h-9 px-4 rounded-full bg-[#F4F4F5] text-[#09090B] text-xs font-semibold hover:bg-white transition-colors disabled:opacity-50"
              >
                {isRoutingEnabled ? 'Pause Routing' : 'Resume Routing'}
              </button>
              <button
                type="button"
                onClick={handleDisconnect}
                disabled={busy}
                className="h-9 px-4 rounded-full border border-white/[0.14] text-xs font-medium text-[#A1A1AA] hover:text-rose-400 hover:border-white/[0.20] transition-colors disabled:opacity-50"
              >
                Disconnect
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
            <div className="inline-flex items-center gap-1 border border-white/[0.1] rounded-full p-0.5">
              <button
                type="button"
                onClick={() => setEnvChoice('demo')}
                className={`px-3.5 py-1.5 rounded-full text-xs font-medium transition-colors ${
                  envChoice === 'demo' ? 'bg-[#F4F4F5] text-[#09090B]' : 'text-[#A1A1AA] hover:text-white'
                }`}
              >
                DEMO
              </button>
              <button
                type="button"
                onClick={() => setEnvChoice('live')}
                className={`px-3.5 py-1.5 rounded-full text-xs font-medium transition-colors ${
                  envChoice === 'live' ? 'bg-[#F4F4F5] text-[#09090B]' : 'text-[#A1A1AA] hover:text-white'
                }`}
              >
                LIVE
              </button>
            </div>

            <button
              type="button"
              data-traxo-guide="ctrader-connect-btn"
              onClick={handleConnect}
              disabled={busy}
              className="h-10 px-6 rounded-full bg-[#F4F4F5] text-[#09090B] text-xs font-semibold hover:bg-white transition-colors disabled:opacity-50"
            >
              {busy ? 'Redirecting to cTrader…' : `Connect cTrader (${envChoice.toUpperCase()})`}
            </button>
          </div>
        )}
      </div>

      {/* TRAXO Native Bridge (cTrader Cloud cBot & MT5 EA — Zero External API Blocks) */}
      <NativeBridgeSection />

      {/* Supported Brokers Under cTrader — Clean 1-Row List with Real Full-Color Broker Logos */}
      <div className="space-y-3">
        <div className="space-y-1">
          <div className="text-[11px] font-medium uppercase tracking-[0.14em] text-[#71717A]">
            Supported Brokers via cTrader
          </div>
          <p className="text-xs text-[#8E8E93]">
            Any broker supporting cTrader connects directly through your cTrader ID. Select your
            broker inside cTrader, then tap Connect above.
          </p>
        </div>

        <div className="divide-y divide-white/[0.06] border-y border-white/[0.07]">
          {CTRADER_SUPPORTED_BROKERS.map((broker) => (
            <button
              key={broker.id}
              type="button"
              onClick={() => {
                if (!isConnected && !busy) {
                  void handleConnect()
                }
              }}
              className="w-full py-3.5 px-1 flex items-center justify-between gap-3 text-left hover:bg-white/[0.02] transition-colors"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                {broker.renderIcon('w-7 h-7 shrink-0')}
                <div className="min-w-0">
                  <div className="text-sm font-medium text-[#F4F4F5]">{broker.name}</div>
                  <div className="text-xs text-[#71717A] truncate">{broker.tagline}</div>
                </div>
              </div>
              <span className="text-[11px] text-[#8E8E93] shrink-0">
                {isConnected ? 'Supported' : 'Connect via cTrader →'}
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
