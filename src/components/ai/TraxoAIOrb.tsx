import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { AnimatePresence, motion } from 'framer-motion'
import { PiArrowUp, PiX } from 'react-icons/pi'
import { apiFetch } from '@/lib/api'
import { useAuthStore } from '@/stores/useAuthStore'

interface ChatMessage {
  role: 'user' | 'model'
  text: string
  followUps?: string[]
}

interface GuideAction {
  type: 'NAVIGATE' | 'SPOTLIGHT'
  route?: string
  target?: string
  label?: string
}

interface SpotlightRect {
  top: number
  left: number
  width: number
  height: number
  label: string
  target: string
}

const PRESETS = [
  'How do I connect my live broker?',
  'How do I turn on TRAXO Paper and set my balance?',
  'Explain RAW mode vs Guarded mode',
  'Where do I turn on Auto-Trader?',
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
    body: 'Your account starts cleanly at $0.00. Nothing trades automatically until you choose either cTrader (Live/Demo) or TRAXO Paper.',
    target: 'topbar-balance',
    label: 'Starts at $0.00 until configured',
  },
  {
    title: 'Choose Your Execution Venue',
    body: 'Open Settings to connect your cTrader broker in one click, or turn on TRAXO Paper and set your virtual starting balance and risk mode.',
    route: '/settings',
    target: 'settings-brokers',
    label: 'Connect cTrader or configure TRAXO Paper below',
  },
  {
    title: 'Arm Auto-Trader Anytime',
    body: 'Once your balance is ready, head to Strategies to switch Auto-Trader on or inspect your personal trade history per strategy.',
    route: '/strategies',
    target: 'strategy-autotrader',
    label: 'Open Auto-Trader here',
  },
]

export function TraxoAIOrb() {
  const user = useAuthStore((s) => s.user)
  const uid = user?.id ?? null
  const location = useLocation()
  const navigate = useNavigate()

  const [open, setOpen] = useState(false)
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [spotlight, setSpotlight] = useState<SpotlightRect | null>(null)
  const [tutorialStep, setTutorialStep] = useState<number | null>(null)
  const [accountMeta, setAccountMeta] = useState<{ balance: number; hasBroker: boolean } | null>(null)

  const scrollRef = useRef<HTMLDivElement | null>(null)
  const dragMovedRef = useRef(false)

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

        // Strictly ONLY trigger tutorial for brand-new $0 accounts without a broker that haven't completed it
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

  // Spotlight measurement helper (retries briefly after route navigation so target DOM is mounted)
  const activateSpotlight = useCallback((target: string, label: string) => {
    let attempts = 0
    const tryFind = () => {
      const el = document.querySelector(`[data-traxo-guide="${target}"]`) as HTMLElement | null
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' })
        setTimeout(() => {
          const rect = el.getBoundingClientRect()
          if (rect.width > 0 && rect.height > 0) {
            setSpotlight({
              top: rect.top,
              left: rect.left,
              width: rect.width,
              height: rect.height,
              label,
              target,
            })
          }
        }, 260)
        return
      }
      attempts += 1
      if (attempts < 10) {
        setTimeout(tryFind, 160)
      }
    }
    tryFind()
  }, [])

  // Keep spotlight aligned on resize/scroll and clear when user clicks the highlighted element
  useEffect(() => {
    if (!spotlight) return
    const updateRect = () => {
      const el = document.querySelector(`[data-traxo-guide="${spotlight.target}"]`) as HTMLElement | null
      if (!el) return
      const rect = el.getBoundingClientRect()
      setSpotlight((prev) =>
        prev
          ? { ...prev, top: rect.top, left: rect.left, width: rect.width, height: rect.height }
          : null
      )
    }
    const handleClick = (e: MouseEvent) => {
      const targetEl = document.querySelector(`[data-traxo-guide="${spotlight.target}"]`)
      if (targetEl && targetEl.contains(e.target as Node)) {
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
      activateSpotlight(step.target, step.label || step.title)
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

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight
    }
  }, [messages, busy])

  const executeActions = useCallback(
    (actions: GuideAction[]) => {
      let navDelay = 0
      for (const act of actions) {
        if (act.type === 'NAVIGATE' && act.route) {
          navigate(act.route)
          navDelay = 300
        }
      }
      for (const act of actions) {
        if (act.type === 'SPOTLIGHT' && act.target) {
          setTimeout(() => {
            activateSpotlight(act.target!, act.label || 'Tap here')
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

    const nextHistory = [...messages, { role: 'user' as const, text: clean }]
    setMessages(nextHistory)
    setBusy(true)

    try {
      const resp = await apiFetch('/api/ai/guide', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: clean,
          currentRoute: `${location.pathname}${location.search}`,
          balance: accountMeta?.balance ?? 0,
          hasBroker: accountMeta?.hasBroker ?? false,
          history: nextHistory.slice(-6).map((m) => ({ role: m.role, text: m.text })),
        }),
      })
      const data = await resp.json().catch(() => null)
      const reply = String(data?.reply || 'How can I guide you inside TRAXO?')
      const actions: GuideAction[] = Array.isArray(data?.actions) ? data.actions : []
      const followUps: string[] = Array.isArray(data?.followUpChoices) ? data.followUpChoices : []

      setMessages((prev) => [...prev, { role: 'model', text: reply, followUps }])
      if (actions.length > 0) {
        executeActions(actions)
      }
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          role: 'model',
          text: 'Connection interrupted. Try again in a moment or open Settings directly.',
        },
      ])
    } finally {
      setBusy(false)
    }
  }

  if (!uid) return null

  return (
    <>
      {/* Spatial Spotlight Ring Circling Target UI Element */}
      <AnimatePresence>
        {spotlight && (
          <motion.div
            key={spotlight.target}
            initial={{ opacity: 0, scale: 0.94 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.96 }}
            transition={{ duration: 0.25 }}
            className="fixed z-[70] pointer-events-none"
            style={{
              top: spotlight.top - 6,
              left: spotlight.left - 6,
              width: spotlight.width + 12,
              height: spotlight.height + 12,
            }}
          >
            <div className="w-full h-full rounded-xl border border-[#E4E4E7]/85 shadow-[0_0_0_4px_rgba(228,228,231,0.12),0_0_28px_rgba(255,255,255,0.22)] animate-pulse" />
            <div className="absolute left-0 -bottom-9 pointer-events-auto flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#111114]/95 border border-white/[0.14] shadow-xl">
              <span className="text-[11.5px] font-medium text-[#F4F4F5] whitespace-nowrap">
                {spotlight.label}
              </span>
              <button
                type="button"
                onClick={() => setSpotlight(null)}
                className="text-[#71717A] hover:text-white"
                aria-label="Dismiss highlight"
              >
                <PiX className="w-3 h-3" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* New-Account 3-Step Interactive Tutorial Card (Zero Nag for Existing Users) */}
      <AnimatePresence>
        {tutorialStep !== null && TUTORIAL_STEPS[tutorialStep] && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            className="fixed bottom-24 right-5 z-[75] w-[320px] max-w-[calc(100vw-2.5rem)] rounded-2xl bg-[#0C0C0F]/95 backdrop-blur-2xl border border-white/[0.12] p-5 shadow-[0_24px_60px_rgba(0,0,0,0.85)] space-y-3"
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

      {/* TRAXO AI Chat & Guidance Panel */}
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 14, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.96 }}
            transition={{ duration: 0.2 }}
            className="fixed bottom-24 right-5 z-[72] w-[350px] max-w-[calc(100vw-2.5rem)] rounded-2xl bg-[#0B0B0E]/95 backdrop-blur-2xl border border-white/[0.11] shadow-[0_24px_64px_rgba(0,0,0,0.85)] flex flex-col overflow-hidden"
          >
            <div className="px-4 py-3 border-b border-white/[0.07] flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <span
                  className="w-3 h-3 rounded-full shrink-0"
                  style={{
                    background:
                      'radial-gradient(circle at 32% 28%, #FFFFFF 0%, #D4D4D8 45%, #52525B 100%)',
                  }}
                />
                <span className="text-xs font-semibold tracking-[0.12em] uppercase bg-gradient-to-b from-white via-[#E4E4E7] to-[#9CA3AF] bg-clip-text text-transparent">
                  TRAXO AI
                </span>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="p-1 text-[#71717A] hover:text-white transition-colors"
                aria-label="Close TRAXO AI"
              >
                <PiX className="w-4 h-4" />
              </button>
            </div>

            <div
              ref={scrollRef}
              className="px-4 py-4 max-h-[320px] overflow-y-auto space-y-3.5 text-xs leading-relaxed"
            >
              {messages.length === 0 ? (
                <div className="space-y-3">
                  <p className="text-[#A1A1AA]">
                    Ask anything about TRAXO or ask me to take you directly to a feature.
                  </p>
                  <div className="space-y-1.5">
                    {PRESETS.map((p) => (
                      <button
                        key={p}
                        type="button"
                        onClick={() => void sendPrompt(p)}
                        className="w-full text-left px-3 py-2 rounded-lg border border-white/[0.08] hover:border-white/[0.2] hover:bg-white/[0.03] text-[#E4E4E7] transition-colors"
                      >
                        {p}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                messages.map((m, idx) => (
                  <div
                    key={idx}
                    className={
                      m.role === 'user'
                        ? 'ml-8 text-right text-[#F4F4F5] font-medium'
                        : 'mr-4 text-left text-[#D4D4D8] space-y-2'
                    }
                  >
                    <div>{m.text}</div>
                    {m.role === 'model' && m.followUps && m.followUps.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {m.followUps.map((choice) => (
                          <button
                            key={choice}
                            type="button"
                            onClick={() => void sendPrompt(choice)}
                            className="px-2.5 py-1 rounded-full border border-white/[0.14] hover:border-white/[0.3] text-[11px] text-[#E4E4E7] transition-colors"
                          >
                            {choice}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                ))
              )}
              {busy && <div className="text-[#71717A] text-[11px]">Thinking…</div>}
            </div>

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
                className="w-7 h-7 rounded-full bg-[#F4F4F5] text-[#09090B] flex items-center justify-center disabled:opacity-35 hover:bg-white transition-colors shrink-0"
                aria-label="Send"
              >
                <PiArrowUp className="w-3.5 h-3.5" />
              </button>
            </form>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Minimalist Liquid-Silver Floating Draggable Orb */}
      <motion.button
        type="button"
        drag
        dragMomentum={false}
        onDragStart={() => {
          dragMovedRef.current = true
        }}
        onDragEnd={() => {
          setTimeout(() => {
            dragMovedRef.current = false
          }, 120)
        }}
        onClick={() => {
          if (dragMovedRef.current) return
          setOpen((v) => !v)
        }}
        animate={{
          y: [0, -3, 0],
        }}
        transition={{
          y: { duration: 4.2, repeat: Infinity, ease: 'easeInOut' },
        }}
        aria-label="Open TRAXO AI"
        title="TRAXO AI — Drag to move or tap to ask"
        className="fixed bottom-6 right-5 z-[74] w-12 h-12 rounded-full cursor-grab active:cursor-grabbing focus:outline-none touch-none"
        style={{
          background:
            'radial-gradient(circle at 30% 26%, #FFFFFF 0%, #E4E4E7 28%, #A1A1AA 60%, #27272A 100%)',
          boxShadow:
            '0 10px 30px rgba(0, 0, 0, 0.75), inset 0 1px 2px rgba(255, 255, 255, 0.85), 0 0 18px rgba(228, 228, 231, 0.2)',
        }}
      />
    </>
  )
}
