import { useRegisterSW } from 'virtual:pwa-register/react'
import { t } from '../../lib/i18n'

/** "A new version of BEYA is ready": shown when an update is downloaded; it applies only when asked. */
export function UpdatePrompt() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    offlineReady: [offlineReady, setOfflineReady],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, registration) {
      // Look for a new version every hour while the app stays open.
      if (registration) setInterval(() => void registration.update(), 60 * 60 * 1000)
    },
  })
  if (!needRefresh && !offlineReady) return null
  return (
    <div role="status" className="no-print fixed inset-x-3 bottom-24 z-[200] mx-auto flex max-w-md items-center gap-3 rounded-2xl border border-line bg-surface p-3 shadow-xl lg:bottom-6">
      <p className="flex-1 text-sm font-semibold">{needRefresh ? t.pwa.updateReady : t.pwa.offlineReady}</p>
      {needRefresh && (
        <button type="button" className="btn btn-sm btn-primary" onClick={() => void updateServiceWorker(true)}>
          {t.pwa.update}
        </button>
      )}
      <button
        type="button"
        className="btn btn-sm"
        onClick={() => {
          setNeedRefresh(false)
          setOfflineReady(false)
        }}
      >
        {needRefresh ? t.pwa.later : t.common.close}
      </button>
    </div>
  )
}
