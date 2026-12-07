import { useRef, useState, type ReactNode } from 'react'
import { useWorkspace } from '../../data/AppData'
import { makeBackup, makeSchoolYear, readBackup } from '../../domain/setup'
import { toISODate } from '../../lib/dates'
import { t } from '../../lib/i18n'

function Card({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="card flex flex-col gap-3 p-5">
      <h2 className="text-lg font-bold">{title}</h2>
      {hint && <p className="text-sm text-muted">{hint}</p>}
      {children}
    </section>
  )
}

/** Settings → Profile and School year: the teacher's name and school, and the year's dates. */
export function ProfileSettings() {
  const { ws, saveTeacher, saveSchoolYear } = useWorkspace()
  const [teacher, setTeacher] = useState(ws.teacher)
  const [dates, setDates] = useState({ start: ws.schoolYear.start, end: ws.schoolYear.end })
  const [message, setMessage] = useState<{ which: 'profile' | 'year'; text: string; bad?: boolean } | null>(null)
  const input = (key: 'firstName' | 'lastName' | 'school', label: string) => (
    <label>
      <span className="label">{label}</span>
      <input className="input" value={teacher[key]} onChange={(e) => setTeacher({ ...teacher, [key]: e.target.value })} />
    </label>
  )

  return (
    <>
      <Card title={t.own.profile}>
        <div className="grid gap-3 sm:grid-cols-[6rem_1fr_1fr]">
          <label>
            <span className="label">{t.own.honorific}</span>
            <select className="select" value={teacher.honorific} onChange={(e) => setTeacher({ ...teacher, honorific: e.target.value })}>
              {["Ma'am", 'Sir', 'Teacher', 'Prof.', 'Dr.'].map((h) => (
                <option key={h}>{h}</option>
              ))}
            </select>
          </label>
          {input('firstName', t.own.firstName)}
          {input('lastName', t.own.lastName)}
        </div>
        {input('school', t.own.school)}
        <div className="flex items-center gap-3">
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              if (!teacher.firstName.trim() || !teacher.lastName.trim()) return setMessage({ which: 'profile', text: t.own.teacherNeeds, bad: true })
              saveTeacher({ ...teacher, firstName: teacher.firstName.trim(), lastName: teacher.lastName.trim(), school: teacher.school.trim() })
              setMessage({ which: 'profile', text: t.common.saved })
            }}
          >
            {t.common.save}
          </button>
          {message?.which === 'profile' && <span className={`text-sm font-semibold ${message.bad ? 'text-bad' : 'text-ok'}`}>{message.text}</span>}
        </div>
      </Card>

      <Card title={t.own.schoolYear} hint={t.own.schoolYearHint}>
        <div className="grid grid-cols-2 gap-3">
          <label>
            <span className="label">{t.own.syStart}</span>
            <input className="input" type="date" value={dates.start} onChange={(e) => setDates({ ...dates, start: e.target.value })} />
          </label>
          <label>
            <span className="label">{t.own.syEnd}</span>
            <input className="input" type="date" value={dates.end} onChange={(e) => setDates({ ...dates, end: e.target.value })} />
          </label>
        </div>
        <ol className="grid gap-1 text-sm text-muted sm:grid-cols-2">
          {ws.schoolYear.periods.map((p) => (
            <li key={p.index}>
              {t.common.quarter(p.index)}: {p.start} – {p.end}
            </li>
          ))}
        </ol>
        <div className="flex items-center gap-3">
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              try {
                saveSchoolYear({ ...makeSchoolYear(dates.start, dates.end), id: ws.schoolYear.id })
                setMessage({ which: 'year', text: t.common.saved })
              } catch {
                setMessage({ which: 'year', text: t.own.syNeeds, bad: true })
              }
            }}
          >
            {t.common.save}
          </button>
          {message?.which === 'year' && <span className={`text-sm font-semibold ${message.bad ? 'text-bad' : 'text-ok'}`}>{message.text}</span>}
        </div>
      </Card>
    </>
  )
}

/** Settings → Backup: the whole workspace as a file, and back again. */
export function BackupSettings() {
  const { ws, restore } = useWorkspace()
  const fileRef = useRef<HTMLInputElement>(null)
  const [message, setMessage] = useState<{ text: string; bad?: boolean } | null>(null)

  const download = () => {
    const url = URL.createObjectURL(new Blob([makeBackup(ws)], { type: 'application/json' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `beya-backup-${toISODate(new Date())}.json`
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  return (
    <Card title={t.own.backup} hint={t.own.backupHint}>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="btn btn-primary" onClick={download}>
          {t.own.download}
        </button>
        <button type="button" className="btn" onClick={() => fileRef.current?.click()}>
          {t.own.restore}
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={async (e) => {
            const file = e.target.files?.[0]
            e.target.value = ''
            if (!file) return
            try {
              restore(readBackup(await file.text()))
              setMessage({ text: t.own.restored })
            } catch {
              setMessage({ text: t.own.notBackup, bad: true })
            }
          }}
        />
        {message && (
          <span role="status" className={`text-sm font-semibold ${message.bad ? 'text-bad' : 'text-ok'}`}>
            {message.text}
          </span>
        )}
      </div>
    </Card>
  )
}
