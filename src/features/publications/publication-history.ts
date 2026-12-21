import { apiRequest } from '../../shared/api/http'
import { useSession } from '../session/useSession'
import type { PublishState } from './publications.types'

export interface PublicationRecord {
  publishId: string
  contentId: string
  ownerId: string
  correlationId: string
  state: PublishState
  version: number
  scheduleAt: string
  updatedAt: string
}

interface HistoryPage {
  items: PublicationRecord[]
  hasMore: boolean
  nextCursor: string | null
}

function validDate(value: string): boolean {
  return typeof value === 'string' && /(?:Z|[+-]\d\d:\d\d)$/.test(value) && Number.isFinite(Date.parse(value))
}

// M3 entrega cambios por cursor. M4 usa el mismo límite para calcular los totales.
export async function publicationHistory(signal: AbortSignal): Promise<PublicationRecord[]> {
  const { session, withSession } = useSession()
  const ownerId = session.account?.id
  if (!ownerId) throw new Error('Se necesita una cuenta para consultar las publicaciones.')
  const params = new URLSearchParams({ limit: '200', ownerId })
  const latest = new Map<string, PublicationRecord>()
  const seen = new Set<string>()
  for (let index = 0; index < 50; index++) {
    signal.throwIfAborted()
    const page = await withSession(() => apiRequest<HistoryPage>(`/api/publish?${params}`, {
      signal, cache: 'no-store',
    }))
    if (!Array.isArray(page?.items) || typeof page.hasMore !== 'boolean' || session.account?.id !== ownerId) {
      throw new Error('Respuesta de publicaciones inválida.')
    }
    for (const row of page.items) {
      if (row?.ownerId !== ownerId || ![row.publishId, row.contentId, row.correlationId].every(
        value => typeof value === 'string' && value.trim(),
      ) || !Number.isInteger(row.version) || !validDate(row.scheduleAt) || !validDate(row.updatedAt)
        || !['pending', 'publishing', 'published', 'failed', 'cancelled'].includes(row.state)) {
        throw new Error('No se pudo verificar la publicación.')
      }
      const previous = latest.get(row.publishId)
      if (!previous || row.version > previous.version) latest.set(row.publishId, row)
    }
    if (!page.hasMore) return [...latest.values()]
    const cursor = page.nextCursor
    if (typeof cursor !== 'string' || !cursor || seen.has(cursor) || !page.items.length) break
    seen.add(cursor)
    params.set('cursor', cursor)
  }
  throw new Error('No se pudo recuperar el historial completo.')
}
