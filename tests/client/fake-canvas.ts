import { vi } from 'vitest'

// jsdom n'a pas de contexte 2D : un faux contexte qui note les appels de dessin suffit pour vérifier ce qui est dessiné.
export function fakeContext() {
  const calls: string[] = []
  const gradient = { addColorStop: vi.fn() }
  const handler: ProxyHandler<Record<string, unknown>> = {
    get(target, prop: string) {
      if (prop in target) return target[prop]
      if (prop === 'createLinearGradient' || prop === 'createRadialGradient') return () => gradient
      return (...args: unknown[]) => {
        calls.push(`${prop}:${args.join(',')}`)
      }
    },
    set(target, prop: string, value) {
      target[prop] = value
      return true
    },
  }
  return { ctx: new Proxy({}, handler) as unknown as CanvasRenderingContext2D, calls }
}

// Installe un faux contexte et une boucle d'animation que le test déclenche lui-même (`frames.run()`).
export function installFakeCanvas(hasContext = true) {
  const context = fakeContext()
  const callbacks = new Map<number, FrameRequestCallback>()
  let nextId = 1
  vi.stubGlobal('requestAnimationFrame', vi.fn((cb: FrameRequestCallback) => {
    callbacks.set(nextId, cb)
    return nextId++
  }))
  vi.stubGlobal('cancelAnimationFrame', vi.fn((id: number) => callbacks.delete(id)))
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation((() => (hasContext ? context.ctx : null)) as never)
  return {
    context,
    pending: () => callbacks.size,
    run: () => {
      const list = [...callbacks.entries()]
      callbacks.clear()
      for (const [, cb] of list) cb(0)
    },
  }
}
