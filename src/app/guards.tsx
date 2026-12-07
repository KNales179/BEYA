import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useApp } from '../data/AppData'
import { PageSkeleton } from '../components/ui/Skeleton'
import { isStandalone } from '../features/pwa/install'

function Loading() {
  return (
    <div className="mx-auto max-w-5xl p-6">
      <PageSkeleton />
    </div>
  )
}

/** Signed-in pages. Anyone else goes to sign-in and comes back to the page they asked for. */
export function ProtectedRoute() {
  const { status } = useApp()
  const location = useLocation()
  if (status === 'loading') return <Loading />
  // A browser visitor at the front door sees the welcome page; the installed app goes to sign-in (as in FiCo).
  if (status === 'signedOut') return location.pathname === '/' && !isStandalone() ? <Navigate to="/welcome" replace /> : <Navigate to="/sign-in" replace state={{ from: location.pathname }} />
  return <Outlet />
}

/** Sign-in is for people who aren't signed in; anyone who is goes straight to the app. */
export function GuestRoute() {
  const { status } = useApp()
  const location = useLocation()
  if (status === 'loading') return <Loading />
  if (status === 'ready') return <Navigate to={(location.state as { from?: string } | null)?.from ?? '/'} replace />
  return <Outlet />
}
