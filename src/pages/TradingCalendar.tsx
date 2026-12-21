import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  PiArrowRight,
  PiCalendarBlank,
  PiCaretLeft,
  PiCaretRight,
  PiClock,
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

interface CalendarFactor {
  category: string
  impact: 'HIGH' | 'MEDIUM' | 'LOW'
  title: string
  detail: string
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
  factors: CalendarFactor[]
  hours: CalendarHourSlot[]
  goldenHoursUtc: number[]
  avoidHoursUtc: number[]
}

interface CalendarWeekSummary {
  weekStart: string
  weekEnd: string
  avgScore: number
  verdict: RegimeVerdict
  headline: string
  guidance: string
}

interface CalendarMonthResponse {
  year: number
  month: number
  monthName: string
  days: CalendarDayReport[]
  weeks: CalendarWeekSummary[]
}

interface TodayOverviewResponse {
  today: CalendarDayReport
  currentUtcHour: number
  currentHourSlot: CalendarHourSlot
  thisWeek: CalendarWeekSummary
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

function verdictDotClass(v: RegimeVerdict): string {
  if (v === 'PRIME') return 'bg-[#F4F4F5]'
  if (v === 'NORMAL') return 'bg-[#A1A1AA]'
  if (v === 'CAUTION') return 'bg-[#71717A]'
  if (v === 'AVOID') return 'bg-[#3F3F46]'
  return 'bg-[#27272A]'
}

function verdictTextClass(v: RegimeVerdict): string {
  if (v === 'PRIME') return 'text-[#FAFAFA]'
  if (v === 'NORMAL') return 'text-[#D4D4D8]'
  if (v === 'CAUTION') return 'text-[#A1A1AA]'
  return 'text-[#71717A]'
}

export default function TradingCalendar() {
  const now = useMemo(() => new Date(), [])
  const [viewYear, setViewYear] = useState(now.getUTCFullYear())
  const [viewMonth, setViewMonth] = useState(now.getUTCMonth() + 1)
  const [overview, setOverview] = useState<TodayOverviewResponse | null>(null)
  const [monthData, setMonthData] = useState<CalendarMonthResponse | null>(null)
  const [selectedDate, setSelectedDate] = useState<string>(now.toISOString().slice(0, 10))
  const [selectedHour, setSelectedHour] = useState<number>(now.getUTCHours())
  const [loading, setLoading] = useState(true)

  // AI Brief state
  const [aiBrief, setAiBrief] = useState<string>('')
  const [aiPowered, setAiPowered] = useState<boolean>(false)
  const [aiLoading, setAiLoading] = useState<boolean>(false)
  const [aiQuestion, setAiQuestion] = useState<string>('')

  const tzLabel = useMemo(() => getLocalTzShort(), [])

  useEffect(() => {
    let active = true
    async function loadToday() {
      try {
        const res = await apiFetch('/api/calendar/today')
        const data = await res.json()
        if (active && data?.ok) {
          setOverview(data)
        }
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
            const firstWeekday = data.days.find((d: CalendarDayReport) => d.dayOfWeek >= 1 && d.dayOfWeek <= 5)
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
        setAiPowered(Boolean(data.aiPowered))
      }
    } catch {
      setAiBrief('Unable to reach AI desk right now. Deterministic regime telemetry remains active.')
      setAiPowered(false)
    } finally {
      setAiLoading(false)
    }
  }, [])

  useEffect(() => {
    if (selectedDate) {
      void fetchAiBrief(selectedDate)
    }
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

  const activeHourSlot = selectedDay?.hours?.[selectedHour] || selectedDay?.hours?.[15] || null

  return (
    <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6 font-sans text-[#E4E4E7]">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-white/[0.06] pb-5">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-[11px] font-mono uppercase tracking-[0.18em] text-[#71717A]">
            <PiCalendarBlank className="w-3.5 h-3.5" />
            <span>AI-Assisted Regime &amp; Liquidity Intelligence</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[#FAFAFA]">
            TRAXO Trading Calendar
          </h1>
          <p className="text-xs sm:text-sm text-[#8E8E93] max-w-2xl">
            Know which weeks, days, and exact hours have institutional edge—and when year-end books,
            bank holidays, central bank clashes, or fakeout traps lower TRAXO output.
          </p>
        </div>

        {overview && (
          <div className="rounded-xl bg-[#111114] border border-white/[0.08] px-4 py-3 flex items-center gap-4 shrink-0">
            <div>
              <div className="text-[10px] font-mono uppercase tracking-[0.14em] text-[#71717A]">
                Right Now · {formatLocalHour(overview.currentUtcHour)} {tzLabel} ({String(overview.currentUtcHour).padStart(2, '0')}:00 UTC)
              </div>
              <div className="flex items-center gap-2 mt-0.5">
                <span className={cn('w-2 h-2 rounded-full', verdictDotClass(overview.currentHourSlot.verdict))} />
                <span className="text-sm font-semibold text-[#FAFAFA] font-mono">
                  {overview.currentHourSlot.verdict}
                </span>
                <span className="text-xs text-[#A1A1AA]">
                  ({overview.currentHourSlot.score}/100)
                </span>
              </div>
            </div>
            <div className="h-7 w-px bg-white/[0.08]" />
            <div>
              <div className="text-[10px] font-mono uppercase tracking-[0.14em] text-[#71717A]">
                Next Golden Hour
              </div>
              <div className="text-xs font-mono text-[#E4E4E7] mt-0.5">
                {overview.nextGoldenHourUtc !== null
                  ? `${formatLocalHour(overview.nextGoldenHourUtc)} ${tzLabel} (${String(overview.nextGoldenHourUtc).padStart(2, '0')}:00 UTC)`
                  : 'None today'}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* This Week's Institutional Regime Strip */}
      {overview?.thisWeek && (
        <div className="rounded-2xl bg-[#111114] border border-white/[0.08] p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5 text-[11px] font-mono uppercase tracking-[0.14em] text-[#71717A]">
              <span>Week of {overview.thisWeek.weekStart} → {overview.thisWeek.weekEnd}</span>
              <span>·</span>
              <span className="text-[#F4F4F5] font-semibold">
                {overview.thisWeek.verdict} ({overview.thisWeek.avgScore}/100)
              </span>
            </div>
            <div className="text-sm sm:text-base font-medium text-[#FAFAFA]">
              {overview.thisWeek.headline}
            </div>
            <p className="text-xs sm:text-sm text-[#A1A1AA]">{overview.thisWeek.guidance}</p>
          </div>
        </div>
      )}

      {/* Main Split: Monthly Calendar Grid + Selected Day & AI Briefing */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Monthly Calendar */}
        <div className="lg:col-span-7 rounded-2xl bg-[#111114] border border-white/[0.07] p-4 sm:p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base sm:text-lg font-semibold text-[#FAFAFA]">
                {monthData ? `${monthData.monthName} ${monthData.year}` : `${viewYear}-${String(viewMonth).padStart(2, '0')}`}
              </h2>
              <p className="text-[11px] text-[#71717A]">
                Tap any day to inspect its 24-hour output heatmap &amp; AI regime briefing
              </p>
            </div>
            <div className="flex items-center gap-1.5">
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
                onClick={() => {
                  const t = new Date()
                  setViewYear(t.getUTCFullYear())
                  setViewMonth(t.getUTCMonth() + 1)
                  setSelectedDate(t.toISOString().slice(0, 10))
                }}
                className="h-8 px-3 rounded-lg border border-white/[0.08] bg-[#18181B] text-[11px] font-mono text-[#D4D4D8] hover:text-white transition-colors"
              >
                Today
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

          {/* Weekday Headers */}
          <div className="grid grid-cols-7 gap-1.5 text-center">
            {WEEKDAY_HEADERS.map((w) => (
              <div key={w} className="text-[10px] font-mono uppercase tracking-[0.14em] text-[#71717A] py-1">
                {w}
              </div>
            ))}
          </div>

          {/* Days Grid */}
          {loading ? (
            <div className="py-16 flex items-center justify-center text-xs text-[#71717A] gap-2">
              <PiSpinnerGap className="w-4 h-4 animate-spin" />
              <span>Scoring institutional calendar...</span>
            </div>
          ) : (
            <div className="grid grid-cols-7 gap-1.5">
              {Array.from({ length: leadingBlanks }).map((_, i) => (
                <div key={`blank-${i}`} className="h-[66px] sm:h-[74px]" />
              ))}
              {monthData?.days.map((day) => {
                const isSelected = day.date === selectedDate
                const isToday = day.date === now.toISOString().slice(0, 10)
                const dayNum = Number(day.date.slice(8, 10))
                return (
                  <button
                    key={day.date}
                    type="button"
                    onClick={() => setSelectedDate(day.date)}
                    className={cn(
                      'h-[66px] sm:h-[74px] rounded-xl p-2 flex flex-col justify-between text-left border transition-all',
                      isSelected
                        ? 'bg-[#18181B] border-[#F4F4F5]/60'
                        : 'bg-[#0D0D10] border-white/[0.05] hover:border-white/[0.16]',
                      day.verdict === 'CLOSED' && 'opacity-45'
                    )}
                  >
                    <div className="flex items-center justify-between w-full">
                      <span
                        className={cn(
                          'text-xs font-mono',
                          isToday ? 'text-white font-bold underline underline-offset-4' : 'text-[#D4D4D8]'
                        )}
                      >
                        {dayNum}
                      </span>
                      <span className={cn('w-1.5 h-1.5 rounded-full', verdictDotClass(day.verdict))} />
                    </div>
                    <div className="space-y-0.5">
                      <div className={cn('text-[9.5px] font-mono uppercase tracking-wider truncate', verdictTextClass(day.verdict))}>
                        {day.verdict}
                      </div>
                      {day.verdict !== 'CLOSED' && (
                        <div className="text-[10px] font-mono text-[#71717A] tabular-nums">
                          {day.score}/100
                        </div>
                      )}
                    </div>
                  </button>
                )
              })}
            </div>
          )}

          {/* Weekly Outlook List for Current Month */}
          {monthData?.weeks && monthData.weeks.length > 0 && (
            <div className="pt-3 border-t border-white/[0.06] space-y-2">
              <div className="text-[10px] font-mono uppercase tracking-[0.14em] text-[#71717A]">
                Weekly Regime Summary
              </div>
              <div className="divide-y divide-white/[0.05]">
                {monthData.weeks.map((wk) => (
                  <div key={wk.weekStart} className="py-2 flex items-center justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <span className="font-mono text-[#A1A1AA]">
                        {wk.weekStart.slice(5)} – {wk.weekEnd.slice(5)}
                      </span>
                      <span className="mx-2 text-[#52525B]">·</span>
                      <span className="text-[#D4D4D8] truncate">{wk.headline}</span>
                    </div>
                    <span className="font-mono text-[11px] text-[#F4F4F5] shrink-0">
                      {wk.verdict} ({wk.avgScore})
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Right: Selected Day Inspector + AI Regime Briefing */}
        <div className="lg:col-span-5 space-y-5">
          {selectedDay && (
            <>
              {/* Day Verdict + AI Brief */}
              <div className="rounded-2xl bg-[#111114] border border-white/[0.07] p-5 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-[11px] font-mono uppercase tracking-[0.14em] text-[#71717A]">
                      {selectedDay.dayName} · {selectedDay.date}
                    </div>
                    <h3 className="text-lg font-semibold text-[#FAFAFA] mt-0.5">
                      {selectedDay.verdict} · {selectedDay.score}/100
                    </h3>
                  </div>
                  <div className="text-right">
                    <div className="text-[10px] font-mono uppercase tracking-[0.12em] text-[#71717A]">
                      Recommended
                    </div>
                    <div className="text-xs font-mono text-[#F4F4F5] mt-0.5">
                      {selectedDay.recommendedMode.replace('_', ' ')}
                    </div>
                  </div>
                </div>

                {/* AI-Assisted Briefing Box */}
                <div className="rounded-xl bg-[#0B0B0E] border border-white/[0.08] p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-[0.14em] text-[#D4D4D8]">
                      <PiSparkle className="w-3.5 h-3.5 text-[#F4F4F5]" />
                      <span>TRAXO AI Regime Brief</span>
                    </div>
                    <span className="text-[10px] font-mono text-[#71717A]">
                      {aiPowered ? 'AI-Assisted' : 'Desk Telemetry'}
                    </span>
                  </div>

                  {aiLoading ? (
                    <div className="flex items-center gap-2 text-xs text-[#71717A] py-2">
                      <PiSpinnerGap className="w-3.5 h-3.5 animate-spin" />
                      <span>Analyzing institutional liquidity &amp; session factors...</span>
                    </div>
                  ) : (
                    <p className="text-[13px] text-[#D4D4D8] leading-relaxed">{aiBrief}</p>
                  )}

                  <form onSubmit={handleAskAi} className="flex items-center gap-2 pt-1">
                    <input
                      type="text"
                      value={aiQuestion}
                      onChange={(e) => setAiQuestion(e.target.value)}
                      placeholder={`Ask AI about ${selectedDay.date} (e.g. Trade Gold today?)`}
                      className="flex-1 h-9 px-3 rounded-lg bg-[#141418] border border-white/[0.08] text-xs text-[#F4F4F5] placeholder:text-[#52525B] focus:outline-none focus:border-white/25"
                    />
                    <button
                      type="submit"
                      disabled={aiLoading || !aiQuestion.trim()}
                      className="h-9 px-3 rounded-lg bg-[#F4F4F5] text-[#09090B] text-xs font-semibold hover:bg-white disabled:opacity-40 transition-colors flex items-center gap-1"
                    >
                      <span>Ask</span>
                      <PiArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </form>
                </div>

                {/* Active Macro / Seasonal Factors */}
                <div className="space-y-2">
                  <div className="text-[10px] font-mono uppercase tracking-[0.14em] text-[#71717A]">
                    Active Regime Drivers
                  </div>
                  <div className="space-y-2">
                    {selectedDay.factors.map((f, idx) => (
                      <div
                        key={idx}
                        className="rounded-xl bg-[#0D0D10] border border-white/[0.06] px-3.5 py-2.5 space-y-0.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-medium text-[#F4F4F5]">{f.title}</span>
                          <span className="text-[10px] font-mono uppercase text-[#71717A] shrink-0">
                            {f.category} · {f.impact}
                          </span>
                        </div>
                        <p className="text-[11.5px] text-[#8E8E93] leading-relaxed">{f.detail}</p>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Pair Guidance */}
                <div className="grid grid-cols-2 gap-3 pt-1">
                  <div className="rounded-xl bg-[#0D0D10] border border-white/[0.06] p-3">
                    <div className="text-[10px] font-mono uppercase tracking-[0.12em] text-[#71717A]">
                      Preferred Pairs
                    </div>
                    <div className="text-xs font-mono text-[#F4F4F5] mt-1">
                      {selectedDay.bestPairs.length > 0 ? selectedDay.bestPairs.join(', ') : 'Stay flat / Demo'}
                    </div>
                  </div>
                  <div className="rounded-xl bg-[#0D0D10] border border-white/[0.06] p-3">
                    <div className="text-[10px] font-mono uppercase tracking-[0.12em] text-[#71717A]">
                      Avoid / Caution
                    </div>
                    <div className="text-xs font-mono text-[#A1A1AA] mt-1">
                      {selectedDay.avoidPairs.join(', ')}
                    </div>
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Full 24-Hour Intraday Output Heatmap */}
      {selectedDay && (
        <div className="rounded-2xl bg-[#111114] border border-white/[0.07] p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="space-y-0.5">
              <div className="flex items-center gap-2 text-[11px] font-mono uppercase tracking-[0.14em] text-[#71717A]">
                <PiClock className="w-3.5 h-3.5" />
                <span>24-Hour Expected Output Map · {selectedDay.date}</span>
              </div>
              <p className="text-xs text-[#8E8E93]">
                Shown in your local time ({tzLabel}) and UTC. Click any hour bar to inspect its exact risk note.
              </p>
            </div>
            <div className="flex items-center gap-4 text-[11px] font-mono text-[#A1A1AA]">
              <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-[#F4F4F5]" /> PRIME</span>
              <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-[#A1A1AA]" /> NORMAL</span>
              <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-[#71717A]" /> CAUTION</span>
              <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-[#3F3F46]" /> AVOID</span>
            </div>
          </div>

          <div className="grid grid-cols-6 sm:grid-cols-12 lg:grid-cols-[repeat(24,minmax(0,1fr))] gap-1.5">
            {selectedDay.hours.map((slot) => {
              const isActive = slot.utcHour === selectedHour
              const barHeight = Math.max(18, Math.round((slot.score / 100) * 64))
              return (
                <button
                  key={slot.utcHour}
                  type="button"
                  onClick={() => setSelectedHour(slot.utcHour)}
                  className={cn(
                    'flex flex-col items-center justify-end gap-1.5 p-1.5 rounded-lg border transition-colors',
                    isActive
                      ? 'bg-[#18181B] border-[#F4F4F5]/60'
                      : 'bg-[#0D0D10] border-white/[0.05] hover:border-white/[0.15]'
                  )}
                  title={`${formatLocalHour(slot.utcHour)} ${tzLabel} (${slot.labelUtc} UTC) — ${slot.verdict}: ${slot.reason}`}
                >
                  <div className="w-full h-16 flex items-end justify-center">
                    <div
                      className={cn('w-2.5 rounded-sm transition-all', verdictDotClass(slot.verdict))}
                      style={{ height: `${barHeight}px` }}
                    />
                  </div>
                  <div className="text-[9.5px] font-mono text-[#D4D4D8] leading-none">
                    {formatLocalHour(slot.utcHour).slice(0, 2)}
                  </div>
                  <div className="text-[8.5px] font-mono text-[#71717A] leading-none">
                    {String(slot.utcHour).padStart(2, '0')}z
                  </div>
                </button>
              )
            })}
          </div>

          {activeHourSlot && (
            <div className="rounded-xl bg-[#0D0D10] border border-white/[0.06] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className={cn('w-2 h-2 rounded-full shrink-0', verdictDotClass(activeHourSlot.verdict))} />
                <span className="text-xs font-mono font-semibold text-[#FAFAFA]">
                  {formatLocalHour(activeHourSlot.utcHour)} {tzLabel} ({activeHourSlot.labelUtc} UTC) · {activeHourSlot.verdict} ({activeHourSlot.score}/100)
                </span>
              </div>
              <span className="text-xs text-[#A1A1AA]">{activeHourSlot.reason}</span>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
