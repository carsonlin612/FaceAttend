import { lazy, Suspense, type ReactNode } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { useAuth } from './auth/AuthContext'
import { useI18n } from './i18n'
import MainLayout from './layouts/MainLayout'
import PageLoader from './components/PageLoader'

const LoginPage = lazy(() => import('./pages/LoginPage'))
const DashboardPage = lazy(() => import('./pages/DashboardPage'))
const AttendancePage = lazy(() => import('./pages/AttendancePage'))
const EmployeesPage = lazy(() => import('./pages/EmployeesPage'))
const KioskPage = lazy(() => import('./pages/KioskPage'))
const LogsPage = lazy(() => import('./pages/LogsPage'))
const EvaluationPage = lazy(() => import('./pages/EvaluationPage'))
const SettingsPage = lazy(() => import('./pages/SettingsPage'))
const MyAttendancePage = lazy(() => import('./pages/MyAttendancePage'))

function Protected({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth()
  const { t } = useI18n()
  const location = useLocation()
  if (loading) return <PageLoader label={t('正在验证登录状态…')} />
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />
  return <>{children}</>
}

function PublicOnly({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth()
  const { t } = useI18n()
  if (loading) return <PageLoader label={t('正在验证登录状态…')} />
  if (user) {
    return <Navigate to={user.role === 'admin' ? '/' : '/my-attendance'} replace />
  }
  return <>{children}</>
}

function AdminOnly({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  if (user?.role !== 'admin') return <Navigate to="/my-attendance" replace />
  return <>{children}</>
}

function EmployeeOnly({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  if (user?.role === 'admin') return <Navigate to="/" replace />
  return <>{children}</>
}

function HomeRoute() {
  const { user } = useAuth()
  if (user?.role === 'admin') return <DashboardPage />
  return <Navigate to="/my-attendance" replace />
}

export default function App() {
  const { t } = useI18n()
  return (
    <Suspense fallback={<PageLoader label={t('正在加载页面…')} />}>
      <Routes>
        <Route
          path="/login"
          element={
            <PublicOnly>
              <LoginPage />
            </PublicOnly>
          }
        />
        <Route
          element={
            <Protected>
              <MainLayout />
            </Protected>
          }
        >
          <Route index element={<HomeRoute />} />
          <Route
            path="attendance"
            element={
              <AdminOnly>
                <AttendancePage />
              </AdminOnly>
            }
          />
          <Route
            path="employees"
            element={
              <AdminOnly>
                <EmployeesPage />
              </AdminOnly>
            }
          />
          <Route path="kiosk" element={<KioskPage />} />
          <Route
            path="logs"
            element={
              <AdminOnly>
                <LogsPage />
              </AdminOnly>
            }
          />
          <Route
            path="evaluation"
            element={
              <AdminOnly>
                <EvaluationPage />
              </AdminOnly>
            }
          />
          <Route
            path="settings"
            element={
              <AdminOnly>
                <SettingsPage />
              </AdminOnly>
            }
          />
          <Route
            path="my-attendance"
            element={
              <EmployeeOnly>
                <MyAttendancePage />
              </EmployeeOnly>
            }
          />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  )
}
