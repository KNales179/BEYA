import { notebookLines } from '../../features/theme/notebookLines'
import { themeColors, useAppearance } from '../../features/theme/appearance'
import { t } from '../../lib/i18n'
import { IconMoon, IconSun } from './icons'

/**
 * The light/dark switch: one toggle, like the new portfolio's, that flips to the other theme with the
 * Notebook lines. BEYA follows the device until the teacher uses it; Settings can go back to the device.
 * `row` sits in the side rail and Settings; `icon` in the phone's top bar.
 */
export function ThemeSwitch({ variant = 'row' }: { variant?: 'row' | 'icon' }) {
  const { appearance, dark, setTheme } = useAppearance()
  const toggle = () => notebookLines(() => setTheme(dark ? 'light' : 'dark'), themeColors(appearance, !dark))
  const Icon = dark ? IconMoon : IconSun

  if (variant === 'icon') {
    return (
      <button type="button" className="icon-btn" onClick={toggle} aria-label={dark ? t.theme.toLight : t.theme.toDark}>
        <Icon size={18} className="transition-transform duration-300" />
      </button>
    )
  }

  return (
    <button
      type="button"
      role="switch"
      aria-checked={dark}
      onClick={toggle}
      className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-[0.92rem] font-semibold text-muted transition-colors hover:bg-surface-2 hover:text-ink"
    >
      <Icon size={19} />
      <span className="flex-1 text-left">{t.theme.dark}</span>
      <span aria-hidden="true" className={`relative h-5 w-9 flex-none rounded-full transition-colors ${dark ? 'bg-brand' : 'bg-line'}`}>
        <span
          className={`absolute top-0.5 left-0.5 h-4 w-4 rounded-full shadow transition-transform duration-300 ${dark ? 'translate-x-4 bg-brand-ink' : 'bg-surface'}`}
        />
      </span>
    </button>
  )
}
