/**
 * Web Worker: lee los Excel y calcula fuera del hilo de la interfaz,
 * para que la página nunca se congele con ficheros grandes.
 */
import { Engine } from './engine'
import type { Request, Response } from './protocol'

const engine = new Engine()
// Tipado mínimo del ámbito del worker (la lib DOM y la lib webworker no conviven).
const scope = self as unknown as {
  onmessage: ((ev: MessageEvent<Request>) => void) | null
  postMessage: (msg: Response, transfer: Transferable[]) => void
}

scope.onmessage = (ev: MessageEvent<Request>) => {
  const req = ev.data
  const reply = (r: Response, transfer: Transferable[] = []) => scope.postMessage(r, transfer)
  try {
    switch (req.type) {
      case 'parse':
        reply({ id: req.id, ok: true, value: engine.parse(req.files) })
        break
      case 'remove':
        engine.remove(req.name)
        reply({ id: req.id, ok: true, value: null })
        break
      case 'compute':
        reply({ id: req.id, ok: true, value: engine.compute(req.request) })
        break
      case 'dashboard':
        reply({ id: req.id, ok: true, value: engine.dashboard(req.marcas) })
        break
      case 'exportTop': {
        const bytes = engine.exportTop(req.marcas)
        reply({ id: req.id, ok: true, value: bytes }, [bytes.buffer])
        break
      }
      case 'vista':
        reply({ id: req.id, ok: true, value: engine.vista(req.marcas) })
        break
      case 'drivers':
        reply({ id: req.id, ok: true, value: engine.drivers(req.request) })
        break
      case 'setHistory':
        reply({ id: req.id, ok: true, value: engine.setHistory(req.months) })
        break
      case 'prepareHistory':
        reply({ id: req.id, ok: true, value: engine.prepareHistory(req.ventasFile, req.overrides, req.extraMarginAliases) })
        break
      case 'export': {
        const bytes = engine.exportPedido(req.request)
        reply({ id: req.id, ok: true, value: bytes }, [bytes.buffer])
        break
      }
    }
  } catch (e) {
    reply({ id: req.id, ok: false, error: e instanceof Error ? e.message : String(e) })
  }
}
