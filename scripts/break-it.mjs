// The break-it list (build-plan §6), driven in headless Chrome: each case loads a plot through the dev-only
// store handle, then records exceptions, the warnings shown, the design count and a screenshot.
// Usage: node scripts/break-it.mjs [url] [outDir]     (W, H env vars set the window size)
import { spawn } from 'node:child_process'
import { mkdirSync, writeFileSync, mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const url = process.argv[2] ?? 'http://localhost:5173/'
const outDir = process.argv[3] ?? join(tmpdir(), 'break-it')
mkdirSync(outDir, { recursive: true })
const ROOT = new URL('..', import.meta.url).pathname
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const port = 9334
const W = Number(process.env.W ?? 1440), H = Number(process.env.H ?? 900)

// Plots, in metres around a centre, turned into lng/lat.
const C = [100.5705, 13.7424]
const KX = 111320 * Math.cos((C[1] * Math.PI) / 180), KY = 110574
const at = (c, pts) => pts.map(([x, y]) => [c[0] + x / KX, c[1] + y / KY])
const sq = (c, s) => at(c, [[-s / 2, -s / 2], [s / 2, -s / 2], [s / 2, s / 2], [-s / 2, s / 2]])

// The ย.10 boundary vertex nearest the centre (for the straddling case).
const y10 = JSON.parse(readFileSync(join(ROOT, 'public/data/y10.geojson'), 'utf8'))
let edgePt = null, best = Infinity
for (const f of y10.features) {
  const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates
  for (const p of polys) for (const v of p[0]) {
    const d = Math.hypot((v[0] - C[0]) * KX, (v[1] - C[1]) * KY)
    if (d < best) [best, edgePt] = [d, v]
  }
}
// A road centreline point near the centre (for the plot-on-a-road case).
const roads = JSON.parse(readFileSync(join(ROOT, 'public/data/site/roads.geojson'), 'utf8')).features
const soi = roads.find((r) => r.properties.highway === 'residential' && r.geometry.coordinates.some((v) => Math.hypot((v[0] - C[0]) * KX, (v[1] - C[1]) * KY) < 250))
const onRoad = soi.geometry.coordinates[Math.floor(soi.geometry.coordinates.length / 2)]

const CASES = [
  { id: 'bowtie', ring: at(C, [[-20, -20], [20, 20], [20, -20], [-20, 20]]) },
  { id: 'sliver', ring: at(C, [[0, 0], [50, 0], [50, 0.3]]) },
  { id: '5ha', ring: sq(C, 224) },
  { id: 'no-road', ring: sq([C[0] + 0.0004, C[1] - 0.0003], 40), allPrivate: true },
  { id: 'straddle', ring: sq(edgePt, 50) },
  { id: 'outside', ring: sq([100.5418, 13.7313], 40) },
  { id: 'on-road', ring: sq(onRoad, 40) },
]

const chrome = spawn(CHROME, [
  '--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), 'chrome-'))}`,
  `--window-size=${W},${H}`, '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--no-first-run', 'about:blank',
], { stdio: 'ignore' })

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
let ws, seq = 0
const pending = new Map()
let errors = []

async function connect() {
  for (let i = 0; i < 50; i++) {
    try {
      const page = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page')
      if (page) return page.webSocketDebuggerUrl
    } catch { /* not up yet */ }
    await sleep(200)
  }
  throw new Error('chrome did not start')
}
const send = (method, params = {}) => {
  const id = ++seq
  ws.send(JSON.stringify({ id, method, params }))
  return new Promise((res, rej) => pending.set(id, { res, rej }))
}
const evaluate = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })).result?.value
async function shot(name) {
  const { data } = await send('Page.captureScreenshot', { format: 'png' })
  writeFileSync(join(outDir, `${name}.png`), Buffer.from(data, 'base64'))
}

// What the user sees: the site panel's warnings, the design tabs and the zone line.
const READ = `(() => {
  const s = window.__store.getState()
  const aside = document.querySelectorAll('aside')
  const right = aside[aside.length - 1]?.innerText ?? ''
  return { plot: s.plot?.length ?? 0, edges: s.edges.map((e) => e.kind[0]).join(''), designs: (document.body.innerText.match(/Designs \\((\\d+)\\)/) ?? [])[1] ?? '-', panel: right.slice(0, 700).replace(/\\n+/g, ' | ') }
})()`

try {
  ws = new WebSocket(await connect())
  await new Promise((r) => ws.addEventListener('open', r))
  ws.addEventListener('message', (ev) => {
    const m = JSON.parse(ev.data)
    if (m.id && pending.has(m.id)) {
      const { res, rej } = pending.get(m.id)
      pending.delete(m.id)
      m.error ? rej(new Error(m.error.message)) : res(m.result)
    } else if (m.method === 'Runtime.exceptionThrown') {
      errors.push(`[exception] ${m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text}`)
    } else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') {
      errors.push(`[console.error] ${m.params.args.map((a) => a.value ?? a.description).join(' ')}`.slice(0, 300))
    }
  })
  await send('Runtime.enable')
  await send('Page.enable')
  await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: W < 700 })
  await send('Page.navigate', { url })
  for (let i = 0; i < 60 && !(await evaluate(`!!window.__store && !!window.__map?.loaded()`)); i++) await sleep(500)
  await sleep(3000)
  if (errors.length) console.log('on load:', errors), (errors = [])

  for (const c of CASES) {
    await evaluate(`window.__store.getState().newPlot(${JSON.stringify(c.ring)}); 0`)
    await sleep(2500) // road detection, zone lookup, engine
    if (c.allPrivate) {
      await evaluate(`(() => { const s = window.__store.getState(); s.edges.forEach((_, i) => s.setEdge(i, { kind: 'private', width: 0 })); return 0 })()`)
      await sleep(800)
    }
    const r = await evaluate(READ)
    await shot(`break-${c.id}`)
    console.log(`\n## ${c.id}: plot ${r.plot} corners, edges ${r.edges}, designs ${r.designs}\n   ${r.panel}`)
    if (errors.length) console.log('   ERRORS:', errors), (errors = [])
  }

  // Dragging fast: 120 vertex moves, one per frame, then settle.
  const base = sq(C, 45)
  const moves = Array.from({ length: 120 }, (_, k) => base.map((p, i) => (i === 2 ? [p[0] + Math.sin(k / 6) * 0.0002, p[1] + Math.cos(k / 5) * 0.0002] : p)))
  await evaluate(`window.__store.getState().newPlot(${JSON.stringify(base)}); 0`)
  await sleep(2000)
  const t = await evaluate(`(async () => { const m = ${JSON.stringify(moves)}; const t0 = performance.now(); for (const p of m) { window.__store.getState().setPlot(p); await new Promise((r) => requestAnimationFrame(r)) } return performance.now() - t0 })()`)
  await sleep(1500)
  const r = await evaluate(READ)
  await shot('break-fast-drag')
  console.log(`\n## fast drag: 120 moves in ${Math.round(t)} ms (${(t / 120).toFixed(1)} ms/frame), designs ${r.designs}`)
  if (errors.length) console.log('   ERRORS:', errors)
} catch (e) {
  console.error('break-it failed:', e)
  process.exitCode = 1
} finally {
  ws?.close()
  chrome.kill()
}
