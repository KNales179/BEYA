import { Link } from 'react-router-dom'
import { t } from '../../lib/i18n'
import { IconPlus } from '../ui/icons'

/** Shown on pages that need a class when the teacher hasn't added one yet. */
export function NoClasses() {
  return (
    <div className="card mx-auto flex max-w-lg flex-col items-center gap-3 px-6 py-12 text-center">
      <h2 className="text-xl font-extrabold">{t.own.noClassesTitle}</h2>
      <p className="text-muted">{t.own.noClassesBody}</p>
      <Link to="/classes?add=1" className="btn btn-primary">
        <IconPlus size={16} />
        {t.own.addClass}
      </Link>
    </div>
  )
}
