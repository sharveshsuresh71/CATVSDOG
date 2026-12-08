const { chromium } = require('playwright')

;(async () => {
  const browser = await chromium.launch({
    headless: true,
    executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  })
  const page = await browser.newPage({ viewport: { width: 900, height: 600 } })
  page.on('pageerror', e => console.log('PAGE EXCEPTION', e.message))
  await page.goto('http://127.0.0.1:5199/', { waitUntil: 'load', timeout: 60000 })
  await page.waitForFunction(() => window.__game && window.__game.game, { timeout: 240000 })
  await page.evaluate(() => window.__game.ui.actions.selectTrack('dog-park'))
  await page.waitForFunction(() => window.__game.game.track.trackId === 'dog-park', { timeout: 120000 })
  await page.evaluate(() => window.__game.ui.actions.startRace('tiger', 'speed', 'dog-park', 'quick-race', 'easy'))
  await page.waitForTimeout(2500)
  const info = await page.evaluate(() => {
    const THREE = window.__game.game.scene.constructor // not enough
    const g = window.__game.game
    return g.racers.map(r => {
      const root = r.view.root
      root.updateMatrixWorld(true)
      let meshes = 0
      let mapped = 0
      let min = [Infinity, Infinity, Infinity]
      let max = [-Infinity, -Infinity, -Infinity]
      root.traverse(o => {
        if (!o.isMesh) return
        meshes += 1
        const mats = Array.isArray(o.material) ? o.material : [o.material]
        if (mats.some(m => m && m.map)) mapped += 1
        o.geometry.computeBoundingBox()
        const b = o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld)
        min = [Math.min(min[0], b.min.x), Math.min(min[1], b.min.y), Math.min(min[2], b.min.z)]
        max = [Math.max(max[0], b.max.x), Math.max(max[1], b.max.y), Math.max(max[2], b.max.z)]
      })
      return {
        id: r.character.id,
        kartId: r.kartId,
        isPlayer: r === g.player,
        meshes,
        mapped,
        size: max.map((v, i) => +(v - min[i]).toFixed(2)),
      }
    })
  })
  console.log(JSON.stringify(info, null, 2))
  await browser.close()
})().catch(e => { console.error('FAIL', e); process.exit(1) })
