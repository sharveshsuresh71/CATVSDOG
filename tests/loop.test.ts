import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { GameLoop } from '../src/engine/loop'

let frames: Map<number, FrameRequestCallback>
let time: number
let nextId: number

function frame(seconds = 1 / 60): void {
  time += seconds * 1000
  const entry = frames.entries().next().value as [number, FrameRequestCallback] | undefined
  if (!entry) throw new Error('No animation frame was scheduled')
  const [id, callback] = entry
  frames.delete(id)
  callback(time)
}

beforeEach(() => {
  frames = new Map()
  time = 0
  nextId = 0
  vi.spyOn(performance, 'now').mockImplementation(() => time)
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
    frames.set(++nextId, callback)
    return nextId
  })
  vi.stubGlobal('cancelAnimationFrame', (id: number) => frames.delete(id))
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('fixed-step game loop', () => {
  it('advances at a fixed rate and caps a long background frame', () => {
    const step = vi.fn()
    const render = vi.fn()
    const loop = new GameLoop({ step, render })
    loop.start()
    frame(1 / 60)
    expect(step).toHaveBeenCalledTimes(1)
    frame(5)
    expect(step).toHaveBeenCalledTimes(16)
    expect(render.mock.calls.at(-1)?.[1]).toBe(0.25)
    loop.stop()
    expect(frames.size).toBe(0)
  })

  it('continues rendering while paused without advancing simulation', () => {
    const step = vi.fn()
    const render = vi.fn()
    const loop = new GameLoop({ step, render })
    loop.start()
    loop.paused = true
    frame()
    expect(step).not.toHaveBeenCalled()
    expect(render).toHaveBeenCalledWith(1, expect.any(Number))
    expect(frames.size).toBe(1)
    loop.stop()
  })

  it('drops accumulated time when reset and keeps start/stop idempotent', () => {
    const step = vi.fn()
    const loop = new GameLoop({ step, render: vi.fn() })
    loop.start()
    loop.start()
    expect(frames.size).toBe(1)
    frame(1 / 120)
    expect(step).not.toHaveBeenCalled()
    loop.resetAccumulator()
    frame(1 / 120)
    expect(step).not.toHaveBeenCalled()
    frame(1 / 60 + 0.002)
    expect(step).toHaveBeenCalledTimes(1)
    loop.stop()
    loop.stop()
    expect(frames.size).toBe(0)
  })
})
