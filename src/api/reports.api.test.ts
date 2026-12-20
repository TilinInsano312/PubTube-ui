import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../features/session/useSession', () => ({ useSession: () => ({ session: { account: { id: 'test-owner' } }, withSession: <T>(work: () => Promise<T>) => work() }) }))

import { exportReport, listSchedules } from './reports.api'

const originalCreate = URL.createObjectURL
const originalRevoke = URL.revokeObjectURL

beforeEach(() => {
  vi.stubEnv('VITE_API_BASE_URL', '/')
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
  URL.createObjectURL = vi.fn(() => 'blob:report')
  URL.revokeObjectURL = vi.fn()
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  URL.createObjectURL = originalCreate
  URL.revokeObjectURL = originalRevoke
})

describe('report API', () => {
  it('downloads a PDF with active filters', async () => {
    const fetchMock = vi.fn(async () => new Response(new Blob(['%PDF-1.4'], { type: 'application/pdf' }),
      { status: 200, headers: { 'content-type': 'application/pdf' } }))
    vi.stubGlobal('fetch', fetchMock)
    await exportReport({ from: '2026-12-01', to: '2026-12-19', state: 'published' })
    expect(String((fetchMock.mock.calls as unknown[][])[0]?.[0])).toContain('from=2026-12-01')
    expect(String((fetchMock.mock.calls as unknown[][])[0]?.[0])).toContain('state=published')
    expect(URL.createObjectURL).toHaveBeenCalledOnce()
  })

  it('lists schedules from the authenticated API', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ status: 'ok', data: [] }),
      { status: 200, headers: { 'content-type': 'application/json' } })))
    expect(await listSchedules()).toEqual([])
  })
})
