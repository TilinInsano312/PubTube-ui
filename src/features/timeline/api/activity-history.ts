import { ApiError, apiRequest } from '../../../shared/api/http'
import { useSession } from '../../session/useSession'
import type { ActivityEnvelope } from '../model/activity'
import { readActivityEnvelope } from './activity-envelope'

export const correlationUuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i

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
