const { chromium } = require('playwright')

;(async () => {
  const browser = await chromium.launch({
    headless: true,
    executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  const errors = []
  page.on('console', m => { if (m.type() === 'error') { errors.push(m.text()); console.log('PAGE ERROR', m.text()) } })
  page.on('pageerror', e => { errors.push(e.message); console.log('PAGE EXCEPTION', e.message) })
  await page.goto('http://127.0.0.1:5199/', { waitUntil: 'load', timeout: 60000 })
  await page.waitForFunction(() => window.__game && window.__game.game, { timeout: 240000 })
  await page.waitForTimeout(3000)
  await page.screenshot({ path: 'C:/Users/sweth/AppData/Local/Temp/opencode/v12-title.png' })

  await page.evaluate(() => window.__game.ui.actions.selectTrack('dog-park'))
  await page.waitForFunction(() => window.__game.game.track.trackId === 'dog-park', { timeout: 120000 })
  await page.evaluate(() => window.__game.ui.actions.startRace('tiger', 'speed', 'dog-park', 'quick-race', 'easy'))
  await page.waitForTimeout(13000)
  await page.screenshot({ path: 'C:/Users/sweth/AppData/Local/Temp/opencode/v12-chase-dog-park.png' })

  // Paused elevated view of the start straight, to inspect grandstands / pits / tents.
  await page.evaluate(() => {
    const g = window.__game.game
    g.hooks.pause ? g.hooks.pause() : null
  })
  await page.evaluate(() => {
    const g = window.__game.game
    g.mode = 'paused'
    const sample = g.track.main.at(70)
    const cam = g.cam.camera
    cam.position.set(sample.pos.x + sample.right.x * 46, sample.pos.y + 30, sample.pos.z + sample.right.z * 46)
    cam.lookAt(sample.pos.x, sample.pos.y + 2, sample.pos.z)
    cam.fov = 50
    cam.updateProjectionMatrix()
  })
  await page.waitForTimeout(500)
  await page.screenshot({ path: 'C:/Users/sweth/AppData/Local/Temp/opencode/v12-start-overview.png' })

  // Showroom side views for the sedan and the monster.
  await page.evaluate(() => { document.getElementById('ui').style.display = 'none' })
  for (const [id, kart] of [['tiger', 'speed'], ['snowball', 'rocket'], ['bulldog', 'monster']]) {
    await page.evaluate(([id, kart]) => window.__game.game.showSelect(id, kart), [id, kart])
    await page.waitForTimeout(1200)
    await page.screenshot({ path: `C:/Users/sweth/AppData/Local/Temp/opencode/v12-showroom-${kart}.png` })
  }

  console.log('TOTAL ERRORS', errors.length)
  await browser.close()
})().catch(e => { console.error('FAIL', e); process.exit(1) })
