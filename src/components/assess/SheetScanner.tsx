import { useEffect, useRef, useState } from 'react'
import { t } from '../../lib/i18n'
import { Dialog } from '../ui/Dialog'

interface Detector {
  detect: (source: HTMLVideoElement) => Promise<Array<{ rawValue: string }>>
}
type DetectorClass = new (options: { formats: string[] }) => Detector

/** Whether this browser can read QR codes from the camera (Chrome, Edge, Android). */
export const canScan = () => typeof window !== 'undefined' && 'BarcodeDetector' in window && !!navigator.mediaDevices?.getUserMedia

/**
 * Reads the QR code on a printed answer sheet ("beya:<assessment>:<learner>") with the camera, on the
 * device; the picture is never saved or sent anywhere.
 */
export function SheetScanner({ assessmentId, onFound, onClose }: { assessmentId: string; onFound: (learnerId: string) => void; onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null)
  const [message, setMessage] = useState(t.assess.scanHint)

  useEffect(() => {
    let stream: MediaStream | null = null
    let stopped = false
    const Detector = (window as unknown as { BarcodeDetector: DetectorClass }).BarcodeDetector
    const detector = new Detector({ formats: ['qr_code'] })
    ;(async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } })
        if (stopped || !video.current) return
        video.current.srcObject = stream
        await video.current.play()
        while (!stopped) {
          const codes = await detector.detect(video.current).catch(() => [])
          for (const c of codes) {
            const [app, aid, lid] = c.rawValue.split(':')
            if (app !== 'beya') continue
            if (aid !== assessmentId) setMessage(t.assess.scanOther)
            else {
              stopped = true
              onFound(lid)
              return
            }
          }
          await new Promise((r) => setTimeout(r, 250))
        }
      } catch {
        setMessage(t.assess.scanNoCamera)
      }
    })()
    return () => {
      stopped = true
      stream?.getTracks().forEach((tr) => tr.stop())
    }
  }, [assessmentId, onFound])

  return (
    <Dialog title={t.assess.scan} onClose={onClose}>
      <video ref={video} muted playsInline className="aspect-[4/3] w-full rounded-xl bg-black object-cover" />
      <p role="status" className="mt-2 text-sm text-muted">
        {message}
      </p>
    </Dialog>
  )
}
