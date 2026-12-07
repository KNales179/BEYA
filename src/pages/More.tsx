import { useState } from 'react'
import { InstallCard } from '../features/pwa/InstallCard'
import { Link } from 'react-router-dom'
import { IconAttendance, IconBook, IconChart, IconChat, IconChevronRight, IconPrinter, IconQuiz, IconSettings, IconSignOut } from '../components/ui/icons'
import { PageHeader } from '../components/ui/PageHeader'
import { ThemeSwitch } from '../components/ui/ThemeSwitch'
import { useApp, useWorkspace } from '../data/AppData'
import { initials, teacherName } from '../data/hooks'
import { t } from '../lib/i18n'

/** The phone's More tab: the pages that don't fit the bottom tabs, the theme, Settings and the account. */
export default function More() {
  const { ws } = useWorkspace()
  const { signOut, demo } = useApp()
  const [busy, setBusy] = useState(false)
  const row = 'flex items-center gap-3 px-4 py-3.5 font-semibold hover:bg-surface-2'

  return (
    <div className="mx-auto max-w-xl">
      <PageHeader title={t.more.title} />
      <nav className="card mb-5 flex flex-col divide-y divide-line overflow-hidden">
        <Link to="/attendance" className={row}>
          <IconAttendance size={20} />
          <span className="flex-1">{t.nav.attendance}</span>
          <IconChevronRight size={18} className="text-muted" />
        </Link>
        <Link to="/analytics" className={row}>
          <IconChart size={20} />
          <span className="flex-1">{t.nav.analytics}</span>
          <IconChevronRight size={18} className="text-muted" />
        </Link>
        <Link to="/assessments" className={row}>
          <IconQuiz size={20} />
          <span className="flex-1">{t.nav.assessments}</span>
          <IconChevronRight size={18} className="text-muted" />
        </Link>
        <Link to="/lessons" className={row}>
          <IconBook size={20} />
          <span className="flex-1">{t.nav.lessons}</span>
          <IconChevronRight size={18} className="text-muted" />
        </Link>
        <Link to="/reports" className={row}>
          <IconPrinter size={20} />
          <span className="flex-1">{t.nav.reports}</span>
          <IconChevronRight size={18} className="text-muted" />
        </Link>
        <Link to="/chat" className={row}>
          <IconChat size={20} />
          <span className="flex-1">{t.chat.title}</span>
          <IconChevronRight size={18} className="text-muted" />
        </Link>
        <div className="px-1 py-1.5">
          <ThemeSwitch />
        </div>
        <Link to="/settings" className={row}>
          <IconSettings size={20} />
          <span className="flex-1">{t.nav.settings}</span>
          <IconChevronRight size={18} className="text-muted" />
        </Link>
      </nav>

      <section className="card mb-5 flex flex-col gap-2 p-4">
        <h2 className="eyebrow">{t.pwa.installTitle}</h2>
        <InstallCard />
      </section>

      <section className="card flex flex-col gap-3 p-4">
        <h2 className="eyebrow">{t.more.account}</h2>
        <div className="flex items-center gap-3">
          <span className="grid h-11 w-11 place-items-center rounded-full bg-brand font-bold text-brand-ink">{initials(ws)}</span>
          <div className="min-w-0">
            <b className="block">{teacherName(ws)}</b>
            <small className="block text-muted">{ws.teacher.school}</small>
          </div>
        </div>
        <p className={`text-sm ${demo ? 'text-muted' : 'font-semibold text-warn'}`}>{demo ? t.settings.signOutHint : t.own.signOutOwn}</p>
        <button
          type="button"
          className="btn btn-danger self-start"
          disabled={busy}
          onClick={async () => {
            if (!demo && !window.confirm(t.own.signOutOwn)) return
            setBusy(true)
            await signOut()
          }}
        >
          <IconSignOut size={16} />
          {t.settings.signOut}
        </button>
      </section>
      <p className="mt-6 text-center text-xs text-muted">{t.settings.version(t.app.version)}</p>
    </div>
  )
}
