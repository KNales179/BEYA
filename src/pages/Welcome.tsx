import { Link } from 'react-router-dom'
import { AnimatedStamp } from '../components/brand/AnimatedStamp'
import { IconArrowRight } from '../components/ui/icons'
import { t } from '../lib/i18n'

/** The public front page for browser visitors who aren't signed in (Plan/02 §3.3). The installed app skips it. */
export default function Welcome() {
  return (
    <div className="min-h-dvh">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4">
        <span className="font-display text-xl font-extrabold tracking-[0.1em]">{t.app.name}</span>
        <Link to="/sign-in" className="btn btn-sm">
          {t.welcome.signIn}
        </Link>
      </header>
      <section className="mx-auto grid max-w-6xl items-center gap-10 px-5 py-10 lg:grid-cols-[1.1fr_1fr] lg:py-20">
        <div className="flex flex-col gap-5">
          <p className="eyebrow">{t.app.fullName}</p>
          <h1 className="font-display text-4xl leading-tight font-extrabold sm:text-6xl">{t.welcome.headline}</h1>
          <p className="max-w-xl text-lg text-muted">{t.welcome.lead}</p>
          <div className="flex flex-wrap gap-3">
            <Link to="/sign-in" className="btn btn-primary">
              {t.welcome.start}
              <IconArrowRight size={16} />
            </Link>
            <Link to="/sign-in" className="btn">
              {t.welcome.demo}
            </Link>
          </div>
        </div>
        <div className="flex justify-center" data-stamp-host>
          <AnimatedStamp idle shadow className="h-auto w-48 sm:w-64" label={t.app.name} />
        </div>
      </section>
      <section className="mx-auto grid max-w-6xl gap-4 px-5 pb-12 sm:grid-cols-2 lg:grid-cols-3">
        {t.welcome.features.map((f) => (
          <article key={f.title} className="card p-5">
            <h2 className="mb-1 font-bold">{f.title}</h2>
            <p className="text-sm text-muted">{f.body}</p>
          </article>
        ))}
      </section>
      <section className="mx-auto max-w-6xl px-5 pb-16">
        <div className="card border-brand p-6 shadow-[0_0_0_1px_var(--brand)]">
          <h2 className="mb-2 text-xl font-extrabold">{t.welcome.privacyTitle}</h2>
          <p className="text-muted">{t.welcome.privacyBody}</p>
        </div>
      </section>
      <footer className="border-t border-line py-6 text-center text-sm text-muted">
        <Link to="/privacy" className="link">
          {t.legal.privacyTitle}
        </Link>{' '}
        ·{' '}
        <Link to="/terms" className="link">
          {t.legal.termsTitle}
        </Link>{' '}
        · {t.app.name} {t.app.version}
      </footer>
    </div>
  )
}
