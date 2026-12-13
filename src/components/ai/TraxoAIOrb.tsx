import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { AnimatePresence, motion } from 'framer-motion'
import {
  PiArrowCounterClockwise,
  PiArrowDown,
  PiArrowUp,
  PiCompass,
  PiCursorClick,
  PiLightning,
  PiPlugsConnected,
  PiShieldCheck,
  PiSparkle,
  PiWallet,
  PiX,
} from 'react-icons/pi'
import { apiFetch } from '@/lib/api'
import { useAuthStore } from '@/stores/useAuthStore'

interface GuideAction {
  type: 'NAVIGATE' | 'SPOTLIGHT'
  route?: string
  target?: string
  label?: string
}

interface ChatMessage {
  role: 'user' | 'model'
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
}

const PRESET_CARDS = [
  {
    title: 'Connect Broker',
    subtitle: 'Link cTrader live or demo',
    prompt: 'How do I connect my live broker?',
    icon: PiPlugsConnected,
  },
  {
    title: 'TRAXO Paper',
    subtitle: 'Set virtual starting balance',
    prompt: 'How do I turn on TRAXO Paper and set my balance?',
    icon: PiWallet,
  },
  {
    title: 'Auto-Trader',
    subtitle: 'Arm automated execution',
    prompt: 'Where do I turn on Auto-Trader?',
    icon: PiLightning,
  },
  {
    title: 'RAW vs Guarded',
    subtitle: 'Compare risk & filters',
    prompt: 'Explain RAW mode vs Guarded mode',
    icon: PiShieldCheck,
  },
] as const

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
    label: 'Press here for TRAXO Paper & Capital',
  },
  {
    title: 'Arm Auto-Trader Anytime',
    body: 'Once your balance is ready, head to Strategies to switch Auto-Trader ON or inspect your performance per strategy.',
    route: '/strategies',
    target: 'strategy-autotrader',
    label: 'Click here to arm Auto-Trader',
  },
]

function getPageDisplayName(pathname: string): string {
  if (pathname.startsWith('/settings')) return 'Settings'
  if (pathname.startsWith('/strategies')) return 'Strategies'
  if (pathname.startsWith('/journal')) return 'Journal'
  if (pathname.startsWith('/profile')) return 'Profile'
  if (pathname.startsWith('/notifications')) return 'Signal & Ops'
  if (pathname.startsWith('/admin')) return 'Admin'
  return 'Terminal'
}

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
  const pageName = getPageDisplayName(location.pathname)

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

  // Spotlight measurement helper (retries cleanly after route navigation so target DOM is mounted)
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
        }, 280)
        return
      }
      attempts += 1
      if (attempts < 14) {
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
      if (rect.width > 0 && rect.height > 0) {
        setSpotlight((prev) =>
          prev
            ? { ...prev, top: rect.top, left: rect.left, width: rect.width, height: rect.height }
            : null
        )
      }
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
          navDelay = 320
        }
      }
      for (const act of actions) {
        if (act.type === 'SPOTLIGHT' && act.target) {
          setTimeout(() => {
            activateSpotlight(act.target!, act.label || 'Click here')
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

      setMessages((prev) => [...prev, { role: 'model', text: reply, followUps, actions }])
      if (actions.length > 0) {
        executeActions(actions)
      }
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          role: 'model',
          text: 'Connection interrupted. Try again in a moment or pick a quick guide option.',
        },
      ])
    } finally {
      setBusy(false)
    }
  }

  if (!uid) return null

  // Place spotlight callout above the target if the target is near the bottom of the screen
  const placeCalloutAbove =
    spotlight !== null &&
    typeof window !== 'undefined' &&
    spotlight.top + spotlight.height + 64 > window.innerHeight

  return (
    <>
      {/* Interactive Spatial Spotlight Beacon ("Click here / Go here / Press here") */}
      <AnimatePresence>
        {spotlight && (
          <motion.div
            key={spotlight.target}
            initial={{ opacity: 0, scale: 0.94 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.96 }}
            transition={{ duration: 0.22 }}
            className="fixed z-[80] pointer-events-none"
            style={{
              top: Math.max(6, spotlight.top - 6),
              left: Math.max(6, spotlight.left - 6),
              width: spotlight.width + 12,
              height: spotlight.height + 12,
            }}
          >
            {/* Glowing Emerald + Silver Target Frame */}
            <div className="w-full h-full rounded-2xl border-2 border-emerald-400/90 shadow-[0_0_0_5px_rgba(16,185,129,0.18),0_0_32px_rgba(16,185,129,0.35)] animate-pulse" />

            {/* Floating Directional Callout Pill */}
            <motion.div
              animate={{ y: placeCalloutAbove ? [0, -4, 0] : [0, 4, 0] }}
              transition={{ duration: 1.4, repeat: Infinity, ease: 'easeInOut' }}
              className={`absolute left-0 pointer-events-auto flex items-center gap-2 px-3.5 py-2 rounded-full bg-[#0A0E0C]/95 backdrop-blur-xl border border-emerald-400/50 shadow-[0_12px_32px_rgba(0,0,0,0.85)] ${
                placeCalloutAbove ? '-top-12' : '-bottom-12'
              }`}
              style={{ maxWidth: 'min(300px, calc(100vw - 24px))' }}
            >
              <span className="flex items-center justify-center w-5 h-5 rounded-full bg-emerald-500/20 text-emerald-300 shrink-0">
                {placeCalloutAbove ? (
                  <PiArrowDown className="w-3.5 h-3.5" />
                ) : (
                  <PiArrowUp className="w-3.5 h-3.5" />
                )}
              </span>
              <span className="text-[11.5px] font-semibold text-white truncate">
                {spotlight.label}
              </span>
              <button
                type="button"
                onClick={() => setSpotlight(null)}
                className="ml-0.5 text-[#71717A] hover:text-white transition-colors shrink-0"
                aria-label="Dismiss highlight"
              >
                <PiX className="w-3.5 h-3.5" />
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* New-Account 3-Step Interactive Tutorial Card */}
      <AnimatePresence>
        {tutorialStep !== null && TUTORIAL_STEPS[tutorialStep] && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            className="fixed bottom-24 right-5 z-[75] w-[328px] max-w-[calc(100vw-2rem)] rounded-2xl bg-[#0A0A0D]/95 backdrop-blur-2xl border border-white/[0.12] p-5 shadow-[0_24px_60px_rgba(0,0,0,0.85)] space-y-3"
          >
            <div className="flex items-center justify-between text-[10.5px] uppercase tracking-[0.14em] text-emerald-400/90">
              <span>
                TRAXO Guide · Step {tutorialStep + 1} of {TUTORIAL_STEPS.length}
              </span>
              <button
                type="button"
                onClick={finishTutorial}
                className="text-[#A1A1AA] hover:text-white"
              >
                Skip
              </button>
            </div>
            <div className="text-base font-semibold text-white">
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
                  className="h-8 px-4 rounded-full bg-emerald-400 text-[#05100B] text-xs font-semibold hover:bg-emerald-300 transition-colors"
                >
                  Next step
                </button>
              ) : (
                <button
                  type="button"
                  onClick={finishTutorial}
                  className="h-8 px-4 rounded-full bg-emerald-400 text-[#05100B] text-xs font-semibold hover:bg-emerald-300 transition-colors"
                >
                  Got it
                </button>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* TRAXO AI Interactive Co-Pilot Drawer */}
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 18, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 14, scale: 0.96 }}
            transition={{ duration: 0.2 }}
            className="fixed bottom-5 right-5 z-[76] w-[372px] max-w-[calc(100vw-2rem)] rounded-[22px] bg-[#09090C]/95 backdrop-blur-2xl border border-white/[0.12] shadow-[0_28px_80px_rgba(0,0,0,0.9)] flex flex-col overflow-hidden"
          >
            {/* Header */}
            <div className="px-4 py-3.5 border-b border-white/[0.08] bg-gradient-to-r from-white/[0.03] to-emerald-500/[0.04] flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <span className="relative flex items-center justify-center w-7 h-7 rounded-full bg-white/[0.06] border border-white/[0.12]">
                  <span
                    className="w-3.5 h-3.5 rounded-full"
                    style={{
                      background:
                        'radial-gradient(circle at 32% 28%, #FFFFFF 0%, #D4D4D8 45%, #52525B 100%)',
                    }}
                  />
                  <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-400 border-2 border-[#09090C]" />
                </span>
                <div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-semibold tracking-[0.1em] uppercase text-white">
                      TRAXO AI
                    </span>
                    <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/25 font-medium">
                      Guide
                    </span>
                  </div>
                  <div className="text-[10.5px] text-[#8E8E93] flex items-center gap-1">
                    <PiCompass className="w-3 h-3 text-emerald-400/80" />
                    <span>Viewing {pageName}</span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1">
                {messages.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setMessages([])
                      setSpotlight(null)
                    }}
                    className="p-1.5 rounded-lg text-[#71717A] hover:text-white hover:bg-white/[0.06] transition-colors"
                    title="New conversation"
                    aria-label="Reset chat"
                  >
                    <PiArrowCounterClockwise className="w-3.5 h-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="p-1.5 rounded-lg text-[#71717A] hover:text-white hover:bg-white/[0.06] transition-colors"
                  aria-label="Close TRAXO AI"
                >
                  <PiX className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Conversation / Presets Body */}
            <div
              ref={scrollRef}
              className="px-4 py-4 max-h-[360px] overflow-y-auto space-y-3.5 text-xs leading-relaxed"
            >
              {messages.length === 0 ? (
                <div className="space-y-3.5">
                  <div className="rounded-xl bg-white/[0.03] border border-white/[0.07] p-3">
                    <div className="flex items-center gap-1.5 text-[11px] font-semibold text-emerald-300 mb-1">
                      <PiSparkle className="w-3.5 h-3.5" />
                      <span>Interactive Co-Pilot</span>
                    </div>
                    <p className="text-[11.5px] text-[#A1A1AA] leading-relaxed">
                      Ask me anything or tap a shortcut below — I&apos;ll take you straight to the right page and highlight exactly where to click.
                    </p>
                  </div>

                  {/* Clean 2x2 Preset Action Grid */}
                  <div className="grid grid-cols-2 gap-2">
                    {PRESET_CARDS.map((card) => {
                      const Icon = card.icon
                      return (
                        <button
                          key={card.title}
                          type="button"
                          onClick={() => void sendPrompt(card.prompt)}
                          className="group text-left p-3 rounded-xl bg-white/[0.025] hover:bg-white/[0.06] border border-white/[0.08] hover:border-emerald-400/35 transition-all"
                        >
                          <div className="w-7 h-7 rounded-lg bg-white/[0.05] group-hover:bg-emerald-500/15 border border-white/[0.08] group-hover:border-emerald-400/30 flex items-center justify-center text-[#D4D4D8] group-hover:text-emerald-300 mb-2 transition-colors">
                            <Icon className="w-3.5 h-3.5" />
                          </div>
                          <div className="text-[11.5px] font-semibold text-[#F4F4F5] leading-tight">
                            {card.title}
                          </div>
                          <div className="text-[10.5px] text-[#71717A] mt-0.5 leading-snug">
                            {card.subtitle}
                          </div>
                        </button>
                      )
                    })}
                  </div>
                </div>
              ) : (
                messages.map((m, idx) => {
                  const hasGuideAction = Boolean(m.actions && m.actions.length > 0)
                  return (
                    <div
                      key={idx}
                      className={m.role === 'user' ? 'flex justify-end' : 'flex justify-start'}
                    >
                      {m.role === 'user' ? (
                        <div className="max-w-[84%] rounded-2xl rounded-br-md px-3.5 py-2 bg-[#F4F4F5] text-[#09090B] font-medium text-[12px] shadow-sm">
                          {m.text}
                        </div>
                      ) : (
                        <div className="max-w-[92%] rounded-2xl rounded-bl-md px-3.5 py-2.5 bg-white/[0.04] border border-white/[0.08] text-[#E4E4E7] space-y-2.5">
                          <div className="text-[12px] leading-relaxed">{m.text}</div>

                          {hasGuideAction && (
                            <button
                              type="button"
                              onClick={() => executeActions(m.actions!)}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/30 text-emerald-300 text-[11px] font-semibold transition-colors"
                            >
                              <PiCursorClick className="w-3.5 h-3.5" />
                              <span>Show me where to click</span>
                            </button>
                          )}

                          {m.followUps && m.followUps.length > 0 && (
                            <div className="flex flex-wrap gap-1.5 pt-0.5">
                              {m.followUps.map((choice) => (
                                <button
                                  key={choice}
                                  type="button"
                                  onClick={() => void sendPrompt(choice)}
                                  className="px-2.5 py-1 rounded-full bg-white/[0.03] hover:bg-white/[0.09] border border-white/[0.12] hover:border-white/[0.28] text-[11px] text-[#E4E4E7] transition-colors"
                                >
                                  {choice}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )
                })
              )}

              {busy && (
                <div className="flex items-center gap-2 text-[#8E8E93] text-[11px] pl-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />
                  <span>Guiding you…</span>
                </div>
              )}
            </div>

            {/* Input Bar (100% Unobstructed — Orb Hidden While Open) */}
            <form
              onSubmit={(e) => {
                e.preventDefault()
                void sendPrompt(input)
              }}
              className="px-3 py-2.5 border-t border-white/[0.08] bg-[#0D0D11] flex items-center gap-2"
            >
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask where anything is or how it works…"
                className="flex-1 bg-white/[0.04] border border-white/[0.08] focus:border-emerald-400/40 rounded-full px-3.5 py-2 text-xs text-[#F4F4F5] placeholder:text-[#71717A] focus:outline-none transition-colors"
              />
              <button
                type="submit"
                disabled={busy || !input.trim()}
                className="w-8 h-8 rounded-full bg-emerald-400 text-[#05100B] flex items-center justify-center disabled:opacity-30 hover:bg-emerald-300 transition-colors shrink-0 shadow-md"
                aria-label="Send"
              >
                <PiArrowUp className="w-4 h-4 font-bold" />
              </button>
            </form>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Inviting Floating "Click me · TRAXO AI" Hub Trigger (Hidden when Drawer is Open so it NEVER overlaps Send!) */}
      <AnimatePresence>
        {!open && (
          <motion.button
            type="button"
            initial={{ opacity: 0, scale: 0.9, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.85, y: 8 }}
            whileHover={{ scale: 1.03 }}
            whileTap={{ scale: 0.97 }}
            onClick={() => setOpen(true)}
            aria-label="Open TRAXO AI Guide"
            title="Click to open TRAXO AI interactive guide"
            className="fixed bottom-5 right-5 z-[74] group flex items-center gap-2.5 pl-2 pr-3.5 py-2 rounded-full bg-[#0B0C0F]/95 backdrop-blur-xl border border-white/[0.14] hover:border-emerald-400/45 shadow-[0_14px_40px_rgba(0,0,0,0.85)] transition-colors focus:outline-none"
          >
            {/* Glowing Liquid-Silver Orb with Emerald Live Dot */}
            <span className="relative flex items-center justify-center w-9 h-9 rounded-full shrink-0">
              <span
                className="w-8 h-8 rounded-full block"
                style={{
                  background:
                    'radial-gradient(circle at 30% 26%, #FFFFFF 0%, #E4E4E7 30%, #A1A1AA 62%, #27272A 100%)',
                  boxShadow:
                    'inset 0 1px 2px rgba(255,255,255,0.9), 0 0 16px rgba(16,185,129,0.28)',
                }}
              />
              <span className="absolute top-0 right-0 w-2.5 h-2.5 rounded-full bg-emerald-400 border-2 border-[#0B0C0F]">
                <span className="absolute inset-0 rounded-full bg-emerald-400 animate-ping opacity-75" />
              </span>
            </span>

            {/* Clear "Click me" Invite Label */}
            <span className="flex flex-col items-start text-left leading-tight">
              <span className="text-[11.5px] font-semibold text-white tracking-wide">
                TRAXO AI
              </span>
              <span className="text-[10px] text-emerald-300/90 font-medium flex items-center gap-1">
                <span>Click me · Guide</span>
              </span>
            </span>
          </motion.button>
        )}
      </AnimatePresence>
    </>
  )
}
