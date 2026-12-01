import { lazy, Suspense } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AppLayout } from './app/AppLayout'
import { GuestRoute, ProtectedRoute } from './app/guards'
import { IntroSplash } from './components/brand/IntroSplash'
import { PageSkeleton } from './components/ui/Skeleton'
import { AppDataProvider, useApp } from './data/AppData'

// Each page loads its own code.
const SignIn = lazy(() => import('./pages/SignIn'))
const Dashboard = lazy(() => import('./pages/Dashboard'))
const Classes = lazy(() => import('./pages/Classes'))
const ClassRoster = lazy(() => import('./pages/ClassRoster'))
const Gradebook = lazy(() => import('./pages/Gradebook'))
const Timeline = lazy(() => import('./pages/Timeline'))
const Attendance = lazy(() => import('./pages/Attendance'))
const Analytics = lazy(() => import('./pages/Analytics'))
const Settings = lazy(() => import('./pages/Settings'))
const More = lazy(() => import('./pages/More'))

function Shell() {
  const { status } = useApp()
  return (
    <>
      <IntroSplash ready={status !== 'loading'} />
      <Suspense
        fallback={
          <div className="mx-auto max-w-5xl p-6">
            <PageSkeleton />
          </div>
        }
      >
        <Routes>
          <Route element={<GuestRoute />}>
            <Route path="/sign-in" element={<SignIn />} />
          </Route>
          <Route element={<ProtectedRoute />}>
            <Route element={<AppLayout />}>
              <Route index element={<Dashboard />} />
              <Route path="classes" element={<Classes />} />
              <Route path="classes/:classId" element={<ClassRoster />} />
              <Route path="gradebook" element={<Gradebook />} />
              <Route path="gradebook/:classId" element={<Gradebook />} />
              <Route path="timeline" element={<Timeline />} />
              <Route path="today" element={<Navigate to="/timeline" replace />} />
              <Route path="analytics" element={<Analytics />} />
              <Route path="attendance" element={<Attendance />} />
              <Route path="attendance/:classId" element={<Attendance />} />
              <Route path="settings" element={<Settings />} />
              <Route path="more" element={<More />} />
            </Route>
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <AppDataProvider>
        <Shell />
      </AppDataProvider>
    </BrowserRouter>
  )
}
