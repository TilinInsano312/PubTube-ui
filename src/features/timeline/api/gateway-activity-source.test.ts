import { afterEach, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { ACCOUNT_RESPONSE, installFakeBackend, tokenResponse } from '../../publications/fakeBackend.testutil'
import { resetSessionForTests, useSession } from '../../session/useSession'
import TimelineView from '../ui/TimelineView.vue'
import { createGatewayActivitySource } from './gateway-activity-source'

afterEach(() => {
  resetSessionForTests()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

it('abre SSE con Bearer, valida los mensajes y reanuda desde el último evento', async () => {
  installFakeBackend({
    'POST /api/auth/refresh': tokenResponse('live'),
    'GET /api/auth/me': ACCOUNT_RESPONSE,
  })
  await useSession().restoreSession()
  vi.useFakeTimers()
  const item = { type: 'video.uploaded', id: 'e1', source: 'module1', version: 1,
    timestamp: '2026-01-01T12:00:00Z', correlationId: 'c1' }
  const frame = 'retry: 1500\n\n: heartbeat\n\ndata: invalid\n\nid: e1\nevent: video.uploaded\ndata: ' +
    JSON.stringify(item) + '\n\n'
  const headers = { 'content-type': 'text/event-stream; charset=utf-8' }
  const fetchMock = vi.fn<typeof fetch>()
    .mockResolvedValueOnce(new Response(frame, { headers }))
    .mockResolvedValueOnce(new Response('', { headers }))
  vi.stubGlobal('fetch', fetchMock)
  const observer = { onEvents: vi.fn(), onState: vi.fn(), onError: vi.fn() }
  const subscription = createGatewayActivitySource().subscribe(observer)
  await flushPromises()
  expect(observer.onEvents).toHaveBeenCalledExactlyOnceWith([{ ...item, causationId: null }])
  expect(fetchMock.mock.calls[0][0]).toBe('http://localhost:5173/api/events/stream')
  expect(new Headers(fetchMock.mock.calls[0][1]?.headers).get('authorization')).toBe('Bearer live')
  await vi.advanceTimersByTimeAsync(1500)
  expect(new Headers(fetchMock.mock.calls[1][1]?.headers).get('Last-Event-ID')).toBe('e1')
  subscription.close()
  await vi.advanceTimersByTimeAsync(5000)
  expect(fetchMock).toHaveBeenCalledTimes(2)
})

it('muestra el 503 del Gateway sin actividad simulada y permite reintentar', async () => {
  vi.stubEnv('VITE_API_BASE_URL', 'https://gateway.test')
  const fetchMock = vi.fn().mockImplementation(() => Promise.resolve(new Response(null, { status: 503 })))
  vi.stubGlobal('fetch', fetchMock)
  const wrapper = mount(TimelineView)
  await flushPromises()
  expect(wrapper.get('[role="alert"]').text()).toContain('Gateway')
  expect(wrapper.text()).toContain('Desconectado')
  expect(wrapper.find('[data-event-id]').exists()).toBe(false)
  await wrapper.get('[role="alert"] button').trigger('click')
  await flushPromises()
  expect(fetchMock).toHaveBeenCalledTimes(2)
  wrapper.unmount()
})
