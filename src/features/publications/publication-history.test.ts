import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { ACCOUNT, ACCOUNT_RESPONSE, installFakeBackend, tokenResponse } from './fakeBackend.testutil'
import { resetSessionForTests, useSession } from '../session/useSession'
import DashboardView from '../dashboard/DashboardView.vue'
import { rememberReference, rememberedReferences } from '../timeline/api/activity-history'
import TimelineView from '../timeline/ui/TimelineView.vue'
import { MockActivitySource } from '../timeline/api/activity-source'

const reference = '00112233-4455-4677-8899-aabbccddeeff'
const row = {
  publishId: 'p1', ownerId: ACCOUNT.id, state: 'pending', contentId: 'video-1', version: 1,
  scheduleAt: '2026-12-21T20:00:00-03:00', correlationId: reference, updatedAt: '2026-12-15T00:00:00Z',
}
const totals = { status: 'ok', data: { scheduled: 0, published: 1, failed: 0 } }
const page = { items: [row], hasMore: false, nextCursor: 'last' }
const event = { id: 'e1', type: 'm3.publish.scheduled', version: 1, correlationId: reference,
  source: 'module-3', timestamp: row.updatedAt, payload: { contentId: row.contentId } }

beforeEach(async () => {
  installFakeBackend({ 'POST /api/auth/refresh': tokenResponse('test'), 'GET /api/auth/me': ACCOUNT_RESPONSE })
  await useSession().restoreSession()
  vi.stubEnv('VITE_API_BASE_URL', '/')
})
afterEach(() => {
  sessionStorage.clear()
  resetSessionForTests()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

function dashboard() {
  return mount({ components: { DashboardView }, template: '<KeepAlive><DashboardView /></KeepAlive>' })
}

it('completa los totales con todas las páginas, última versión y filtros sobre la fecha programada UTC', async () => {
  const fetch = vi.fn(async (path: string) => {
    const url = new URL(path, 'https://example.org')
    if (url.pathname === '/api/dashboard') return Response.json(totals)
    if (url.searchParams.has('cursor')) return Response.json({ ...page, items: [
      { ...row, version: 2, state: 'published' },
      { ...row, publishId: 'p2', contentId: 'fuera', scheduleAt: '2026-12-21T22:00:00-03:00' },
    ] })
    return Response.json({ ...page, hasMore: true, nextCursor: '+/=' })
  })
  vi.stubGlobal('fetch', fetch)
  const wrapper = dashboard()
  await flushPromises()
  await wrapper.get('#dashboard-date-to').setValue('2026-12-21')
  await wrapper.findAll('button').find(b => b.text() === 'Aplicar')!.trigger('click')
  await flushPromises()
  expect(wrapper.get('tbody').text()).toContain('video-1')
  expect(wrapper.get('tbody').text()).toContain('Publicada')
  expect(wrapper.findAll('tbody tr')).toHaveLength(1)
  expect(fetch.mock.calls.at(-1)?.[0]).toContain('cursor=%2B%2F%3D')
  expect(fetch.mock.calls.at(-1)?.[0]).toContain('ownerId=' + ACCOUNT.id)
  expect(fetch.mock.calls.at(-1)?.[0]).not.toContain('to=')
  wrapper.unmount()
})

it.each([
  { ...page, items: [{ ...row, ownerId: 'otra-cuenta' }] },
  { ...page, hasMore: true },
])('conserva los totales sin mostrar datos ajenos ni páginas incompletas', async invalid => {
  const fetch = vi.fn(async (url: string) => Response.json(url.startsWith('/api/dashboard') ? totals : invalid))
  vi.stubGlobal('fetch', fetch)
  const wrapper = dashboard()
  await flushPromises()
  expect(wrapper.find('.kpi-summary').exists()).toBe(true)
  expect(wrapper.text()).toContain('Detalle de publicaciones no disponible')
  expect(wrapper.text()).not.toContain(row.contentId)
  expect(fetch.mock.calls.length).toBeLessThanOrEqual(3)
  wrapper.unmount()
})

it('consulta el historial si la primera página viene vacía con totales positivos', async () => {
  vi.stubGlobal('fetch', vi.fn(async (url: string) => Response.json(url.startsWith('/api/dashboard')
    ? { status: 'ok', data: { scheduled: 1, published: 0, failed: 0, items: [], limit: 50, offset: 0 } }
    : page)))
  const wrapper = dashboard()
  await flushPromises()
  expect(wrapper.get('tbody').text()).toContain(row.contentId)
  wrapper.unmount()
})

it('muestra dos programadas y dos publicadas, excluye otros estados y aplica la pestaña', async () => {
  const states = ['pending', 'published', 'pending', 'published', 'publishing', 'cancelled']
  const items = states.map((state, i) => ({ ...row, state, publishId: 'pub-' + i }))
  vi.stubGlobal('fetch', vi.fn(async (url: string) => Response.json(url.startsWith('/api/dashboard')
    ? { status: 'ok', data: { scheduled: url.includes('state=published') ? 0 : 2, published: 2, failed: 0 } }
    : { ...page, items })))
  const wrapper = dashboard()
  await flushPromises()
  expect(wrapper.findAll('tbody tr')).toHaveLength(4)
  await wrapper.findAll('[role=tab]').find(tab => tab.text().startsWith('Publicadas'))!.trigger('click')
  await flushPromises()
  expect(wrapper.findAll('tbody tr')).toHaveLength(2)
  expect(wrapper.get('tbody').text()).not.toContain('Programada')
  wrapper.unmount()
})

it('recupera referencias de esta cuenta sin exponer las de otra ni depender del listado', async () => {
  rememberReference(ACCOUNT.id, reference)
  rememberReference(ACCOUNT.id, 'inválida')
  rememberReference('otra', '11111111-1111-4111-8111-111111111111')
  expect(rememberedReferences(ACCOUNT.id)).toEqual([reference])
  const fetch = vi.fn(async (url: string) => url.startsWith('/api/publish')
    ? new Response('{}', { status: 503 })
    : Response.json({ correlationId: reference, events: [{ ...event, type: 'm1.metadata.updated' }] }))
  vi.stubGlobal('fetch', fetch)
  const source = new MockActivitySource({ initialDelay: 0, followUpEvent: null })
  const wrapper = mount(TimelineView, { props: { source, active: false } })
  expect(fetch).not.toHaveBeenCalled()
  await wrapper.setProps({ active: true })
  await flushPromises()
  expect(fetch.mock.calls.map(call => call[0]).slice(1)).toEqual(['/api/events/' + reference])
  expect(wrapper.get('[data-event-id="e1"]').text()).toContain('Metadatos actualizados')
  wrapper.unmount()
})

it('recupera eventos anteriores, normaliza el tipo y no duplica el evento en directo', async () => {
  const source = new MockActivitySource({ initialDelay: 0, followUpEvent: null })
  const fetch = vi.fn(async (url: string) => Response.json(url.startsWith('/api/publish') ? page :
    { correlationId: reference, events: [event] }))
  vi.stubGlobal('fetch', fetch)
  const wrapper = mount(TimelineView, { props: { source, active: true } })
  await flushPromises()
  expect(wrapper.get('[data-event-id="e1"]').text()).toContain('Publicación programada')
  source.emit({ ...event, causationId: null })
  await wrapper.vm.$nextTick()
  expect(wrapper.findAll('[data-event-id="e1"]')).toHaveLength(1)
  wrapper.unmount()
})
