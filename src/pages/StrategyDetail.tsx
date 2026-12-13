import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router'
import { PiArrowLeft } from 'react-icons/pi'
import { collection, getDocs, limit, orderBy, query } from 'firebase/firestore'
import { db } from '@/lib/firebase'
import { apiFetch } from '@/lib/api'
import {
  TRAXO_STRATEGIES,
  TRAXO_STRATEGY_MAP,
  normalizeTraxoStrategyId,
  type TraxoCatalogStrategyId,
} from '@/lib/traxoStrategies'
import { useAuthStore } from '@/stores/useAuthStore'
import { useOnboardingStore } from '@/stores/useOnboardingStore'
import { useTradingContextStore } from '@/stores/useTradingContextStore'

const LEGACY_NAMES: Record<string, string> = {
  'wick-rejection': 'Wick Rejection',
  'supply-demand': 'Supply & Demand',
  'trend-following': 'Trend Following',
  breakout: 'Breakout',
  'order-block': 'Order Block',
}

interface UnifiedStrategyTrade {
  id: string
  symbol: string
  action: string
  strategy: string
  outcome: 'win' | 'loss' | 'breakeven' | 'open'
  pnlUsd: number
  timestampMs: number
}

function toMs(raw: unknown): number {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) {
    return raw > 1e12 ? raw : raw * 1000
  }
  if (raw && typeof raw === 'object') {
    const obj = raw as Record<string, any>
    if (typeof obj.toMillis === 'function') {
      const m = Number(obj.toMillis())
      if (Number.isFinite(m) && m > 0) return m
    }
    const sec = obj.seconds ?? obj._seconds
    if (typeof sec === 'number' && Number.isFinite(sec) && sec > 0) return sec * 1000
  }
  if (typeof raw === 'string' && raw.trim()) {
    const p = Date.parse(raw)
    if (Number.isFinite(p) && p > 0) return p
  }
  return 0
}

function resolvePnlUsd(raw: Record<string, any>): number {
  for (const k of ['realizedPnlUsd', 'realized_pnl_usd', 'pnlUsd', 'pnlDollar', 'netPnl', 'pnl']) {
    const n = Number(raw[k])
    if (raw[k] !== undefined && raw[k] !== null && Number.isFinite(n)) {
      return n
    }
  }
  const pnlR = Number(raw.pnlR ?? raw.realizedR ?? raw.realized_r)
  const riskAmt = Number(raw.riskAmount ?? raw.riskAmountUsd ?? raw.risk_amount_usd)
  if (Number.isFinite(pnlR) && Number.isFinite(riskAmt) && riskAmt > 0) {
    return Number((pnlR * riskAmt).toFixed(2))
  }
  return 0
}

function resolveOutcome(raw: Record<string, any>, pnlUsd: number): 'win' | 'loss' | 'breakeven' | 'open' {
  const out = String(raw.outcome || '').trim().toLowerCase()
  if (out === 'win' || out === 'won') return 'win'
  if (out === 'loss' || out === 'lost') return 'loss'
  if (out === 'breakeven' || out === 'be') return 'breakeven'

  const st = String(raw.status || '').trim().toUpperCase()
  if (st === 'WIN_TP1' || st === 'WIN_TP2' || st === 'WIN_TP1_BE') return 'win'
  if (st === 'LOSS_SL') return 'loss'
  if (st === 'OPEN' || st === 'PENDING' || st === 'PARTIAL_TP1') return 'open'
  if (st === 'CLOSED_MANUAL' || st === 'CLOSED') {
    if (pnlUsd > 0.005) return 'win'
    if (pnlUsd < -0.005) return 'loss'
    return 'breakeven'
  }

  if (pnlUsd > 0.005) return 'win'
  if (pnlUsd < -0.005) return 'loss'
  return 'open'
}

export default function StrategyDetail() {
  const { strategyId, id } = useParams<{ strategyId?: string; id?: string }>()
  const uid = useAuthStore((s) => s.user?.id ?? null)
  const { selectedStrategyIds, toggleSelectedStrategy } = useOnboardingStore()
  const storeJournal = useTradingContextStore((s) => s.journal)

  const [remoteTrades, setRemoteTrades] = useState<UnifiedStrategyTrade[]>([])
  const [loadingHistory, setLoadingHistory] = useState(false)

  // Fetch complete account history (Firestore journal_v2 + Paper trades) on mount so we NEVER show only 1 day
  useEffect(() => {
    if (!uid) return
    let active = true
    setLoadingHistory(true)

    const loadAll = async () => {
      const merged = new Map<string, UnifiedStrategyTrade>()

      const upsert = (raw: Record<string, any>, fallbackId: string) => {
        const tradeId = String(raw.tradeId || raw.id || fallbackId).trim()
        if (!tradeId) return
        const strat = String(
          raw.strategyId || raw.strategy_id || raw.strategy || raw.strategyLabel || raw.strategy_label || ''
        ).trim()
        const pnlUsd = resolvePnlUsd(raw)
        const outcome = resolveOutcome(raw, pnlUsd)
        const timestampMs =
          toMs(raw.closedAt ?? raw.closed_at) ||
          toMs(raw.createdAt ?? raw.created_at) ||
          toMs(raw.openedAt ?? raw.opened_at) ||
          toMs(raw.timestamp)

        const prev = merged.get(tradeId)
        if (!prev || (prev.outcome === 'open' && outcome !== 'open') || (prev.pnlUsd === 0 && pnlUsd !== 0)) {
          merged.set(tradeId, {
            id: tradeId,
            symbol: String(raw.symbol || 'UNKNOWN').toUpperCase(),
            action: String(raw.action || raw.direction || 'BUY').toUpperCase(),
            strategy: strat,
            outcome,
            pnlUsd,
            timestampMs,
          })
        }
      }

      // 1. Firestore users/{uid}/journal_v2 (full account history up to 2,500 records)
      try {
        const q = query(
          collection(db, 'users', uid, 'journal_v2'),
          orderBy('createdAt', 'desc'),
          limit(2500)
        )
        const snap = await getDocs(q)
        snap.forEach((docSnap) => upsert(docSnap.data() as Record<string, any>, docSnap.id))
      } catch {
        // Fallback without orderBy in case index/field differs
        try {
          const snap = await getDocs(query(collection(db, 'users', uid, 'journal_v2'), limit(2500)))
          snap.forEach((docSnap) => upsert(docSnap.data() as Record<string, any>, docSnap.id))
        } catch {}
      }

      // 2. Backend Paper v2 full trade ledger
      try {
        const resp = await apiFetch(`/api/paper/trades?uid=${encodeURIComponent(uid)}&limit=1000`)
        if (resp.ok) {
          const data = await resp.json().catch(() => null)
          const arr = Array.isArray(data) ? data : Array.isArray(data?.trades) ? data.trades : []
          for (const t of arr) {
            if (t && typeof t === 'object') {
              upsert(t as Record<string, any>, String(t.id || Math.random()))
            }
          }
        }
      } catch {}

      if (active) {
        setRemoteTrades(Array.from(merged.values()))
        setLoadingHistory(false)
      }
    }

    void loadAll()
    return () => {
      active = false
    }
  }, [uid])

  const resolvedStrategy = useMemo(() => {
    const raw = String(strategyId || id || '').trim()
    const normalized = normalizeTraxoStrategyId(raw)
    if (normalized && TRAXO_STRATEGY_MAP[normalized]) {
      return {
        id: normalized as TraxoCatalogStrategyId,
        name: TRAXO_STRATEGY_MAP[normalized].name,
      }
    }
    const found = TRAXO_STRATEGIES.find((s) => s.id === raw || s.snakeId === raw)
    if (found) {
      return { id: found.id, name: found.name }
    }
    if (LEGACY_NAMES[raw]) {
      return { id: raw as any, name: LEGACY_NAMES[raw] }
    }
    return null
  }, [strategyId, id])

  const accountHistory = useMemo(() => {
    if (!resolvedStrategy) return []
    const targetNorm = normalizeTraxoStrategyId(resolvedStrategy.id)
    const targetLower = resolvedStrategy.name.toLowerCase()

    const byId = new Map<string, UnifiedStrategyTrade>()
    for (const r of remoteTrades) {
      byId.set(r.id, r)
    }
    for (const entry of storeJournal) {
      const tradeId = String(entry.id || '')
      if (!tradeId || byId.has(tradeId)) continue
      const pnlUsd = resolvePnlUsd(entry as Record<string, any>)
      byId.set(tradeId, {
        id: tradeId,
        symbol: String(entry.symbol || 'UNKNOWN').toUpperCase(),
        action: String(entry.action || 'BUY').toUpperCase(),
        strategy: String(entry.strategy || ''),
        outcome: resolveOutcome(entry as Record<string, any>, pnlUsd),
        pnlUsd,
        timestampMs: toMs(entry.createdAt),
      })
    }

    return Array.from(byId.values())
      .filter((item) => {
        const entryNorm = normalizeTraxoStrategyId(item.strategy)
        if (targetNorm && entryNorm === targetNorm) return true
        return item.strategy.toLowerCase() === targetLower
      })
      .sort((a, b) => b.timestampMs - a.timestampMs)
  }, [remoteTrades, storeJournal, resolvedStrategy])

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
  const wins = accountHistory.filter((t) => t.outcome === 'win').length
  const losses = accountHistory.filter((t) => t.outcome === 'loss').length
  const resolvedCount = wins + losses
  const winRate = resolvedCount > 0 ? ((wins / resolvedCount) * 100).toFixed(1) : '—'
  const netPnl = accountHistory.reduce((sum, t) => sum + (Number.isFinite(t.pnlUsd) ? t.pnlUsd : 0), 0)

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-8">
      <Link
        to="/strategies"
        className="inline-flex items-center gap-2 text-xs font-medium text-[#A1A1AA] hover:text-white transition-colors"
      >
        <PiArrowLeft className="w-4 h-4" />
        Back to Strategies
      </Link>

      {/* Clean Floating Header — Strategy Name Only */}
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

      {/* Monochrome Summary Strip */}
      {accountHistory.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pb-2 border-b border-white/[0.06]">
          <div>
            <div className="text-[11px] uppercase tracking-[0.1em] text-[#71717A]">Trades</div>
            <div className="text-lg font-mono font-semibold text-[#F4F4F5] mt-0.5">
              {accountHistory.length}
            </div>
          </div>
          <div>
            <div className="text-[11px] uppercase tracking-[0.1em] text-[#71717A]">Wins / Losses</div>
            <div className="text-lg font-mono font-semibold text-[#F4F4F5] mt-0.5">
              {wins}W / {losses}L
            </div>
          </div>
          <div>
            <div className="text-[11px] uppercase tracking-[0.1em] text-[#71717A]">Win Rate</div>
            <div className="text-lg font-mono font-semibold text-[#F4F4F5] mt-0.5">
              {winRate === '—' ? '—' : `${winRate}%`}
            </div>
          </div>
          <div>
            <div className="text-[11px] uppercase tracking-[0.1em] text-[#71717A]">Net P&amp;L</div>
            <div
              className={`text-lg font-mono font-semibold mt-0.5 ${
                netPnl > 0 ? 'text-[#34D399]' : netPnl < 0 ? 'text-[#F87171]' : 'text-[#F4F4F5]'
              }`}
            >
              {netPnl >= 0 ? '+' : '-'}${Math.abs(netPnl).toFixed(2)}
            </div>
          </div>
        </div>
      )}

      {/* Personal Account Full History for This Strategy */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-medium uppercase tracking-[0.14em] text-[#71717A]">
            Full Account History ({accountHistory.length})
          </span>
          {loadingHistory && (
            <span className="text-[11px] text-[#71717A]">Syncing full history…</span>
          )}
        </div>

        {accountHistory.length === 0 && !loadingHistory ? (
          <div className="py-14 text-center border-y border-white/[0.06] space-y-1.5">
            <div className="text-sm font-medium text-[#D4D4D8]">No history for now</div>
            <p className="text-xs text-[#71717A]">
              Trades executed by {resolvedStrategy.name} on your account will appear here automatically.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-white/[0.06] border-y border-white/[0.07]">
            {accountHistory.map((trade) => {
              const dt = trade.timestampMs
                ? new Date(trade.timestampMs).toLocaleDateString(undefined, {
                    year: 'numeric',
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
                    <span className="text-xs font-mono text-[#A1A1AA]">{trade.action}</span>
                    <span className="text-xs text-[#71717A] truncate">{dt}</span>
                  </div>

                  <div className="flex items-center gap-3 shrink-0 font-mono text-xs sm:text-sm">
                    <span className="uppercase text-[11px] text-[#71717A]">{trade.outcome}</span>
                    <span
                      className={
                        trade.pnlUsd > 0
                          ? 'text-[#34D399] font-medium'
                          : trade.pnlUsd < 0
                            ? 'text-[#F87171] font-medium'
                            : 'text-[#A1A1AA]'
                      }
                    >
                      {trade.pnlUsd >= 0 ? '+' : '-'}${Math.abs(trade.pnlUsd).toFixed(2)}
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
