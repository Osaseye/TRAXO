import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  PiArrowRight,
  PiCaretDown,
  PiCaretLeft,
  PiCaretRight,
  PiSparkle,
  PiSpinnerGap,
} from 'react-icons/pi'
import { apiFetch } from '@/lib/api'
import { cn } from '@/lib/utils'

type RegimeVerdict = 'PRIME' | 'NORMAL' | 'CAUTION' | 'AVOID' | 'CLOSED'

interface CalendarHourSlot {
  utcHour: number
  labelUtc: string
  verdict: RegimeVerdict
  score: number
  session: string
  reason: string
}

interface TrendExpansionProfile {
  isRawExpansionDay: boolean
  label: string
  expansionScore: number
  recommendedMode: 'RAW_TREND' | 'GUARDED' | 'STAND_DOWN'
  bestPairs: string[]
  drivers: string[]
}

interface SymbolLiveRegime {
  symbol: string
  timeframe: '1h'
  state: 'TRENDING' | 'BALANCED' | 'CHOPPY' | 'UNAVAILABLE'
  direction: 'BULLISH' | 'BEARISH' | 'NEUTRAL'
  fitMode: 'RAW_TREND' | 'GUARDED' | 'UNKNOWN'
  adx: number | null
  atrExpansion: number | null
  emaSpreadPct: number | null
  lastClose: number | null
  lastBarTime: number | null
  barsUsed: number
  summary: string
}

interface ThinBookBreakoutAlert {
  active: boolean
  calendarVerdict: string
  pairs: string[]
  headline: string
  guidance: string
}

interface LiveMarketRegimeSnapshot {
  timeframe: '1h'
  overallRegime: 'TREND_EXPANSION' | 'MIXED' | 'RANGE_CHOP' | 'UNAVAILABLE'
  overallLabel: string
  recommendedMode: 'RAW_TREND' | 'GUARDED'
  trendingPairs: string[]
  choppyPairs: string[]
  symbols: SymbolLiveRegime[]
  thinBookBreakout?: ThinBookBreakoutAlert
  updatedAt: number
  note: string
}

interface CalendarDayReport {
  date: string
  dayOfWeek: number
  dayName: string
  score: number
  verdict: RegimeVerdict
  headline: string
  recommendedMode: string
  bestPairs: string[]
  avoidPairs: string[]
  hours: CalendarHourSlot[]
  goldenHoursUtc: number[]
  avoidHoursUtc: number[]
  trendRegime?: TrendExpansionProfile
}

interface CalendarMonthResponse {
  year: number
  month: number
  monthName: string
  days: CalendarDayReport[]
}

interface TodayOverviewResponse {
  today: CalendarDayReport
  currentUtcHour: number
  currentHourSlot: CalendarHourSlot
  nextGoldenHourUtc: number | null
}

const WEEKDAY_HEADERS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

function formatLocalHour(utcHour: number): string {
  const d = new Date()
  d.setUTCHours(utcHour, 0, 0, 0)
  return `${String(d.getHours()).padStart(2, '0')}:00`
}

function getLocalTzShort(): string {
  try {
    const parts = new Intl.DateTimeFormat('en-US', { timeZoneName: 'short' }).formatToParts(new Date())
    return parts.find((p) => p.type === 'timeZoneName')?.value || 'Local'
  } catch {
    return 'Local'
  }
}

function formatReadableDate(dateStr: string): string {
  const d = new Date(`${dateStr}T12:00:00Z`)
  if (Number.isNaN(d.getTime())) return dateStr
  return d.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  })
}

function shortLabel(v: RegimeVerdict): string {
  if (v === 'PRIME' || v === 'NORMAL') return 'Good'
  if (v === 'CAUTION') return 'Careful'
  if (v === 'AVOID') return 'Skip'
  return 'Closed'
}

function fullVerdictTitle(v: RegimeVerdict): string {
  if (v === 'PRIME') return 'Great Day to Trade'
  if (v === 'NORMAL') return 'Good Day to Trade'
  if (v === 'CAUTION') return 'Trade With Caution'
  if (v === 'AVOID') return 'Sit Out Today'
  return 'Market Closed'
}

function nowStatusLabel(v: RegimeVerdict): string {
  if (v === 'PRIME' || v === 'NORMAL') return 'Good to Trade'
  if (v === 'CAUTION') return 'Be Careful'
  if (v === 'AVOID') return 'Skip for Now'
  return 'Market Closed'
}

function dotClass(v: RegimeVerdict): string {
  if (v === 'PRIME') return 'bg-[#FAFAFA]'
  if (v === 'NORMAL') return 'bg-[#D4D4D8]'
  if (v === 'CAUTION') return 'bg-[#71717A]'
  return 'bg-[#3F3F46]'
}

function buildThreeSessions(hours: CalendarHourSlot[] | undefined, dayVerdict: RegimeVerdict) {
  const buckets = [
    { name: 'Morning (London)', utcHours: [8, 9, 10, 11], startUtc: 8, endUtc: 12 },
    { name: 'Afternoon (New York)', utcHours: [13, 14, 15, 16, 17], startUtc: 13, endUtc: 18 },
    { name: 'Night (Asia & Rollover)', utcHours: [21, 22, 23, 0, 1, 2, 3, 4], startUtc: 21, endUtc: 5 },
  ]

  return buckets.map((b) => {
    const windowLabel = `${formatLocalHour(b.startUtc)} – ${formatLocalHour(b.endUtc)}`
    if (dayVerdict === 'CLOSED' || !hours || hours.length === 0) {
      return { name: b.name, windowLabel, status: 'Closed', fill: 0, verdict: 'CLOSED' as RegimeVerdict }
    }
    const matched = hours.filter((h) => b.utcHours.includes(h.utcHour))
    const avg =
      matched.length > 0
        ? Math.round(matched.reduce((acc, h) => acc + h.score, 0) / matched.length)
        : 30

    let status = 'Skip'
    let verdict: RegimeVerdict = 'AVOID'
    if (avg >= 68) {
      status = 'Best Time'
      verdict = 'PRIME'
    } else if (avg >= 45) {
      status = 'Be Careful'
      verdict = 'CAUTION'
    }

    return { name: b.name, windowLabel, status, fill: Math.max(12, avg), verdict }
  })
}

export default function TradingCalendar() {
  const now = useMemo(() => new Date(), [])
  const todayStr = useMemo(() => now.toISOString().slice(0, 10), [now])

  const [viewYear, setViewYear] = useState(now.getUTCFullYear())
  const [viewMonth, setViewMonth] = useState(now.getUTCMonth() + 1)
  const [overview, setOverview] = useState<TodayOverviewResponse | null>(null)
  const [liveRegime, setLiveRegime] = useState<LiveMarketRegimeSnapshot | null>(null)
  const [monthData, setMonthData] = useState<CalendarMonthResponse | null>(null)
  const [selectedDate, setSelectedDate] = useState<string>(todayStr)
  const [loading, setLoading] = useState(true)
  const [showHours, setShowHours] = useState(false)

  // AI Brief state
  const [aiBrief, setAiBrief] = useState<string>('')
  const [aiLoading, setAiLoading] = useState<boolean>(false)
  const [aiQuestion, setAiQuestion] = useState<string>('')

  const tzLabel = useMemo(() => getLocalTzShort(), [])

  useEffect(() => {
    let active = true
    async function loadToday() {
      try {
        const [todayRes, regimeRes] = await Promise.all([
          apiFetch('/api/calendar/today'),
          apiFetch('/api/calendar/live-regime'),
        ])
        const [todayData, regimeData] = await Promise.all([
          todayRes.json().catch(() => null),
          regimeRes.json().catch(() => null),
        ])
        if (active && todayData?.ok) setOverview(todayData)
        if (active && regimeData?.ok && regimeData.regime) setLiveRegime(regimeData.regime)
      } catch {
        // Non-fatal
      }
    }
    void loadToday()
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    let active = true
    async function loadMonth() {
      setLoading(true)
      try {
        const res = await apiFetch(`/api/calendar/month?year=${viewYear}&month=${viewMonth}`)
        const data = await res.json()
        if (active && data?.ok) {
          setMonthData(data)
          const hasSelected = data.days?.some((d: CalendarDayReport) => d.date === selectedDate)
          if (!hasSelected && data.days?.length > 0) {
            const firstWeekday = data.days.find(
              (d: CalendarDayReport) => d.dayOfWeek >= 1 && d.dayOfWeek <= 5
            )
            setSelectedDate((firstWeekday || data.days[0]).date)
          }
        }
      } catch {
        // Non-fatal
      } finally {
        if (active) setLoading(false)
      }
    }
    void loadMonth()
    return () => {
      active = false
    }
  }, [viewYear, viewMonth])

  const selectedDay = useMemo(() => {
    if (!monthData?.days) return overview?.today ?? null
    return monthData.days.find((d) => d.date === selectedDate) || monthData.days[0] || null
  }, [monthData, selectedDate, overview])

  const fetchAiBrief = useCallback(async (dateStr: string, customQuestion?: string) => {
    setAiLoading(true)
    try {
      const res = await apiFetch('/api/calendar/ai-brief', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ date: dateStr, question: customQuestion || '' }),
      })
      const data = await res.json()
      if (data?.ok && data.brief) {
        setAiBrief(data.brief)
      }
    } catch {
      setAiBrief('Unable to reach TRAXO AI right now.')
    } finally {
      setAiLoading(false)
    }
  }, [])

  useEffect(() => {
    if (selectedDate) void fetchAiBrief(selectedDate)
  }, [selectedDate, fetchAiBrief])

  const handlePrevMonth = () => {
    if (viewMonth === 1) {
      setViewYear((y) => y - 1)
      setViewMonth(12)
    } else {
      setViewMonth((m) => m - 1)
    }
  }

  const handleNextMonth = () => {
    if (viewMonth === 12) {
      setViewYear((y) => y + 1)
      setViewMonth(1)
    } else {
      setViewMonth((m) => m + 1)
    }
  }

  const handleJumpToday = () => {
    setViewYear(now.getUTCFullYear())
    setViewMonth(now.getUTCMonth() + 1)
    setSelectedDate(todayStr)
  }

  const handleAskAi = (e: React.FormEvent) => {
    e.preventDefault()
    if (!aiQuestion.trim() || !selectedDate) return
    void fetchAiBrief(selectedDate, aiQuestion.trim())
    setAiQuestion('')
  }

  const leadingBlanks = useMemo(() => {
    if (!monthData?.days?.length) return 0
    return monthData.days[0].dayOfWeek
  }, [monthData])

  const sessions = useMemo(
    () => buildThreeSessions(selectedDay?.hours, selectedDay?.verdict ?? 'NORMAL'),
    [selectedDay]
  )

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6 font-sans text-[#E4E4E7]">
      {/* Simple Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-white/[0.06]">
        <div className="space-y-1">
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[#FAFAFA]">
            Trading Calendar
          </h1>
          <p className="text-sm text-[#8E8E93]">
            See which days and hours are best to trade—and when to sit out.
          </p>
        </div>

        {overview && (
          <div className="inline-flex items-center gap-3 self-start sm:self-auto rounded-full bg-[#111114] border border-white/[0.08] px-4 py-2">
            <span className={cn('w-2 h-2 rounded-full', dotClass(overview.currentHourSlot.verdict))} />
            <span className="text-xs font-medium text-[#FAFAFA]">
              Now ({formatLocalHour(overview.currentUtcHour)} {tzLabel}):{' '}
              {nowStatusLabel(overview.currentHourSlot.verdict)}
            </span>
          </div>
        )}
      </div>

      {/* Live Intraday Price Regime (1H Real Price Action — Separate from Calendar Heuristics) */}
      {liveRegime && (
        <div className="rounded-2xl bg-[#111114] border border-white/[0.07] p-4 sm:p-5 space-y-3.5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span
                className={cn(
                  'w-2 h-2 rounded-full shrink-0',
                  liveRegime.overallRegime === 'TREND_EXPANSION'
                    ? 'bg-[#FAFAFA]'
                    : liveRegime.overallRegime === 'MIXED'
                      ? 'bg-[#A1A1AA]'
                      : 'bg-[#52525B]'
                )}
              />
              <span className="text-[11px] font-medium uppercase tracking-wider text-[#8E8E93]">
                Live Price Regime (1H)
              </span>
              <span className="text-sm font-semibold text-[#FAFAFA]">
                {liveRegime.overallLabel}
              </span>
            </div>
            <div className="flex items-center gap-2 text-xs">
              <span className="text-[#8E8E93]">Live Fit:</span>
              <span className="px-2 py-0.5 rounded font-mono text-[11px] font-medium text-zinc-100 border border-zinc-700/80 bg-zinc-900/90">
                {liveRegime.recommendedMode === 'RAW_TREND' ? '↗ RAW TREND' : 'GUARDED'}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
            {liveRegime.symbols.map((s) => {
              const dirArrow = s.direction === 'BULLISH' ? '↗' : s.direction === 'BEARISH' ? '↘' : '—'
              return (
                <div
                  key={s.symbol}
                  title={s.summary}
                  className={cn(
                    'rounded-xl px-3 py-2.5 border transition-colors',
                    s.state === 'TRENDING'
                      ? 'bg-[#18181B] border-white/[0.16]'
                      : 'bg-[#0D0D10] border-white/[0.05]'
                  )}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-mono font-semibold text-[#FAFAFA]">
                      {s.symbol}
                    </span>
                    <span className="text-xs font-mono text-[#D4D4D8]">{dirArrow}</span>
                  </div>
                  <div className="mt-1 flex items-center justify-between gap-1 text-[10px]">
                    <span
                      className={cn(
                        'font-medium uppercase tracking-wide',
                        s.state === 'TRENDING'
                          ? 'text-[#FAFAFA]'
                          : s.state === 'BALANCED'
                            ? 'text-[#A1A1AA]'
                            : 'text-[#71717A]'
                      )}
                    >
                      {s.state === 'UNAVAILABLE' ? 'NO FEED' : s.state}
                    </span>
                    {s.adx !== null && s.atrExpansion !== null && (
                      <span className="font-mono tabular-nums text-[#8E8E93]">
                        ADX {s.adx} · {s.atrExpansion}x
                      </span>
                    )}
                  </div>
                </div>
              )
            })}
          </div>

          {liveRegime.thinBookBreakout?.active && (
            <div className="bg-[#18181B] border border-white/[0.16] rounded-xl px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center px-2 py-0.5 rounded font-mono text-[10px] font-semibold tracking-wider text-zinc-100 border border-zinc-600 bg-zinc-900">
                  ⚡ THIN-BOOK BREAKOUT
                </span>
                <span className="text-xs font-semibold text-[#FAFAFA]">
                  {liveRegime.thinBookBreakout.headline}
                </span>
              </div>
              <p className="text-[11px] text-[#A1A1AA] sm:text-right">
                {liveRegime.thinBookBreakout.guidance}
              </p>
            </div>
          )}

          <p className="text-[11px] text-[#71717A]">{liveRegime.note}</p>
        </div>
      )}

      {/* Main 2-Column Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Clean Monthly Calendar */}
        <div className="lg:col-span-7 rounded-2xl bg-[#111114] border border-white/[0.07] p-5 sm:p-6 space-y-5">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg font-semibold text-[#FAFAFA]">
              {monthData ? `${monthData.monthName} ${monthData.year}` : `${viewYear}-${String(viewMonth).padStart(2, '0')}`}
            </h2>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleJumpToday}
                className="h-8 px-3 rounded-lg border border-white/[0.08] bg-[#18181B] text-xs font-medium text-[#D4D4D8] hover:text-white transition-colors"
              >
                Today
              </button>
              <button
                type="button"
                onClick={handlePrevMonth}
                className="w-8 h-8 rounded-lg border border-white/[0.08] bg-[#18181B] flex items-center justify-center text-[#A1A1AA] hover:text-white transition-colors"
                aria-label="Previous month"
              >
                <PiCaretLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleNextMonth}
                className="w-8 h-8 rounded-lg border border-white/[0.08] bg-[#18181B] flex items-center justify-center text-[#A1A1AA] hover:text-white transition-colors"
                aria-label="Next month"
              >
                <PiCaretRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Simple Legend */}
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[#8E8E93]">
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#FAFAFA]" /> Good
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#71717A]" /> Careful
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#3F3F46]" /> Skip
            </span>
            <span className="flex items-center gap-1.5">
              <span className="px-1 py-0.5 rounded text-[9px] font-medium leading-none text-zinc-200 border border-zinc-700/80 bg-zinc-900/90">
                ↗ RAW
              </span>
              <span>Trend Window (Heuristic)</span>
            </span>
          </div>

          {/* Weekday Headers */}
          <div className="grid grid-cols-7 gap-2 text-center text-[11px] font-medium text-[#71717A]">
            {WEEKDAY_HEADERS.map((d) => (
              <div key={d} className="py-1">
                {d}
              </div>
            ))}
          </div>

          {/* Calendar Grid */}
          {loading && !monthData ? (
            <div className="h-72 flex items-center justify-center text-sm text-[#71717A]">
              <PiSpinnerGap className="w-5 h-5 animate-spin mr-2" />
              Loading calendar...
            </div>
          ) : (
            <div className="grid grid-cols-7 gap-2">
              {Array.from({ length: leadingBlanks }).map((_, idx) => (
                <div key={`blank-${idx}`} className="h-14 sm:h-16" />
              ))}
              {monthData?.days.map((day) => {
                const isSelected = day.date === selectedDate
                const isToday = day.date === todayStr
                const dayNum = Number(day.date.slice(-2))
                const isClosed = day.verdict === 'CLOSED'
                return (
                  <button
                    key={day.date}
                    type="button"
                    onClick={() => setSelectedDate(day.date)}
                    className={cn(
                      'h-14 sm:h-16 rounded-xl p-2 flex flex-col justify-between text-left border transition-all',
                      isSelected
                        ? 'bg-[#18181B] border-[#FAFAFA]/60'
                        : isClosed
                          ? 'bg-[#0C0C0E] border-white/[0.03] opacity-45 hover:opacity-75'
                          : 'bg-[#0E0E11] border-white/[0.06] hover:border-white/[0.18]'
                    )}
                  >
                    <div className="flex items-center justify-between w-full">
                      <span
                        className={cn(
                          'text-xs sm:text-sm font-medium tabular-nums',
                          isToday ? 'text-white font-semibold underline underline-offset-4' : 'text-[#E4E4E7]'
                        )}
                      >
                        {dayNum}
                      </span>
                      <span className={cn('w-1.5 h-1.5 rounded-full', dotClass(day.verdict))} />
                    </div>
                    <div className="flex items-center justify-between gap-1 w-full">
                      <span className="text-[10px] text-[#8E8E93] truncate">
                        {shortLabel(day.verdict)}
                      </span>
                      {day.trendRegime?.isRawExpansionDay && (
                        <span className="shrink-0 px-1 py-0.5 rounded text-[9px] font-medium leading-none text-zinc-200 border border-zinc-700/80 bg-zinc-900/90">
                          ↗ RAW
                        </span>
                      )}
                    </div>
                  </button>
                )
              })}
            </div>
          )}
        </div>

        {/* Right: Simple Selected Day Card */}
        <div className="lg:col-span-5 rounded-2xl bg-[#111114] border border-white/[0.07] p-5 sm:p-6 space-y-6">
          {selectedDay ? (
            <>
              {/* Day Verdict */}
              <div className="space-y-2 pb-5 border-b border-white/[0.06]">
                <div className="text-xs text-[#8E8E93]">{formatReadableDate(selectedDay.date)}</div>
                <div className="flex items-center gap-2.5">
                  <span className={cn('w-2.5 h-2.5 rounded-full shrink-0', dotClass(selectedDay.verdict))} />
                  <h3 className="text-xl font-semibold tracking-tight text-[#FAFAFA]">
                    {fullVerdictTitle(selectedDay.verdict)}
                  </h3>
                </div>
                <p className="text-sm text-[#A1A1AA] leading-relaxed">{selectedDay.headline}</p>
                <div className="pt-1 text-xs font-medium text-[#D4D4D8]">
                  Suggested:{' '}
                  <span className="text-[#FAFAFA]">
                    {selectedDay.recommendedMode === 'RAW_TREND'
                      ? 'RAW'
                      : selectedDay.recommendedMode === 'GUARDED_LIGHT'
                        ? 'GUARDED (50% SIZE)'
                        : selectedDay.recommendedMode === 'DEMO_ONLY'
                          ? 'DEMO ONLY'
                          : selectedDay.recommendedMode}
                  </span>
                </div>
              </div>

              {/* Execution Mode Fit */}
              {selectedDay.trendRegime && (
                <div className="rounded-xl bg-[#0D0D10] border border-white/[0.06] p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-medium uppercase tracking-wider text-[#8E8E93]">
                      Execution Mode Fit
                    </span>
                    <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-medium text-zinc-200 border border-zinc-700/80 bg-zinc-900/90">
                      {selectedDay.trendRegime.isRawExpansionDay ? '↗ RAW' : selectedDay.trendRegime.recommendedMode}
                    </span>
                  </div>

                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-sm font-semibold text-[#F4F4F5]">
                      {selectedDay.trendRegime.label}
                    </span>
                    <span className="text-xs font-mono tabular-nums text-[#A1A1AA]">
                      {selectedDay.trendRegime.expansionScore}/100
                    </span>
                  </div>

                  {selectedDay.trendRegime.bestPairs.length > 0 && (
                    <div className="text-xs text-[#A1A1AA]">
                      Best Pairs:{' '}
                      <span className="font-mono text-[#E4E4E7]">
                        {selectedDay.trendRegime.bestPairs.join(' · ')}
                      </span>
                    </div>
                  )}

                  {selectedDay.trendRegime.drivers.length > 0 && (
                    <ul className="space-y-1 pt-0.5">
                      {selectedDay.trendRegime.drivers.slice(0, 2).map((driver) => (
                        <li key={driver} className="text-xs text-[#8E8E93] leading-relaxed">
                          • {driver}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              {/* 3 Simple Session Windows */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-[#A1A1AA]">
                    Best Times ({tzLabel})
                  </span>
                  {selectedDay.verdict !== 'CLOSED' && (
                    <button
                      type="button"
                      onClick={() => setShowHours((v) => !v)}
                      className="inline-flex items-center gap-1 text-xs text-[#71717A] hover:text-[#E4E4E7] transition-colors"
                    >
                      <span>{showHours ? 'Hide hours' : 'Hour by hour'}</span>
                      <PiCaretDown
                        className={cn('w-3.5 h-3.5 transition-transform', showHours && 'rotate-180')}
                      />
                    </button>
                  )}
                </div>

                <div className="space-y-2.5">
                  {sessions.map((s) => (
                    <div
                      key={s.name}
                      className="rounded-xl bg-[#0D0D10] border border-white/[0.05] px-3.5 py-3 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-medium text-[#E4E4E7]">{s.name}</span>
                        <span className="text-[#FAFAFA] font-medium">{s.status}</span>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="text-[11px] font-mono text-[#71717A] shrink-0">
                          {s.windowLabel}
                        </span>
                        <div className="h-1.5 flex-1 rounded-full bg-white/[0.06] overflow-hidden">
                          <div
                            className={cn('h-full rounded-full transition-all', dotClass(s.verdict))}
                            style={{ width: `${s.fill}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Optional Collapsible Hour-by-Hour View */}
                {showHours && selectedDay.hours && (
                  <div className="pt-2 grid grid-cols-4 sm:grid-cols-6 gap-1.5">
                    {selectedDay.hours.map((h) => (
                      <div
                        key={h.utcHour}
                        title={h.reason}
                        className="rounded-lg bg-[#0D0D10] border border-white/[0.05] px-2 py-1.5 flex items-center justify-between text-[11px]"
                      >
                        <span className="font-mono text-[#A1A1AA]">
                          {formatLocalHour(h.utcHour).slice(0, 2)}h
                        </span>
                        <span className={cn('w-1.5 h-1.5 rounded-full', dotClass(h.verdict))} />
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Simple AI Note & Question Box */}
              <div className="pt-5 border-t border-white/[0.06] space-y-3">
                <div className="flex items-center gap-1.5 text-xs font-medium text-[#D4D4D8]">
                  <PiSparkle className="w-3.5 h-3.5 text-[#FAFAFA]" />
                  <span>TRAXO AI Note</span>
                </div>

                <div className="rounded-xl bg-[#0D0D10] border border-white/[0.05] p-3.5 text-xs sm:text-sm text-[#D4D4D8] leading-relaxed min-h-[64px]">
                  {aiLoading ? (
                    <span className="inline-flex items-center gap-2 text-[#71717A]">
                      <PiSpinnerGap className="w-3.5 h-3.5 animate-spin" />
                      Checking this day...
                    </span>
                  ) : (
                    aiBrief
                  )}
                </div>

                <form onSubmit={handleAskAi} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={aiQuestion}
                    onChange={(e) => setAiQuestion(e.target.value)}
                    placeholder="Ask AI about this day..."
                    className="flex-1 h-10 rounded-xl bg-[#0D0D10] border border-white/[0.08] px-3.5 text-xs sm:text-sm text-[#FAFAFA] placeholder-[#71717A] focus:outline-none focus:border-white/[0.24]"
                  />
                  <button
                    type="submit"
                    disabled={aiLoading || !aiQuestion.trim()}
                    className="h-10 px-4 rounded-xl bg-[#F4F4F5] text-[#09090B] text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-white transition-colors disabled:opacity-40"
                  >
                    <span>Ask</span>
                    <PiArrowRight className="w-3.5 h-3.5" />
                  </button>
                </form>
              </div>
            </>
          ) : (
            <div className="h-64 flex items-center justify-center text-sm text-[#71717A]">
              Select a day to view guidance.
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
