import { afterEach, expect, it, vi } from 'vitest'
import { ACCOUNT_RESPONSE, installFakeBackend, tokenResponse } from '../../publications/fakeBackend.testutil'
import { resetSessionForTests, useSession } from '../../session/useSession'
import { getContentHistory } from './content.api'

afterEach(() => {
  resetSessionForTests()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

it('repite la lectura de M1 con la sesión renovada', async () => {
  const { calls } = installFakeBackend({
    'POST /api/auth/login': tokenResponse('anterior'),
    'GET /api/auth/me': ACCOUNT_RESPONSE,
    'POST /api/auth/refresh': tokenResponse('nuevo'),
    'GET /api/content/abc/history': [{ status: 401 }, { status: 200, body: { contentId: 'abc' } }],
  })
  await useSession().signIn({ email: 'ana@example.com', password: 'clave-segura-1', remember: false })
  await expect(getContentHistory('abc')).resolves.toMatchObject({ contentId: 'abc' })
  expect(calls.at(-1)?.headers.get('authorization')).toBe('Bearer nuevo')
})
