import { useState, type ReactNode } from 'react'
import { ColorWheel } from '../components/ui/ColorWheel'
import { IconCheck, IconRefresh, IconSignOut } from '../components/ui/icons'
import { PageHeader } from '../components/ui/PageHeader'
import { BackupSettings, ProfileSettings } from '../components/setup/WorkspaceSettings'
import { AccountSettings } from '../components/setup/AccountSettings'
import { InstallCard } from '../features/pwa/InstallCard'
import { ThemeSwitch } from '../components/ui/ThemeSwitch'
import { useApp, useWorkspace } from '../data/AppData'
import { teacherName } from '../data/hooks'
import { COLORS, DEFAULT_APPEARANCE, FONTS, FONT_STACK, isDark, useAppearance, type TextSize } from '../features/theme/appearance'
import { HEX_RE, wheelColor, wheelPosition } from '../features/theme/color'
import { language, setLanguage, t, type Language } from '../lib/i18n'

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="card flex flex-col gap-4 p-5">
      <h2 className="text-lg font-bold">{title}</h2>
      {children}
    </section>
  )
}

/** A setting: its name and a short explanation, with the control beside it or below it. */
function Row({ title, hint, stacked = false, children }: { title: string; hint?: string; stacked?: boolean; children: ReactNode }) {
  return (
    <div className={`flex gap-3 border-t border-line pt-4 first:border-t-0 first:pt-0 ${stacked ? 'flex-col' : 'flex-wrap items-center justify-between'}`}>
      <div className="min-w-0">
        <p className="font-semibold">{title}</p>
        {hint && <p className="mt-0.5 max-w-prose text-sm text-muted">{hint}</p>}
      </div>
      <div className={stacked ? '' : 'flex-none'}>{children}</div>
    </div>
  )
}

/** Custom colour: the wheel plus a box to type a colour code (FiCo's Settings → Colour → Custom). */
function CustomColour({ value, onChange }: { value: string; onChange: (hex: string) => void }) {
  const [typed, setTyped] = useState(value)
  const pos = wheelPosition(value)
  return (
    <div className="mt-4 flex flex-col items-center gap-5 sm:flex-row">
      <ColorWheel
        hue={pos.hue}
        sat={pos.sat}
        onPick={(h, s) => {
          const hex = wheelColor(h, s)
          setTyped(hex)
          onChange(hex)
        }}
      />
      <div className="flex flex-col gap-2 text-sm">
        <label>
          <span className="label">{t.settings.colorCode}</span>
          <input
            id="settings-color-code"
            className="input w-32 font-mono uppercase"
            value={typed}
            maxLength={7}
            spellCheck={false}
            aria-label={t.settings.colorCodeLabel}
            onChange={(e) => {
              const v = e.target.value.trim()
              setTyped(v)
              const hex = v.startsWith('#') ? v : `#${v}`
              if (HEX_RE.test(hex)) onChange(hex.toLowerCase())
            }}
          />
        </label>
        <p className="max-w-[17rem] text-xs text-muted">{t.settings.customHint}</p>
      </div>
    </div>
  )
}

/** Appearance (copied from FiCo), grades, language, demo data and the account (Plan/01 §6.12). */
export default function Settings() {
  const { ws, setAllDecimals } = useWorkspace()
  const { signOut, resetDemo, demo } = useApp()
  const { appearance, set } = useAppearance()
  const [confirmReset, setConfirmReset] = useState(false)
  const [busy, setBusy] = useState(false)
  const decimals = new Set(ws.classes.map((c) => c.setup.decimals))
  const commonDecimals = decimals.size === 1 ? [...decimals][0] : null
  const textIsDefault = appearance.font === DEFAULT_APPEARANCE.font && appearance.textSize === DEFAULT_APPEARANCE.textSize
  const chip = (on: boolean) =>
    `flex items-center gap-2 rounded-xl border-2 px-2.5 py-1.5 text-sm font-semibold transition-colors ${on ? 'border-brand bg-brand-soft' : 'border-line hover:bg-surface-2'}`

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title={t.settings.title} />
      <div className="flex flex-col gap-4">
        {!demo && <ProfileSettings />}
        <Section title={t.settings.appearance}>
          <Row title={t.settings.theme} hint={t.settings.themeHint} stacked>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-4">
              <div className="w-full sm:w-56">
                <ThemeSwitch />
              </div>
              <label className="flex items-center gap-2 text-sm font-semibold">
                <input
                  type="checkbox"
                  className="h-4 w-4 accent-[var(--brand-text)]"
                  checked={appearance.theme === 'system'}
                  onChange={(e) => set({ theme: e.target.checked ? 'system' : isDark() ? 'dark' : 'light' })}
                />
                {t.settings.followDevice}
              </label>
            </div>
          </Row>

          <Row title={t.settings.color} hint={t.settings.colorHint} stacked>
            <div className="flex flex-wrap gap-2">
              {COLORS.map((c) => {
                const on = appearance.color === c.id
                return (
                  <button key={c.id} type="button" aria-pressed={on} onClick={() => set({ color: c.id })} className={chip(on)}>
                    <span aria-hidden="true" className="grid h-5 w-5 place-items-center rounded-full border border-black/10" style={{ background: c.swatch }}>
                      {on && <IconCheck size={12} className="text-white drop-shadow" />}
                    </span>
                    {t.settings.colors[c.id]}
                  </button>
                )
              })}
              <button
                type="button"
                aria-pressed={appearance.color === 'custom'}
                onClick={() => set({ color: 'custom', customColor: appearance.customColor ?? '#f7a1c4' })}
                className={chip(appearance.color === 'custom')}
              >
                <span aria-hidden="true" className="h-5 w-5 rounded-full border border-black/10" style={{ background: 'conic-gradient(#f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00)' }} />
                {t.settings.colors.custom}
              </button>
            </div>
            {appearance.color === 'custom' && (
              <CustomColour value={appearance.customColor ?? '#f7a1c4'} onChange={(customColor) => set({ color: 'custom', customColor })} />
            )}
          </Row>
        </Section>

        <Section title={t.settings.text}>
          <Row title={t.settings.font} hint={t.settings.fontHint} stacked>
            <ul className="overflow-hidden rounded-xl border border-line">
              {FONTS.map((f) => {
                const on = appearance.font === f
                return (
                  <li key={f} className="border-b border-line last:border-b-0">
                    <button
                      type="button"
                      aria-pressed={on}
                      onClick={() => set({ font: f })}
                      className={`flex w-full items-center gap-3 px-3 py-2.5 text-left transition-colors ${on ? 'bg-brand-soft/70' : 'hover:bg-surface-2'}`}
                    >
                      <span
                        aria-hidden="true"
                        className={`grid h-5 w-5 flex-none place-items-center rounded-full border-2 ${on ? 'border-brand bg-brand text-brand-ink' : 'border-line'}`}
                      >
                        {on && <IconCheck size={11} />}
                      </span>
                      <span className="min-w-0 flex-1" style={{ fontFamily: FONT_STACK[f] }}>
                        <span className="block font-semibold">{t.settings.fonts[f].name}</span>
                        <span className="block text-xs text-muted">{t.settings.fonts[f].hint}</span>
                      </span>
                      <span className="tnum hidden flex-none font-semibold sm:block" style={{ fontFamily: FONT_STACK[f] }}>
                        {t.settings.fontSample}
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          </Row>
          <Row title={t.settings.textSize}>
            <div className="seg" role="group" aria-label={t.settings.textSize}>
              {(['sm', 'md', 'lg'] as TextSize[]).map((s) => (
                <button key={s} type="button" aria-pressed={appearance.textSize === s} onClick={() => set({ textSize: s })}>
                  {t.settings.textSizes[s]}
                </button>
              ))}
            </div>
          </Row>
          {!textIsDefault && (
            <button type="button" className="btn btn-sm self-start" onClick={() => set({ font: DEFAULT_APPEARANCE.font, textSize: DEFAULT_APPEARANCE.textSize })}>
              {t.settings.resetText}
            </button>
          )}
        </Section>

        <Section title={t.settings.grades}>
          <label className="flex flex-wrap items-center justify-between gap-3">
            <span>
              <span className="block font-semibold">{t.settings.decimals}</span>
              <span className="block text-sm text-muted">{t.settings.decimalsHint}</span>
            </span>
            <select id="settings-decimals" className="select w-24" value={commonDecimals ?? ''} onChange={(e) => setAllDecimals(Number(e.target.value))}>
              {commonDecimals == null && <option value="">{t.settings.mixed}</option>}
              {[0, 1, 2, 3, 4].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
        </Section>

        <Section title={t.settings.language}>
          <select id="settings-language" className="select sm:w-64" value={language} onChange={(e) => setLanguage(e.target.value as Language)}>
            <option value="en">{t.settings.english}</option>
            <option value="fil">{t.settings.filipino}</option>
          </select>
          <p className="text-sm text-muted">{t.settings.languageHint}</p>
        </Section>

        <Section title={t.pwa.installTitle}>
          <InstallCard />
        </Section>

        <BackupSettings />

        {demo && (
        <Section title={t.settings.demo}>
          <p className="text-sm text-muted">{t.settings.resetHint}</p>
          {confirmReset ? (
            <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-[color-mix(in_srgb,var(--bad)_10%,transparent)] p-3">
              <p className="flex-1 text-sm font-semibold text-bad">{t.settings.confirmReset}</p>
              <button type="button" className="btn btn-sm" onClick={() => setConfirmReset(false)}>
                {t.common.cancel}
              </button>
              <button
                type="button"
                className="btn btn-sm btn-danger"
                disabled={busy}
                onClick={async () => {
                  setBusy(true)
                  await resetDemo()
                  setBusy(false)
                  setConfirmReset(false)
                }}
              >
                {t.settings.confirmResetButton}
              </button>
            </div>
          ) : (
            <button type="button" className="btn self-start" onClick={() => setConfirmReset(true)}>
              <IconRefresh size={16} />
              {t.settings.resetDemo}
            </button>
          )}
        </Section>
        )}

        <Section title={t.settings.account}>
          <AccountSettings />
          <p className="font-semibold">{demo ? t.settings.signedInAs(teacherName(ws)) : `${teacherName(ws)} · ${ws.teacher.school}`}</p>
          <p className={`text-sm ${demo ? 'text-muted' : 'font-semibold text-warn'}`}>{demo ? t.settings.signOutHint : t.own.signOutOwn}</p>
          <button
            type="button"
            className="btn btn-danger self-start"
            disabled={busy}
            onClick={async () => {
              if (!demo && !window.confirm(t.own.signOutOwn)) return
              setBusy(true)
              await signOut()
            }}
          >
            <IconSignOut size={16} />
            {t.settings.signOut}
          </button>
        </Section>

        <Section title={t.settings.about}>
          <p className="text-sm text-muted">
            {t.settings.version(t.app.version)} · {t.app.fullName}
          </p>
        </Section>
      </div>
    </div>
  )
}
