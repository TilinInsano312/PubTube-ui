import { computed, onScopeDispose, readonly, ref } from 'vue'
import { getDashboardCounts, DashboardApiError } from '../../api/dashboard.api'
import type { DashboardDateQuery } from '../../api/dashboard.api'
import { publicationHistory } from '../publications/publication-history'
import type { DashboardData, DashboardErrorCode, DashboardPublication } from '../../api/dashboard.types'

export type DashboardLoadState = 'idle' | 'loading' | 'success' | 'empty' | 'error'

export interface DashboardErrorState {
  code: DashboardErrorCode
  status?: number
}

const EMPTY_COUNTS: DashboardData = {
  scheduled: 0,
  published: 0,
  failed: 0,
}

function hasNoCounts(counts: DashboardData): boolean {
  return counts.scheduled === 0 && counts.published === 0 && counts.failed === 0
}

async function loadDetails(query: DashboardDateQuery, signal: AbortSignal): Promise<DashboardPublication[]> {
  const records = await publicationHistory(signal)
  const rows: DashboardPublication[] = []
  // Los filtros de M3 usan updatedAt. El dashboard mide scheduleAt en días UTC inclusivos.
  for (const record of records) {
    const state = record.state === 'pending' ? 'scheduled' : record.state
    if (state === 'publishing' || state === 'cancelled' || (query.state && query.state !== state)) continue
    const day = new Date(record.scheduleAt).toISOString().slice(0, 10)
    if ((query.from && day < query.from) || (query.to && day > query.to)) continue
    rows.push({
      publication_id: record.publishId,
      content_id: record.contentId,
      scheduled_at: record.scheduleAt,
      state,
    })
  }
  return rows.sort((a, b) => Date.parse(b.scheduled_at) - Date.parse(a.scheduled_at)
    || a.publication_id.localeCompare(b.publication_id))
}

export function useDashboardCounts() {
  const counts = ref<DashboardData>({ ...EMPTY_COUNTS })
  const error = ref<DashboardErrorState | null>(null)
  const state = ref<DashboardLoadState>('idle')
  const detailTotal = ref<number | null>(null)
  let request: AbortController | undefined
  onScopeDispose(() => request?.abort())

  const isLoading = computed(() => state.value === 'loading')
  const isEmpty = computed(() => state.value === 'empty')

  async function load(query: DashboardDateQuery = {}): Promise<void> {
    request?.abort()
    request = new AbortController()
    const { signal } = request
    detailTotal.value = null
    state.value = 'loading'
    error.value = null

    try {
      const nextCounts = await getDashboardCounts(query, signal)
      if (signal.aborted) return
      const missingRows = nextCounts.items?.length === 0 && !query.offset && !hasNoCounts(nextCounts)
      if (nextCounts.items === undefined || missingRows) {
        const offset = query.offset ?? 0
        const limit = query.limit ?? 50
        try {
          const rows = hasNoCounts(nextCounts) ? [] : await loadDetails(query, signal)
          if (signal.aborted) return
          detailTotal.value = rows.length
          counts.value = { ...nextCounts, items: rows.slice(offset, offset + limit), offset, limit }
        } catch {
          if (signal.aborted) return
          // Un fallo del historial no invalida los totales ya confirmados por M4.
          counts.value = { ...nextCounts, items: undefined }
        }
      } else {
        counts.value = nextCounts
      }

      state.value = hasNoCounts(nextCounts) ? 'empty' : 'success'
    } catch (cause) {
      if (signal.aborted) {
        return
      }

      counts.value = { ...EMPTY_COUNTS }
      error.value = cause instanceof DashboardApiError
        ? { code: cause.code, status: cause.status }
        : { code: 'NETWORK_ERROR' }
      state.value = 'error'
    }
  }

  return {
    counts: readonly(counts),
    detailTotal: readonly(detailTotal),
    error: readonly(error),
    isEmpty: readonly(isEmpty),
    isLoading: readonly(isLoading),
    load,
    refresh: load,
    state: readonly(state),
  }
}
