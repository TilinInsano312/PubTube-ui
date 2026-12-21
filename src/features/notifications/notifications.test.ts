import { apiFetch } from '../../shared/api/http'
import { afterEach, expect, it, vi } from 'vitest'
import { effectScope } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { resetSessionForTests, useSession } from '../session/useSession'
import { notificationsKey, useNotifications } from './useNotifications'
import NotificationBell from './NotificationBell.vue'

const user = crypto.randomUUID()
const old = { id: crypto.randomUUID(), recipient: user, channel: 'in-app', read: true,
  created_at: new Date().toISOString(), subject: 'Anterior', body: 'Texto' }
const fresh = { ...old, id: crypto.randomUUID(), read: false, subject: 'Publicación', body: '<img src=x>' }
const frame = (item: typeof old) => 'id: ' + item.id + '\r\nevent: notification\r\ndata: ' + JSON.stringify(item) + '\r\n\r\n'
const page = (notifications = [old]) => Response.json({ status: 'ok', data: { notifications } })
const session = useSession()
const scope = () => effectScope()
let active: ReturnType<typeof scope>
let account = user
const login = () => session.signIn({ email: 'demo@example.org', password: 'test', remember: false })

async function setup(history: (url: string) => Response | Promise<Response> = () => page()) {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  vi.stubEnv('VITE_API_BASE_URL', 'http://localhost')
  account = user
  const streams = vi.fn<() => Response>()
  const fetcher = vi.fn(async (url: string, _init: RequestInit) => {
    if (url.endsWith('/stream')) return streams()
    if (url.includes('/notifications?')) return history(url)
    if (url.endsWith('/me')) return Response.json({ data: { id: account } })
    return Response.json({ access_token: 'synthetic' })
  })
  vi.stubGlobal('fetch', fetcher)
  await login()
  active = scope()
  const state = active.run(useNotifications)!
  return { state, streams, fetcher }
}

afterEach(() => {
  active.stop()
  resetSessionForTests()
  vi.useRealTimers()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

function stream(text: string) {
  return new Response(new ReadableStream({
    start(controller) {
      for (const byte of new TextEncoder().encode(text)) controller.enqueue(Uint8Array.of(byte))
      controller.close()
    },
  }), { headers: { 'Content-Type': 'text/event-stream; charset=utf-8' } })
}

it('reconcilia replay y UTF-8 fragmentado, renderiza texto y reanuda tras EOF', async () => {
  const { state, streams, fetcher } = await setup()
  streams.mockReturnValueOnce(stream(frame({ ...old, read: false }) + frame(fresh) + frame(fresh) +
    ': heartbeat\n\nevent: notification\ndata: {\n\n' + frame(old).replace('notification', 'other') +
    frame({ ...old, recipient: crypto.randomUUID() }) + frame(old).trimEnd()))
    .mockReturnValueOnce(new Response(null, { status: 400 }))
    .mockReturnValueOnce(stream(frame(old)))
  const wrapper = mount(NotificationBell, { attachTo: document.body, global: { provide: { [notificationsKey]: state } } })
  await flushPromises()
  expect(state.notice.value).toBe(fresh.subject)
  expect(state.unread.value).toBe(1)
  await wrapper.get('button').trigger('click')
  expect(wrapper.findAll('article')).toHaveLength(2)
  expect(wrapper.findAll('article.unread')).toHaveLength(1)
  expect(wrapper.get('article.unread').text()).toContain(fresh.subject)
  await wrapper.get('section').trigger('keydown', { key: 'Escape' })
  expect(wrapper.find('section').exists()).toBe(false)
  expect(document.activeElement).toBe(wrapper.get('button').element)
  await wrapper.get('button').trigger('click')
  expect(wrapper.text()).toContain(fresh.body)
  expect(wrapper.find('img').exists()).toBe(false)
  await wrapper.get("[aria-label='Cerrar notificaciones']").trigger("click")
  expect(document.activeElement).toBe(wrapper.get("button").element)
  expect(wrapper.find("section").exists()).toBe(false)
  await vi.advanceTimersByTimeAsync(1000)
  await flushPromises()
  const calls = fetcher.mock.calls.filter(([url]) => url.endsWith('/stream'))
  expect(calls.map(([, init]) => new Headers(init.headers).get('Last-Event-ID'))).toEqual([null, fresh.id, null])
  expect(new Headers(calls[0]![1].headers).get('Authorization')).toBe('Bearer synthetic')
  expect(state.notice.value).toBe('')
  account = crypto.randomUUID()
  await login()
  expect(state.items.value).toEqual([])
  expect(calls[0]![1].signal?.aborted).toBe(true)
  await session.signOut()
  expect(vi.getTimerCount()).toBe(0)
  wrapper.unmount()
})

it.each([401, 403, 429, 503])('gestiona HTTP %i', async status => {
  const { streams, state } = await setup()
  streams.mockImplementation(() => new Response(null, { status, headers: { 'Retry-After': '7' } }))
  await flushPromises()
  await vi.advanceTimersByTimeAsync(6999)
  if (status === 429) {
    expect(streams).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(1)
    expect(streams).toHaveBeenCalledTimes(2)
  } else if (status === 503) {
    await vi.advanceTimersByTimeAsync(35000)
    expect(streams).toHaveBeenCalledTimes(6)
    expect(state.stopped.value).toBe(true)
  } else {
    expect(streams).toHaveBeenCalledTimes(status === 401 ? 2 : 1)
    expect(vi.getTimerCount()).toBe(0)
  }
})

it('pagina 101 registros sin avisos y cancela la conexión abierta', async () => {
  const first = Array.from({ length: 100 }, () => ({ ...old, id: crypto.randomUUID() }))
  const { state, streams, fetcher } = await setup(url => page(url.endsWith('offset=0') ? first : [fresh]))
  streams.mockReturnValue(new Response(new ReadableStream(), { headers: { 'Content-Type': 'text/event-stream' } }))
  await flushPromises()
  expect(state.items.value).toHaveLength(101)
  expect(state.notice.value).toBe('')
  const signal = fetcher.mock.calls.at(-1)![1].signal
  expect(signal?.aborted).toBe(false)
  await session.signOut()
  expect(signal?.aborted).toBe(true)
  expect(state.items.value).toEqual([])
})

it('descarta historial pendiente al cambiar de cuenta', async () => {
  let resolve!: (value: Response) => void
  const pending = new Promise<Response>(done => { resolve = done })
  const { state, streams } = await setup(() => account === user ? pending : page([]))
  account = crypto.randomUUID()
  streams.mockReturnValue(new Response(null, { status: 403 }))
  await login()
  resolve(page())
  await flushPromises()
  expect(state.items.value).toEqual([])
  expect(streams).toHaveBeenCalledTimes(1)
})

it('una renovación tardía no restaura el Bearer ni reabre SSE tras logout', async () => {
  const { streams, fetcher, state } = await setup()
  let finish!: (response: Response) => void
  const pending = new Promise<Response>(resolve => { finish = resolve })
  streams.mockImplementationOnce(() => {
    fetcher.mockReturnValueOnce(pending)
    return new Response(null, { status: 401 })
  })
  await flushPromises()
  expect(fetcher.mock.calls.at(-1)![0]).toContain('/auth/refresh')
  await session.signOut()
  finish(Response.json({ access_token: 'stale' }))
  await flushPromises()
  expect(session.session.status).toBe('anonymous')
  expect(state.items.value).toEqual([])
  expect(streams).toHaveBeenCalledTimes(1)
  expect(vi.getTimerCount()).toBe(0)
  await apiFetch("/api/auth/me")
  const request = fetcher.mock.calls.at(-1)!
  expect(new Headers(request[1].headers).has('Authorization')).toBe(false)
})

it('recupera dos cursores inválidos separados por una entrega válida', async () => {
  const { streams, fetcher, state } = await setup()
  const latest = { ...fresh, id: crypto.randomUUID() }
  streams.mockReturnValueOnce(stream(frame(old)))
    .mockReturnValueOnce(new Response(null, { status: 400 }))
    .mockReturnValueOnce(stream(frame(fresh)))
    .mockReturnValueOnce(new Response(null, { status: 400 }))
    .mockReturnValueOnce(stream(frame(latest)))

  await flushPromises()
  await vi.advanceTimersByTimeAsync(2000)
  await flushPromises()

  const calls = fetcher.mock.calls.filter(([url]) => url.endsWith('/stream'))
  expect(calls.map(([, init]) => new Headers(init.headers).get('Last-Event-ID')))
    .toEqual([null, old.id, null, fresh.id, null])
  expect(state.items.value).toContainEqual(latest)
})
