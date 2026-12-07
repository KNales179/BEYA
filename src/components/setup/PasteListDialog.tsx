import { useMemo, useState } from 'react'
import { useWorkspace } from '../../data/AppData'
import { learnerName } from '../../data/format'
import { parseLearnerList } from '../../domain/setup'
import { t } from '../../lib/i18n'
import { Dialog } from '../ui/Dialog'

/** Adding a whole class at once by pasting the list from Excel or a document. */
export function PasteListDialog({ sectionId, onClose }: { sectionId: string; onClose: () => void }) {
  const { saveLearners } = useWorkspace()
  const [text, setText] = useState('')
  const { learners, unknownSex } = useMemo(() => parseLearnerList(text, sectionId), [text, sectionId])

  return (
    <Dialog
      title={t.own.pasteTitle}
      subtitle={t.own.pasteHint}
      onClose={onClose}
      size="lg"
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>
            {t.common.cancel}
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={!learners.length}
            onClick={() => {
              saveLearners(learners)
              onClose()
            }}
          >
            {t.own.addThese(learners.length)}
          </button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <textarea
          className="input min-h-40 font-mono text-sm"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={'MALE\nDELA CRUZ, Juan Santos\t305412150001\nFEMALE\nSANTOS, Maria Clara'}
          data-autofocus
        />
        {unknownSex > 0 && <p className="text-sm font-semibold text-warn">{t.own.unknownSex(unknownSex)}</p>}
        {learners.length > 0 && (
          <ol className="max-h-60 divide-y divide-line overflow-auto rounded-xl border border-line text-sm">
            {learners.map((l, i) => (
              <li key={l.id} className="flex gap-3 px-3 py-1.5">
                <span className="tnum w-6 text-right text-muted">{i + 1}</span>
                <span className="flex-1 font-semibold">{learnerName(l)}</span>
                <span className="text-muted">{l.sex === 'M' ? t.common.male : t.common.female}</span>
                <span className="tnum w-28 text-right text-muted">{l.lrn || '–'}</span>
              </li>
            ))}
          </ol>
        )}
      </div>
    </Dialog>
  )
}
