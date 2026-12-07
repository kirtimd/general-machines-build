import type { ReactNode } from 'react'
import { citeText, SOURCES, type Cite } from '../rules/sources'

export const fmt = (n: number, d = 0) => n.toLocaleString('en-US', { maximumFractionDigits: d, minimumFractionDigits: d })

export type Tone = 'ok' | 'warn' | 'bad' | 'info'

export function Badge({ tone, children, title }: { tone: Tone; children: ReactNode; title?: string }) {
  const cls = {
    ok: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
    warn: 'bg-amber-50 text-amber-800 ring-amber-600/20',
    bad: 'bg-rose-50 text-rose-700 ring-rose-600/20',
    info: 'bg-slate-100 text-slate-700 ring-slate-500/20',
  }[tone]
  return (
    <span title={title} className={`inline-flex items-center rounded-md px-1.5 py-0.5 text-[11px] font-medium ring-1 ring-inset ${cls}`}>
      {children}
    </span>
  )
}

export function Approx({ why }: { why: string }) {
  return (
    <Badge tone="warn" title={why}>
      approx
    </Badge>
  )
}

export function Section({ title, children, right }: { title: string; children: ReactNode; right?: ReactNode }) {
  return (
    <section className="space-y-2">
      <div className="flex items-center justify-between">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">{title}</h2>
        {right}
      </div>
      {children}
    </section>
  )
}

export function Cites({ cites: all }: { cites: Cite[] }) {
  // Rules often share a source: show each citation once.
  const cites = all.filter((c, i) => all.findIndex((d) => citeText(d) === citeText(c)) === i)
  return (
    <span className="text-[11px] leading-tight text-slate-400">
      {cites.map((c, i) => (
        <span key={i}>
          {i > 0 && ' · '}
          {SOURCES[c.src].url ? (
            <a className="hover:text-slate-600 hover:underline" href={SOURCES[c.src].url} target="_blank" rel="noreferrer" title={SOURCES[c.src].title}>
              {citeText(c)}
            </a>
          ) : (
            <span title={SOURCES[c.src].title}>{citeText(c)}</span>
          )}
        </span>
      ))}
    </span>
  )
}

export function Segmented<T extends string>({ value, options, onChange }: { value: T; options: { id: T; label: string; disabled?: boolean }[]; onChange: (v: T) => void }) {
  return (
    <div className="grid rounded-lg bg-slate-100 p-1 text-sm" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
      {options.map((o) => (
        <button
          key={o.id}
          disabled={o.disabled}
          className={`rounded-md px-2 py-1.5 font-medium transition ${value === o.id ? 'bg-white shadow-sm' : 'text-slate-600 hover:text-slate-900'} disabled:opacity-40`}
          onClick={() => onChange(o.id)}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}
