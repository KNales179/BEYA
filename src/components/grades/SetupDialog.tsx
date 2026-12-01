import { useState } from 'react'
import { useWorkspace } from '../../data/AppData'
import type { ClassInfo, GradingSetup, GradingSystem, SubjectGroup } from '../../data/types'
import { chedSetup, depedSetup, guessTarget } from '../../domain/systems'
import { COLLEGE_SCALE, scaleOf, type Category, type GradeBand, type Scale } from '../../lib/grading/engine'
import { t } from '../../lib/i18n'
import { Dialog } from '../ui/Dialog'
import { IconCheck, IconPlus, IconTrash } from '../ui/icons'

const SYSTEMS: GradingSystem[] = ['deped', 'ched', 'custom']
const GROUPS: SubjectGroup[] = ['languages', 'math-science', 'mapeh-tle']
const SCALES: Scale[] = ['deped', 'college', 'none']

function copy(setup: GradingSetup): GradingSetup {
  return {
    ...setup,
    scale: scaleOf(setup),
    categories: setup.categories.map((c) => ({ ...c })),
    bands: setup.bands?.map((b) => ({ ...b })),
  }
}

/**
 * A class's grading setup (Plan/01 §6.6). Start from a built-in system (DepEd for basic education, CHED
 * for college) or make your own: categories and weights, how tasks combine, the grade conversion and
 * decimals. Editing a built-in system's rules makes it custom. When a change of system leaves tasks
 * in a category that no longer exists, the teacher says where they go.
 */
export function SetupDialog({ cls, onClose }: { cls: ClassInfo; onClose: () => void }) {
  const { ws, saveSetup, saveTask } = useWorkspace()
  const [setup, setSetup] = useState<GradingSetup>(() => copy(cls.setup))
  const [group, setGroup] = useState<SubjectGroup>(cls.subjectGroup)
  const [moves, setMoves] = useState<Record<string, string>>({})
  const [error, setError] = useState<string | null>(null)

  const tasks = ws.tasks.filter((x) => x.classId === cls.id)
  const used = new Set(tasks.map((x) => x.categoryId))
  const orphans = [...used].filter((id) => !setup.categories.some((c) => c.id === id))
  const oldName = (id: string) => cls.setup.categories.find((c) => c.id === id)?.name ?? id
  const total = setup.categories.reduce((s, c) => s + (Number.isFinite(c.weight) ? c.weight : 0), 0)
  const scale = scaleOf(setup)

  const choose = (system: GradingSystem) => {
    setError(null)
    if (system === 'deped') setSetup((s) => depedSetup(group, s.decimals))
    else if (system === 'ched') setSetup((s) => chedSetup(s.decimals))
    else setSetup((s) => ({ ...s, system: 'custom' }))
  }
  /** A change to the rules themselves: the class now has its own system. */
  const edit = (patch: Partial<GradingSetup>) => setSetup((s) => ({ ...s, ...patch, system: 'custom' }))
  const editCategory = (id: string, patch: Partial<Category>) =>
    edit({ categories: setup.categories.map((c) => (c.id === id ? { ...c, ...patch } : c)) })
  const editBand = (i: number, patch: Partial<GradeBand>) => {
    const bands = (setup.bands ?? COLLEGE_SCALE).map((b, j) => (j === i ? { ...b, ...patch } : { ...b }))
    edit({ bands })
  }

  const save = () => {
    if (setup.categories.some((c) => !c.name.trim())) {
      setError(t.setup.nameMissing)
      return
    }
    for (const from of orphans) {
      const to = moves[from] ?? guessTarget(from, setup.categories)
      for (const task of tasks.filter((x) => x.categoryId === from)) saveTask({ ...task, categoryId: to })
    }
    saveSetup(cls.id, {
      ...setup,
      categories: setup.categories.map((c) => ({ ...c, name: c.name.trim(), weight: Number.isFinite(c.weight) ? c.weight : 0 })),
      bands: scale === 'college' ? (setup.bands ?? COLLEGE_SCALE).filter((b) => Number.isFinite(b.min) && Number.isFinite(b.grade)) : undefined,
    })
    onClose()
  }

  return (
    <Dialog
      size="lg"
      title={t.setup.title}
      subtitle={cls.subject}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>
            {t.common.cancel}
          </button>
          <button type="button" className="btn btn-primary" onClick={save}>
            {t.common.save}
          </button>
        </>
      }
    >
      <div className="flex flex-col gap-6">
        <section className="flex flex-col gap-2">
          <h3 className="text-base font-bold">{t.setup.system}</h3>
          <div className="grid gap-2 sm:grid-cols-3" role="radiogroup" aria-label={t.setup.system}>
            {SYSTEMS.map((s) => {
              const on = setup.system === s
              const copyText = t.setup.systems[s]
              return (
                <button
                  key={s}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => choose(s)}
                  className={`relative flex flex-col gap-1 rounded-2xl border p-3 text-left transition-colors ${
                    on ? 'border-brand bg-brand-soft/60 shadow-[0_0_0_1px_var(--brand)]' : 'border-line hover:border-ink'
                  }`}
                >
                  <span className="flex items-center justify-between gap-2">
                    <b className="font-display text-lg">{copyText.name}</b>
                    {on && (
                      <span className="grid h-5 w-5 place-items-center rounded-full bg-brand text-brand-ink">
                        <IconCheck size={13} />
                      </span>
                    )}
                  </span>
                  <span className="text-xs font-semibold text-brand-text">{copyText.tag}</span>
                  <span className="text-xs text-muted">{copyText.body}</span>
                </button>
              )
            })}
          </div>
          {setup.system === 'deped' && (
            <label className="mt-1 flex flex-wrap items-center gap-2 text-sm font-semibold">
              {t.setup.subjectGroup}
              <select
                id="setup-group"
                className="select max-w-full flex-1 sm:flex-none"
                value={group}
                onChange={(e) => {
                  const g = e.target.value as SubjectGroup
                  setGroup(g)
                  setSetup((s) => depedSetup(g, s.decimals))
                }}
              >
                {GROUPS.map((g) => (
                  <option key={g} value={g}>
                    {t.setup.presets[g]}
                  </option>
                ))}
              </select>
            </label>
          )}
          {setup.system === 'ched' && <p className="rounded-xl bg-surface-2 p-3 text-sm text-muted">{t.setup.chedNote}</p>}
        </section>

        <section className="flex flex-col gap-2">
          <h3 className="text-base font-bold">{t.setup.categories}</h3>
          <ul className="flex flex-col gap-2">
            {setup.categories.map((c, i) => (
              <li key={c.id} className="flex items-center gap-2">
                <input
                  id={`setup-name-${i}`}
                  className="input flex-1"
                  aria-label={t.setup.categoryName}
                  value={c.name}
                  onChange={(e) => editCategory(c.id, { name: e.target.value })}
                />
                <input
                  id={`setup-weight-${i}`}
                  className="input tnum w-20 text-right"
                  aria-label={`${c.name}: ${t.setup.categoryWeight}`}
                  inputMode="decimal"
                  value={Number.isFinite(c.weight) ? String(c.weight) : ''}
                  onChange={(e) => editCategory(c.id, { weight: e.target.value.trim() === '' ? NaN : Number(e.target.value) })}
                />
                <span className="text-sm text-muted">%</span>
                {used.has(c.id) ? (
                  <span className="chip w-[4.6rem] justify-center">{t.setup.inUse}</span>
                ) : (
                  <button
                    type="button"
                    className="icon-btn"
                    aria-label={`${t.setup.removeCategory}: ${c.name}`}
                    onClick={() => edit({ categories: setup.categories.filter((x) => x.id !== c.id) })}
                  >
                    <IconTrash size={16} />
                  </button>
                )}
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => edit({ categories: [...setup.categories, { id: `cat-${Date.now().toString(36)}`, name: t.setup.newCategory, weight: 0 }] })}
            >
              <IconPlus size={15} />
              {t.setup.addCategory}
            </button>
            <span className={`tnum text-sm font-bold ${Math.abs(total - 100) > 1e-9 ? 'text-warn' : 'text-ok'}`}>{t.setup.total(String(+total.toFixed(2)))}</span>
          </div>
          {Math.abs(total - 100) > 1e-9 && <p className="text-sm text-warn">{t.setup.totalWarn}</p>}
        </section>

        {orphans.length > 0 && (
          <section className="flex flex-col gap-2 rounded-2xl border border-[color-mix(in_srgb,var(--warn)_40%,transparent)] p-3">
            <h3 className="text-base font-bold text-warn">{t.setup.moveTitle}</h3>
            {orphans.map((from) => (
              <label key={from} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <span>{t.setup.moveLine(tasks.filter((x) => x.categoryId === from).length, oldName(from))}</span>
                <select
                  id={`setup-move-${from}`}
                  className="select w-auto"
                  value={moves[from] ?? guessTarget(from, setup.categories)}
                  onChange={(e) => setMoves((m) => ({ ...m, [from]: e.target.value }))}
                >
                  {setup.categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </section>
        )}

        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-base font-bold">{t.setup.method}</legend>
          {(['raw', 'weighted'] as const).map((m) => (
            <label key={m} className="flex items-start gap-2.5 rounded-xl border border-line p-3 has-[:checked]:border-brand has-[:checked]:bg-brand-soft/50">
              <input type="radio" name="setup-method" className="mt-1 accent-[var(--brand-text)]" checked={setup.method === m} onChange={() => edit({ method: m })} />
              <span className="text-sm font-semibold">{m === 'raw' ? t.setup.methodRaw : t.setup.methodWeighted}</span>
            </label>
          ))}
        </fieldset>

        <section className="flex flex-col gap-2">
          <label className="flex flex-col gap-1">
            <span className="text-base font-bold">{t.setup.scale}</span>
            <select
              id="setup-scale"
              className="select"
              value={scale}
              onChange={(e) => {
                const next = e.target.value as Scale
                edit({ scale: next, bands: next === 'college' ? (setup.bands ?? COLLEGE_SCALE.map((b) => ({ ...b }))) : setup.bands })
              }}
            >
              {SCALES.map((s) => (
                <option key={s} value={s}>
                  {t.setup.scales[s]}
                </option>
              ))}
            </select>
          </label>
          {scale === 'college' && (
            <div className="rounded-2xl border border-line p-3">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-sm font-bold">{t.setup.bands}</h4>
                <button type="button" className="btn btn-sm" onClick={() => edit({ bands: COLLEGE_SCALE.map((b) => ({ ...b })) })}>
                  {t.setup.bandsReset}
                </button>
              </div>
              <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 sm:grid-cols-[auto_auto_1fr_auto_auto]">
                {(setup.bands ?? COLLEGE_SCALE).map((b, i) => (
                  <div key={i} className="contents">
                    <label className="flex items-center gap-1.5 text-xs text-muted sm:col-span-2">
                      {t.setup.bandFrom}
                      <input
                        id={`band-min-${i}`}
                        className="input tnum h-8 w-16 py-1 text-right text-sm"
                        inputMode="decimal"
                        value={Number.isFinite(b.min) ? String(b.min) : ''}
                        onChange={(e) => editBand(i, { min: e.target.value.trim() === '' ? NaN : Number(e.target.value) })}
                      />
                    </label>
                    <span className="hidden sm:block" />
                    <label className="flex items-center gap-1.5 text-xs text-muted sm:col-span-2">
                      {t.setup.bandGrade}
                      <input
                        id={`band-grade-${i}`}
                        className="input tnum h-8 w-16 py-1 text-right text-sm"
                        inputMode="decimal"
                        value={Number.isFinite(b.grade) ? String(b.grade) : ''}
                        onChange={(e) => editBand(i, { grade: e.target.value.trim() === '' ? NaN : Number(e.target.value) })}
                      />
                    </label>
                  </div>
                ))}
              </div>
              <p className="mt-2 text-xs text-muted">{t.setup.bandsHint}</p>
            </div>
          )}
        </section>

        <label className="flex items-center justify-between gap-3 text-sm font-semibold">
          {t.setup.decimals}
          <select id="setup-decimals" className="select w-20" value={setup.decimals} onChange={(e) => setSetup((s) => ({ ...s, decimals: Number(e.target.value) }))}>
            {[0, 1, 2, 3, 4].map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
        {error && (
          <p role="alert" className="text-sm font-semibold text-bad">
            {error}
          </p>
        )}
      </div>
    </Dialog>
  )
}
