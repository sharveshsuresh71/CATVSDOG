const { chromium } = require('playwright')

;(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  page.on('pageerror', e => console.log('PAGE EXCEPTION', e.message))
  await page.goto('http://127.0.0.1:5199/', { waitUntil: 'load', timeout: 60000 })
  await page.waitForFunction(() => window.__game && window.__game.game, { timeout: 240000 })
  await page.evaluate(() => window.__game.ui.actions.selectTrack('dog-park'))
  await page.waitForFunction(() => window.__game.game.track.trackId === 'dog-park', { timeout: 120000 })
  await page.evaluate(() => window.__game.ui.actions.startRace('tiger', 'speed', 'dog-park', 'quick-race', 'easy'))
  // Skip the intro, then wait out the countdown.
  await page.waitForTimeout(800)
  await page.keyboard.press('Enter')
  await page.waitForFunction(() => window.__game.game.phase === 'racing', { timeout: 60000 })
  await page.keyboard.down('w')
  await page.waitForTimeout(5000)
  const info = await page.evaluate(() => {
    const g = window.__game.game
    const p = g.player
    const cam = g.cam.camera
    p.view.body.updateMatrixWorld(true)
    const min = [Infinity, Infinity, Infinity]
    const max = [-Infinity, -Infinity, -Infinity]
    p.view.body.traverse(o => {
      if (!o.isMesh) return
      o.geometry.computeBoundingBox()
      const b = o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld)
      min[0] = Math.min(min[0], b.min.x); min[1] = Math.min(min[1], b.min.y); min[2] = Math.min(min[2], b.min.z)
      max[0] = Math.max(max[0], b.max.x); max[1] = Math.max(max[1], b.max.y); max[2] = Math.max(max[2], b.max.z)
    })
    const box = { getSize: () => ({ toArray: () => max.map((v, i) => v - min[i]) }) }
    return {
      mode: g.mode,
      phase: g.phase,
      player: { id: p.character.id, kartId: p.kartId, paint: p.character.kart },
      playerPos: p.position.toArray().map(v => +v.toFixed(2)),
      camPos: cam.position.toArray().map(v => +v.toFixed(2)),
      camDist: +cam.position.distanceTo(p.position).toFixed(2),
      bodySize: box.getSize().toArray().map(v => +v.toFixed(2)),
      speed: +p.kart.speed.toFixed(1),
    }
  })
  console.log(JSON.stringify(info, null, 2))
  await page.screenshot({ path: 'C:/Users/sweth/AppData/Local/Temp/opencode/v15-chase-racing.png' })
  await page.keyboard.up('w')
  await browser.close()
})().catch(e => { console.error('FAIL', e); process.exit(1) })
