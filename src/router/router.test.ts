import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import App from '../App.vue'
import { ACCOUNT_RESPONSE, installFakeBackend, tokenResponse } from '../features/publications/fakeBackend.testutil'
import { resetSessionForTests } from '../features/session/useSession'
import router, { safeRedirect } from './index'

beforeEach(() => resetSessionForTests())
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

describe('inicio de la app y sesión', () => {
  it.each(['login', 'register'])('redirige una sola vez al completar %s', async (mode) => {
    installFakeBackend({
      'POST /api/auth/refresh': { status: 401 },
      'POST /api/auth/register': ACCOUNT_RESPONSE,
      'POST /api/auth/login': tokenResponse('authenticated'),
      'GET /api/auth/me': ACCOUNT_RESPONSE,
    })
    await router.push({ name: mode, query: { redirect: '/?from=access' } })
    const wrapper = mount(App, { global: { plugins: [router] } })
    const replace = vi.spyOn(router, 'replace').mockResolvedValue(undefined)
    try {
      if (mode === 'register') await wrapper.get('input[autocomplete="name"]').setValue('Ana')
      await wrapper.get('input[type="email"]').setValue('ana@example.com')
      for (const field of wrapper.findAll('input[type="password"]')) await field.setValue('Example123')
      await wrapper.get('form').trigger('submit')
      await flushPromises()
      expect(replace).toHaveBeenCalledExactlyOnceWith('/?from=access')
    } finally {
      wrapper.unmount()
    }
  })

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
