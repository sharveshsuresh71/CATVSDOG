const { chromium } = require('playwright')

;(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 900, height: 600 } })
  page.on('pageerror', e => console.log('PAGE EXCEPTION', e.message))
  await page.goto('http://127.0.0.1:5199/', { waitUntil: 'load', timeout: 60000 })
  await page.waitForFunction(() => window.__game && window.__game.game, { timeout: 240000 })
  await page.evaluate(() => window.__game.ui.actions.selectTrack('dog-park'))
  await page.waitForFunction(() => window.__game.game.track.trackId === 'dog-park', { timeout: 120000 })
  const info = await page.evaluate(() => {
    const g = window.__game.game
    const rows = []
    g.scene.traverse(o => {
      if (!o.isInstancedMesh) return
      if (!o.name) return
      o.computeBoundingBox()
      const b = o.boundingBox
      rows.push({ name: o.name, count: o.count, minY: +b.min.y.toFixed(1), maxY: +b.max.y.toFixed(1), cx: +((b.min.x + b.max.x) / 2).toFixed(1), cz: +((b.min.z + b.max.z) / 2).toFixed(1) })
    })
    const byName = {}
    for (const r of rows) {
      if (!byName[r.name]) byName[r.name] = { parts: 0, count: 0 }
      byName[r.name].parts += 1
      byName[r.name].count = Math.max(byName[r.name].count, r.count)
    }
    return { trackLength: g.track.length, names: byName }
  })
  console.log('TRACK LENGTH', info.trackLength)
  for (const [name, v] of Object.entries(info.names).sort()) console.log(name.padEnd(30), 'parts=' + v.parts, 'count=' + v.count)
  await browser.close()
})().catch(e => { console.error('FAIL', e); process.exit(1) })
