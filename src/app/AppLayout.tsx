import { Suspense, useMemo, type ComponentType } from 'react'
import { SyncChip } from '../components/setup/AccountSettings'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { AnimatedStamp } from '../components/brand/AnimatedStamp'
import { Stamp } from '../components/brand/Stamp'
import { PageSkeleton } from '../components/ui/Skeleton'
import { ThemeSwitch } from '../components/ui/ThemeSwitch'
import { IconAttendance, IconBook, IconChart, IconChat, IconClasses, IconGradebook, IconHome, IconMore, IconPrinter, IconQuiz, IconSettings, IconToday } from '../components/ui/icons'
import { useApp, useWorkspace } from '../data/AppData'
import { initials, teacherName, useAttention } from '../data/hooks'
import { t } from '../lib/i18n'

type Icon = ComponentType<{ size?: number }>

function RailLink({ to, icon: I, label, badge, end }: { to: string; icon: Icon; label: string; badge?: number; end?: boolean }) {
  return (
    <NavLink
      to={to}
      end={end}
      className={({ isActive }) =>
        `flex items-center gap-2.5 rounded-xl px-3 py-2 text-[0.92rem] font-semibold transition-colors ${
          isActive ? 'bg-brand-soft text-ink shadow-[inset_3px_0_0_var(--brand)]' : 'text-muted hover:bg-surface-2 hover:text-ink'
        }`
      }
    >
      <I size={19} />
      <span className="flex-1">{label}</span>
      {!!badge && <span className="chip chip-hi tnum px-2 py-0 text-[0.7rem]">{badge}</span>}
    </NavLink>
  )
}

function TabLink({ to, icon: I, label, active }: { to: string; icon: Icon; label: string; active: boolean }) {
  return (
    <Link
      to={to}
      aria-current={active ? 'page' : undefined}
      className={`flex flex-col items-center gap-0.5 py-1 text-[0.68rem] font-semibold ${active ? 'text-ink' : 'text-muted'}`}
    >
      <span className={`grid place-items-center rounded-full px-3.5 py-1 transition-colors ${active ? 'bg-brand-soft text-brand-text' : ''}`}>
        <I size={20} />
      </span>
      {label}
    </Link>
  )
}

/**
 * The signed-in app: a side rail from 1024 px wide, and on smaller screens a top bar with bottom tabs
 * (Home, Classes, Grades, Today, More). Plan/02 §3.4.
 */
export function AppLayout() {
  const { ws } = useWorkspace()
  const { demo } = useApp()
  const attention = useAttention()
  const { pathname } = useLocation()
  const counts = useMemo(
    () => ({
      missing: attention.reduce((n, i) => n + (i.kind === 'missing' ? i.count : 0), 0),
      attendance: attention.filter((i) => i.kind === 'attendance').length,
    }),
    [attention],
  )
  const tabActive = (prefix: string) => (prefix === '/' ? pathname === '/' : pathname.startsWith(prefix))
  const moreActive = ['/more', '/settings', '/attendance', '/analytics', '/assessments', '/lessons', '/reports', '/chat'].some((p) => pathname.startsWith(p))
  const avatar = (
    <span className="grid h-8 w-8 flex-none place-items-center rounded-full bg-brand text-xs font-bold text-brand-ink">{initials(ws)}</span>
  )

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[15rem_minmax(0,1fr)]">
      <aside className="sticky top-0 hidden h-dvh flex-col gap-1 border-r border-line bg-surface px-3 py-4 lg:flex">
        <Link to="/" data-stamp-host className="flex items-center gap-2.5 rounded-xl px-2 pb-4">
          <AnimatedStamp className="h-9 w-9 flex-none" label={t.app.name} />
          <span className="min-w-0">
            <b className="block font-display text-lg leading-none font-extrabold tracking-[0.07em]">{t.app.name}</b>
            <small className="mt-1 block text-[0.66rem] leading-tight text-muted">{t.app.line}</small>
          </span>
        </Link>
        <nav aria-label={t.nav.label} className="-mx-1 flex min-h-0 flex-col gap-1 overflow-y-auto px-1">
          <RailLink to="/" end icon={IconHome} label={t.nav.dashboard} />
          <RailLink to="/classes" icon={IconClasses} label={t.nav.classes} />
          <RailLink to="/gradebook" icon={IconGradebook} label={t.nav.gradebook} badge={counts.missing} />
          <RailLink to="/timeline" icon={IconToday} label={t.nav.timeline} />
          <RailLink to="/attendance" icon={IconAttendance} label={t.nav.attendance} badge={counts.attendance} />
          <RailLink to="/analytics" icon={IconChart} label={t.nav.analytics} />
          <RailLink to="/assessments" icon={IconQuiz} label={t.nav.assessments} />
          <RailLink to="/lessons" icon={IconBook} label={t.nav.lessons} />
          <RailLink to="/reports" icon={IconPrinter} label={t.nav.reports} />
          <RailLink to="/chat" icon={IconChat} label={t.nav.chat} />
        </nav>
        <div className="flex-1" />
        <ThemeSwitch />
        <RailLink to="/settings" icon={IconSettings} label={t.nav.settings} />
        <div className="mt-2 flex items-center gap-2.5 border-t border-line px-2 pt-3">
          {avatar}
          <span className="min-w-0">
            <b className="block truncate text-[0.85rem]">{teacherName(ws)}</b>
            <small className="block truncate text-[0.72rem] text-muted">{demo ? t.nav.demo : ws.teacher.school}</small>
            <SyncChip />
          </span>
        </div>
      </aside>

      <div className="min-w-0">
        <header
          className="sticky top-0 z-30 flex items-center justify-between border-b border-line bg-surface/95 px-4 py-2.5 backdrop-blur lg:hidden"
          style={{ paddingTop: 'max(0.6rem, env(safe-area-inset-top, 0px))' }}
        >
          <Link to="/" className="flex items-center gap-2">
            <Stamp className="h-7 w-7" label={t.app.name} />
            <b className="font-display text-base font-extrabold tracking-[0.07em]">{t.app.name}</b>
          </Link>
          <div className="flex items-center gap-2">
            <ThemeSwitch variant="icon" />
            <Link to="/more" aria-label={t.nav.more}>
              {avatar}
            </Link>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl px-4 pt-5 pb-28 sm:px-6 lg:px-8 lg:pt-8 lg:pb-14">
          <Suspense fallback={<PageSkeleton />}>
            <Outlet />
          </Suspense>
        </main>
      </div>

      <nav
        aria-label={t.nav.label}
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-line bg-surface/95 px-1 pt-1.5 backdrop-blur lg:hidden"
        style={{ paddingBottom: 'max(0.6rem, env(safe-area-inset-bottom, 0px))' }}
      >
        <TabLink to="/" icon={IconHome} label={t.nav.home} active={tabActive('/')} />
        <TabLink to="/classes" icon={IconClasses} label={t.nav.classes} active={tabActive('/classes')} />
        <TabLink to="/gradebook" icon={IconGradebook} label={t.nav.grades} active={tabActive('/gradebook')} />
        <TabLink to="/timeline" icon={IconToday} label={t.nav.timeline} active={tabActive('/timeline')} />
        <TabLink to="/more" icon={IconMore} label={t.nav.more} active={moreActive} />
      </nav>
    </div>
  )
}
