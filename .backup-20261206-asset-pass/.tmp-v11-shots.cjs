const { chromium } = require('playwright')

;(async () => {
  const browser = await chromium.launch({
    headless: true,
    executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  const errors = []
  page.on('console', m => {
    if (m.type() === 'error') {
      errors.push('CONSOLE ' + m.text())
      console.log('PAGE ERROR', m.text())
    }
  })
  page.on('pageerror', e => {
    errors.push('PAGEERROR ' + e.message)
    console.log('PAGE EXCEPTION', e.message)
  })

  await page.goto('http://127.0.0.1:5199/', { waitUntil: 'load', timeout: 60000 })
  await page.waitForFunction(() => window.__game && window.__game.game, { timeout: 240000 })
  await page.waitForTimeout(2500)
  await page.screenshot({ path: 'C:/Users/sweth/AppData/Local/Temp/opencode/v11-title.png' })

  // Showroom: the sedan in the selected racer's paint.
  await page.evaluate(() => window.__game.ui.actions.selectTrack('dog-park'))
  await page.waitForFunction(() => window.__game.game.track.trackId === 'dog-park', { timeout: 120000 })
  await page.waitForTimeout(1500)
  await page.screenshot({ path: 'C:/Users/sweth/AppData/Local/Temp/opencode/v11-showroom-sedan.png' })

  const tracks = ['dog-park', 'jungle-chaos', 'volcano-rush', 'candy-island', 'cat-kingdom', 'pet-city']
  for (const track of tracks) {
    await page.evaluate(t => window.__game.ui.actions.selectTrack(t), track)
    await page.waitForFunction(t => window.__game.game.track.trackId === t, track, { timeout: 120000 })
    await page.waitForTimeout(600)
    await page.evaluate(t => window.__game.ui.actions.startRace('tiger', 'speed', t, 'quick-race', 'easy'), track)
    await page.waitForTimeout(6500)
    await page.screenshot({ path: `C:/Users/sweth/AppData/Local/Temp/opencode/v11-race-${track}.png` })
    const stats = await page.evaluate(() => {
      const g = window.__game.game
      let meshes = 0, instanced = 0, points = 0
      g.scene.traverse(o => {
        if (o.isInstancedMesh) instanced += 1
        else if (o.isMesh) meshes += 1
        else if (o.isPoints) points += 1
      })
      return { track: g.track.trackId, meshes, instanced, points, place: g.player && g.player.place }
    })
    console.log('STATS', JSON.stringify(stats))
  }

  console.log('TOTAL ERRORS', errors.length)
  for (const e of errors) console.log(e)
  await browser.close()
})().catch(e => {
  console.error('SCRIPT FAILED', e)
  process.exit(1)
})
