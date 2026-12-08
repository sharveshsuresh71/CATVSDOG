const { chromium } = require('playwright')

;(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  const errors = []
  page.on('console', m => { if (m.type() === 'error') { errors.push(m.text()); console.log('PAGE ERROR', m.text()) } })
  page.on('pageerror', e => { errors.push(e.message); console.log('PAGE EXCEPTION', e.message) })
  await page.goto('http://127.0.0.1:5199/', { waitUntil: 'load', timeout: 60000 })
  await page.waitForFunction(() => window.__game && window.__game.game, { timeout: 240000 })
  await page.evaluate(() => window.__game.ui.actions.startRace('tiger', 'speed', 'dog-park', 'quick-race', 'easy'))
  await page.waitForFunction(() => window.__game.game.phase === 'intro', { timeout: 30000 })
  await page.waitForTimeout(700)
  await page.evaluate(() => window.__game.game.skipIntro())
  await page.waitForFunction(() => window.__game.game.phase === 'racing', { timeout: 60000 })
  await page.evaluate(() => { document.getElementById('ui').style.display = 'none' })
  await page.keyboard.down('w')
  await page.waitForTimeout(6000)
  await page.screenshot({ path: 'C:/Users/sweth/AppData/Local/Temp/opencode/v16-race-a.png' })
  await page.waitForTimeout(6000)
  await page.screenshot({ path: 'C:/Users/sweth/AppData/Local/Temp/opencode/v16-race-b.png' })
  await page.keyboard.up('w')

  // Freeze and inspect the player's car up close, from the rear three-quarter.
  const info = await page.evaluate(() => {
    const g = window.__game.game
    const p = g.player
    g.mode = 'paused'
    const cam = g.cam.camera
    const pos = p.view.root.position
    const yaw = p.kart.yaw
    const back = { x: -Math.sin(yaw), z: -Math.cos(yaw) }
    const right = { x: Math.cos(yaw), z: -Math.sin(yaw) }
    cam.position.set(pos.x + back.x * 6 + right.x * 3.4, pos.y + 3.1, pos.z + back.z * 6 + right.z * 3.4)
    cam.lookAt(pos.x, pos.y + 1.1, pos.z)
    cam.fov = 42
    cam.updateProjectionMatrix()
    return { phase: g.phase, speed: p.kart.speed, pos: pos.toArray(), riderChildren: p.view.body.children.length }
  })
  console.log(JSON.stringify(info))
  await page.waitForTimeout(400)
  await page.screenshot({ path: 'C:/Users/sweth/AppData/Local/Temp/opencode/v16-player-closeup.png' })

  // Start-line overview to judge grandstand / pit orientation.
  await page.evaluate(() => {
    const g = window.__game.game
    const s = g.track.main.at(60)
    const cam = g.cam.camera
    cam.position.set(s.pos.x - s.tan.x * 26 + s.right.x * 30, s.pos.y + 22, s.pos.z - s.tan.z * 26 + s.right.z * 30)
    cam.lookAt(s.pos.x, s.pos.y + 2, s.pos.z)
    cam.fov = 55
    cam.updateProjectionMatrix()
  })
  await page.waitForTimeout(400)
  await page.screenshot({ path: 'C:/Users/sweth/AppData/Local/Temp/opencode/v16-start-overview.png' })
  console.log('TOTAL ERRORS', errors.length)
  await browser.close()
})().catch(e => { console.error('FAIL', e); process.exit(1) })
