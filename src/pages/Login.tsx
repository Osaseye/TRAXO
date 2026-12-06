import { memo, useState, useId } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import {
  PiEye,
  PiEyeSlash,
  PiArrowRight,
  PiGoogleLogo,
  PiKey,
  PiLockKey,
  PiEnvelopeSimple,
  PiShieldCheck,
} from 'react-icons/pi'
import { useAuthStore } from '@/stores/useAuthStore'
import { requestLoginAccessCode } from '@/lib/api'
import { isAdminEmail } from '@/lib/userSignalScope'
import { getFirebaseErrorMessage } from '@/lib/utils'

const LoginAmbientBackdrop = memo(function LoginAmbientBackdrop() {
  return (
    <div
      className="fixed inset-0 pointer-events-none overflow-hidden"
      style={{
        backgroundImage:
          'radial-gradient(600px 320px at 50% 22%, rgba(52,211,153,0.08), transparent 70%), radial-gradient(rgba(255,255,255,0.14) 1px, transparent 1px)',
        backgroundSize: '100% 100%, 32px 32px',
      }}
    >
      {/* Ambient floating ticker telemetry badges */}
      <div className="absolute top-8 left-8 hidden md:flex items-center gap-4 text-[11px] font-sans text-[#71717A]">
        <span className="flex items-center gap-1.5">
          <span className="w-1.5 h-1.5 rounded-full bg-[#34D399]" />
          SYS.ONLINE · 14ms
        </span>
        <span className="text-white/10">/</span>
        <span>EURUSD 1.0842 ▲</span>
        <span className="text-white/10">/</span>
        <span>XAUUSD 2742.80 ▼</span>
      </div>

      <div className="absolute top-8 right-8 hidden md:flex items-center gap-3 text-[11px] font-sans text-[#71717A]">
        <span>ORCHESTRATOR v4.2</span>
        <span className="w-1 h-1 rounded-full bg-white/30" />
        <span className="text-[#34D399]">QUANT ENGINE ACTIVE</span>
      </div>
    </div>
  )
})

export default function Login() {
  const [showPw, setShowPw] = useState(false)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [accessCode, setAccessCode] = useState('')
  const [requestBusy, setRequestBusy] = useState(false)
  const [requestNotice, setRequestNotice] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const emailId = useId()
  const passwordId = useId()
  const codeId = useId()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const timedOutNotice =
    searchParams.get('reason') === 'session_timeout'
      ? 'Your session timed out after 15 minutes of inactivity. Enter a fresh 5-digit code to sign back in.'
      : null
  const signIn = useAuthStore((s) => s.signIn)
  const signInWithGoogle = useAuthStore((s) => s.signInWithGoogle)
  const isLoading = useAuthStore((s) => s.isLoading)

  const isAdminBypass = isAdminEmail(email)

  const handleRequestCode = async () => {
    setError(null)
    setRequestNotice(null)
    const cleanEmail = email.trim()
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setError('Enter your email address first to request a 5-digit code from the admin.')
      return
    }
    setRequestBusy(true)
    try {
      const res = (await requestLoginAccessCode(cleanEmail)) as { message?: string }
      setRequestNotice(
        res?.message || 'Request sent to admin. Ask the admin for your 5-digit access code.'
      )
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send code request')
    } finally {
      setRequestBusy(false)
    }
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    signIn(email, password, accessCode)
      .then(() => {
        navigate('/dashboard')
      })
      .catch((err: unknown) => {
        setError(getFirebaseErrorMessage(err))
      })
  }

  const handleGoogleSignIn = () => {
    setError(null)
    signInWithGoogle(accessCode)
      .then(() => {
        navigate('/dashboard')
      })
      .catch((err: unknown) => {
        setError(getFirebaseErrorMessage(err))
      })
  }

  return (
    <div className="relative min-h-[100dvh] w-full bg-[#09090B] text-[#FAFAFA] flex flex-col justify-between overflow-x-hidden select-none">
      {/* ── Lightweight GPU-friendly Ambient Background ─────────────────────── */}
      <LoginAmbientBackdrop />

      {/* ── Top Floating Wordmark ───────────────────────────────────────────── */}
      <header className="relative z-10 pt-8 sm:pt-12 px-6 flex justify-center">
        <Link
          to="/"
          className="inline-flex items-center gap-2.5 group focus:outline-none"
        >
          <img src="/brand/traxo-mark.png" className="w-6 h-6 object-contain" alt="TRAXO" />
          <span className="text-[12px] font-bold tracking-[0.24em] uppercase text-[#FAFAFA]">
            TRAXO
          </span>
        </Link>
      </header>

      {/* ── Center Open-Canvas Terminal: No Boxed Cards ─────────────────────── */}
      <main className="relative z-10 flex-1 flex flex-col justify-center items-center px-6 py-10 w-full max-w-md mx-auto">
        <div className="w-full space-y-7">
          {/* Header Typography: Directly on canvas */}
          <div className="text-center space-y-2">
            <div className="inline-flex items-center gap-2 text-[11px] font-medium tracking-wider text-[#A1A1AA] uppercase">
              <span>TERMINAL CLEARANCE</span>
            </div>
            <h1 className="text-[26px] sm:text-[30px] font-semibold text-[#FAFAFA] tracking-tight">
              Sign in to your station
            </h1>
            <p className="text-[13px] text-[#71717A]">
              Connect to institutional signals and direct cTrader &amp; Paper execution
            </p>
          </div>

          {/* Session timeout notice */}
          {timedOutNotice && !error && (
            <div className="px-3.5 py-2.5 rounded-lg bg-[#FBBF24]/10 border border-[#FBBF24]/25 text-[12px] text-[#FBBF24] text-center">
              {timedOutNotice}
            </div>
          )}

          {/* Error notice */}
          {error && (
            <div className="px-3.5 py-2.5 rounded-lg bg-[#F87171]/10 border border-[#F87171]/20 text-[12px] text-[#F87171] text-center">
              {error}
            </div>
          )}

          {/* Open-Canvas Form: borderless fields sitting on the dark canvas */}
          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Email input field */}
            <div className="space-y-1.5">
              <label htmlFor={emailId} className="text-[12px] font-medium text-[#A1A1AA] flex items-center justify-between">
                <span>Operator Identifier / Email</span>
                <span className="text-[10px] text-white/40">Required</span>
              </label>
              <div className="relative flex items-center group">
                <PiEnvelopeSimple className="absolute left-3.5 text-[#71717A] group-focus-within:text-[#34D399] transition-colors" size={17} />
                <input
                  id={emailId}
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="operator@hedgefund.com"
                  required
                  autoComplete="email"
                  className="w-full h-11 pl-10 pr-4 rounded-xl bg-white/[0.03] border border-white/[0.08] hover:border-white/[0.14] focus:border-[#34D399]/60 focus:bg-white/[0.05] text-[13px] text-[#FAFAFA] placeholder:text-[#52525B] focus:outline-none focus:ring-1 focus:ring-[#34D399]/20 transition-all font-sans"
                />
              </div>
            </div>

            {/* Password input field */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label htmlFor={passwordId} className="text-[12px] font-medium text-[#A1A1AA]">
                  Clearance Key / Password
                </label>
                <Link
                  to="/forgot-password"
                  className="text-[12px] text-[#A1A1AA] hover:text-[#FAFAFA] transition-colors"
                >
                  Forgot key?
                </Link>
              </div>
              <div className="relative flex items-center group">
                <PiLockKey className="absolute left-3.5 text-[#71717A] group-focus-within:text-[#34D399] transition-colors" size={17} />
                <input
                  id={passwordId}
                  type={showPw ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••••••"
                  required
                  autoComplete="current-password"
                  className="w-full h-11 pl-10 pr-10 rounded-xl bg-white/[0.03] border border-white/[0.08] hover:border-white/[0.14] focus:border-[#34D399]/60 focus:bg-white/[0.05] text-[13px] text-[#FAFAFA] placeholder:text-[#52525B] focus:outline-none focus:ring-1 focus:ring-[#34D399]/20 transition-all font-sans"
                />
                <button
                  type="button"
                  onClick={() => setShowPw((v) => !v)}
                  className="absolute right-3.5 text-[#71717A] hover:text-[#FAFAFA] transition-colors"
                  aria-label={showPw ? 'Hide password' : 'Show password'}
                >
                  {showPw ? <PiEyeSlash size={16} /> : <PiEye size={16} />}
                </button>
              </div>
            </div>

            {/* 5-Digit Admin Access Code (required for all non-admin accounts) */}
            {!isAdminBypass ? (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor={codeId} className="text-[12px] font-medium text-[#A1A1AA]">
                    5-Digit Admin Access Code
                  </label>
                  <button
                    type="button"
                    disabled={requestBusy}
                    onClick={() => void handleRequestCode()}
                    className="text-[11.5px] font-medium text-[#34D399] hover:text-[#6EE7B7] transition-colors disabled:opacity-50"
                  >
                    {requestBusy ? 'Sending request...' : 'Request code from admin'}
                  </button>
                </div>
                <div className="relative flex items-center group">
                  <PiKey
                    className="absolute left-3.5 text-[#71717A] group-focus-within:text-[#34D399] transition-colors"
                    size={17}
                  />
                  <input
                    id={codeId}
                    type="text"
                    inputMode="numeric"
                    maxLength={5}
                    value={accessCode}
                    onChange={(e) => setAccessCode(e.target.value.replace(/\D/g, '').slice(0, 5))}
                    placeholder="Enter 5-digit code (e.g. 48291)"
                    required
                    autoComplete="one-time-code"
                    className="w-full h-11 pl-10 pr-4 rounded-xl bg-white/[0.03] border border-white/[0.08] hover:border-white/[0.14] focus:border-[#34D399]/60 focus:bg-white/[0.05] text-[14px] font-mono tracking-[0.22em] text-[#FAFAFA] placeholder:text-[#52525B] placeholder:tracking-normal placeholder:font-sans focus:outline-none focus:ring-1 focus:ring-[#34D399]/20 transition-all"
                  />
                </div>
                {requestNotice && (
                  <p className="text-[11.5px] text-[#34D399] leading-relaxed">
                    {requestNotice}
                  </p>
                )}
              </div>
            ) : (
              <div className="px-3.5 py-2 rounded-xl bg-[#34D399]/10 border border-[#34D399]/25 text-[12px] text-[#34D399] flex items-center gap-2">
                <PiShieldCheck size={15} />
                <span>Admin clearance recognized — access code bypassed</span>
              </div>
            )}

            {/* Primary Action Button */}
            <button
              type="submit"
              disabled={isLoading}
              className="w-full h-11 mt-2 rounded-xl bg-[#FAFAFA] hover:bg-[#E4E4E7] active:scale-[0.99] text-[#09090B] text-[13px] font-semibold flex items-center justify-center gap-2 transition-all shadow-[0_0_24px_rgba(255,255,255,0.08)] cursor-pointer disabled:opacity-50"
            >
              {isLoading ? (
                <span className="inline-flex items-center gap-2 text-[12px] font-medium">
                  <span className="w-3.5 h-3.5 border-2 border-black/30 border-t-black rounded-full animate-spin" />
                  AUTHENTICATING...
                </span>
              ) : (
                <>
                  <span>Initialize Terminal</span>
                  <PiArrowRight size={15} />
                </>
              )}
            </button>
          </form>

          {/* Divider */}
          <div className="relative flex items-center justify-center">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-white/[0.06]" />
            </div>
            <span className="relative px-3 bg-[#09090B] text-[11px] font-medium text-[#71717A] uppercase tracking-wider">
              or connect via identity
            </span>
          </div>

          {/* Google OAuth Button */}
          <button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={isLoading}
            className="w-full h-11 rounded-xl bg-white/[0.03] hover:bg-white/[0.06] border border-white/[0.08] hover:border-white/20 text-[#FAFAFA] text-[13px] font-medium flex items-center justify-center gap-2.5 transition-all cursor-pointer"
          >
            <PiGoogleLogo size={17} />
            <span>Continue with Google</span>
          </button>

          {/* Secondary Links directly on canvas */}
          <div className="text-center pt-2">
            <p className="text-[12px] text-[#71717A]">
              New operator?{' '}
              <Link
                to="/register"
                className="text-[#FAFAFA] hover:underline font-medium ml-1"
              >
                Provision terminal access
              </Link>
            </p>
          </div>
        </div>
      </main>

      {/* ── Footer Telemetry ────────────────────────────────────────────────── */}
      <footer className="relative z-10 pb-6 px-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-[11px] font-sans text-[#71717A] max-w-5xl mx-auto w-full">
        <div className="flex items-center gap-2">
          <PiShieldCheck className="text-[#34D399]" size={14} />
          <span>END-TO-END ENCRYPTED PROTOCOL</span>
        </div>
        <div className="flex items-center gap-4">
          <Link to="/admin/login" className="hover:text-[#FAFAFA] transition-colors">
            Admin Station
          </Link>
          <span>·</span>
          <span>© 2026 TRAXO INTELLIGENCE</span>
        </div>
      </footer>
    </div>
  )
}
