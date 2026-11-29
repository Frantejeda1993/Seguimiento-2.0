import type { ColumnOverrides } from '../core/columns'
import type { ComputeRequest, DriversRequest, ExportRequest } from './engine'

export type Request =
  | { id: number; type: 'parse'; files: { name: string; data: ArrayBuffer }[] }
  | { id: number; type: 'remove'; name: string }
  | { id: number; type: 'compute'; request: ComputeRequest }
  | { id: number; type: 'export'; request: ExportRequest }
  | { id: number; type: 'dashboard'; marcas: string[] }
  | { id: number; type: 'exportTop'; marcas: string[] }
  | { id: number; type: 'vista'; marcas: string[] }
  | { id: number; type: 'drivers'; request: DriversRequest }
  | { id: number; type: 'setHistory'; months: { mes: string; datos: string }[] }
  | { id: number; type: 'prepareHistory'; ventasFile: string; overrides: ColumnOverrides; extraMarginAliases: string[] }

export type Response =
  | { id: number; ok: true; value: unknown }
  | { id: number; ok: false; error: string }
