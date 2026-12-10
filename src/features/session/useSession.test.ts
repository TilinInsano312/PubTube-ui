import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { apiRequest } from '../../shared/api/http'
import { ACCOUNT_RESPONSE, installFakeBackend, tokenResponse } from '../publications/fakeBackend.testutil'
import { resetSessionForTests, useSession } from './useSession'

beforeEach(() => resetSessionForTests())
afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

describe('sesión de usuario del Módulo 3', () => {
  it('inicia sesión, guarda el token en memoria y lo manda como Bearer', async () => {
    const { calls } = installFakeBackend({
      'POST /api/auth/login': tokenResponse('token-ana'),
      'GET /api/auth/me': ACCOUNT_RESPONSE,
      'GET /api/publish/abc/status': { status: 200, body: {} },
    })
    const { session, signIn } = useSession()

    await signIn({ email: 'ana@example.com', password: 'clave-segura-1', remember: true })
    await apiRequest('/api/publish/abc/status')

    expect(session.status).toBe('authenticated')
    expect(session.account?.displayName).toBe('Ana Pérez')
    const login = calls.find((call) => call.path === '/api/auth/login')!
    expect(login.body).toEqual({ email: 'ana@example.com', password: 'clave-segura-1', remember: true })
    expect(login.credentials).toBe('include')
    expect(calls.at(-1)!.headers.get('authorization')).toBe('Bearer token-ana')
    expect(globalThis.localStorage.length).toBe(0)
  })

  it('recupera la sesión al abrir la app con la cookie y la cabecera CSRF', async () => {
    const { calls } = installFakeBackend({
      'POST /api/auth/refresh': tokenResponse('token-recuperado'),
      'GET /api/auth/me': ACCOUNT_RESPONSE,
    })
    const { session, restoreSession } = useSession()

    await restoreSession()

    expect(session.status).toBe('authenticated')
    const refresh = calls.find((call) => call.path === '/api/auth/refresh')!
    expect(refresh.headers.get('x-csrf-protection')).toBe('1')
    expect(refresh.credentials).toBe('include')
  })

  it('queda anónima si no hay cookie vigente', async () => {
    installFakeBackend({
      'POST /api/auth/refresh': { status: 401, body: { status: 'error', code: 'UNAUTHORIZED', message: 'Sesión vencida' } },
    })
    const { session, restoreSession } = useSession()

    await restoreSession()

    expect(session.status).toBe('anonymous')
    expect(session.account).toBeNull()
  })

  it('ante dos 401 simultáneos hace un solo refresh y repite ambas llamadas', async () => {
    let currentToken = 'token-viejo'
    const { calls } = installFakeBackend({
      'POST /api/auth/login': tokenResponse('token-viejo'),
      'GET /api/auth/me': ACCOUNT_RESPONSE,
      'POST /api/auth/refresh': () => {
        currentToken = 'token-nuevo'
        return tokenResponse('token-nuevo')
      },
      'GET /api/publish/x/status': (call) =>
        call.headers.get('authorization') === `Bearer ${currentToken}` && currentToken === 'token-nuevo'
          ? { status: 200, body: { ok: true } }
          : { status: 401, body: { status: 'error', code: 'UNAUTHORIZED', message: 'Token vencido' } },
    })
    const { signIn, withSession } = useSession()
    await signIn({ email: 'ana@example.com', password: 'clave-segura-1', remember: false })

    const results = await Promise.all([
      withSession(() => apiRequest('/api/publish/x/status')),
      withSession(() => apiRequest('/api/publish/x/status')),
    ])

    expect(results).toEqual([{ ok: true }, { ok: true }])
    expect(calls.filter((call) => call.path === '/api/auth/refresh')).toHaveLength(1)
  })

  it('al cerrar sesión llama a logout con CSRF y olvida el token', async () => {
    const { calls } = installFakeBackend({
      'POST /api/auth/login': tokenResponse('token-ana'),
      'GET /api/auth/me': ACCOUNT_RESPONSE,
      'POST /api/auth/logout': { status: 204 },
      'GET /api/publish/abc/status': { status: 200, body: {} },
    })
    const { session, signIn, signOut } = useSession()
    await signIn({ email: 'ana@example.com', password: 'clave-segura-1', remember: false })

    await signOut()
    await apiRequest('/api/publish/abc/status')

    expect(session.status).toBe('anonymous')
    expect(calls.find((call) => call.path === '/api/auth/logout')!.headers.get('x-csrf-protection')).toBe('1')
    expect(calls.at(-1)!.headers.has('authorization')).toBe(false)
  })
})
