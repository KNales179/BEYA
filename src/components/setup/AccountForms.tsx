import { useState } from 'react'
import { useApp } from '../../data/AppData'
import { ApiError, auth } from '../../data/api'
import { makeSchoolYear } from '../../domain/setup'
import { t } from '../../lib/i18n'
import { IconArrowRight } from '../ui/icons'

/** A friendly sentence for what the server said (or couldn't say). */
export function accountError(error: unknown): string {
  if (!(error instanceof ApiError)) return t.account.errors.unknown
  const known: Record<string, string> = t.account.errors.byCode
  return known[error.code] ?? (error.status === 400 ? t.account.errors.invalid : t.account.errors.unknown)
}

export const HONORIFICS = ["Ma'am", 'Sir', 'Teacher', 'Prof.', 'Dr.']

export interface TeacherForm {
  honorific: string
  firstName: string
  lastName: string
  school: string
  start: string
  end: string
}

export function emptyTeacherForm(): TeacherForm {
  const year = new Date().getFullYear()
  return { honorific: "Ma'am", firstName: '', lastName: '', school: '', start: `${year}-06-15`, end: `${year + 1}-03-31` }
}

/** Name, school and the school year's dates: asked when a workspace is made. */
export function TeacherFields({ form, onChange }: { form: TeacherForm; onChange: (f: TeacherForm) => void }) {
  const set = (k: keyof TeacherForm) => (e: { target: { value: string } }) => onChange({ ...form, [k]: e.target.value })
  return (
    <>
      <div className="grid grid-cols-[5.5rem_1fr] gap-2">
        <label>
          <span className="label">{t.own.honorific}</span>
          <select className="select" value={form.honorific} onChange={set('honorific')}>
            {HONORIFICS.map((h) => (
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
    </>
  )
}

/** Checks the teacher fields; returns the problem in words, or the school year. */
export function readTeacherForm(form: TeacherForm): { error: string } | { schoolYear: ReturnType<typeof makeSchoolYear> } {
  if (!form.firstName.trim() || !form.lastName.trim() || !form.school.trim()) return { error: t.own.teacherNeeds }
  try {
    return { schoolYear: makeSchoolYear(form.start, form.end) }
  } catch {
    return { error: t.own.syNeeds }
  }
}

function Problem({ text }: { text: string }) {
  return text ? (
    <p role="alert" className="text-sm font-semibold text-bad">
      {text}
    </p>
  ) : null
}

export function SignInForm() {
  const { signInAccount, finishSetup } = useApp()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [forgot, setForgot] = useState<'no' | 'form' | 'sent'>('no')
  const [setup, setSetup] = useState<TeacherForm | null>(null)

  if (setup) {
    return (
      <form
        className="card flex flex-col gap-3 p-5"
        onSubmit={async (e) => {
          e.preventDefault()
          const read = readTeacherForm(setup)
          if ('error' in read) return setError(read.error)
          setBusy(true)
          try {
            await finishSetup({ honorific: setup.honorific, firstName: setup.firstName.trim(), lastName: setup.lastName.trim(), school: setup.school.trim() }, read.schoolYear)
          } catch (err) {
            setError(accountError(err))
            setBusy(false)
          }
        }}
      >
        <h2 className="text-lg font-bold">{t.account.setupTitle}</h2>
        <p className="text-sm text-muted">{t.account.setupBody}</p>
        <TeacherFields form={setup} onChange={setSetup} />
        <Problem text={error} />
        <button type="submit" className="btn btn-primary self-start" disabled={busy}>
          {t.own.start}
        </button>
      </form>
    )
  }

  if (forgot !== 'no') {
    return (
      <form
        className="card flex flex-col gap-3 p-5"
        onSubmit={async (e) => {
          e.preventDefault()
          setBusy(true)
          try {
            await auth.forgotPassword(email.trim())
            setForgot('sent')
          } catch (err) {
            setError(accountError(err))
          } finally {
            setBusy(false)
          }
        }}
      >
        <h2 className="text-lg font-bold">{t.account.forgotTitle}</h2>
        {forgot === 'sent' ? (
          <p role="status" className="text-sm">
            {t.account.forgotSent}
          </p>
        ) : (
          <>
            <p className="text-sm text-muted">{t.account.forgotBody}</p>
            <label>
              <span className="label">{t.signIn.email}</span>
              <input className="input" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
            </label>
            <Problem text={error} />
            <button type="submit" className="btn btn-primary self-start" disabled={busy}>
              {t.account.sendLink}
            </button>
          </>
        )}
        <button type="button" className="link self-start text-sm" onClick={() => setForgot('no')}>
          {t.account.backToSignIn}
        </button>
      </form>
    )
  }

  return (
    <form
      className="card flex flex-col gap-3 p-5"
      onSubmit={async (e) => {
        e.preventDefault()
        setBusy(true)
        setError('')
        try {
          if ((await signInAccount(email.trim(), password)) === 'setup') {
            setSetup(emptyTeacherForm())
            setBusy(false)
          }
        } catch (err) {
          setError(accountError(err))
          setBusy(false)
        }
      }}
    >
      <label>
        <span className="label">{t.signIn.email}</span>
        <input className="input" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
      </label>
      <label>
        <span className="label">{t.signIn.password}</span>
        <input className="input" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
      </label>
      <Problem text={error} />
      <button type="submit" className="btn btn-primary" disabled={busy}>
        {busy ? t.account.working : t.signIn.signIn}
        {!busy && <IconArrowRight size={16} />}
      </button>
      <button type="button" className="link self-start text-sm" onClick={() => setForgot('form')}>
        {t.account.forgot}
      </button>
    </form>
  )
}

export function SignUpForm() {
  const { signUpAccount } = useApp()
  const [teacher, setTeacher] = useState(emptyTeacherForm)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [inviteCode, setInviteCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  return (
    <form
      className="card flex flex-col gap-3 p-5"
      onSubmit={async (e) => {
        e.preventDefault()
        const read = readTeacherForm(teacher)
        if ('error' in read) return setError(read.error)
        setBusy(true)
        setError('')
        try {
          await signUpAccount({ ...teacher, firstName: teacher.firstName.trim(), lastName: teacher.lastName.trim(), school: teacher.school.trim(), email: email.trim(), password, inviteCode: inviteCode.trim(), schoolYear: read.schoolYear })
        } catch (err) {
          setError(accountError(err))
          setBusy(false)
        }
      }}
    >
      <p className="text-sm text-muted">{t.account.signUpBody}</p>
      <label>
        <span className="label">{t.account.invite}</span>
        <input className="input font-mono uppercase" value={inviteCode} onChange={(e) => setInviteCode(e.target.value)} placeholder="BEYA-XXXX-XXXX" required />
      </label>
      <TeacherFields form={teacher} onChange={setTeacher} />
      <label>
        <span className="label">{t.signIn.email}</span>
        <input className="input" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
      </label>
      <label>
        <span className="label">{t.signIn.password}</span>
        <input className="input" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={12} />
        <span className="mt-1 block text-xs text-muted">{t.account.passwordRules}</span>
      </label>
      <Problem text={error} />
      <button type="submit" className="btn btn-primary self-start" disabled={busy}>
        {busy ? t.account.working : t.account.create}
      </button>
    </form>
  )
}
