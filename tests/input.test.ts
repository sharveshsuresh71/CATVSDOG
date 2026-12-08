import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Input, type Action } from '../src/engine/input'

type TestPad = {
  index: number
  id: string
  connected: boolean
  axes: number[]
  buttons: { pressed: boolean; touched: boolean; value: number }[]
}

let listeners: Map<string, Set<(event: unknown) => void>>
let pads: TestPad[]
let input: Input | undefined

function makePad(): TestPad {
  return {
    index: 0,
    id: 'test-pad',
    connected: true,
    axes: [0, 0, 0, 0],
    buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })),
  }
}

function setButton(pad: TestPad, index: number, down: boolean, value = down ? 1 : 0): void {
  pad.buttons[index] = { pressed: down, touched: down, value }
}

function emit(type: string, event: unknown): void {
  for (const listener of listeners.get(type) ?? []) listener(event)
}

function key(type: 'keydown' | 'keyup', code: string, repeat = false): void {
  const event = { code, repeat, target: { matches: () => false }, preventDefault: vi.fn() }
  emit(type, event)
}

beforeEach(() => {
  listeners = new Map()
  pads = []
  vi.stubGlobal('window', {
    addEventListener(type: string, listener: (event: unknown) => void) {
      if (!listeners.has(type)) listeners.set(type, new Set())
      listeners.get(type)!.add(listener)
    },
    removeEventListener(type: string, listener: (event: unknown) => void) {
      listeners.get(type)?.delete(listener)
    },
  })
  vi.stubGlobal('navigator', { getGamepads: () => pads })
  input = new Input()
})

afterEach(() => {
  input?.dispose()
  input = undefined
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('kart input', () => {
  it('maps WASD and arrows to throttle, brake and steering', () => {
    key('keydown', 'KeyW')
    key('keydown', 'KeyA')
    input!.update()
    expect(input!.axes).toEqual({ steer: -1, throttle: 1, brake: 0 })
    expect(input!.consume('accelerate')).toBe(true)

    key('keyup', 'KeyW')
    key('keyup', 'KeyA')
    key('keydown', 'ArrowDown')
    key('keydown', 'ArrowRight')
    input!.update()
    expect(input!.axes).toEqual({ steer: 1, throttle: 0, brake: 1 })
    expect(input!.consume('brake')).toBe(true)
  })

  it('buffers a short drift tap and consumes it only once', () => {
    key('keydown', 'Space')
    key('keyup', 'Space')
    input!.update()
    expect(input!.held('drift')).toBe(false)
    expect(input!.consume('drift')).toBe(true)
    expect(input!.consume('drift')).toBe(false)
  })

  it('maps keyboard nitro, weapon, pause and look-back actions', () => {
    for (const code of ['ShiftLeft', 'KeyE', 'Escape', 'KeyC']) key('keydown', code)
    input!.update()
    for (const action of ['nitro', 'item', 'pause', 'lookBack'] as Action[]) {
      expect(input!.held(action)).toBe(true)
      expect(input!.consume(action)).toBe(true)
    }
  })

  it('uses the gamepad left stick, triggers and standard item/nitro buttons', () => {
    const pad = makePad()
    pad.axes[0] = 0.7
    setButton(pad, 7, true, 0.8)
    setButton(pad, 2, true)
    setButton(pad, 3, true)
    pads = [pad]

    input!.update()
    expect(input!.method).toBe('gamepad')
    expect(input!.axes.steer).toBeCloseTo((0.7 - 0.16) / 0.84)
    expect(input!.axes.throttle).toBe(0.8)
    expect(input!.consume('item')).toBe(true)
    expect(input!.consume('nitro')).toBe(true)
  })

  it('supports the touch stick and momentary drift/weapon buttons', () => {
    input!.setTouchSteer(-0.45)
    input!.setTouchButton('drift', true)
    input!.setTouchButton('item', true)
    input!.update()
    expect(input!.method).toBe('touch')
    expect(input!.axes).toEqual({ steer: -0.45, throttle: 1, brake: 0 })
    expect(input!.consume('drift')).toBe(true)
    expect(input!.consume('item')).toBe(true)
    input!.update()
    expect(input!.consume('item')).toBe(false)

    input!.setTouchButton('brake', true)
    input!.update()
    expect(input!.axes.brake).toBe(1)
    expect(input!.axes.throttle).toBe(0)
  })

  it('clears held controls when the browser loses focus', () => {
    key('keydown', 'KeyW')
    key('keydown', 'KeyD')
    input!.update()
    expect(input!.axes.throttle).toBe(1)
    emit('blur', {})
    input!.update()
    expect(input!.axes).toEqual({ steer: 0, throttle: 0, brake: 0 })
    expect(input!.held('accelerate')).toBe(false)
  })

  it('supports the alternate keyboard bindings', () => {
    key('keydown', 'KeyI')
    key('keydown', 'KeyL')
    key('keydown', 'KeyN')
    key('keydown', 'KeyF')
    input!.update()
    expect(input!.axes).toEqual({ steer: 1, throttle: 1, brake: 0 })
    expect(input!.held('nitro')).toBe(true)
    expect(input!.held('item')).toBe(true)
  })

  it('does not repeat a keydown event while the same key is held', () => {
    key('keydown', 'KeyE')
    key('keydown', 'KeyE', true)
    input!.update()
    expect(input!.consume('item')).toBe(true)
    expect(input!.consume('item')).toBe(false)
    expect(input!.held('item')).toBe(true)
  })
})
