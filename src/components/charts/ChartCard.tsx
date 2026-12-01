import type { ReactNode } from 'react'
import { t } from '../../lib/i18n'

/** A figure on its own: a label, a value and an optional line under it (the data-viz stat tile). */
export function StatTile({ label, value, note, tone }: { label: string; value: string; note?: string; tone?: 'warn' | 'bad' | 'ok' }) {
  const color = tone === 'warn' ? 'text-warn' : tone === 'bad' ? 'text-bad' : tone === 'ok' ? 'text-ok' : ''
  return (
    <div className="card min-w-0 px-4 py-3">
      <dt className="truncate text-xs font-semibold text-muted">{label}</dt>
      <dd className={`font-display text-[1.7rem] leading-tight font-extrabold ${color}`}>{value}</dd>
      {note && <dd className="line-clamp-2 text-xs leading-snug text-muted">{note}</dd>}
    </div>
  )
}

export interface NumbersTable {
  columns: string[]
  rows: string[][]
}

/**
 * A chart with its title, an optional legend, and its numbers as a table behind "Show the numbers", so
 * no value is ever reachable only by hovering or by colour.
 */
export function ChartCard({ title, sub, legend, table, children, className = '' }: { title: string; sub?: string; legend?: ReactNode; table?: NumbersTable; children: ReactNode; className?: string }) {
  return (
    <section className={`card flex min-w-0 flex-col gap-3 p-4 sm:p-5 ${className}`}>
      <div>
        <h2 className="text-base font-bold">{title}</h2>
        {sub && <p className="mt-0.5 text-xs text-muted">{sub}</p>}
      </div>
      {legend}
      {children}
      {table && table.rows.length > 0 && (
        <details className="text-sm">
          <summary className="link cursor-pointer text-xs">{t.analytics.showNumbers}</summary>
          <div className="mt-2 max-h-72 overflow-auto rounded-xl border border-line">
            <table className="tnum w-full border-collapse text-left text-xs">
              <thead className="sticky top-0 bg-surface-2">
                <tr>
                  {table.columns.map((c) => (
                    <th key={c} className="px-3 py-1.5 font-bold text-muted">
                      {c}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {table.rows.map((r, i) => (
                  <tr key={i} className="border-t border-line">
                    {r.map((cell, j) => (
                      <td key={j} className="px-3 py-1.5">
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      )}
    </section>
  )
}

/** The key above a comparison chart: a short line of each series' colour beside its name. */
export function Legend({ items }: { items: Array<{ name: string; color: string; kind?: 'line' | 'bar' | 'dot' }> }) {
  const swatch = { line: 'h-0.5 w-4 rounded-full', bar: 'h-2.5 w-2.5 rounded-sm', dot: 'h-2.5 w-2.5 rounded-full' }
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
      {items.map((i) => (
        <li key={i.name} className="inline-flex items-center gap-1.5">
          <span aria-hidden="true" className={swatch[i.kind ?? 'line']} style={{ background: i.color }} />
          {i.name}
        </li>
      ))}
    </ul>
  )
}

export function NoData() {
  return <p className="py-8 text-center text-sm text-muted">{t.analytics.noData}</p>
}
