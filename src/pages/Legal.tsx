import { Link } from 'react-router-dom'
import { IconChevronLeft } from '../components/ui/icons'
import { t } from '../lib/i18n'

/** The privacy notice and the terms of use: plain pages anyone can open. */
export default function Legal({ page }: { page: 'privacy' | 'terms' }) {
  const doc = page === 'privacy' ? t.legal.privacy : t.legal.terms
  return (
    <div className="mx-auto max-w-3xl px-5 py-8">
      <Link to="/" className="link mb-4 inline-flex items-center gap-1 text-sm">
        <IconChevronLeft size={16} />
        {t.app.name}
      </Link>
      <h1 className="mb-1 text-3xl font-extrabold">{page === 'privacy' ? t.legal.privacyTitle : t.legal.termsTitle}</h1>
      <p className="mb-6 text-sm text-muted">{t.legal.updated}</p>
      <div className="flex flex-col gap-5">
        {doc.map((s) => (
          <section key={s.title}>
            <h2 className="mb-1 text-lg font-bold">{s.title}</h2>
            {s.body.map((p) => (
              <p key={p} className="mb-2 text-muted">
                {p}
              </p>
            ))}
          </section>
        ))}
      </div>
    </div>
  )
}
