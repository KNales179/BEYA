import { useState } from 'react'
import { AnimatedStamp } from '../components/brand/AnimatedStamp'
import { IconArrowRight } from '../components/ui/icons'
import { useApp } from '../data/AppData'
import { t } from '../lib/i18n'

/** Sign-in. Real teacher accounts arrive in Prototype 2; for now the demo opens Ma'am Bea's workspace. */
export default function SignIn() {
  const { signInDemo } = useApp()
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)

  const openDemo = async () => {
    setBusy(true)
    setFailed(false)
    try {
      await signInDemo()
    } catch (error) {
      console.error(error)
      setFailed(true)
      setBusy(false)
    }
  }

  return (
    <div className="grid min-h-dvh lg:grid-cols-[1.1fr_1fr]">
      <section className="relative flex flex-col items-center justify-center gap-3 overflow-hidden bg-surface-2 px-6 py-12 text-center lg:py-16" data-stamp-host>
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{ background: 'radial-gradient(55% 45% at 50% 40%, color-mix(in srgb, var(--brand) 30%, transparent), transparent 72%)' }}
        />
        <AnimatedStamp idle shadow className="relative h-auto w-28 sm:w-40" label={t.app.name} />
        <div className="relative mt-3 font-display text-5xl leading-none font-extrabold tracking-[0.12em] sm:text-6xl">{t.app.name}</div>
        <p className="relative text-muted sm:text-lg">{t.app.line}</p>
        <p className="relative text-[0.7rem] font-semibold tracking-[0.12em] text-muted uppercase">{t.app.fullName}</p>
      </section>

      <section className="flex items-center justify-center px-5 py-10 sm:px-8">
        <div className="flex w-full max-w-sm flex-col gap-7">
          <div>
            <h1 className="text-3xl font-extrabold">{t.signIn.title}</h1>
            <p className="mt-1 text-muted">{t.signIn.lead}</p>
          </div>

          <form className="flex flex-col gap-3" onSubmit={(e) => e.preventDefault()} aria-describedby="sign-in-soon">
            <label>
              <span className="label">{t.signIn.email}</span>
              <input id="sign-in-email" className="input" type="email" autoComplete="email" disabled />
            </label>
            <label>
              <span className="label">{t.signIn.password}</span>
              <input id="sign-in-password" className="input" type="password" autoComplete="current-password" disabled />
            </label>
            <button className="btn" type="submit" disabled>
              {t.signIn.signIn}
            </button>
            <p id="sign-in-soon" className="text-sm text-muted">
              {t.signIn.soon}
            </p>
          </form>

          <div className="card flex flex-col gap-3 border-brand p-5 shadow-[0_0_0_1px_var(--brand)]">
            <h2 className="text-lg font-bold">{t.signIn.demoTitle}</h2>
            <p className="text-sm text-muted">{t.signIn.demoBody}</p>
            <button type="button" className="btn btn-primary self-start" onClick={openDemo} disabled={busy}>
              {busy ? t.signIn.demoWorking : t.signIn.demoButton}
              {!busy && <IconArrowRight size={16} />}
            </button>
            {failed && (
              <p role="alert" className="text-sm font-semibold text-bad">
                {t.signIn.failed}
              </p>
            )}
            <p className="text-xs text-muted">{t.signIn.sample}</p>
          </div>
        </div>
      </section>
    </div>
  )
}
