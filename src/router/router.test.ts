import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ACCOUNT_RESPONSE, installFakeBackend, tokenResponse } from '../features/publications/fakeBackend.testutil'
import { resetSessionForTests } from '../features/session/useSession'
import router, { safeRedirect } from './index'

beforeEach(() => resetSessionForTests())
afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

describe('inicio de la app y sesión', () => {
  it('sin sesión, entrar al Studio lleva a la pantalla de login', async () => {
    installFakeBackend({
      'POST /api/auth/refresh': { status: 401, body: { status: 'error', code: 'UNAUTHORIZED', message: 'Sesión vencida' } },
    })

    await router.push('/')

    expect(router.currentRoute.value.name).toBe('login')
  })

  it('con la cookie vigente, las pantallas de acceso llevan directo al Studio', async () => {
    installFakeBackend({
      'POST /api/auth/refresh': tokenResponse('token-recuperado'),
      'GET /api/auth/me': ACCOUNT_RESPONSE,
    })

    await router.push('/register')

    expect(router.currentRoute.value.name).toBe('studio')
  })

  it('solo vuelve a rutas internas después del login', () => {
    expect(safeRedirect('/')).toBe('/')
    expect(safeRedirect('//otro-sitio.com')).toBe('/')
    expect(safeRedirect('https://otro-sitio.com')).toBe('/')
    expect(safeRedirect(undefined)).toBe('/')
  })
})
