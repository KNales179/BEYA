import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { accountError } from '../components/setup/AccountForms'
import { useApp } from '../data/AppData'
import { auth } from '../data/api'
import { t } from '../lib/i18n'

/**
 * Where the emailed links land (Plan/02 §3.3): confirming the email, or choosing a new password. Open to
 * everyone, in the browser or the installed app, because email links can open in either.
 */
export default function EmailLink({ kind }: { kind: 'verify' | 'reset' }) {
  const [params] = useSearchParams()
  const token = params.get('token') ?? ''
  const { status, setEmailVerified } = useApp()
  const [state, setState] = useState<'idle' | 'busy' | 'done' | 'failed'>(kind === 'verify' ? 'busy' : 'idle')
  const [message, setMessage] = useState('')
  const [password, setPassword] = useState('')
  const started = useRef(false)

  useEffect(() => {
    if (kind !== 'verify' || started.current) return
    started.current = true
    auth
      .verifyEmail(token)
      .then(() => {
        setEmailVerified()
        setState('done')
      })
      .catch((error) => {
        setMessage(accountError(error))
        setState('failed')
      })
  }, [kind, token, setEmailVerified])

  const home = status === 'ready' ? '/' : '/sign-in'
  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-4 px-5">
      <h1 className="text-2xl font-extrabold">{kind === 'verify' ? t.account.verifyTitle : t.account.resetTitle}</h1>
      {kind === 'verify' && state === 'busy' && <p className="text-muted">{t.account.working}</p>}
      {kind === 'verify' && state === 'done' && <p role="status">{t.account.verified}</p>}
      {kind === 'reset' && state !== 'done' && (
        <form
          className="card flex flex-col gap-3 p-5"
          onSubmit={async (e) => {
            e.preventDefault()
            setState('busy')
            try {
              await auth.resetPassword(token, password)
              setState('done')
            } catch (error) {
              setMessage(accountError(error))
              setState('failed')
            }
          }}
        >
          <label>
            <span className="label">{t.account.newPassword}</span>
            <input className="input" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={12} />
            <span className="mt-1 block text-xs text-muted">{t.account.passwordRules}</span>
          </label>
          <button type="submit" className="btn btn-primary self-start" disabled={state === 'busy'}>
            {t.account.setPassword}
          </button>
        </form>
      )}
      {kind === 'reset' && state === 'done' && <p role="status">{t.account.passwordChanged}</p>}
      {state === 'failed' && (
        <p role="alert" className="font-semibold text-bad">
          {message}
        </p>
      )}
      <Link to={home} className="btn self-start">
        {status === 'ready' ? t.account.openBeya : t.account.toSignIn}
      </Link>
    </div>
  )
}
