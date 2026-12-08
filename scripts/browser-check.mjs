// Headless smoke test: load the app, draw a plot by clicking, capture console errors and screenshots.
// Usage: node scripts/browser-check.mjs [url] [outDir]
// Needs Google Chrome installed and Node >= 22 (built-in WebSocket).
import { spawn } from 'node:child_process'
import { mkdirSync, writeFileSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const url = process.argv[2] ?? 'http://localhost:5173/'
const outDir = process.argv[3] ?? join(tmpdir(), 'browser-check')
mkdirSync(outDir, { recursive: true })
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const port = 9333
const W = Number(process.env.W ?? 1440), H = Number(process.env.H ?? 900)

const chrome = spawn(CHROME, [
  '--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), 'chrome-'))}`,
  `--window-size=${W},${H}`, '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--no-first-run', 'about:blank',
], { stdio: 'ignore' })

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
let ws, seq = 0
const pending = new Map()
const logs = []

async function connect() {
  for (let i = 0; i < 50; i++) {
    try {
      const targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json()
      const page = targets.find((t) => t.type === 'page')
      if (page) return page.webSocketDebuggerUrl
    } catch { /* not up yet */ }
    await sleep(200)
  }
  throw new Error('chrome did not start')
}

function send(method, params = {}) {
  const id = ++seq
  ws.send(JSON.stringify({ id, method, params }))
  return new Promise((res, rej) => pending.set(id, { res, rej }))
}

async function shot(name) {
  const { data } = await send('Page.captureScreenshot', { format: 'png' })
  const p = join(outDir, `${name}.png`)
  writeFileSync(p, Buffer.from(data, 'base64'))
  console.log('screenshot', p)
}

async function click(x, y, clickCount = 1) {
  for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) {
    // buttons: 1 while pressed, as a real mouse reports it (deck.gl's gesture recogniser checks it).
    await send('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' ? 'none' : 'left', buttons: type === 'mousePressed' ? 1 : 0, clickCount })
    await sleep(60)
  }
}

async function evaluate(expression) {
  const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
  return r.result?.value
}

try {
  ws = new WebSocket(await connect())
  await new Promise((r) => ws.addEventListener('open', r))
  ws.addEventListener('message', (ev) => {
    const m = JSON.parse(ev.data)
    if (m.id && pending.has(m.id)) {
      const { res, rej } = pending.get(m.id)
      pending.delete(m.id)
      m.error ? rej(new Error(m.error.message)) : res(m.result)
    } else if (m.method === 'Runtime.consoleAPICalled') {
      logs.push(`[${m.params.type}] ${m.params.args.map((a) => a.value ?? a.description).join(' ')}`)
    } else if (m.method === 'Page.frameNavigated' && !m.params.frame.parentId) {
      logs.push(`[navigated] ${m.params.frame.url}`)
    } else if (m.method === 'Runtime.exceptionThrown') {
      logs.push(`[exception] ${m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text}`)
    }
  })
  await send('Runtime.enable')
  await send('Page.enable')
  await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false })
  await send('Page.navigate', { url })
  await sleep(8000)
  await shot('01-loaded')

  // Click "Draw plot", then a quadrilateral in the middle of the map area.
  // Wait until the map is ready (the Draw button is disabled until then).
  for (let i = 0; i < 40; i++) {
    if (await evaluate(`!![...document.querySelectorAll('button')].find(b=>/Draw plot/.test(b.textContent) && !b.disabled)`)) break
    await sleep(500)
  }
  const btn = await evaluate(`(() => { const b=[...document.querySelectorAll('button')].find(b=>/Draw plot/.test(b.textContent)); if(!b) return null; const r=b.getBoundingClientRect(); return [r.x+r.width/2, r.y+r.height/2, b.disabled] })()`)
  console.log('draw button at', btn)
  if (btn) {
    await evaluate(`window.__map?.jumpTo({ zoom: 17.8 }); 0`)
    await sleep(2500)
    await click(btn[0], btn[1])
    await sleep(300)
    if (process.env.PLOT_JSON) {
      // Skip the clicks: set a known plot through the dev-only store handle.
      await evaluate(`window.__store.getState().setPlot(${process.env.PLOT_JSON}); 0`)
    } else {
      const pts = [[640, 420], [760, 400], [790, 520], [650, 540]]
      for (const [k, [x, y]] of pts.entries()) {
        await click(x, y)
        if (k === 1) {
          await sleep(400)
          await shot('02a-drawing') // buildings should be faded while drawing
        }
      }
      await click(pts[0][0], pts[0][1]) // close on first point
    }
    await sleep(1500)
    await shot('02-drawn')
    const plot = await evaluate(`JSON.stringify(window.__store?.getState().plot ?? null)`)
    console.log('plot', plot)
    if (plot && plot !== 'null') writeFileSync(join(outDir, 'plot.json'), plot)
    await sleep(1500)
    console.log('edges after drawing (OSM road detection):', await evaluate(`JSON.stringify(window.__store?.getState().edges)`))
    // Mark edge B as a 12 m road (dev-only store handle) and look at the envelope.
    await evaluate(`window.__store?.getState().setEdge(1, { kind: 'road', width: 12 }); 0`)
    await sleep(1500)
    await shot('03-road')
    // Design B (podium + tower), then the checklist text.
    await evaluate(`[...document.querySelectorAll('button')].find((b) => /Podium/.test(b.textContent))?.click(); 0`)
    await sleep(1500)
    await shot('03b-design-B')
    // Class and design stay in step: choose Slab on the right, then Mid-rise on the left, and the reverse.
    const heading = `document.querySelector('aside:last-of-type h3')?.textContent + ' | class ' + window.__store.getState().regime`
    const clickText = (re) => evaluate(`[...document.querySelectorAll('button')].find((b) => ${re}.test(b.textContent))?.click(); 0`)
    await clickText('/Slab/'); await sleep(500)
    console.log('after Slab:', await evaluate(heading))
    await clickText('/^Mid-rise/'); await sleep(500)
    console.log('after Mid-rise (left):', await evaluate(heading))
    await clickText('/^High-rise/'); await sleep(500)
    console.log('after High-rise (left):', await evaluate(heading))
    await clickText('/Podium/'); await sleep(1000)
    const designs = await evaluate(`document.querySelectorAll('aside')[1]?.innerText.slice(0, 3000)`)
    console.log('--- designs panel ---\n' + designs)
    // An 8 m road blocks high-rise (MR 33 cl. 2): the notice should be obvious, and A2 replaces B and C.
    await evaluate(`window.__store?.getState().setEdge(1, { kind: 'road', width: 8 }); 0`)
    await sleep(1500)
    await shot('03c-blocked')
    await evaluate(`window.__store?.getState().setEdge(1, { kind: 'road', width: 12 }); 0`)
    await sleep(800)
    await evaluate(`window.__map?.jumpTo({ pitch: 0, bearing: 0 }); 0`)
    await sleep(1500)
    await shot('04-top-down')
    // Drag corner C into the neighbouring building to the east (top-down view): they should turn red and be flagged.
    await evaluate(`(() => { const s = window.__store.getState(); const p = s.plot.map((q) => [...q]); const q = window.__map.unproject([960, 420]); p[2] = [q.lng, q.lat]; s.setPlot(p); return 0 })()`)
    await sleep(1500)
    await shot('05-cut')
    console.log('site warnings:', await evaluate(`[...document.querySelectorAll('aside')[1].querySelectorAll('span')].map((e) => e.innerText).filter((t) => /Corner|cuts|runs through/.test(t)).join(' || ')`))
    const panel = await evaluate(`document.querySelectorAll('aside')[1]?.innerText.slice(0, 1500)`)
    console.log('--- results panel ---\n' + panel)
  }
  // Each demo plot: load it, let the camera settle, screenshot, and report the design tabs.
  const presetNames = await evaluate(`JSON.stringify([...document.querySelectorAll('button[data-preset]')].map((b) => b.textContent))`)
  for (const [i, name] of JSON.parse(presetNames ?? '[]').entries()) {
    await evaluate(`[...document.querySelectorAll('button[data-preset]')].find((b) => b.textContent === ${JSON.stringify(name)})?.click(); 0`)
    await sleep(2500)
    await shot(`06-preset-${i}`)
    if (i === 0) {
      // The "show both" station button frames the plot and its nearest station.
      await evaluate(`document.querySelector('[data-show-station]')?.click(); 0`)
      await sleep(1800)
      await shot('07-station-framed')
      await evaluate(`document.querySelector('[data-guide]')?.click(); 0`)
      await sleep(600)
      await shot('08-guide')
      await evaluate(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); 0`)
      await sleep(300)
      console.log('guide closed by Esc:', await evaluate(`!document.querySelector('[role=dialog]')`))
    }
    const tabs = await evaluate(`[...document.querySelectorAll('aside')[1].querySelectorAll('button')].map((b) => b.innerText.replace(/\\n/g, ' ')).join(' | ')`)
    const station = await evaluate(`JSON.stringify(window.__store?.getState().station)`)
    // Road detection on the same ring, as if drawn: a new plot with default edges.
    await evaluate(`(() => { const s = window.__store.getState(); s.newPlot(s.plot.map((p) => [...p])); return 0 })()`)
    await sleep(1500)
    console.log(`  detected: ${await evaluate(`JSON.stringify(window.__store.getState().edges.map((e) => e.kind === 'road' ? e.width + ' m ' + e.roadName : e.kind))`)}`)
    console.log(`preset ${name}: ${tabs} · station ${station}`)
  }
} catch (e) {
  console.error('check failed:', e)
} finally {
  console.log('--- console ---\n' + (logs.join('\n') || '(none)'))
  ws?.close()
  chrome.kill()
}
