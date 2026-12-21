/**
 * Contrato REST del Módulo 3 (Publicación y Programación).
 * Fuente: docs/contratos/rest.md y docs/contratos/estados-publicacion.md del
 * repositorio DPMod3-2026.
 */

/** Estados de la matriz de US-C6. `cancelled` está reservado y hoy no se asigna. */
export type PublishState = 'pending' | 'publishing' | 'published' | 'failed' | 'cancelled'

export interface ScheduleRequest {
  contentId: string
  /** ISO-8601. Sin offset, el Módulo 3 lo interpreta en `timezone`. */
  scheduleAt: string
  /** Zona IANA, por ejemplo `America/Santiago`. */
  timezone: string
}

export interface ScheduleResponse {
  publishId: string
  state: PublishState
  scheduleAt: string
  timezone: string
  correlationId: string
}

export interface PublicationStatus {
  publishId: string
  state: PublishState
  scheduleAt: string
  timezone: string
  attempts: number
  youtubeVideoId?: string | null
  lastError?: string | null
  correlationId: string
}

export interface ModuleHealth {
  module?: string
  publisherMode: 'mock' | 'youtube' | string
  eventTransport?: string
  schedulerRunning: boolean
  pendingJobs: number
}

type Tone = 'neutral' | 'info' | 'success' | 'warning' | 'danger'

export interface StateInfo {
  label: string
  tone: Tone
  description: string
}

export const STATE_INFO: Record<PublishState, StateInfo> = {
  pending: { label: 'Programada', tone: 'info', description: 'En cola hasta la hora programada.' },
  publishing: { label: 'Publicando', tone: 'warning', description: 'El publicador está procesando el video.' },
  published: { label: 'Publicada', tone: 'success', description: 'El publicador completó la operación.' },
  failed: { label: 'Fallida', tone: 'danger', description: 'Error definitivo o intentos agotados. No se reintenta sola.' },
  cancelled: { label: 'Cancelada', tone: 'neutral', description: 'La publicación se canceló antes de ejecutarse.' },
}

const UNKNOWN_STATE: StateInfo = { label: 'Desconocido', tone: 'neutral', description: 'El Módulo 3 devolvió un estado que esta vista no conoce.' }

export function stateInfo(state: string): StateInfo {
  return STATE_INFO[state as PublishState] ?? UNKNOWN_STATE
}

/** Estados de los que una publicación ya no sale (US-C6: `failed` es terminal). */
export function isFinalState(state: string): boolean {
  return state === 'published' || state === 'failed' || state === 'cancelled'
}

/** Una publicación en `pending` con intentos previos está esperando un reintento (US-C5). */
export function isRetrying(status: Pick<PublicationStatus, 'state' | 'attempts'>): boolean {
  return status.state === 'pending' && status.attempts > 0
}
