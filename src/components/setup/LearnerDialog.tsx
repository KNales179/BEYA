import { useState } from 'react'
import { useWorkspace } from '../../data/AppData'
import type { Learner } from '../../data/types'
import { emptyLearner } from '../../domain/setup'
import { t } from '../../lib/i18n'
import { Dialog } from '../ui/Dialog'

type Field = Exclude<keyof Learner, 'id' | 'sectionId' | 'sex'>

/** Adding a learner to a section, or changing or removing one (Plan/01 §6.5). */
export function LearnerDialog({ learner, sectionId, onClose }: { learner?: Learner; sectionId: string; onClose: () => void }) {
  const { saveLearners, deleteLearner } = useWorkspace()
  const [draft, setDraft] = useState<Learner>(learner ?? emptyLearner(sectionId))
  const [error, setError] = useState('')
  const [confirmDelete, setConfirmDelete] = useState(false)
  const field = (key: Field, label: string, props: Record<string, unknown> = {}) => (
    <label>
      <span className="label">{label}</span>
      <input className="input" value={draft[key]} onChange={(e) => setDraft({ ...draft, [key]: e.target.value })} {...props} />
    </label>
  )

  const save = (again: boolean) => {
    if (!draft.lastName.trim() || !draft.firstName.trim()) return setError(t.own.nameNeeded)
    if (draft.lrn && !/^\d{12}$/.test(draft.lrn)) return setError(t.own.lrnDigits)
    saveLearners([{ ...draft, lastName: draft.lastName.trim(), firstName: draft.firstName.trim(), middleName: draft.middleName.trim() }])
    if (again) {
      setDraft({ ...emptyLearner(sectionId), sex: draft.sex })
      setError('')
    } else onClose()
  }

  return (
    <Dialog
      title={learner ? t.own.editLearner : t.own.addLearner}
      onClose={onClose}
      size="lg"
      footer={
        <>
          {learner && (
            <button
              type="button"
              className="btn btn-danger mr-auto"
              onClick={() => {
                if (!confirmDelete) return setConfirmDelete(true)
                deleteLearner(learner.id)
                onClose()
              }}
            >
              {confirmDelete ? t.own.confirmRemoveLearner : t.own.removeLearner}
            </button>
          )}
          {!learner && (
            <button type="button" className="btn" onClick={() => save(true)}>
              {t.own.saveAndNext}
            </button>
          )}
          <button type="button" className="btn btn-primary" onClick={() => save(false)}>
            {t.common.save}
          </button>
        </>
      }
    >
      <form
        className="grid gap-3 sm:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault()
          save(!learner)
        }}
      >
        {field('lastName', t.own.lastName, { 'data-autofocus': true })}
        {field('firstName', t.own.firstName)}
        {field('middleName', t.own.middleName)}
        {field('suffix', t.own.suffix, { placeholder: 'Jr.' })}
        <fieldset>
          <legend className="label">{t.own.sex}</legend>
          <div className="seg" role="group">
            {(['M', 'F'] as const).map((s) => (
              <button key={s} type="button" aria-pressed={draft.sex === s} onClick={() => setDraft({ ...draft, sex: s })}>
                {s === 'M' ? t.common.male : t.common.female}
              </button>
            ))}
          </div>
        </fieldset>
        {field('lrn', t.own.lrn, { inputMode: 'numeric', maxLength: 12 })}
        {field('birthDate', t.own.birthday, { type: 'date' })}
        {field('schoolIdNumber', t.own.schoolId)}
        {field('guardianName', t.own.guardian)}
        {field('guardianContact', t.own.guardianContact, { inputMode: 'tel' })}
        {confirmDelete && <p className="text-sm font-semibold text-bad sm:col-span-2">{t.own.removeLearnerWarning}</p>}
        {error && (
          <p role="alert" className="text-sm font-semibold text-bad sm:col-span-2">
            {error}
          </p>
        )}
        <button type="submit" hidden />
      </form>
    </Dialog>
  )
}
