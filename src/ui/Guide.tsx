import { useEffect, type ReactNode } from 'react'

function Step({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <section className="flex gap-3">
      <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-blue-600 text-xs font-semibold text-white">{n}</span>
      <div className="space-y-1.5">
        <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
        <div className="space-y-1.5 text-sm leading-relaxed text-slate-600">{children}</div>
      </div>
    </section>
  )
}

const Swatch = ({ c }: { c: string }) => <span className="mr-1.5 inline-block h-2.5 w-2.5 rounded-sm align-baseline" style={{ background: c }} />

/** How to use the tool: a panel that slides in from the right, opened by the ? in the header. */
export function Guide({ open, onClose }: { open: boolean; onClose: () => void }) {
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])
  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-labelledby="guide-title">
      <div className="absolute inset-0 bg-slate-900/30" onClick={onClose} />
      <div className="relative flex h-full w-full max-w-md flex-col bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3">
          <h2 id="guide-title" className="text-base font-semibold">How to use this tool</h2>
          <button onClick={onClose} className="rounded-md px-2 py-1 text-slate-500 hover:bg-slate-100 hover:text-slate-800" aria-label="Close the guide">
            ✕
          </button>
        </div>
        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
          <p className="text-sm leading-relaxed text-slate-600">
            Draw a plot in zone ย.10 (high-density residential, around Asok). The tool works out the rules that apply, the 3D volume you may build in
            (the <em>envelope</em>), and at least two building designs, each with a checklist measured from its floors.
          </p>

          <Step n={1} title="Draw or pick a plot">
            <p>
              Click <b>Draw plot</b>, then click each corner on the map. Click the first corner again to close the shape. Or pick one of the{' '}
              <b>Demo plots near Asok</b>.
            </p>
            <p>
              To adjust it, drag a corner, or drag the small midpoint on an edge to add a corner. Under <b>Corners</b> you can type exact
              coordinates, paste a surveyed outline (lat, lng per line, or GeoJSON) and export the plot.
            </p>
            <p>Buildings fade while you draw so you can see the ground. Corners inside a neighbouring building or on a road are marked in red.</p>
          </Step>

          <Step n={2} title="Check the edges">
            <p>
              Edges are lettered A, B, C… on the map and in <b>Edges</b>. Edges that face a road are found automatically from OpenStreetMap,
              with an estimated road width (marked <b>approx</b>). Set each edge to <b>Road</b>, <b>Neighbour</b> or <b>Canal</b>, and correct the
              road width (its right-of-way) if you know it. Setbacks and the height limit depend on it.
            </p>
            <p>Click an edge on the map to jump to it in the list.</p>
          </Step>

          <Step n={3} title="Choose the building">
            <p>
              <b>Building type</b>: condo, office or hotel. <b>Building class</b>: <b>Mid-rise</b> (under 23 m and 10,000 m², lighter rules) or{' '}
              <b>High-rise</b>, which needs a road at least 10 m wide with 12 m of frontage. If high-rise isn't allowed, it is marked ⊘ and a red note
              says why.
            </p>
          </Step>

          <Step n={4} title="Read the map">
            <ul className="list-disc space-y-1 pl-4">
              <li>
                The translucent shape is the <b>envelope</b>: the most you could build. It slopes back from the road because height is limited to
                twice the distance to the far side of the road. Small labels give its height.
              </li>
              <li>The solid floors are the selected design, coloured by use; the key is at the top left.</li>
              <li>
                Neighbouring buildings are real (OpenStreetMap and Google Open Buildings); the legend shows where each height comes from.{' '}
                <Swatch c="#e11d48" />
                Red ones are cut by your plot boundary: check the corners.
              </li>
              <li>
                The purple button at the bottom right shows the nearest train station and its distance. It matters for hotels and some uses. Click
                it to draw the line and fit both in view.
              </li>
            </ul>
          </Step>

          <Step n={5} title="Compare the designs">
            <p>
              The <b>Designs</b> tab offers two or three ways to use the plot, for example a mid-rise block, a podium with a tower, and a slab.
              Selecting one shows it on the map and switches the building class to match.
            </p>
            <p>
              Each has a <b>checklist</b> measured from its actual floors: <b className="text-emerald-700">PASS</b>,{' '}
              <b className="text-rose-700">FAIL</b>, <b className="text-amber-700">FLAG</b> (something to check with the authorities) or INFO.
              Items marked <b>approx</b> rest on an estimate, such as a road width. Every rule cites its source clause.
            </p>
            <p>
              The <b>Rules</b> tab lists the limits for this plot: floor area ratio, open space, setbacks, height and parking.
            </p>
          </Step>

          <div className="rounded-lg bg-amber-50 p-3 text-xs leading-relaxed text-amber-900">
            <b>Limits.</b> Only zone ย.10 is covered. Plots are drawn on a map, not surveyed; road widths and building heights are estimates. This
            is a feasibility check, not a permit: confirm with a licensed architect and the Bangkok Metropolitan Administration (BMA).
          </div>
        </div>
      </div>
    </div>
  )
}
