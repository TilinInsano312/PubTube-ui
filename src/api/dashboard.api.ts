import { ApiError, apiRequest } from '../shared/api/http'
import { useSession } from '../features/session/useSession'
import type {
  DashboardData,
  DashboardPublication,
  DashboardPublicationState,
  DashboardCountsResponse,
  DashboardErrorCode,
  DashboardHttpStatus,
} from './dashboard.types'

export interface DashboardDateQuery {
  from?: string
  to?: string
  state?: DashboardPublicationState
  limit?: number
  offset?: number
}

const DASHBOARD_ERROR_CODES: Record<DashboardHttpStatus, DashboardErrorCode> = {
  401: 'UNAUTHORIZED',
  422: 'INVALID_DATE_RANGE',
  429: 'RATE_LIMIT_EXCEEDED',
  500: 'DASHBOARD_ERROR',
  503: 'DASHBOARD_UNAVAILABLE',
  504: 'DASHBOARD_TIMEOUT',
}

export class DashboardApiError extends Error {
  readonly code: DashboardErrorCode
  readonly status?: number

  constructor(code: DashboardErrorCode, status?: number) {
    super(code)
    this.name = 'DashboardApiError'
    this.code = code
    this.status = status
  }
}

function isDashboardHttpStatus(status: number): status is DashboardHttpStatus {
  return status in DASHBOARD_ERROR_CODES
}

function isDashboardCountsResponse(value: unknown): value is DashboardCountsResponse {
  if (typeof value !== 'object' || value === null) {
    return false
  }

  const response = value as Record<string, unknown>
  const data = response.data

  if (response.status !== 'ok' || typeof data !== 'object' || data === null) {
    return false
  }

  const counts = data as Record<string, unknown>
  const validCount = (count: unknown): count is number =>
    typeof count === 'number' && Number.isSafeInteger(count) && count >= 0

  if (![counts.scheduled, counts.published, counts.failed].every(validCount)) return false
  if (counts.items === undefined) return true
  return Array.isArray(counts.items) && counts.items.every(isPublication)
    && validCount(counts.limit) && counts.limit > 0 && counts.limit <= 100
    && validCount(counts.offset)
}

function isPublication(value: unknown): value is DashboardPublication {
  if (!value || typeof value !== 'object') return false
  const row = value as Record<string, unknown>
  return typeof row.publication_id === 'string' && Boolean(row.publication_id.trim())
    && typeof row.content_id === 'string' && Boolean(row.content_id.trim())
    && (row.state === 'scheduled' || row.state === 'published' || row.state === 'failed')
    && typeof row.scheduled_at === 'string' && Number.isFinite(Date.parse(row.scheduled_at))
}

function buildDashboardUrl(query: DashboardDateQuery = {}): string {
  const params = new URLSearchParams()

  if (query.from) {
    params.set('from', query.from)
  }

  if (query.to) {
    params.set('to', query.to)
  }

  if (query.state) params.set('state', query.state)
  if (query.limit !== undefined) params.set('limit', String(query.limit))
  if (query.offset !== undefined) params.set('offset', String(query.offset))

  const queryString = params.toString()
  const endpoint = '/api/dashboard'
  return queryString ? `${endpoint}?${queryString}` : endpoint
}

export async function getDashboardCounts(
  query: DashboardDateQuery = {},
  signal?: AbortSignal,
): Promise<DashboardData> {
  const { withSession } = useSession()
  let payload: unknown
  try {
    payload = await withSession(() => apiRequest<unknown>(buildDashboardUrl(query), {
      headers: { Accept: 'application/json' },
      signal,
    }))
  } catch (error) {
    if (error instanceof ApiError) {
      if (error.status === 503 && error.code === 'DASHBOARD_NOT_SYNCHRONIZED') {
        throw new DashboardApiError('DASHBOARD_NOT_SYNCHRONIZED', 503)
      }
      const code = isDashboardHttpStatus(error.status)
        ? DASHBOARD_ERROR_CODES[error.status]
        : 'DASHBOARD_ERROR'
      throw new DashboardApiError(code, error.status)
    }
    throw new DashboardApiError('NETWORK_ERROR')
  }

  if (!isDashboardCountsResponse(payload)) {
    throw new DashboardApiError('INVALID_RESPONSE', 200)
  }

  return payload.data
}
