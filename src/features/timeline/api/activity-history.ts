import { ApiError, apiRequest } from '../../../shared/api/http'
import { useSession } from '../../session/useSession'
import type { ActivityEnvelope } from '../model/activity'
import { readActivityEnvelope } from './activity-envelope'

export const correlationUuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i

// Solo referencias de la pestaña. El Gateway vuelve a autorizar cada lectura.
function referenceKey(accountId: string) {
  return `pubtube.activity.${accountId}`
}

export function rememberedReferences(accountId: string): string[] {
  try {
    const values: unknown = JSON.parse(sessionStorage.getItem(referenceKey(accountId)) ?? '[]')
    return Array.isArray(values)
      ? values.filter(id => typeof id === 'string' && correlationUuid.test(id)).slice(0, 50)
      : []
  } catch {
    return []
  }
}

export function rememberReference(accountId: string, reference: string) {
  if (!correlationUuid.test(reference)) return
  const ids = new Set([reference.toLowerCase(), ...rememberedReferences(accountId)])
  try {
    sessionStorage.setItem(referenceKey(accountId), JSON.stringify([...ids].slice(0, 50)))
  } catch {
    // El flujo en directo funciona también sin almacenamiento del navegador.
  }
}

export async function fetchActivityHistory(reference: string, signal: AbortSignal): Promise<ActivityEnvelope[]> {
  const { withSession } = useSession()
  try {
    const trace = await withSession(() => apiRequest<{ correlationId: string; events: unknown[] }>(
      `/api/events/${encodeURIComponent(reference)}`,
      { signal, cache: 'no-store' },
    ))
    if (trace?.correlationId !== reference || !Array.isArray(trace.events)) {
      throw new Error('Respuesta de historial inválida.')
    }
    return trace.events.map((row) => {
      if (!row || typeof row !== 'object') throw new Error('Evento de historial inválido.')
      const record = row as Record<string, unknown>
      const event = readActivityEnvelope({
        ...record,
        correlationId: record.correlationId ?? record.correlation_id,
        causationId: record.causationId ?? record.causation_id,
      })
      if (!event || event.correlationId !== reference) throw new Error('Evento de historial inválido.')
      return event
    })
  } catch (error) {
    if (error instanceof ApiError && (error.status === 404 || error.status === 403)) return []
    throw error
  }
}
