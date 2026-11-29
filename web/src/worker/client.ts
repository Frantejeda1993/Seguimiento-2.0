/** Cliente del Web Worker con promesas. */
import type { ColumnOverrides } from '../core/columns'
import type { EncodedMonth } from '../core/historico'
import type { Dashboard } from '../core/dashboard'
import type { ComputeRequest, ComputeResult, Drivers, DriversRequest, ExportRequest, MappingProblem, ParsedFile, Vista } from './engine'
import type { Request, Response } from './protocol'

type Pending = { resolve: (v: unknown) => void; reject: (e: Error) => void }
type Payload<T extends Request['type']> = Omit<Extract<Request, { type: T }>, 'id' | 'type'>

export class EngineClient {
  private worker = new Worker(new URL('./engine.worker.ts', import.meta.url), { type: 'module' })
  private seq = 0
  private pending = new Map<number, Pending>()

  constructor() {
    this.worker.onmessage = (ev: MessageEvent<Response>) => {
      const p = this.pending.get(ev.data.id)
      if (!p) return
      this.pending.delete(ev.data.id)
      if (ev.data.ok) p.resolve(ev.data.value)
      else p.reject(new Error(ev.data.error))
    }
  }

  private call<T extends Request['type']>(type: T, payload: Payload<T>, transfer: Transferable[] = []): Promise<unknown> {
    const id = ++this.seq
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject })
      this.worker.postMessage({ id, type, ...payload } as unknown as Request, transfer)
    })
  }

  async parse(files: File[]): Promise<ParsedFile[]> {
    const payload = await Promise.all(files.map(async (f) => ({ name: f.name, data: await f.arrayBuffer() })))
    return this.call('parse', { files: payload }, payload.map((p) => p.data)) as Promise<ParsedFile[]>
  }

  remove(name: string): Promise<void> {
    return this.call('remove', { name }) as Promise<void>
  }

  compute(request: ComputeRequest): Promise<ComputeResult | MappingProblem> {
    return this.call('compute', { request }) as Promise<ComputeResult | MappingProblem>
  }

  setHistory(months: { mes: string; datos: string }[]): Promise<{ meses: number; filas: number }> {
    return this.call('setHistory', { months }) as Promise<{ meses: number; filas: number }>
  }

  prepareHistory(ventasFile: string, overrides: ColumnOverrides, extraMarginAliases: string[]): Promise<EncodedMonth[] | MappingProblem> {
    return this.call('prepareHistory', { ventasFile, overrides, extraMarginAliases }) as Promise<EncodedMonth[] | MappingProblem>
  }

  dashboard(marcas: string[]): Promise<Dashboard> {
    return this.call('dashboard', { marcas }) as Promise<Dashboard>
  }

  vista(marcas: string[]): Promise<Vista> {
    return this.call('vista', { marcas }) as Promise<Vista>
  }

  exportTop(marcas: string[]): Promise<Uint8Array> {
    return this.call('exportTop', { marcas }) as Promise<Uint8Array>
  }

  drivers(request: DriversRequest): Promise<Drivers> {
    return this.call('drivers', { request }) as Promise<Drivers>
  }

  exportPedido(request: ExportRequest): Promise<Uint8Array> {
    return this.call('export', { request }) as Promise<Uint8Array>
  }
}

let shared: EngineClient | null = null
/**
 * Un único worker por página. Así los ficheros leídos sobreviven a re-renderizados
 * y a la recarga en caliente de componentes durante el desarrollo.
 */
export function getEngineClient(): EngineClient {
  return (shared ??= new EngineClient())
}
