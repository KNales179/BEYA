import { useState } from 'react'
import { useWorkspace } from '../../data/AppData'
import { lockId, type ClassInfo, type Period } from '../../data/types'
import { periodName } from '../../domain/systems'
import { formatShortDate, LOCALE } from '../../lib/dates'
import { t } from '../../lib/i18n'
import { Dialog } from '../ui/Dialog'

/** Locking a finished grading period, or unlocking it with a reason (Plan/01 §6.9), and its history. */
export function LockBar({ cls, period }: { cls: ClassInfo; period: Period }) {
  const { ws, lockPeriod, unlockPeriod } = useWorkspace()
  const [dialog, setDialog] = useState<'lock' | 'unlock' | null>(null)
  const [reason, setReason] = useState('')
  const [showLog, setShowLog] = useState(false)
  const lock = ws.locks[lockId(cls.id, period.index)]
  const name = periodName(cls.setup, period.index)
  const log = ws.audit.filter((e) => e.classId === cls.id).slice(-8).reverse()

  return (
    <div className={`mb-4 flex flex-wrap items-center gap-3 rounded-2xl border px-4 py-3 ${lock ? 'border-line bg-surface-2' : 'border-dashed border-line'}`}>
      <p className="flex-1 text-sm">
        {lock ? <b>{t.lock.lockedSince(name, formatShortDate(lock.lockedAt.slice(0, 10)))}</b> : <span className="text-muted">{t.lock.openHint(name)}</span>}
      </p>
      {log.length > 0 && (
        <button type="button" className="link text-xs" onClick={() => setShowLog((v) => !v)}>
          {showLog ? t.lock.hideHistory : t.lock.history}
        </button>
      )}
      <button type="button" className={`btn btn-sm ${lock ? '' : 'btn-primary'}`} onClick={() => setDialog(lock ? 'unlock' : 'lock')}>
        {lock ? t.lock.unlock : t.lock.lock(name)}
      </button>
      {showLog && (
        <ul className="w-full divide-y divide-line text-xs text-muted">
          {log.map((e) => (
            <li key={e.id} className="py-1.5">
              <b className="text-ink">{e.action === 'lock' ? t.lock.lockedEntry(periodName(cls.setup, e.period)) : t.lock.unlockedEntry(periodName(cls.setup, e.period))}</b> ·{' '}
              {new Date(e.at).toLocaleString(LOCALE, { dateStyle: 'medium', timeStyle: 'short' })}
              {e.reason && <> · “{e.reason}”</>}
            </li>
          ))}
        </ul>
      )}
      {dialog === 'lock' && (
        <Dialog
          title={t.lock.lockTitle(name)}
          onClose={() => setDialog(null)}
          footer={
            <>
              <button type="button" className="btn" onClick={() => setDialog(null)}>
                {t.common.cancel}
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  lockPeriod(cls.id, period.index)
                  setDialog(null)
                }}
              >
                {t.lock.lock(name)}
              </button>
            </>
          }
        >
          <p className="text-sm text-muted">{t.lock.lockBody}</p>
        </Dialog>
      )}
      {dialog === 'unlock' && (
        <Dialog
          title={t.lock.unlockTitle(name)}
          onClose={() => setDialog(null)}
          footer={
            <>
              <button type="button" className="btn" onClick={() => setDialog(null)}>
                {t.common.cancel}
              </button>
              <button
                type="button"
                className="btn btn-danger"
                disabled={!reason.trim()}
                onClick={() => {
                  unlockPeriod(cls.id, period.index, reason)
                  setReason('')
                  setDialog(null)
                }}
              >
                {t.lock.unlock}
              </button>
            </>
          }
        >
          <label>
            <span className="label">{t.lock.reason}</span>
            <textarea className="input min-h-24" value={reason} onChange={(e) => setReason(e.target.value)} placeholder={t.lock.reasonPlaceholder} data-autofocus />
          </label>
          <p className="mt-2 text-xs text-muted">{t.lock.unlockBody}</p>
        </Dialog>
      )}
    </div>
  )
}
