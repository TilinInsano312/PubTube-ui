export interface DashboardCounts {
  scheduled: number
  published: number
  failed: number
}

export type DashboardPublicationState = 'scheduled' | 'published' | 'failed'

export interface DashboardPublication {
  publication_id: string
  content_id: string
  state: DashboardPublicationState
  scheduled_at: string
}

export interface DashboardData extends DashboardCounts {
  items?: DashboardPublication[]
  limit?: number
  offset?: number
}

export interface DashboardCountsResponse {
  status: 'ok'
  data: DashboardData
}

export type DashboardErrorCode =
  | 'UNAUTHORIZED'
  | 'INVALID_DATE_RANGE'
  | 'RATE_LIMIT_EXCEEDED'
  | 'DASHBOARD_ERROR'
  | 'DASHBOARD_UNAVAILABLE'
  | 'DASHBOARD_NOT_SYNCHRONIZED'
  | 'DASHBOARD_TIMEOUT'
  | 'NETWORK_ERROR'
  | 'INVALID_RESPONSE'

export type DashboardHttpStatus = 401 | 422 | 429 | 500 | 503 | 504
