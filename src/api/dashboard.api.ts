import { ApiError, apiRequest } from '../shared/api/http'
import { useSession } from '../features/session/useSession'
import type {
  DashboardCounts,
  DashboardCountsResponse,
  DashboardErrorCode,
  DashboardHttpStatus,
} from './dashboard.types'

export interface DashboardDateQuery {
  from?: string
  to?: string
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
  return (
    typeof counts.scheduled === 'number' &&
    typeof counts.published === 'number' &&
    typeof counts.failed === 'number'
  )
}

function buildDashboardUrl(query: DashboardDateQuery = {}): string {
  const params = new URLSearchParams()

  if (query.from) {
    params.set('from', query.from)
  }

  if (query.to) {
    params.set('to', query.to)
  }

  const queryString = params.toString()
  const endpoint = '/api/dashboard'
  return queryString ? `${endpoint}?${queryString}` : endpoint
}

export async function getDashboardCounts(
  query: DashboardDateQuery = {},
  signal?: AbortSignal,
): Promise<DashboardCounts> {
  const { withSession } = useSession()
  let payload: unknown
  try {
    payload = await withSession(() => apiRequest<unknown>(buildDashboardUrl(query), {
      headers: { Accept: 'application/json' },
      signal,
    }))
  } catch (error) {
    if (error instanceof ApiError) {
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
