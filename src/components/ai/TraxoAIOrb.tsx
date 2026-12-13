import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { AnimatePresence, motion } from 'framer-motion'
import { PiArrowDown, PiArrowUp, PiX } from 'react-icons/pi'
import { apiFetch } from '@/lib/api'
import { useAuthStore } from '@/stores/useAuthStore'

interface GuideAction {
  type: 'NAVIGATE' | 'SPOTLIGHT'
  route?: string
  target?: string
  label?: string
}

interface GuideAnswer {
  text: string
  followUps?: string[]
  actions?: GuideAction[]
}

interface SpotlightRect {
  top: number
  left: number
  width: number
  height: number
  label: string
  target: string
  routeKey: string
}

const PRESETS = [
  'How do I connect my live broker?',
  'How do I set up TRAXO Paper?',
  'Where do I turn on Auto-Trader?',
  'Explain RAW mode vs Guarded mode',
]

const TUTORIAL_STEPS: Array<{
  title: string
  body: string
  route?: string
  target?: string
  label?: string
}> = [
  {
    title: 'Welcome to TRAXO',
    body: 'Your account starts cleanly at $0.00. Nothing trades automatically until you connect cTrader (Live/Demo) or activate TRAXO Paper.',
    route: '/settings',
    target: 'settings-brokers',
    label: 'Click here to connect your broker',
  },
  {
    title: 'Choose Your Execution Venue',
    body: 'Open Broker Connections to link cTrader in one click, or configure TRAXO Paper to practice with a virtual balance first.',
    route: '/settings',
    target: 'settings-paper',
    label: 'Press here for TRAXO Paper',
  },
  {
    title: 'Arm Auto-Trader Anytime',
    body: 'Once your balance is ready, head to Strategies to switch Auto-Trader ON or inspect your performance per strategy.',
    route: '/strategies',
    target: 'strategy-autotrader',
    label: 'Click here to arm Auto-Trader',
  },
]

export function TraxoAIOrb() {
  const user = useAuthStore((s) => s.user)
  const uid = user?.id ?? null
  const location = useLocation()
  const navigate = useNavigate()

  const currentRouteKey = `${location.pathname}${location.search}`

  const [open, setOpen] = useState(false)
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [answer, setAnswer] = useState<GuideAnswer | null>(null)
  const [historyForApi, setHistoryForApi] = useState<Array<{ role: 'user' | 'model'; text: string }>>([])
  const [spotlight, setSpotlight] = useState<SpotlightRect | null>(null)
  const [tutorialStep, setTutorialStep] = useState<number | null>(null)
  const [accountMeta, setAccountMeta] = useState<{ balance: number; hasBroker: boolean } | null>(null)

  const spotlightTimerRef = useRef<number | null>(null)
  const dragMovedRef = useRef(false)
  const currentRouteRef = useRef(currentRouteKey)
  currentRouteRef.current = currentRouteKey

  // Fetch user's current balance & broker status once to gate the new-account tutorial accurately
  useEffect(() => {
    if (!uid) return
    let active = true
    apiFetch(`/api/paper/account?uid=${encodeURIComponent(uid)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!active || !data) return
        const bal = Number(data?.balance ?? 0)
        const hasBroker = data?.mode === 'ctrader'
        setAccountMeta({ balance: Number.isFinite(bal) ? bal : 0, hasBroker })

        const doneKey = `traxo_ai_tutorial_v1:${uid}`
        const alreadyDone = localStorage.getItem(doneKey) === '1'
        const isFreshZeroAccount = !hasBroker && bal === 0 && Number(data?.startingBalance ?? 0) === 0
        if (!alreadyDone && isFreshZeroAccount) {
          setTimeout(() => {
            if (active) setTutorialStep(0)
          }, 1200)
        }
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [uid])

  // CRITICAL FIX: Immediately clear spotlight whenever the user navigates to a different page
  useEffect(() => {
    if (spotlight && spotlight.routeKey !== currentRouteKey) {
      setSpotlight(null)
    }
  }, [currentRouteKey, spotlight])

  // Spotlight measurement helper (retries briefly after navigation so target DOM is mounted)
  const activateSpotlight = useCallback((target: string, label: string, expectedRoute?: string) => {
    if (spotlightTimerRef.current !== null) {
      window.clearTimeout(spotlightTimerRef.current)
      spotlightTimerRef.current = null
    }
    let attempts = 0
    const tryFind = () => {
      // Abort if user already navigated away from the intended page
      if (expectedRoute && currentRouteRef.current !== expectedRoute && !currentRouteRef.current.startsWith(expectedRoute.split('?')[0])) {
        return
      }
      const el = document.querySelector(`[data-traxo-guide="${target}"]`) as HTMLElement | null
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' })
        spotlightTimerRef.current = window.setTimeout(() => {
          const liveEl = document.querySelector(`[data-traxo-guide="${target}"]`) as HTMLElement | null
          if (!liveEl) return
          const rect = liveEl.getBoundingClientRect()
          if (rect.width > 0 && rect.height > 0) {
            setSpotlight({
              top: rect.top,
              left: rect.left,
              width: rect.width,
              height: rect.height,
              label,
              target,
              routeKey: currentRouteRef.current,
            })
          }
        }, 280)
        return
      }
      attempts += 1
      if (attempts < 14) {
        spotlightTimerRef.current = window.setTimeout(tryFind, 160)
      }
    }
    tryFind()
  }, [])

  // Keep spotlight aligned on resize/scroll, clear if target unmounts, and clear when user clicks target
  useEffect(() => {
    if (!spotlight) return
    const updateRect = () => {
      const el = document.querySelector(`[data-traxo-guide="${spotlight.target}"]`) as HTMLElement | null
      if (!el) {
        setSpotlight(null)
        return
      }
      const rect = el.getBoundingClientRect()
      if (rect.width <= 0 || rect.height <= 0) {
        setSpotlight(null)
        return
      }
      setSpotlight((prev) =>
        prev
          ? { ...prev, top: rect.top, left: rect.left, width: rect.width, height: rect.height }
          : null
      )
    }
    const handleClick = (e: MouseEvent) => {
      const targetEl = document.querySelector(`[data-traxo-guide="${spotlight.target}"]`)
      if (!targetEl || targetEl.contains(e.target as Node)) {
        setSpotlight(null)
      }
    }
    window.addEventListener('resize', updateRect)
    window.addEventListener('scroll', updateRect, true)
    window.addEventListener('click', handleClick, true)
    return () => {
      window.removeEventListener('resize', updateRect)
      window.removeEventListener('scroll', updateRect, true)
      window.removeEventListener('click', handleClick, true)
    }
  }, [spotlight])

  // Drive tutorial step navigation & spotlight
  useEffect(() => {
    if (tutorialStep === null) return
    const step = TUTORIAL_STEPS[tutorialStep]
    if (!step) return
    if (step.route && location.pathname !== step.route.split('?')[0]) {
      navigate(step.route)
    }
    if (step.target) {
      activateSpotlight(step.target, step.label || step.title, step.route)
    }
  }, [tutorialStep, navigate, location.pathname, activateSpotlight])

  const finishTutorial = () => {
    if (uid) {
      try {
        localStorage.setItem(`traxo_ai_tutorial_v1:${uid}`, '1')
      } catch {}
    }
    setTutorialStep(null)
    setSpotlight(null)
  }

  const executeActions = useCallback(
    (actions: GuideAction[]) => {
      let navDelay = 0
      let navRoute: string | undefined
      for (const act of actions) {
        if (act.type === 'NAVIGATE' && act.route) {
          navRoute = act.route
          navigate(act.route)
          navDelay = 320
        }
      }
      for (const act of actions) {
        if (act.type === 'SPOTLIGHT' && act.target) {
          window.setTimeout(() => {
            activateSpotlight(act.target!, act.label || 'Click here', navRoute)
          }, navDelay)
        }
      }
    },
    [navigate, activateSpotlight]
  )

  const sendPrompt = async (promptText: string) => {
    const clean = promptText.trim()
    if (!clean || busy) return
    setInput('')
    setOpen(true)
    setSpotlight(null)
    setBusy(true)

    const nextHistory = [...historyForApi, { role: 'user' as const, text: clean }].slice(-6)

    try {
      const resp = await apiFetch('/api/ai/guide', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: clean,
          currentRoute: currentRouteKey,
          balance: accountMeta?.balance ?? 0,
          hasBroker: accountMeta?.hasBroker ?? false,
          history: nextHistory,
        }),
      })
      const data = await resp.json().catch(() => null)
      const reply = String(data?.reply || 'How can I guide you inside TRAXO?')
      const actions: GuideAction[] = Array.isArray(data?.actions) ? data.actions : []
      const followUps: string[] = Array.isArray(data?.followUpChoices) ? data.followUpChoices : []

      // Guide mode: show ONLY TRAXO AI's current answer (no chat log, no echoing user prompt)
      setAnswer({ text: reply, followUps, actions })
      setHistoryForApi([...nextHistory, { role: 'model' as const, text: reply }].slice(-6))

      if (actions.length > 0) {
        executeActions(actions)
      }
    } catch {
      setAnswer({
        text: 'Connection interrupted. Try again in a moment.',
      })
    } finally {
      setBusy(false)
    }
  }

  if (!uid) return null

  const placeCalloutAbove =
    spotlight !== null &&
    typeof window !== 'undefined' &&
    spotlight.top + spotlight.height + 60 > window.innerHeight

  return (
    <>
      {/* Monochrome Spatial Spotlight Ring (Auto-clears on Page Change or Click) */}
      <AnimatePresence>
        {spotlight && spotlight.routeKey === currentRouteKey && (
          <motion.div
            key={`${spotlight.routeKey}:${spotlight.target}`}
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.96 }}
            transition={{ duration: 0.2 }}
            className="fixed z-[80] pointer-events-none"
            style={{
              top: Math.max(6, spotlight.top - 6),
              left: Math.max(6, spotlight.left - 6),
              width: spotlight.width + 12,
              height: spotlight.height + 12,
            }}
          >
            <div className="w-full h-full rounded-xl border border-[#F4F4F5]/85 shadow-[0_0_0_4px_rgba(244,244,245,0.12),0_0_28px_rgba(255,255,255,0.22)] animate-pulse" />

            <motion.div
              animate={{ y: placeCalloutAbove ? [0, -3, 0] : [0, 3, 0] }}
              transition={{ duration: 1.5, repeat: Infinity, ease: 'easeInOut' }}
              className={`absolute left-0 pointer-events-auto flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#0C0C0F]/95 backdrop-blur-xl border border-white/[0.18] shadow-[0_12px_32px_rgba(0,0,0,0.85)] ${
                placeCalloutAbove ? '-top-11' : '-bottom-11'
              }`}
              style={{ maxWidth: 'min(290px, calc(100vw - 24px))' }}
            >
              <span className="text-[#E4E4E7] shrink-0">
                {placeCalloutAbove ? (
                  <PiArrowDown className="w-3 h-3" />
                ) : (
                  <PiArrowUp className="w-3 h-3" />
                )}
              </span>
              <span className="text-[11.5px] font-medium text-[#F4F4F5] truncate">
                {spotlight.label}
              </span>
              <button
                type="button"
                onClick={() => setSpotlight(null)}
                className="ml-0.5 text-[#71717A] hover:text-white transition-colors shrink-0"
                aria-label="Dismiss highlight"
              >
                <PiX className="w-3 h-3" />
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* New-Account 3-Step Interactive Tutorial Card (Monochrome) */}
      <AnimatePresence>
        {tutorialStep !== null && TUTORIAL_STEPS[tutorialStep] && (
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 10 }}
            className="fixed bottom-22 right-5 z-[75] w-[320px] max-w-[calc(100vw-2rem)] rounded-2xl bg-[#0B0B0E]/95 backdrop-blur-2xl border border-white/[0.12] p-5 shadow-[0_24px_60px_rgba(0,0,0,0.85)] space-y-3"
          >
            <div className="flex items-center justify-between text-[10.5px] uppercase tracking-[0.14em] text-[#71717A]">
              <span>
                TRAXO AI · Step {tutorialStep + 1} of {TUTORIAL_STEPS.length}
              </span>
              <button
                type="button"
                onClick={finishTutorial}
                className="text-[#A1A1AA] hover:text-white"
              >
                Skip
              </button>
            </div>
            <div className="text-base font-semibold bg-gradient-to-b from-white via-[#E4E4E7] to-[#9CA3AF] bg-clip-text text-transparent">
              {TUTORIAL_STEPS[tutorialStep].title}
            </div>
            <p className="text-xs text-[#A1A1AA] leading-relaxed">
              {TUTORIAL_STEPS[tutorialStep].body}
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              {tutorialStep < TUTORIAL_STEPS.length - 1 ? (
                <button
                  type="button"
                  onClick={() => setTutorialStep((s) => (s !== null ? s + 1 : null))}
                  className="h-8 px-4 rounded-full bg-[#F4F4F5] text-[#09090B] text-xs font-semibold hover:bg-white transition-colors"
                >
                  Next
                </button>
              ) : (
                <button
                  type="button"
                  onClick={finishTutorial}
                  className="h-8 px-4 rounded-full bg-[#F4F4F5] text-[#09090B] text-xs font-semibold hover:bg-white transition-colors"
                >
                  Got it
                </button>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Ultra-Minimal Monochrome TRAXO AI Guide Panel (Not a Chatbot — Shows Answer Only) */}
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 12, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.97 }}
            transition={{ duration: 0.18 }}
            className="fixed bottom-5 right-5 z-[76] w-[340px] max-w-[calc(100vw-2rem)] rounded-2xl bg-[#0B0B0E]/95 backdrop-blur-2xl border border-white/[0.11] shadow-[0_24px_64px_rgba(0,0,0,0.88)] flex flex-col overflow-hidden"
          >
            {/* Minimal Header — No Orb, No Badges, No Page Subtitle */}
            <div className="px-4 py-3 border-b border-white/[0.07] flex items-center justify-between">
              <span className="text-[11px] font-semibold tracking-[0.14em] uppercase bg-gradient-to-b from-white via-[#E4E4E7] to-[#9CA3AF] bg-clip-text text-transparent">
                TRAXO AI
              </span>
              <div className="flex items-center gap-2">
                {answer && (
                  <button
                    type="button"
                    onClick={() => {
                      setAnswer(null)
                      setSpotlight(null)
                    }}
                    className="text-[10.5px] text-[#71717A] hover:text-[#E4E4E7] transition-colors"
                  >
                    Topics
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="p-0.5 text-[#71717A] hover:text-white transition-colors"
                  aria-label="Close TRAXO AI"
                >
                  <PiX className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Clean Body — Either Presets OR Single Current Guide Response (Zero Nested Cards) */}
            <div className="px-4 py-3.5 space-y-3 text-xs leading-relaxed">
              {busy ? (
                <div className="py-3 text-[#71717A] text-xs">Guiding you…</div>
              ) : answer ? (
                <div className="space-y-3">
                  <p className="text-[#E4E4E7] leading-relaxed">{answer.text}</p>

                  {answer.followUps && answer.followUps.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-0.5">
                      {answer.followUps.map((choice) => (
                        <button
                          key={choice}
                          type="button"
                          onClick={() => void sendPrompt(choice)}
                          className="px-2.5 py-1 rounded-full border border-white/[0.12] hover:border-white/[0.3] text-[11px] text-[#D4D4D8] hover:text-white transition-colors"
                        >
                          {choice}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-1">
                  {PRESETS.map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => void sendPrompt(p)}
                      className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-white/[0.04] text-[#D4D4D8] hover:text-white transition-colors text-[12px]"
                    >
                      {p}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Simple Monochrome Input Bar */}
            <form
              onSubmit={(e) => {
                e.preventDefault()
                void sendPrompt(input)
              }}
              className="px-3 py-2.5 border-t border-white/[0.07] flex items-center gap-2"
            >
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask TRAXO AI…"
                className="flex-1 bg-transparent text-xs text-[#F4F4F5] placeholder:text-[#71717A] focus:outline-none px-1"
              />
              <button
                type="submit"
                disabled={busy || !input.trim()}
                className="w-7 h-7 rounded-full bg-[#F4F4F5] text-[#09090B] flex items-center justify-center disabled:opacity-30 hover:bg-white transition-colors shrink-0"
                aria-label="Send"
              >
                <PiArrowUp className="w-3.5 h-3.5" />
              </button>
            </form>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Pure Standalone Draggable Glowing Liquid-Silver Orb with TRAXO Logo Imprinted Inside */}
      <AnimatePresence>
        {!open && (
          <motion.button
            type="button"
            drag
            dragMomentum={false}
            onDragStart={() => {
              dragMovedRef.current = true
            }}
            onDragEnd={() => {
              window.setTimeout(() => {
                dragMovedRef.current = false
              }, 140)
            }}
            initial={{ opacity: 0, scale: 0.88 }}
            animate={{
              opacity: 1,
              scale: 1,
              y: [0, -3, 0],
            }}
            exit={{ opacity: 0, scale: 0.85 }}
            transition={{
              opacity: { duration: 0.18 },
              scale: { duration: 0.18 },
              y: { duration: 4.2, repeat: Infinity, ease: 'easeInOut' },
            }}
            whileHover={{ scale: 1.06 }}
            whileTap={{ scale: 0.95 }}
            onClick={() => {
              if (dragMovedRef.current) return
              setOpen(true)
            }}
            aria-label="Open TRAXO AI Guide"
            title="Drag to move · Click to ask TRAXO AI"
            className="fixed bottom-6 right-5 z-[74] w-12 h-12 rounded-full flex items-center justify-center cursor-grab active:cursor-grabbing focus:outline-none overflow-hidden touch-none"
            style={{
              background:
                'radial-gradient(circle at 30% 26%, #FFFFFF 0%, #E4E4E7 30%, #A1A1AA 62%, #27272A 100%)',
              boxShadow:
                '0 10px 30px rgba(0, 0, 0, 0.78), inset 0 1px 2px rgba(255, 255, 255, 0.9), 0 0 22px rgba(244, 244, 245, 0.28)',
            }}
          >
            <svg
              viewBox="0 0 32 32"
              fill="none"
              aria-hidden="true"
              className="w-6 h-6 select-none pointer-events-none"
              style={{ filter: 'drop-shadow(0 1px 0 rgba(255,255,255,0.65))' }}
            >
              {/* Embossed TRAXO TX Monogram */}
              <path
                d="M5 7.5H17.5M11.25 7.5V24.5"
                stroke="#18181B"
                strokeOpacity="0.82"
                strokeWidth="2.8"
                strokeLinecap="round"
              />
              <path
                d="M16.5 24.5L26.5 9.5M18 11.5L26 24.5"
                stroke="#18181B"
                strokeOpacity="0.82"
                strokeWidth="2.6"
                strokeLinecap="round"
              />
            </svg>
          </motion.button>
        )}
      </AnimatePresence>
    </>
  )
}
