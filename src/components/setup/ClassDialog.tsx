import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useWorkspace } from '../../data/AppData'
import type { ClassInfo, GradingSystem, Meeting, Section, SubjectGroup } from '../../data/types'
import { newId } from '../../domain/setup'
import { chedSetup, depedSetup } from '../../domain/systems'
import { toISODate, weekdayName } from '../../lib/dates'
import { t } from '../../lib/i18n'
import { Dialog } from '../ui/Dialog'
import { IconPlus } from '../ui/icons'

const GROUPS: SubjectGroup[] = ['languages', 'math-science', 'mapeh-tle']
const DAYS = [1, 2, 3, 4, 5, 6]

/** Adding a class (a subject taught to a section) or changing one, with its weekly schedule. */
export function ClassDialog({ cls, onClose }: { cls?: ClassInfo; onClose: () => void }) {
  const { ws, saveClass, deleteClass } = useWorkspace()
  const navigate = useNavigate()
  const section = cls ? ws.sections.find((s) => s.id === cls.sectionId) : undefined
  const [grade, setGrade] = useState(String(section?.gradeLevel ?? 7))
  const [name, setName] = useState(section?.name ?? '')
  const [subject, setSubject] = useState(cls?.subject ?? '')
  const [group, setGroup] = useState<SubjectGroup>(cls?.subjectGroup ?? 'languages')
  const [system, setSystem] = useState<GradingSystem>(cls?.setup.system ?? 'deped')
  const [schedule, setSchedule] = useState<Meeting[]>(cls?.schedule ?? [{ day: 1, start: '07:30', end: '08:30', room: '' }])
  const [error, setError] = useState('')
  const [confirmDelete, setConfirmDelete] = useState(false)

  const decimalsInUse = new Set(ws.classes.map((c) => c.setup.decimals))
  const decimals = decimalsInUse.size === 1 ? [...decimalsInUse][0] : 2
  const setMeeting = (i: number, patch: Partial<Meeting>) => setSchedule((list) => list.map((m, j) => (j === i ? { ...m, ...patch } : m)))

  const save = () => {
    const level = Number(grade)
    if (!name.trim() || !subject.trim()) return setError(t.own.classNeeds)
    if (!Number.isInteger(level) || level < 1 || level > 12) return setError(t.own.gradeRange)
    if (schedule.some((m) => !m.start || !m.end || m.end <= m.start)) return setError(t.own.timeOrder)
    // Two subjects for the same section share its learners, so an existing section is reused.
    const existing = ws.sections.find((s) => s.gradeLevel === level && s.name.trim().toLowerCase() === name.trim().toLowerCase())
    const sec: Section = section && !existing ? { ...section, gradeLevel: level, name: name.trim() } : (existing ?? { id: newId('sec'), gradeLevel: level, name: name.trim() })
    const keepSetup = cls && cls.setup.system === system && (system !== 'deped' || cls.subjectGroup === group)
    const setup = keepSetup ? cls.setup : system === 'ched' ? chedSetup(decimals) : system === 'deped' ? depedSetup(group, decimals) : { ...depedSetup(group, decimals), system: 'custom' as const }
    const next: ClassInfo = { id: cls?.id ?? newId('cls'), sectionId: sec.id, subject: subject.trim(), subjectGroup: group, schedule, setup, createdAt: cls?.createdAt ?? toISODate(new Date()) }
    saveClass(next, sec)
    onClose()
    if (!cls) navigate(`/classes/${next.id}`)
  }

  return (
    <Dialog
      title={cls ? t.own.editClass : t.own.addClass}
      onClose={onClose}
      size="lg"
      footer={
        <>
          {cls && !confirmDelete && (
            <button type="button" className="btn btn-danger mr-auto" onClick={() => setConfirmDelete(true)}>
              {t.own.deleteClass}
            </button>
          )}
          {cls && confirmDelete && (
            <button
              type="button"
              className="btn btn-danger mr-auto"
              onClick={() => {
                deleteClass(cls.id)
                onClose()
                navigate('/classes')
              }}
            >
              {t.own.confirmDeleteClass}
            </button>
          )}
          <button type="button" className="btn" onClick={onClose}>
            {t.common.cancel}
          </button>
          <button type="button" className="btn btn-primary" onClick={save}>
            {t.common.save}
          </button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="grid gap-3 sm:grid-cols-[7rem_1fr]">
          <label>
            <span className="label">{t.own.gradeLevel}</span>
            <input className="input" type="number" min={1} max={12} value={grade} onChange={(e) => setGrade(e.target.value)} data-autofocus />
          </label>
          <label>
            <span className="label">{t.own.sectionName}</span>
            <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Kamagong" />
          </label>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <label>
            <span className="label">{t.own.subject}</span>
            <input className="input" value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Mathematics" />
          </label>
          <label>
            <span className="label">{t.own.grading}</span>
            <select className="select" value={system} onChange={(e) => setSystem(e.target.value as GradingSystem)}>
              <option value="deped">{t.own.systems.deped}</option>
              <option value="ched">{t.own.systems.ched}</option>
              <option value="custom">{t.own.systems.custom}</option>
            </select>
          </label>
        </div>
        {system !== 'ched' && (
          <label>
            <span className="label">{t.own.subjectGroup}</span>
            <select className="select" value={group} onChange={(e) => setGroup(e.target.value as SubjectGroup)}>
              {GROUPS.map((g) => (
                <option key={g} value={g}>
                  {t.own.groups[g]}
                </option>
              ))}
            </select>
          </label>
        )}
        <p className="text-xs text-muted">{t.own.setupLater}</p>

        <fieldset className="flex flex-col gap-2">
          <legend className="label">{t.own.schedule}</legend>
          {schedule.map((m, i) => (
            <div key={i} className="grid grid-cols-[1fr_1fr] gap-2 sm:grid-cols-[6.5rem_8.5rem_8.5rem_1fr_auto]">
              <select className="select" aria-label={t.own.day} value={m.day} onChange={(e) => setMeeting(i, { day: Number(e.target.value) })}>
                {DAYS.map((d) => (
                  <option key={d} value={d}>
                    {weekdayName(d, 'short')}
                  </option>
                ))}
              </select>
              <input className="input" type="time" aria-label={t.own.starts} value={m.start} onChange={(e) => setMeeting(i, { start: e.target.value })} />
              <input className="input" type="time" aria-label={t.own.ends} value={m.end} onChange={(e) => setMeeting(i, { end: e.target.value })} />
              <input className="input" aria-label={t.own.room} placeholder={t.own.room} value={m.room} onChange={(e) => setMeeting(i, { room: e.target.value })} />
              <button type="button" className="btn btn-sm" onClick={() => setSchedule((list) => list.filter((_, j) => j !== i))}>
                {t.own.remove}
              </button>
            </div>
          ))}
          <button
            type="button"
            className="btn btn-sm self-start"
            onClick={() => setSchedule((list) => [...list, { ...(list[list.length - 1] ?? { start: '07:30', end: '08:30', room: '' }), day: Math.min(6, (list[list.length - 1]?.day ?? 0) + 1) }])}
          >
            <IconPlus size={15} />
            {t.own.addMeeting}
          </button>
        </fieldset>
        {confirmDelete && <p className="text-sm font-semibold text-bad">{t.own.deleteClassWarning}</p>}
        {error && (
          <p role="alert" className="text-sm font-semibold text-bad">
            {error}
          </p>
        )}
      </div>
    </Dialog>
  )
}
