const { chromium } = require('playwright')

;(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  const errors = []
  page.on('console', m => { if (m.type() === 'error') { errors.push(m.text()); console.log('PAGE ERROR', m.text()) } })
  page.on('pageerror', e => { errors.push(e.message); console.log('PAGE EXCEPTION', e.message) })
  await page.goto('http://127.0.0.1:5199/', { waitUntil: 'load', timeout: 60000 })
  await page.waitForFunction(() => window.__game && window.__game.game, { timeout: 240000 })
  await page.evaluate(() => window.__game.ui.actions.selectTrack('dog-park'))
  await page.waitForFunction(() => window.__game.game.track.trackId === 'dog-park', { timeout: 120000 })
  await page.evaluate(() => { document.getElementById('ui').style.display = 'none' })

  for (const [id, kart] of [['tiger', 'speed'], ['snowball', 'rocket'], ['bulldog', 'monster']]) {
    await page.evaluate(([id, kart]) => window.__game.game.showSelect(id, kart), [id, kart])
    await page.waitForTimeout(1400)
    await page.screenshot({ path: `C:/Users/sweth/AppData/Local/Temp/opencode/v14-showroom-${kart}.png` })
  }

  await page.evaluate(() => { document.getElementById('ui').style.display = '' })
  await page.evaluate(() => window.__game.ui.actions.startRace('tiger', 'speed', 'dog-park', 'quick-race', 'easy'))
  await page.waitForTimeout(1200)
  await page.keyboard.press('Enter')
  await page.waitForTimeout(1500)
  await page.keyboard.down('w')
  await page.waitForTimeout(4500)
  await page.screenshot({ path: 'C:/Users/sweth/AppData/Local/Temp/opencode/v14-chase.png' })
  const info = await page.evaluate(() => {
    const g = window.__game.game
    const r = g.renderer
    return {
      mode: g.mode,
      phase: g.phase,
      player: g.player && { id: g.player.character.id, kartId: g.player.kartId, speed: +g.player.kart.speed.toFixed(1) },
      render: { calls: r.info.render.calls, triangles: r.info.render.triangles, points: r.info.render.points },
      memory: { geometries: r.info.memory.geometries, textures: r.info.memory.textures },
    }
  })
  console.log(JSON.stringify(info, null, 2))
  await page.keyboard.up('w')
  console.log('TOTAL ERRORS', errors.length)
  await browser.close()
})().catch(e => { console.error('FAIL', e); process.exit(1) })
