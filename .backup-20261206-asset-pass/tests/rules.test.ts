import { describe, expect, it } from 'vitest'
import { advance, catchUp, createProgress, currentLap, estimateFinish, formatTime, itemWeights, ordinalSuffix, rollItem, standings } from '../src/game/rules'

describe('race progress and standings', () => {
  it('counts three laps across the start/finish seam and cannot double-count a wobble', () => {
    let progress = createProgress(0, 100)
    for (const [distance, time] of [[40, 5], [80, 10], [99, 15]] as const) progress = advance(progress, distance, 100, time).state
    let crossed = advance(progress, 5, 100, 20)
    expect(crossed.events).toEqual([{ type: 'lap', lap: 2, time: 20 }])
    expect(currentLap(crossed.state)).toBe(2)

    const wobble = advance(crossed.state, 99, 100, 21)
    expect(wobble.events).toEqual([])
    const sameCrossing = advance(wobble.state, 5, 100, 22)
    expect(sameCrossing.events).toEqual([])

    let progress2 = crossed.state
    for (const [distance, time] of [[45, 30], [85, 35], [99, 38]] as const) progress2 = advance(progress2, distance, 100, time).state
    crossed = advance(progress2, 5, 100, 40)
    expect(crossed.events).toEqual([{ type: 'lap', lap: 3, time: 20 }])

    let progress3 = crossed.state
    for (const [distance, time] of [[45, 60], [85, 65], [99, 68]] as const) progress3 = advance(progress3, distance, 100, time).state
    crossed = advance(progress3, 5, 100, 70)
    expect(crossed.events).toEqual([{ type: 'finish', time: 70 }])
    expect(crossed.state.finished).toBe(true)
    expect(crossed.state.lapsDone).toBe(3)
    expect(advance(crossed.state, 10, 100, 80).events).toEqual([])
  })

  it('orders finishers by time ahead of racers still on track', () => {
    expect(standings([
      { id: 1, u: 900, finished: false, finishTime: 0 },
      { id: 2, u: 400, finished: true, finishTime: 91 },
      { id: 3, u: 600, finished: true, finishTime: 88 },
    ])).toEqual([3, 2, 1])
  })
})

describe('race balancing helpers', () => {
  it('gives trailing racers more speed and clamps catch-up multipliers', () => {
    const leader = itemWeights(0, 8)
    const last = itemWeights(7, 8)
    expect(last.fish).toBeGreaterThan(leader.fish)
    expect(last.thunder).toBeGreaterThan(leader.thunder)
    expect(last.banana).toBeLessThan(leader.banana)
    expect(catchUp(10_000)).toBe(1.07)
    expect(catchUp(-10_000)).toBe(0.94)
  })

  it('rolls supported items and formats race time consistently', () => {
    const items = new Set(Array.from({ length: 100 }, (_, i) => rollItem(i % 8, 8, () => (i + 0.5) / 100)))
    expect(items.size).toBeGreaterThan(1)
    expect([...items].every(item => ['fish', 'bone', 'banana', 'cheese', 'rocket', 'bubble', 'paw', 'thunder'].includes(item))).toBe(true)
    expect(formatTime(83.456)).toBe('1:23.45')
    expect(formatTime(-2)).toBe('0:00.00')
    expect(estimateFinish(20, 100, 25)).toBe(24)
    expect(ordinalSuffix(1)).toBe('st')
    expect(ordinalSuffix(12)).toBe('th')
  })
})
