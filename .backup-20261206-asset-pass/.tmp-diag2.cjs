const { chromium } = require('playwright')

;(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 900, height: 600 } })
  page.on('pageerror', e => console.log('PAGE EXCEPTION', e.message))
  await page.goto('http://127.0.0.1:5199/', { waitUntil: 'load', timeout: 60000 })
  await page.waitForFunction(() => window.__game && window.__game.game, { timeout: 240000 })
  await page.evaluate(() => window.__game.ui.actions.selectTrack('dog-park'))
  await page.waitForFunction(() => window.__game.game.track.trackId === 'dog-park', { timeout: 120000 })
  await page.evaluate(() => window.__game.ui.actions.startRace('tiger', 'speed', 'dog-park', 'quick-race', 'easy'))
  await page.waitForTimeout(13000)
  const info = await page.evaluate(() => {
    const g = window.__game.game
    const p = g.player
    return {
      mode: g.mode,
      phase: g.phase,
      player: p ? { id: p.character.id, kartId: p.kartId, visible: p.view.root.visible } : null,
      racers: g.racers.map(r => [r.character.id, r.kartId, r === p]),
    }
  })
  console.log(JSON.stringify(info, null, 2))
  await browser.close()
})().catch(e => { console.error('FAIL', e); process.exit(1) })
