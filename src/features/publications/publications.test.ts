import { effectScope } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { resetSessionForTests, useSession } from '../session/useSession'
import { ACCOUNT_RESPONSE, installFakeBackend, tokenResponse, type FakeResponse } from './fakeBackend.testutil'
import { getModuleHealth, publicationErrorMessage, schedulePublication } from './publications.api'
import type { PublicationStatus } from './publications.types'
import { isPastInZone, toScheduleAt, wallClockIn } from './time'
import { nextPollDelay, usePublicationStatus } from './usePublicationStatus'

const SESSION_ROUTES = {
  'POST /api/auth/login': tokenResponse('token-ana'),
  'GET /api/auth/me': ACCOUNT_RESPONSE,
}

function status(state: PublicationStatus['state'], extra: Partial<PublicationStatus> = {}): FakeResponse {
  return {
    status: 200,
    body: {
      publishId: 'pub-1',
      state,
      scheduleAt: '2026-12-05T15:00:00Z',
      timezone: 'America/Santiago',
      attempts: 0,
      youtubeVideoId: null,
      lastError: null,
      correlationId: 'corr-1',
      ...extra,
    },
  }
}

async function login(): Promise<void> {
  await useSession().signIn({ email: 'ana@example.com', password: 'clave-segura-1', remember: false })
}

beforeEach(() => resetSessionForTests())
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

describe('API de publicaciones del Módulo 3', () => {
  it('programa con el cuerpo exacto del contrato y el JWT de la sesión', async () => {
    const { calls } = installFakeBackend({
      ...SESSION_ROUTES,
      'POST /api/publish/schedule': {
        status: 202,
        body: { publishId: 'pub-1', state: 'pending', scheduleAt: '2026-12-05T21:30:00Z', timezone: 'America/Santiago', correlationId: 'corr-1' },
      },
    })
    await login()

    const response = await schedulePublication({ contentId: 'c-0001', scheduleAt: '2026-12-05T18:30:00', timezone: 'America/Santiago' })

    const call = calls.find((entry) => entry.path === '/api/publish/schedule')!
    expect(call.body).toEqual({ contentId: 'c-0001', scheduleAt: '2026-12-05T18:30:00', timezone: 'America/Santiago' })
    expect(call.headers.get('authorization')).toBe('Bearer token-ana')
    expect(call.headers.get('content-type')).toBe('application/json')
    expect(response.publishId).toBe('pub-1')
  })

  it('muestra el motivo de SCHEDULE_CONFLICT que envía el Módulo 3', async () => {
    installFakeBackend({
      ...SESSION_ROUTES,
      'POST /api/publish/schedule': {
        status: 409,
        body: { status: 'error', code: 'SCHEDULE_CONFLICT', message: 'El contenido c-0001 ya tiene una publicación programada.' },
      },
    })
    await login()

    const error = await schedulePublication({ contentId: 'c-0001', scheduleAt: '2026-12-05T18:30:00', timezone: 'UTC' }).catch((caught) => caught)

    expect(error.code).toBe('SCHEDULE_CONFLICT')
    expect(publicationErrorMessage(error)).toBe('El contenido c-0001 ya tiene una publicación programada.')
  })

  it('lee la salud del módulo desde /api/publish/health', async () => {
    installFakeBackend({
      ...SESSION_ROUTES,
      'GET /api/publish/health': { status: 200, body: { status: 'ok', data: { publisherMode: 'mock', schedulerRunning: true, pendingJobs: 2 } } },
    })
    await login()

    await expect(getModuleHealth()).resolves.toMatchObject({ publisherMode: 'mock', schedulerRunning: true, pendingJobs: 2 })
  })
})

describe('seguimiento con consultas periódicas', () => {
  const options = { fastMs: 3_000, slowMs: 30_000, imminentMs: 120_000 }
  const now = Date.parse('2026-12-05T15:00:00Z')
  const base = (body: FakeResponse) => body.body as PublicationStatus

  it('reintenta una sola vez por acción y reactiva el seguimiento tras el 202', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const { calls } = installFakeBackend({
      ...SESSION_ROUTES,
      'GET /api/publish/pub-1/status': [status('failed', { attempts: 1 }), status('published', { attempts: 2 })],
      'POST /api/publish/pub-1/now': { ...status('pending', { attempts: 1 }), status: 202 },
    })
    await login()
    const scope = effectScope()
    const tracker = scope.run(() => usePublicationStatus())!
    await tracker.track('pub-1')
    await Promise.all([tracker.retry(), tracker.retry()])
    expect(calls.filter(call => call.path.endsWith('/now'))).toHaveLength(1)
    expect(calls.at(-1)?.headers.get('authorization')).toBe('Bearer token-ana')
    expect(tracker.status.value?.state).toBe('pending')
    expect(tracker.polling.value).toBe(true)
    await vi.advanceTimersByTimeAsync(3_000)
    expect(tracker.status.value?.state).toBe('published')
    expect(tracker.polling.value).toBe(false)
    scope.stop()
  })

  it('consulta rápido si la hora está cerca o publicando, lento si falta o hay reintento, y nunca en estado final', () => {
    expect(nextPollDelay(base(status('pending', { scheduleAt: '2026-12-05T15:01:00Z' })), now, options)).toBe(3_000)
    expect(nextPollDelay(base(status('pending', { scheduleAt: '2026-12-05T18:00:00Z' })), now, options)).toBe(30_000)
    expect(nextPollDelay(base(status('pending', { attempts: 1 })), now, options)).toBe(30_000)
    expect(nextPollDelay(base(status('publishing')), now, options)).toBe(3_000)
    expect(nextPollDelay(base(status('published')), now, options)).toBeNull()
    expect(nextPollDelay(base(status('failed')), now, options)).toBeNull()
  })

  it('sigue la publicación hasta published y deja de consultar', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
    vi.setSystemTime(new Date('2026-12-05T15:00:00Z'))
    const { calls } = installFakeBackend({
      ...SESSION_ROUTES,
      'GET /api/publish/pub-1/status': [status('pending'), status('publishing'), status('published', { youtubeVideoId: 'yt-123' })],
    })
    await login()
    const scope = effectScope()
    const tracker = scope.run(() => usePublicationStatus())!

    await tracker.track('pub-1')
    expect(tracker.status.value?.state).toBe('pending')
    await vi.advanceTimersByTimeAsync(3_000)
    expect(tracker.status.value?.state).toBe('publishing')
    await vi.advanceTimersByTimeAsync(3_000)
    expect(tracker.status.value?.state).toBe('published')
    expect(tracker.status.value?.youtubeVideoId).toBe('yt-123')
    expect(tracker.polling.value).toBe(false)

    await vi.advanceTimersByTimeAsync(60_000)
    expect(calls.filter((call) => call.path === '/api/publish/pub-1/status')).toHaveLength(3)
    scope.stop()
  })

  it('no sigue consultando una publicación que no es de la cuenta (404)', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const { calls } = installFakeBackend({
      ...SESSION_ROUTES,
      'GET /api/publish/ajena/status': { status: 404, body: { status: 'error', code: 'CONTENT_NOT_FOUND', message: 'Publicación no encontrada' } },
    })
    await login()
    const scope = effectScope()
    const tracker = scope.run(() => usePublicationStatus())!

    await tracker.track('ajena')
    await vi.advanceTimersByTimeAsync(120_000)

    expect(tracker.errorMessage.value).toBe('No existe una publicación con ese ID entre las tuyas.')
    expect(tracker.polling.value).toBe(false)
    expect(calls.filter((call) => call.path === '/api/publish/ajena/status')).toHaveLength(1)
    scope.stop()
  })
})

describe('fecha y zona horaria', () => {
  it('envía la hora de pared sin offset para que el Módulo 3 la interprete en la zona elegida', () => {
    expect(toScheduleAt({ date: '2026-12-05', time: '18:30' })).toBe('2026-12-05T18:30:00')
  })

  it('calcula la hora de pared en otra zona y detecta horas pasadas', () => {
    const instant = new Date('2026-12-05T15:00:00Z')
    expect(wallClockIn('UTC', instant)).toEqual({ date: '2026-12-05', time: '15:00' })
    expect(wallClockIn('America/Santiago', instant)).toEqual({ date: '2026-12-05', time: '12:00' })
    expect(isPastInZone({ date: '2026-12-05', time: '11:59' }, 'America/Santiago', instant)).toBe(true)
    expect(isPastInZone({ date: '2026-12-05', time: '12:01' }, 'America/Santiago', instant)).toBe(false)
  })
})
