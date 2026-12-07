import { useEffect, useState } from 'react'
import { LOCALE } from '../../lib/dates'
import { useApp } from '../../data/AppData'
import { auth } from '../../data/api'
import { t } from '../../lib/i18n'
import { accountError } from './AccountForms'

type Device = { id: string; userAgent: string | null; createdAt: string; current: boolean }

/** A browser's long name, shortened to what a teacher recognises. */
function deviceName(ua: string | null): string {
  if (!ua) return t.account.unknownDevice
  const browser = /Edg\//.test(ua) ? 'Edge' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : 'Browser'
  const os = /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iPhone/iPad' : /Windows/.test(ua) ? 'Windows' : /Mac OS/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : ''
  return os ? `${browser} · ${os}` : browser
}

/** Settings → Account, with a BEYA account: the email, confirming it, and the devices signed in. */
export function AccountSettings() {
  const { account, sync, syncNow } = useApp()
  const [devices, setDevices] = useState<Device[] | null>(null)
  const [message, setMessage] = useState('')
  const load = () =>
    auth
      .sessions()
      .then((r) => setDevices(r.sessions))
      .catch(() => setDevices([]))
  const signedIn = !!account
  useEffect(() => {
    if (signedIn) void load()
  }, [signedIn])
  if (!account) return null

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm">
        <b>{account.email}</b> · {account.emailVerified ? <span className="text-ok">{t.account.emailOk}</span> : <span className="text-warn">{t.account.emailNotYet}</span>}
      </p>
      {!account.emailVerified && (
        <button
          type="button"
          className="btn btn-sm self-start"
          onClick={() =>
            auth
              .resendVerification()
              .then(() => setMessage(t.account.resent))
              .catch((e) => setMessage(accountError(e)))
          }
        >
          {t.account.resend}
        </button>
      )}
      <p className="text-sm text-muted">
        {t.account.syncLabel}: {t.account.sync[sync]}{' '}
        {sync !== 'saved' && sync !== 'saving' && (
          <button type="button" className="link" onClick={syncNow}>
            {t.account.tryNow}
          </button>
        )}
      </p>
      <h3 className="mt-1 font-semibold">{t.account.devices}</h3>
      {devices == null ? (
        <p className="text-sm text-muted">{t.account.working}</p>
      ) : (
        <ul className="divide-y divide-line rounded-xl border border-line text-sm">
          {devices.map((d) => (
            <li key={d.id} className="flex items-center gap-3 px-3 py-2">
              <span className="flex-1">
                {deviceName(d.userAgent)}
                {d.current && <b className="ml-2 text-xs text-ok">{t.account.thisDevice}</b>}
                <span className="block text-xs text-muted">{t.account.since(new Date(d.createdAt).toLocaleDateString(LOCALE, { dateStyle: 'medium' }))}</span>
              </span>
              {!d.current && (
                <button type="button" className="btn btn-sm" onClick={() => auth.revokeSession(d.id).then(load)}>
                  {t.account.signOutDevice}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {devices && devices.filter((d) => !d.current).length > 0 && (
        <button type="button" className="btn btn-sm self-start" onClick={() => auth.revokeOthers().then(load)}>
          {t.account.signOutOthers}
        </button>
      )}
      {message && (
        <p role="status" className="text-sm font-semibold">
          {message}
        </p>
      )}
    </div>
  )
}

/** A small line in the menu saying whether the work is saved to the account. */
export function SyncChip() {
  const { account, sync, syncNow } = useApp()
  if (!account) return null
  const tone = sync === 'saved' ? 'text-ok' : sync === 'saving' ? 'text-muted' : 'text-warn'
  return (
    <button type="button" onClick={syncNow} className={`text-left text-[0.7rem] font-semibold ${tone}`} title={t.account.syncLabel}>
      ● {t.account.sync[sync]}
    </button>
  )
}
