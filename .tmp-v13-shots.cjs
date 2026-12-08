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
  await page.waitForTimeout(800)
  await page.evaluate(() => {
    document.getElementById('ui').style.display = 'none'
    const g = window.__game.game
    g.mode = 'paused'
    const s0 = g.track.main.at(0)
    const cam = g.cam.camera
    cam.position.set(s0.pos.x - s0.tan.x * 18 + s0.right.x * 12, s0.pos.y + 11, s0.pos.z - s0.tan.z * 18 + s0.right.z * 12)
    const look = g.track.main.at(55).pos
    cam.lookAt(look.x, look.y + 1.5, look.z)
    cam.fov = 55
    cam.updateProjectionMatrix()
  })
  await page.waitForTimeout(500)
  await page.screenshot({ path: 'C:/Users/sweth/AppData/Local/Temp/opencode/v13-start-front.png' })

  await page.evaluate(() => {
    const g = window.__game.game
    const s0 = g.track.main.at(70)
    const cam = g.cam.camera
    cam.position.set(s0.pos.x + s0.right.x * 34, s0.pos.y + 16, s0.pos.z + s0.right.z * 34)
    cam.lookAt(s0.pos.x, s0.pos.y + 2, s0.pos.z)
    cam.fov = 55
    cam.updateProjectionMatrix()
  })
  await page.waitForTimeout(400)
  await page.screenshot({ path: 'C:/Users/sweth/AppData/Local/Temp/opencode/v13-start-side.png' })
  console.log('TOTAL ERRORS', errors.length)
  await browser.close()
})().catch(e => { console.error('FAIL', e); process.exit(1) })
