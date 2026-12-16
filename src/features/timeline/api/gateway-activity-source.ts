import { createParser } from 'eventsource-parser'
import { ApiError, apiFetch } from '../../../shared/api/http'
import { useSession } from '../../session/useSession'
import type { ActivityEnvelope } from '../model/activity'
import type { ActivitySource } from './activity-source'

function decode(data: string): ActivityEnvelope | null {
  let item: ActivityEnvelope
  try { item = JSON.parse(data) } catch { return null }
  if (!item || ![item.id, item.type, item.timestamp, item.correlationId, item.source]
    .every(value => typeof value === 'string' && value.trim()) ||
    !Number.isFinite(Date.parse(item.timestamp)) ||
    !Number.isInteger(item.version) || item.version < 1 ||
    (item.causationId != null && typeof item.causationId !== 'string') ||
    (item.payload != null && (typeof item.payload !== 'object' || Array.isArray(item.payload)))) return null
  return { ...item, causationId: item.causationId ?? null }
}

async function open(cursor: string, signal: AbortSignal) {
  signal.throwIfAborted()
  const headers = new Headers({ Accept: 'text/event-stream' })
  if (cursor) headers.set('Last-Event-ID', cursor)
  const response = await apiFetch('/api/events/stream', { headers, signal, cache: 'no-store' })
  if (response.status !== 200 || !response.body ||
    response.headers.get('content-type')?.split(';')[0]?.trim() !== 'text/event-stream') {
    await response.body?.cancel()
    throw new ApiError('Actividad no disponible', response.status, {})
  }
  return response.body
}

export function createGatewayActivitySource(): ActivitySource {
  const { withSession } = useSession()
  // El cursor pertenece exclusivamente a esta vista y no se persiste entre cuentas.
  let cursor = ''
  return {
    subscribe(observer) {
      const controller = new AbortController()
      const { signal } = controller
      let timer: ReturnType<typeof setTimeout> | undefined
      let delay = 3000

      async function connect() {
        try {
          const body = await withSession(() => open(cursor, signal))
          if (signal.aborted) return void body.cancel()
          observer.onState('connected')
          const parser = createParser({
            onRetry(ms) { delay = Math.max(1000, Math.min(ms, 60000)) },
            onEvent({ event, id, data }) {
              if (event === 'error') throw new Error('Error de transporte')
              const item = decode(data)
              if (!item || item.id !== id || item.type !== event) return
              observer.onEvents([item])
              cursor = item.id
            },
          })
          const reader = body.getReader()
          const decoder = new TextDecoder()
          try {
            while (!signal.aborted) {
              const { done, value } = await reader.read()
              if (done || signal.aborted) break
              parser.feed(decoder.decode(value, { stream: true }))
            }
          } finally {
            await reader.cancel().catch(() => {})
            reader.releaseLock()
          }
        } catch (error) {
          if (signal.aborted) return
          if (error instanceof ApiError && error.status === 400) cursor = ''
          observer.onState('disconnected')
          observer.onError(new Error(error instanceof ApiError && error.status === 503
            ? 'El Gateway no tiene disponible el servicio de actividad. Intenta de nuevo más tarde.'
            : 'No se pudo conectar con la actividad. Intenta de nuevo.'))
          return
        }
        // El Gateway cierra el flujo al vencer el JWT. Al reabrir, withSession gestiona el 401.
        if (!signal.aborted) {
          observer.onState('reconnecting')
          timer = setTimeout(connect, delay)
        }
      }

      observer.onState('connecting')
      void connect()
      return { close() { clearTimeout(timer); controller.abort() } }
    },
  }
}
