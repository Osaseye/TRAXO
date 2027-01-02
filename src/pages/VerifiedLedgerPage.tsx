import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  PiArrowClockwise,
  PiDownloadSimple,
  PiFileCsv,
  PiPrinter,
  PiShieldCheck,
  PiSpinnerGap,
} from 'react-icons/pi'
import { apiFetch } from '@/lib/api'
import { cn } from '@/lib/utils'

type VenueTier = 'paper' | 'demo' | 'live'
type PeriodOption = '7' | '30' | '90' | 'all'

interface VerifiedLedgerRow {
  dealId: string
  timestampMs: number
  timestampUtc: string
  venueTier: VenueTier
  broker: string
  symbol: string
  side: 'BUY' | 'SELL'
  lots: number
  requestedPrice: number | null
  filledPrice: number | null
  exitPrice: number | null
  feesUsd: number
  netPnlUsd: number
  strategy: string
}

interface TearSheetMetrics {
  dealCount: number
  wins: number
  losses: number
  breakeven: number
  winRatePct: number
  grossProfit: number
  grossLoss: number
  netPnl: number
  totalFees: number
  profitFactor: number | '∞'
  maxDrawdownUsd: number
  expectancyUsd: number
  periodStart: string | null
  periodEnd: string | null
}

interface ExecutionQualityRow {
  brokerLabel: string
  symbol: string
  fills: number
  attempts: number
  avgLatencyMs: number
  avgSpreadPips: number | null
  avgSlippagePips: number | null
  fillSuccessRatePct: number
}

interface TierLedgerBucket {
  venueTier: VenueTier
  metrics: TearSheetMetrics
  rows: VerifiedLedgerRow[]
}

interface VerifiedLedgerResponse {
  ok: boolean
  periodDays: number
  generatedAt: string
  tiers: {
    paper: TierLedgerBucket
    demo: TierLedgerBucket
    live: TierLedgerBucket
  }
  executionQuality: ExecutionQualityRow[]
  error?: string
}

const PERIOD_OPTIONS: Array<{ value: PeriodOption; label: string }> = [
  { value: '7', label: '7D' },
  { value: '30', label: '30D' },
  { value: '90', label: '90D' },
  { value: 'all', label: 'ALL' },
]

const TIER_META: Record<VenueTier, { tabLabel: string; badge: string; description: string }> = {
  paper: {
    tabLabel: 'Paper',
    badge: 'PAPER',
    description: 'Simulated TRAXO Paper engine executions. Strictly isolated from broker accounts.',
  },
  demo: {
    tabLabel: 'Broker Demo',
    badge: 'BROKER DEMO',
    description: 'Verified broker demo fills & closed deals. Never mixed with paper or live capital.',
  },
  live: {
    tabLabel: 'Broker Live',
    badge: 'BROKER LIVE',
    description: 'Verified real-money broker executions & closed deals. Strictly isolated venue tier.',
  },
}

const EMPTY_METRICS: TearSheetMetrics = {
  dealCount: 0,
  wins: 0,
  losses: 0,
  breakeven: 0,
  winRatePct: 0,
  grossProfit: 0,
  grossLoss: 0,
  netPnl: 0,
  totalFees: 0,
  profitFactor: 0,
  maxDrawdownUsd: 0,
  expectancyUsd: 0,
  periodStart: null,
  periodEnd: null,
}

function formatSignedUsd(value: number): string {
  const abs = Math.abs(value).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
  if (value > 0.005) return `+$${abs}`
  if (value < -0.005) return `-$${abs}`
  return `$0.00`
}

function formatUsd(value: number): string {
  return `$${Math.abs(value).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`
}

function formatPrice(value: number | null, symbol: string): string {
  if (value == null || !Number.isFinite(value)) return '—'
  const upper = symbol.toUpperCase()
  const decimals = upper.includes('JPY') ? 3 : upper.startsWith('XAU') || upper.startsWith('XAG') ? 2 : 5
  return value.toFixed(decimals)
}

function formatUtcTimestamp(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return d.toISOString().replace('T', ' ').slice(0, 16) + ' UTC'
}

function formatShortDate(iso: string | null): string {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toISOString().slice(0, 10)
}

function renderTearSheetPngCard(params: {
  tier: VenueTier
  periodLabel: string
  metrics: TearSheetMetrics
  generatedAt: string
}): string {
  const { tier, periodLabel, metrics, generatedAt } = params
  const width = 1200
  const height = 630
  const dpr = 2

  const canvas = document.createElement('canvas')
  canvas.width = width * dpr
  canvas.height = height * dpr
  const ctx = canvas.getContext('2d')
  if (!ctx) {
    throw new Error('Canvas 2D context unavailable')
  }
  ctx.scale(dpr, dpr)

  // Obsidian background
  ctx.fillStyle = '#09090B'
  ctx.fillRect(0, 0, width, height)

  // Subtle architectural grid lines
  ctx.strokeStyle = 'rgba(255,255,255,0.03)'
  ctx.lineWidth = 1
  for (let x = 60; x < width; x += 60) {
    ctx.beginPath()
    ctx.moveTo(x, 0)
    ctx.lineTo(x, height)
    ctx.stroke()
  }
  for (let y = 60; y < height; y += 60) {
    ctx.beginPath()
    ctx.moveTo(0, y)
    ctx.lineTo(width, y)
    ctx.stroke()
  }

  // Outer card frame
  ctx.fillStyle = '#111114'
  ctx.strokeStyle = 'rgba(255,255,255,0.10)'
  ctx.lineWidth = 1.5
  ctx.beginPath()
  ctx.roundRect(36, 36, width - 72, height - 72, 16)
  ctx.fill()
  ctx.stroke()

  // Top header row
  ctx.fillStyle = '#FAFAFA'
  ctx.font = '700 26px "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace'
  ctx.fillText('TRAXO', 76, 102)

  ctx.fillStyle = '#71717A'
  ctx.font = '500 13px Inter, system-ui, -apple-system, sans-serif'
  ctx.fillText('VERIFIED INVESTOR TEAR-SHEET', 182, 100)

  // Venue badge (pure monochrome)
  const badgeText = TIER_META[tier].badge
  ctx.font = '700 12px "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace'
  const badgeWidth = ctx.measureText(badgeText).width + 32
  const badgeX = width - 76 - badgeWidth
  ctx.fillStyle = '#18181B'
  ctx.strokeStyle = 'rgba(228,228,231,0.28)'
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.roundRect(badgeX, 76, badgeWidth, 32, 6)
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = '#F4F4F5'
  ctx.fillText(badgeText, badgeX + 16, 97)

  // Period subtitle
  const dateRange =
    metrics.periodStart && metrics.periodEnd
      ? `${formatShortDate(metrics.periodStart)}  →  ${formatShortDate(metrics.periodEnd)}`
      : 'No closed deals in window'
  ctx.fillStyle = '#A1A1AA'
  ctx.font = '500 14px "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace'
  ctx.fillText(`WINDOW: ${periodLabel}   ·   ${dateRange}`, 76, 140)

  // Divider
  ctx.strokeStyle = 'rgba(255,255,255,0.08)'
  ctx.beginPath()
  ctx.moveTo(76, 166)
  ctx.lineTo(width - 76, 166)
  ctx.stroke()

  // Hero Net PnL + Verified Deal Count
  ctx.fillStyle = '#71717A'
  ctx.font = '600 12px "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace'
  ctx.fillText('NET REALIZED PNL', 76, 206)

  ctx.fillStyle = '#FAFAFA'
  ctx.font = '700 54px "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace'
  ctx.fillText(formatSignedUsd(metrics.netPnl), 76, 266)

  ctx.fillStyle = '#A1A1AA'
  ctx.font = '500 14px Inter, system-ui, -apple-system, sans-serif'
  ctx.fillText(
    `${metrics.dealCount} Verified Deals  (${metrics.wins}W · ${metrics.losses}L · ${metrics.breakeven}BE)`,
    76,
    298
  )

  // 5-tile monochrome metric strip
  const tiles = [
    { label: 'WIN RATE', value: `${metrics.winRatePct.toFixed(1)}%` },
    {
      label: 'PROFIT FACTOR',
      value: metrics.profitFactor === '∞' ? '∞' : Number(metrics.profitFactor).toFixed(2),
    },
    { label: 'MAX DRAWDOWN', value: formatUsd(metrics.maxDrawdownUsd) },
    { label: 'TOTAL FEES', value: formatUsd(metrics.totalFees) },
    { label: 'EXPECTANCY', value: formatSignedUsd(metrics.expectancyUsd) },
  ]

  const stripY = 342
  const stripGap = 16
  const totalStripW = width - 152
  const tileW = (totalStripW - stripGap * (tiles.length - 1)) / tiles.length
  const tileH = 136

  tiles.forEach((tile, idx) => {
    const x = 76 + idx * (tileW + stripGap)
    ctx.fillStyle = '#18181B'
    ctx.strokeStyle = 'rgba(255,255,255,0.08)'
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.roundRect(x, stripY, tileW, tileH, 10)
    ctx.fill()
    ctx.stroke()

    ctx.fillStyle = '#71717A'
    ctx.font = '600 11px "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace'
    ctx.fillText(tile.label, x + 20, stripY + 36)

    ctx.fillStyle = '#F4F4F5'
    ctx.font = '700 26px "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace'
    ctx.fillText(tile.value, x + 20, stripY + 86)
  })

  // Footer
  ctx.strokeStyle = 'rgba(255,255,255,0.08)'
  ctx.beginPath()
  ctx.moveTo(76, 524)
  ctx.lineTo(width - 76, 524)
  ctx.stroke()

  ctx.fillStyle = '#71717A'
  ctx.font = '500 12px "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace'
  ctx.fillText('STRICTLY ISOLATED VENUE LEDGER · NO MIXED PAPER / DEMO / LIVE CAPITAL', 76, 560)

  const tsText = `GENERATED ${formatUtcTimestamp(generatedAt)}`
  const tsWidth = ctx.measureText(tsText).width
  ctx.fillStyle = '#A1A1AA'
  ctx.fillText(tsText, width - 76 - tsWidth, 560)

  return canvas.toDataURL('image/png')
}

export default function VerifiedLedgerPage() {
  const [period, setPeriod] = useState<PeriodOption>('30')
  const [activeTier, setActiveTier] = useState<VenueTier>('paper')
  const [data, setData] = useState<VerifiedLedgerResponse | null>(null)
  const [loading, setLoading] = useState<boolean>(true)
  const [exportingCsv, setExportingCsv] = useState<boolean>(false)
  const [error, setError] = useState<string | null>(null)

  const fetchLedger = useCallback(async (selectedPeriod: PeriodOption) => {
    setLoading(true)
    setError(null)
    try {
      const res = await apiFetch(`/api/ledger/summary?days=${encodeURIComponent(selectedPeriod)}`)
      const json = (await res.json().catch(() => null)) as VerifiedLedgerResponse | null
      if (!res.ok || !json?.ok) {
        throw new Error(json?.error || 'Failed to load verified ledger')
      }
      setData(json)
    } catch (err: any) {
      setError(err?.message || 'Unable to load verified ledger')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchLedger(period)
  }, [fetchLedger, period])

  const activeBucket = data?.tiers?.[activeTier]
  const metrics = activeBucket?.metrics ?? EMPTY_METRICS
  const recentRows = useMemo(() => (activeBucket?.rows ?? []).slice(0, 50), [activeBucket])
  const executionQuality = data?.executionQuality ?? []
  const periodLabel = PERIOD_OPTIONS.find((p) => p.value === period)?.label ?? '30D'

  const handleDownloadPng = useCallback(() => {
    try {
      const dataUrl = renderTearSheetPngCard({
        tier: activeTier,
        periodLabel,
        metrics,
        generatedAt: data?.generatedAt || new Date().toISOString(),
      })
      const link = document.createElement('a')
      link.href = dataUrl
      link.download = `traxo-tear-sheet-${activeTier}-${periodLabel.toLowerCase()}.png`
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
    } catch (err: any) {
      setError(err?.message || 'Failed to render PNG tear-sheet')
    }
  }, [activeTier, data?.generatedAt, metrics, periodLabel])

  const handleExportCsv = useCallback(async () => {
    setExportingCsv(true)
    try {
      const res = await apiFetch(
        `/api/ledger/export.csv?venue=${encodeURIComponent(activeTier)}&days=${encodeURIComponent(period)}`
      )
      if (!res.ok) {
        throw new Error('Failed to export verified CSV')
      }
      const csvText = await res.text()
      const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8;' })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      const suffix = period === 'all' ? 'all' : `${period}d`
      link.download = `traxo-verified-ledger-${activeTier}-${suffix}.csv`
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      URL.revokeObjectURL(url)
    } catch (err: any) {
      setError(err?.message || 'CSV export failed')
    } finally {
      setExportingCsv(false)
    }
  }, [activeTier, period])

  const handlePrintPdf = useCallback(() => {
    window.print()
  }, [])

  return (
    <div className="min-h-full bg-[#09090B] text-[#F4F4F5] px-4 py-6 sm:px-6 lg:px-8">
      <div className="max-w-[1280px] mx-auto space-y-6">
        {/* Header Bar */}
        <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between border-b border-white/[0.08] pb-5">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 text-[11px] font-mono uppercase tracking-[0.16em] text-[#A1A1AA]">
              <PiShieldCheck size={14} className="text-[#E4E4E7]" />
              <span>Audit-Ready Performance & Venue Telemetry</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[#FAFAFA]">
              Verified Ledger &amp; Execution Quality
            </h1>
            <p className="text-[13px] text-[#A1A1AA] max-w-2xl">
              {TIER_META[activeTier].description}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 print:hidden">
            {/* Period Switcher */}
            <div className="inline-flex items-center rounded-lg bg-[#111114] border border-white/[0.08] p-1">
              {PERIOD_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setPeriod(opt.value)}
                  className={cn(
                    'px-2.5 py-1.5 rounded-md text-[12px] font-mono font-medium transition-colors',
                    period === opt.value
                      ? 'bg-[#E4E4E7] text-[#09090B]'
                      : 'text-[#A1A1AA] hover:text-[#FAFAFA]'
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => fetchLedger(period)}
              disabled={loading}
              title="Refresh ledger"
              className="inline-flex items-center justify-center h-9 w-9 rounded-lg bg-[#111114] border border-white/[0.08] text-[#A1A1AA] hover:text-[#FAFAFA] hover:border-white/[0.18] transition-colors disabled:opacity-50"
            >
              {loading ? <PiSpinnerGap size={15} className="animate-spin" /> : <PiArrowClockwise size={15} />}
            </button>

            {/* 3 One-Click Export Buttons */}
            <button
              type="button"
              onClick={handleDownloadPng}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-[#F4F4F5] text-[#09090B] hover:bg-[#E4E4E7] text-[12px] font-medium transition-colors"
            >
              <PiDownloadSimple size={15} />
              <span>Download PNG Card</span>
            </button>

            <button
              type="button"
              onClick={handleExportCsv}
              disabled={exportingCsv}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-[#18181B] border border-white/[0.12] text-[#F4F4F5] hover:bg-white/[0.08] text-[12px] font-medium transition-colors disabled:opacity-50"
            >
              {exportingCsv ? <PiSpinnerGap size={15} className="animate-spin" /> : <PiFileCsv size={15} />}
              <span>Export CSV</span>
            </button>

            <button
              type="button"
              onClick={handlePrintPdf}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-[#18181B] border border-white/[0.12] text-[#F4F4F5] hover:bg-white/[0.08] text-[12px] font-medium transition-colors"
            >
              <PiPrinter size={15} />
              <span>Print / PDF</span>
            </button>
          </div>
        </header>

        {error && (
          <div className="rounded-xl bg-[#18181B] border border-white/[0.14] px-4 py-3 text-[13px] text-[#E4E4E7]">
            {error}
          </div>
        )}

        {/* Strictly Separated Venue Tier Tabs */}
        <section className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex flex-wrap items-center gap-1.5 rounded-xl bg-[#111114] border border-white/[0.08] p-1">
            {(['paper', 'demo', 'live'] as VenueTier[]).map((tier) => {
              const count = data?.tiers?.[tier]?.metrics?.dealCount ?? 0
              const isSelected = activeTier === tier
              return (
                <button
                  key={tier}
                  type="button"
                  onClick={() => setActiveTier(tier)}
                  className={cn(
                    'inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-[13px] font-medium transition-colors',
                    isSelected
                      ? 'bg-[#18181B] text-[#FAFAFA] border border-white/[0.14]'
                      : 'text-[#A1A1AA] hover:text-[#FAFAFA] border border-transparent'
                  )}
                >
                  <span>{TIER_META[tier].tabLabel}</span>
                  <span
                    className={cn(
                      'px-1.5 py-0.5 rounded text-[11px] font-mono',
                      isSelected ? 'bg-[#E4E4E7] text-[#09090B]' : 'bg-[#09090B] text-[#A1A1AA]'
                    )}
                  >
                    {count}
                  </span>
                </button>
              )
            })}
          </div>

          <div className="text-[12px] font-mono text-[#71717A]">
            {metrics.periodStart && metrics.periodEnd
              ? `Range: ${formatShortDate(metrics.periodStart)} → ${formatShortDate(metrics.periodEnd)}`
              : `Window: ${periodLabel} · Tier: ${TIER_META[activeTier].badge}`}
          </div>
        </section>

        {/* 6-Stat Monochrome Tear-Sheet Grid */}
        <section className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
          <div className="rounded-xl bg-[#111114] border border-white/[0.08] p-4 space-y-1.5">
            <div className="text-[11px] font-mono uppercase tracking-[0.12em] text-[#71717A]">
              Verified Deals
            </div>
            <div className="text-2xl font-mono font-semibold text-[#FAFAFA]">
              {metrics.dealCount}
            </div>
            <div className="text-[11px] font-mono text-[#A1A1AA]">
              {metrics.wins}W · {metrics.losses}L · {metrics.breakeven}BE
            </div>
          </div>

          <div className="rounded-xl bg-[#111114] border border-white/[0.08] p-4 space-y-1.5">
            <div className="text-[11px] font-mono uppercase tracking-[0.12em] text-[#71717A]">
              Win Rate
            </div>
            <div className="text-2xl font-mono font-semibold text-[#FAFAFA]">
              {metrics.winRatePct.toFixed(1)}%
            </div>
            <div className="text-[11px] font-mono text-[#A1A1AA]">
              Exp {formatSignedUsd(metrics.expectancyUsd)}/deal
            </div>
          </div>

          <div className="rounded-xl bg-[#111114] border border-white/[0.08] p-4 space-y-1.5">
            <div className="text-[11px] font-mono uppercase tracking-[0.12em] text-[#71717A]">
              Profit Factor
            </div>
            <div className="text-2xl font-mono font-semibold text-[#FAFAFA]">
              {metrics.profitFactor === '∞' ? '∞' : Number(metrics.profitFactor).toFixed(2)}
            </div>
            <div className="text-[11px] font-mono text-[#A1A1AA]">
              GP {formatUsd(metrics.grossProfit)} / GL {formatUsd(metrics.grossLoss)}
            </div>
          </div>

          <div className="rounded-xl bg-[#111114] border border-white/[0.08] p-4 space-y-1.5">
            <div className="text-[11px] font-mono uppercase tracking-[0.12em] text-[#71717A]">
              Net PnL
            </div>
            <div className="text-2xl font-mono font-semibold text-[#FAFAFA]">
              {formatSignedUsd(metrics.netPnl)}
            </div>
            <div className="text-[11px] font-mono text-[#A1A1AA]">
              {TIER_META[activeTier].badge}
            </div>
          </div>

          <div className="rounded-xl bg-[#111114] border border-white/[0.08] p-4 space-y-1.5">
            <div className="text-[11px] font-mono uppercase tracking-[0.12em] text-[#71717A]">
              Max Drawdown
            </div>
            <div className="text-2xl font-mono font-semibold text-[#FAFAFA]">
              {formatUsd(metrics.maxDrawdownUsd)}
            </div>
            <div className="text-[11px] font-mono text-[#A1A1AA]">
              Peak-to-trough USD
            </div>
          </div>

          <div className="rounded-xl bg-[#111114] border border-white/[0.08] p-4 space-y-1.5">
            <div className="text-[11px] font-mono uppercase tracking-[0.12em] text-[#71717A]">
              Total Fees
            </div>
            <div className="text-2xl font-mono font-semibold text-[#FAFAFA]">
              {formatUsd(metrics.totalFees)}
            </div>
            <div className="text-[11px] font-mono text-[#A1A1AA]">
              Commissions &amp; swaps
            </div>
          </div>
        </section>

        {/* Broker Execution Quality & Slippage Monitor */}
        <section className="rounded-xl bg-[#111114] border border-white/[0.08] overflow-hidden">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 px-5 py-4 border-b border-white/[0.08]">
            <div>
              <h2 className="text-[15px] font-semibold text-[#FAFAFA]">
                Broker Execution Quality &amp; Slippage Monitor
              </h2>
              <p className="text-[12px] text-[#A1A1AA]">
                Per-venue latency, spread, slippage, and fill reliability across connected broker dispatches.
              </p>
            </div>
            <span className="inline-flex items-center px-2.5 py-1 rounded-md bg-[#18181B] border border-white/[0.08] text-[11px] font-mono text-[#E4E4E7] self-start sm:self-auto">
              {executionQuality.length} VENUE-SYMBOL PAIRS
            </span>
          </div>

          {executionQuality.length === 0 ? (
            <div className="px-5 py-10 text-center space-y-1.5">
              <p className="text-[13px] font-medium text-[#E4E4E7]">
                No broker execution telemetry in the selected {periodLabel} window.
              </p>
              <p className="text-[12px] text-[#71717A] max-w-md mx-auto">
                Connect cTrader or a broker webhook bridge in Settings to record real-time dispatch latency, slippage in pips, and fill success rates.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-white/[0.08] bg-[#18181B]/60 text-[11px] font-mono uppercase tracking-[0.08em] text-[#71717A]">
                    <th className="py-3 px-4 font-medium">Broker / Venue</th>
                    <th className="py-3 px-4 font-medium">Symbol</th>
                    <th className="py-3 px-4 font-medium text-right">Fills</th>
                    <th className="py-3 px-4 font-medium text-right">Avg Latency (ms)</th>
                    <th className="py-3 px-4 font-medium text-right">Avg Spread (pips)</th>
                    <th className="py-3 px-4 font-medium text-right">Avg Slippage (pips)</th>
                    <th className="py-3 px-4 font-medium text-right">Fill Rate (%)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06] text-[13px]">
                  {executionQuality.map((row) => (
                    <tr
                      key={`${row.brokerLabel}-${row.symbol}`}
                      className="hover:bg-white/[0.02] transition-colors"
                    >
                      <td className="py-3 px-4 font-medium text-[#F4F4F5]">{row.brokerLabel}</td>
                      <td className="py-3 px-4 font-mono text-[#E4E4E7]">{row.symbol}</td>
                      <td className="py-3 px-4 font-mono text-right text-[#E4E4E7]">
                        {row.fills}
                        <span className="text-[#71717A]">/{row.attempts}</span>
                      </td>
                      <td className="py-3 px-4 font-mono text-right text-[#E4E4E7]">
                        {row.avgLatencyMs.toFixed(1)} ms
                      </td>
                      <td className="py-3 px-4 font-mono text-right text-[#A1A1AA]">
                        {row.avgSpreadPips != null ? row.avgSpreadPips.toFixed(2) : '—'}
                      </td>
                      <td className="py-3 px-4 font-mono text-right text-[#E4E4E7]">
                        {row.avgSlippagePips != null ? row.avgSlippagePips.toFixed(2) : '—'}
                      </td>
                      <td className="py-3 px-4 font-mono text-right text-[#FAFAFA]">
                        {row.fillSuccessRatePct.toFixed(1)}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Verified Deals Table (Most Recent 50 for Active Tier) */}
        <section className="rounded-xl bg-[#111114] border border-white/[0.08] overflow-hidden">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 px-5 py-4 border-b border-white/[0.08]">
            <div>
              <h2 className="text-[15px] font-semibold text-[#FAFAFA]">
                Verified Deals · {TIER_META[activeTier].tabLabel}
              </h2>
              <p className="text-[12px] text-[#A1A1AA]">
                Showing most recent {recentRows.length} of {metrics.dealCount} closed deals for this tier. Export CSV for full history.
              </p>
            </div>
            <span className="inline-flex items-center px-2.5 py-1 rounded-md bg-[#18181B] border border-white/[0.08] text-[11px] font-mono text-[#E4E4E7] self-start sm:self-auto">
              {TIER_META[activeTier].badge}
            </span>
          </div>

          {loading && !data ? (
            <div className="px-5 py-12 flex items-center justify-center gap-2 text-[13px] text-[#A1A1AA]">
              <PiSpinnerGap size={16} className="animate-spin" />
              <span>Loading verified ledger…</span>
            </div>
          ) : recentRows.length === 0 ? (
            <div className="px-5 py-12 text-center space-y-1.5">
              <p className="text-[13px] font-medium text-[#E4E4E7]">
                No verified {TIER_META[activeTier].tabLabel.toLowerCase()} deals recorded in the {periodLabel} window.
              </p>
              <p className="text-[12px] text-[#71717A] max-w-md mx-auto">
                Switch venue tiers or expand the period window to inspect historical closed deals.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-white/[0.08] bg-[#18181B]/60 text-[11px] font-mono uppercase tracking-[0.08em] text-[#71717A]">
                    <th className="py-3 px-4 font-medium">Timestamp (UTC)</th>
                    <th className="py-3 px-4 font-medium">Broker</th>
                    <th className="py-3 px-4 font-medium">Symbol</th>
                    <th className="py-3 px-4 font-medium">Side</th>
                    <th className="py-3 px-4 font-medium text-right">Lots</th>
                    <th className="py-3 px-4 font-medium text-right">Requested</th>
                    <th className="py-3 px-4 font-medium text-right">Filled</th>
                    <th className="py-3 px-4 font-medium text-right">Fees</th>
                    <th className="py-3 px-4 font-medium text-right">Net PnL</th>
                    <th className="py-3 px-4 font-medium">Strategy</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06] text-[13px]">
                  {recentRows.map((row) => (
                    <tr key={row.dealId} className="hover:bg-white/[0.02] transition-colors">
                      <td className="py-3 px-4 font-mono text-[12px] text-[#A1A1AA] whitespace-nowrap">
                        {formatUtcTimestamp(row.timestampUtc)}
                      </td>
                      <td className="py-3 px-4 text-[#E4E4E7] whitespace-nowrap">{row.broker}</td>
                      <td className="py-3 px-4 font-mono font-medium text-[#FAFAFA]">{row.symbol}</td>
                      <td className="py-3 px-4">
                        <span className="inline-flex items-center px-2 py-0.5 rounded bg-[#18181B] border border-white/[0.10] text-[11px] font-mono text-[#E4E4E7]">
                          {row.side}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-mono text-right text-[#E4E4E7]">
                        {row.lots.toFixed(2)}
                      </td>
                      <td className="py-3 px-4 font-mono text-right text-[#A1A1AA]">
                        {formatPrice(row.requestedPrice, row.symbol)}
                      </td>
                      <td className="py-3 px-4 font-mono text-right text-[#E4E4E7]">
                        {formatPrice(row.filledPrice, row.symbol)}
                      </td>
                      <td className="py-3 px-4 font-mono text-right text-[#A1A1AA]">
                        {formatUsd(row.feesUsd)}
                      </td>
                      <td className="py-3 px-4 font-mono font-medium text-right text-[#FAFAFA] whitespace-nowrap">
                        {formatSignedUsd(row.netPnlUsd)}
                      </td>
                      <td className="py-3 px-4 text-[#A1A1AA] max-w-[200px] truncate">
                        {row.strategy}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
