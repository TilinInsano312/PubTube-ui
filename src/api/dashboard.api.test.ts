import { afterEach, expect, it, vi } from 'vitest'
import { ACCOUNT_RESPONSE, installFakeBackend, tokenResponse } from '../features/publications/fakeBackend.testutil'
import { resetSessionForTests, useSession } from '../features/session/useSession'
import { getDashboardCounts } from './dashboard.api'

afterEach(() => {
  resetSessionForTests()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

it('consulta los conteos con filtros y renueva el JWT tras un 401', async () => {
  const data = { scheduled: 2, published: 4, failed: 1 }
  const { calls, fetchMock } = installFakeBackend({
    'POST /api/auth/refresh': [tokenResponse('first'), tokenResponse('next')],
    'GET /api/auth/me': ACCOUNT_RESPONSE,
    'GET /api/dashboard': [{ status: 401 }, { status: 200, body: { status: 'ok', data } }],
  })
  await useSession().restoreSession()
  const signal = new AbortController().signal
  expect(await getDashboardCounts({ from: '2026-01-01', to: '2026-01-31' }, signal)).toEqual(data)
  expect(fetchMock).toHaveBeenLastCalledWith(
    'http://localhost:5173/api/dashboard?from=2026-01-01&to=2026-01-31',
    expect.objectContaining({ signal }),
  )
  expect(calls.filter(c => c.path === '/api/dashboard').map(c => c.headers.get('authorization')))
    .toEqual(['Bearer first', 'Bearer next'])
})

it('conserva los errores del dashboard y rechaza respuestas incompletas', async () => {
  installFakeBackend({ 'GET /api/dashboard': [{ status: 503 }, { status: 200, body: {} }] })
  await expect(getDashboardCounts()).rejects.toMatchObject({ code: 'DASHBOARD_UNAVAILABLE', status: 503 })
  await expect(getDashboardCounts()).rejects.toMatchObject({ code: 'INVALID_RESPONSE' })
})
