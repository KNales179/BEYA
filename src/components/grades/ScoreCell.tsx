import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { useApp, useWorkspace } from '../../data/AppData'
import { scoreId } from '../../data/types'
import { parseScore } from '../../domain/grades'
import { taskLocked } from '../../domain/locks'
import { t } from '../../lib/i18n'

interface ScoreCellProps {
  taskId: string
  learnerId: string
  max: number
  /** Read out by screen readers: "Garcia, Kevin M., Quiz 2". */
  label: string
  /** Row and column inside the nearest [data-score-nav] container, for moving with the keyboard. */
  r: number
  c: number
  /** Told about a score that can't be saved (or null once it's fixed). */
  onProblem?: (message: string | null) => void
  /** An exempted cell is a button; this opens wherever the exemption can be changed. */
  onExemptClick?: () => void
  wide?: boolean
}

function problemText(reason: 'nan' | 'negative' | 'over', max: number): string {
  return reason === 'over' ? t.gradebook.invalid.over(max) : t.gradebook.invalid[reason]
}

/** Moves focus to the cell at (r, c) in the same score container, if there is one. */
function focusCell(from: HTMLElement, r: number, c: number) {
  const target = from.closest('[data-score-nav]')?.querySelector<HTMLElement>(`[data-r="${r}"][data-c="${c}"]`)
  target?.focus()
}

/**
 * One score box. It saves when you leave it or press Enter. Empty means missing, never zero. Text that
 * isn't a valid score stays in the box, outlined in red, and is kept while you move between pages.
 * Enter and the arrow keys move between boxes, like a spreadsheet.
 */
export function ScoreCell({ taskId, learnerId, max, label, r, c, onProblem, onExemptClick, wide = false }: ScoreCellProps) {
  const { ws, setScore } = useWorkspace()
  const { drafts, setDraft } = useApp()
  const key = scoreId(taskId, learnerId)
  const record = ws.scores[key]
  const saved = record && !record.exempt ? record.value : null
  const savedText = saved == null ? '' : String(saved)
  const draft = drafts[key]
  const [text, setText] = useState(draft ?? savedText)
  const inputRef = useRef<HTMLInputElement>(null)
  const locked = taskLocked(ws, taskId)

  // Follow changes made elsewhere (the learner panel, the missing-scores list) while not being typed in.
  useEffect(() => {
    if (document.activeElement !== inputRef.current && draft === undefined) setText(savedText)
  }, [savedText, draft])

  const parsed = parseScore(text, max)
  const invalid = !parsed.ok
  const missing = !invalid && text.trim() === '' && saved == null

  const commit = (): boolean => {
    if (!parsed.ok) {
      setDraft(key, text)
      onProblem?.(`${label}: ${problemText(parsed.reason, max)}`)
      return false
    }
    setDraft(key, null)
    onProblem?.(null)
    if (parsed.value !== saved) setScore(taskId, learnerId, parsed.value)
    setText(parsed.value == null ? '' : String(parsed.value))
    return true
  }

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    const el = e.currentTarget
    const atStart = el.selectionStart === 0 && el.selectionEnd === 0
    const atEnd = el.selectionStart === el.value.length
    let move: [number, number] | null = null
    if (e.key === 'Enter') move = [e.shiftKey ? -1 : 1, 0]
    else if (e.key === 'ArrowDown') move = [1, 0]
    else if (e.key === 'ArrowUp') move = [-1, 0]
    else if (e.key === 'ArrowRight' && atEnd) move = [0, 1]
    else if (e.key === 'ArrowLeft' && atStart) move = [0, -1]
    else if (e.key === 'Escape') {
      setText(savedText)
      setDraft(key, null)
      onProblem?.(null)
      return
    }
    if (!move) return
    e.preventDefault()
    if (commit()) focusCell(el, r + move[0], c + move[1])
  }

  if (record?.exempt) {
    return (
      <button
        type="button"
        data-r={r}
        data-c={c}
        onClick={onExemptClick}
        aria-label={`${label}: ${t.learner.exempt}`}
        className={`h-8 rounded-lg bg-surface-2 text-xs font-bold text-muted ${wide ? 'w-20' : 'w-14'}`}
      >
        {t.gradebook.exemptShort}
      </button>
    )
  }

  return (
    <input
      ref={inputRef}
      data-r={r}
      data-c={c}
      value={text}
      inputMode="decimal"
      autoComplete="off"
      aria-label={label}
      readOnly={locked}
      aria-invalid={invalid || undefined}
      title={invalid ? problemText(parsed.reason, max) : undefined}
      placeholder={missing ? '–' : undefined}
      onChange={(e) => {
        setText(e.target.value)
        if (parseScore(e.target.value, max).ok) onProblem?.(null)
      }}
      onFocus={(e) => e.currentTarget.select()}
      onBlur={commit}
      onKeyDown={onKeyDown}
      className={`tnum h-8 rounded-lg border bg-field text-right font-semibold outline-none focus:border-brand-text focus:shadow-[0_0_0_3px_color-mix(in_srgb,var(--brand)_35%,transparent)] ${
        wide ? 'w-20 px-2.5' : 'w-14 px-2'
      } ${
        invalid
          ? 'border-2 border-bad text-bad'
          : missing
            ? 'border-[1.5px] border-dashed border-warn placeholder:text-warn'
            : 'border-transparent hover:border-line'
      }`}
    />
  )
}
