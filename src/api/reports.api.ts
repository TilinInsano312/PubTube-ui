import { ApiError, apiFetch, apiRequest } from '../shared/api/http'
import { useSession } from '../features/session/useSession'

export interface ReportSchedule {
  id: string
  name: string
  frequency: 'daily' | 'weekly' | 'monthly'
  local_time: string
  timezone: string
  day_of_week: number | null
  day_of_month: number | null
  period_definition: 'previous_day' | 'previous_week' | 'previous_month'
  filters: { state?: 'scheduled' | 'published' | 'failed' }
  enabled: boolean
  email_delivery_enabled: boolean
  next_run_at: string | null
}

export interface ReportRun {
  id: string
  schedule_id: string | null
  generation_status: string
  delivery_status: string
  last_error_code: string | null
  created_at: string
}

export type ScheduleDraft = Omit<ReportSchedule, 'id' | 'next_run_at'>

function queryString(filters: { from?: string; to?: string; state?: string }): string {
  const params = new URLSearchParams()
  if (filters.from) params.set('from', filters.from)
  if (filters.to) params.set('to', filters.to)
  if (filters.state) params.set('state', filters.state)
  return params.toString()
}

async function download(path: string, filename: string): Promise<void> {
  const { withSession, session } = useSession()
  const ownerId = session.account?.id
  const response = await withSession(async () => {
    const current = await apiFetch(path, { headers: { Accept: 'application/pdf' } })
    if (!current.ok) {
      let body: { message?: string; code?: string } = {}
      try { body = await current.json() as typeof body } catch { /* no JSON body */ }
      throw new ApiError(body.message || `Error ${current.status}`, current.status, body)
    }
    return current
  })
  if (!ownerId || session.account?.id !== ownerId) throw new Error('La sesión cambió durante la descarga.')
  if (!(response.headers.get('content-type') || '').startsWith('application/pdf')) {
    throw new Error('El servidor no entregó un PDF válido.')
  }
  const blob = await response.blob()
  const url = URL.createObjectURL(blob)
  try {
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = filename
    document.body.appendChild(anchor)
    anchor.click()
    anchor.remove()
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
}

export function exportReport(filters: { from?: string; to?: string; state?: string }): Promise<void> {
  const params = queryString(filters)
  return download(`/api/reports/pdf${params ? '?' + params : ''}`, 'pubtube-informe.pdf')
}

export function downloadRun(id: string): Promise<void> {
  return download(`/api/reports/runs/${encodeURIComponent(id)}/download`, `pubtube-informe-${id}.pdf`)
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const { withSession } = useSession()
  const result = await withSession(() => apiRequest<{ status: string; data: T }>(path, init))
  return result?.data as T
}

export const listSchedules = () => request<ReportSchedule[]>('/api/reports/schedules')
export const listRuns = () => request<ReportRun[]>('/api/reports/runs')
export const createSchedule = (draft: ScheduleDraft) => request<ReportSchedule>('/api/reports/schedules', { method: 'POST', body: JSON.stringify(draft) })
export const updateSchedule = (id: string, patch: Partial<ScheduleDraft>) => request<ReportSchedule>(`/api/reports/schedules/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(patch) })
export const deleteSchedule = (id: string) => request<void>(`/api/reports/schedules/${encodeURIComponent(id)}`, { method: 'DELETE' })
export const runSchedule = (id: string) => request<ReportRun>(`/api/reports/schedules/${encodeURIComponent(id)}/run`, { method: 'POST' })
