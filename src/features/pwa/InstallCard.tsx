import { t } from '../../lib/i18n'
import { useInstall } from './install'

/** Settings and More: install BEYA as an app, or how to add it on an iPhone or iPad. */
export function InstallCard() {
  const { canInstall, installed, ios, install } = useInstall()
  if (installed) return <p className="text-sm text-muted">{t.pwa.installed}</p>
  if (canInstall)
    return (
      <div className="flex flex-col gap-2">
        <p className="text-sm text-muted">{t.pwa.installHint}</p>
        <button type="button" className="btn btn-primary self-start" onClick={() => void install()}>
          {t.pwa.install}
        </button>
      </div>
    )
  if (ios) return <p className="text-sm text-muted">{t.pwa.iosSteps}</p>
  return <p className="text-sm text-muted">{t.pwa.browserMenu}</p>
}
