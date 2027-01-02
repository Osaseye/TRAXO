import { Suspense, lazy } from 'react'
import { Routes, Route } from 'react-router'
const Landing = lazy(() => import('@/pages/Landing'))
const MethodologyPage = lazy(() => import('@/pages/public/MethodologyPage'))
const PricingPage = lazy(() => import('@/pages/public/PricingPage'))
const RiskDisclosurePage = lazy(() => import('@/pages/public/RiskDisclosurePage'))
const TermsPage = lazy(() => import('@/pages/public/TermsPage'))
const PrivacyPage = lazy(() => import('@/pages/public/PrivacyPage'))
const TradingCalendar = lazy(() => import('@/pages/TradingCalendar'))
const VerifiedLedgerPage = lazy(() => import('@/pages/VerifiedLedgerPage'))
const Login = lazy(() => import('@/pages/Login'))
const Register = lazy(() => import('@/pages/Register'))
const ForgotPassword = lazy(() => import('@/pages/ForgotPassword'))
const VerifyOTP = lazy(() => import('@/pages/VerifyOTP'))
const Onboarding = lazy(() => import('@/pages/Onboarding'))
const Dashboard = lazy(() => import('@/pages/Dashboard'))
const TradingJournal = lazy(() => import('@/pages/TradingJournal'))
const Profile = lazy(() => import('@/pages/Profile'))
const StrategyManager = lazy(() => import('@/pages/StrategyManager'))
const StrategyDetail = lazy(() => import('@/pages/StrategyDetail'))
const Settings = lazy(() => import('@/pages/Settings'))
const Notifications = lazy(() => import('@/pages/Notifications'))
const JournalDateDetail = lazy(() => import('@/pages/JournalDateDetail'))
const TradeReplayPage = lazy(() => import('@/pages/TradeReplayPage'))
const Backtesting = lazy(() => import('@/pages/Backtesting'))
const AdminPanel = lazy(() => import('@/pages/AdminPanel'))
const AdminLogin = lazy(() => import('@/pages/AdminLogin'))
const AdminSignals = lazy(() => import('@/pages/AdminSignals'))
import ErrorBoundary from '@/components/ui/ErrorBoundary'
import PageTransition from '@/components/ui/PageTransition'
import ScrollToTop from '@/components/ui/ScrollToTop'
import NotFound from '@/components/ui/NotFound'
import Loading from '@/components/ui/Loading'
import ProtectedRoute from '@/components/ui/ProtectedRoute'
import AdminRoute from '@/components/ui/AdminRoute'
import { useAuthStore } from '@/stores/useAuthStore'

const AppLayout = lazy(() => import('@/components/layout/AppLayout').then((m) => ({ default: m.AppLayout })))
const GlobalSignalMonitor = lazy(() => import('@/components/shared/GlobalSignalMonitor').then((m) => ({ default: m.GlobalSignalMonitor })))
const SessionInactivityGuard = lazy(() => import('@/components/shared/SessionInactivityGuard').then((m) => ({ default: m.SessionInactivityGuard })))
const SignalToastStack = lazy(() => import('@/components/shared/SignalToastStack').then((m) => ({ default: m.SignalToastStack })))

export default function App() {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated)

  return (
    <ErrorBoundary>
      <ScrollToTop />
      {isAuthenticated && (
        <Suspense fallback={null}>
          <GlobalSignalMonitor />
          <SessionInactivityGuard />
          <SignalToastStack />
        </Suspense>
      )}
      <Suspense fallback={<Loading />}>
        <PageTransition>
          <Routes>
            {/* Public routes */}
            <Route path="/" element={<Landing />} />
            <Route path="/methodology" element={<MethodologyPage />} />
            <Route path="/pricing" element={<PricingPage />} />
            <Route path="/legal/risk-disclosure" element={<RiskDisclosurePage />} />
            <Route path="/legal/terms" element={<TermsPage />} />
            <Route path="/legal/privacy" element={<PrivacyPage />} />
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
            <Route path="/forgot-password" element={<ForgotPassword />} />
            <Route path="/verify-otp" element={<VerifyOTP />} />
            <Route path="/onboarding" element={<Onboarding />} />

            {/* Protected routes */}
            <Route element={<ProtectedRoute />}>
              <Route element={<AppLayout />}>
                <Route path="/dashboard" element={<Dashboard />} />
                <Route path="/calendar" element={<TradingCalendar />} />
                <Route path="/ledger" element={<VerifiedLedgerPage />} />
                <Route path="/journal" element={<TradingJournal />} />
                <Route path="/journal/:date" element={<JournalDateDetail />} />
                <Route path="/replay/:replayId" element={<TradeReplayPage />} />
                <Route path="/profile" element={<Profile />} />
                <Route path="/strategies" element={<StrategyManager />} />
                <Route path="/strategies/:strategyId" element={<StrategyDetail />} />
                <Route path="/settings" element={<Settings />} />
                <Route path="/notifications" element={<Notifications />} />
                <Route path="/backtesting" element={<Backtesting />} />
              </Route>
            </Route>

            {/* Admin routes */}
            <Route path="/admin/login" element={<AdminLogin />} />
            <Route element={<AdminRoute />}>
              <Route element={<AppLayout />}>
                <Route path="/admin" element={<AdminPanel />} />
                <Route path="/admin/signals" element={<AdminSignals />} />
                <Route path="/admin/replay/:replayId" element={<TradeReplayPage />} />
              </Route>
            </Route>

            {/* 404 */}
            <Route path="*" element={<NotFound />} />
          </Routes>
        </PageTransition>
      </Suspense>
    </ErrorBoundary>
  )
}
