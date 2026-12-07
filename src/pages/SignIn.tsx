import { useState } from 'react'
import { Link } from 'react-router-dom'
import { AnimatedStamp } from '../components/brand/AnimatedStamp'
import { IconArrowRight } from '../components/ui/icons'
import { useApp } from '../data/AppData'
import { makeSchoolYear } from '../domain/setup'
import { SignInForm, SignUpForm } from '../components/setup/AccountForms'
import { t } from '../lib/i18n'

/** Sign-in. Real teacher accounts arrive in Prototype 2; for now the demo opens Ma'am Bea's workspace. */
/** The teacher's own, empty workspace on this device: name, school and the school year's dates. */
function StartOwn() {
  const { startFresh } = useApp()
  const year = new Date().getFullYear()
  const [form, setForm] = useState({ honorific: "Ma'am", firstName: '', lastName: '', school: '', start: `${year}-06-15`, end: `${year + 1}-03-31` })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm({ ...form, [k]: e.target.value })

  const submit = async () => {
    if (!form.firstName.trim() || !form.lastName.trim() || !form.school.trim()) return setError(t.own.teacherNeeds)
    let sy
    try {
      sy = makeSchoolYear(form.start, form.end)
    } catch {
      return setError(t.own.syNeeds)
    }
    setBusy(true)
    try {
      await startFresh({ honorific: form.honorific, firstName: form.firstName.trim(), lastName: form.lastName.trim(), school: form.school.trim() }, sy)
    } catch (error) {
      console.error(error)
      setError(t.signIn.failed)
      setBusy(false)
    }
  }

  return (
    <form
      className="card flex flex-col gap-3 p-5"
      onSubmit={(e) => {
        e.preventDefault()
        void submit()
      }}
    >
      <h2 className="text-lg font-bold">{t.own.startTitle}</h2>
      <p className="text-sm text-muted">{t.own.startBody}</p>
      <div className="grid grid-cols-[5.5rem_1fr] gap-2">
        <label>
          <span className="label">{t.own.honorific}</span>
          <select className="select" value={form.honorific} onChange={set('honorific')}>
            {["Ma'am", 'Sir', 'Teacher', 'Prof.', 'Dr.'].map((h) => (
              <option key={h}>{h}</option>
            ))}
          </select>
        </label>
        <label>
          <span className="label">{t.own.firstName}</span>
          <input className="input" value={form.firstName} onChange={set('firstName')} autoComplete="given-name" />
        </label>
      </div>
      <label>
        <span className="label">{t.own.lastName}</span>
        <input className="input" value={form.lastName} onChange={set('lastName')} autoComplete="family-name" />
      </label>
      <label>
        <span className="label">{t.own.school}</span>
        <input className="input" value={form.school} onChange={set('school')} autoComplete="organization" />
      </label>
      <div className="grid grid-cols-2 gap-2">
        <label>
          <span className="label">{t.own.syStart}</span>
          <input className="input" type="date" value={form.start} onChange={set('start')} />
        </label>
        <label>
          <span className="label">{t.own.syEnd}</span>
          <input className="input" type="date" value={form.end} onChange={set('end')} />
        </label>
      </div>
      {error && (
        <p role="alert" className="text-sm font-semibold text-bad">
          {error}
        </p>
      )}
      <button type="submit" className="btn btn-primary self-start" disabled={busy}>
        {busy ? t.own.starting : t.own.start}
        {!busy && <IconArrowRight size={16} />}
      </button>
    </form>
  )
}

export default function SignIn() {
  const { signInDemo } = useApp()
  const [tab, setTab] = useState<'signin' | 'signup' | 'device'>('signin')
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)

  const openDemo = async () => {
    setBusy(true)
    setFailed(false)
    try {
      await signInDemo()
    } catch (error) {
      console.error(error)
      setFailed(true)
      setBusy(false)
    }
  }

  return (
    <div className="grid min-h-dvh lg:grid-cols-[1.1fr_1fr]">
      <section className="relative flex flex-col items-center justify-center gap-3 overflow-hidden bg-surface-2 px-6 py-12 text-center lg:py-16" data-stamp-host>
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{ background: 'radial-gradient(55% 45% at 50% 40%, color-mix(in srgb, var(--brand) 30%, transparent), transparent 72%)' }}
        />
        <AnimatedStamp idle shadow className="relative h-auto w-28 sm:w-40" label={t.app.name} />
        <div className="relative mt-3 font-display text-5xl leading-none font-extrabold tracking-[0.12em] sm:text-6xl">{t.app.name}</div>
        <p className="relative text-muted sm:text-lg">{t.app.line}</p>
        <p className="relative text-[0.7rem] font-semibold tracking-[0.12em] text-muted uppercase">{t.app.fullName}</p>
      </section>

      <section className="flex items-center justify-center px-5 py-10 sm:px-8">
        <div className="flex w-full max-w-sm flex-col gap-7">
          <div>
            <h1 className="text-3xl font-extrabold">{t.signIn.title}</h1>
            <p className="mt-1 text-muted">{t.signIn.lead}</p>
          </div>

          <div className="seg self-start" role="group" aria-label={t.signIn.title}>
            {(['signin', 'signup', 'device'] as const).map((x) => (
              <button key={x} type="button" aria-pressed={tab === x} onClick={() => setTab(x)}>
                {t.account.tabs[x]}
              </button>
            ))}
          </div>
          {tab === 'signin' && <SignInForm />}
          {tab === 'signup' && <SignUpForm />}
          {tab === 'device' && <StartOwn />}

          <div className="card flex flex-col gap-3 border-brand p-5 shadow-[0_0_0_1px_var(--brand)]">
            <h2 className="text-lg font-bold">{t.signIn.demoTitle}</h2>
            <p className="text-sm text-muted">{t.signIn.demoBody}</p>
            <button type="button" className="btn btn-primary self-start" onClick={openDemo} disabled={busy}>
              {busy ? t.signIn.demoWorking : t.signIn.demoButton}
              {!busy && <IconArrowRight size={16} />}
            </button>
            {failed && (
              <p role="alert" className="text-sm font-semibold text-bad">
                {t.signIn.failed}
              </p>
            )}
            <p className="text-xs text-muted">{t.signIn.sample}</p>
          </div>
          <p className="text-center text-xs text-muted">
            <Link to="/privacy" className="link">
              {t.legal.privacyTitle}
            </Link>{' '}
            ·{' '}
            <Link to="/terms" className="link">
              {t.legal.termsTitle}
            </Link>
          </p>
        </div>
      </section>
    </div>
  )
}
