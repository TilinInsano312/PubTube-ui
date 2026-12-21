import { afterEach, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import DashboardView from './DashboardView.vue'

function reply(data: object, status = 200): Response {
  return new Response(JSON.stringify(data), { status })
}

function row(id: string) {
  return { publication_id: id, content_id: `content-${id}`, state: 'scheduled', scheduled_at: '2026-12-17T12:00:00Z' }
}

function mountDashboard(fetch: ReturnType<typeof vi.fn>) {
  vi.stubGlobal('fetch', fetch)
  vi.stubEnv('VITE_API_BASE_URL', '/')
  return mount({ components: { DashboardView }, template: '<KeepAlive><DashboardView /></KeepAlive>' })
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

it('consulta filas, pagina y reinicia el offset al cambiar el estado o las fechas', async () => {
  const fetch = vi.fn(async (url: string) => {
    const query = new URL(url, 'http://localhost').searchParams
    const offset = Number(query.get('offset'))
    const filtered = query.has('state') || query.has('from')
    return reply({
      status: 'ok',
      data: {
        scheduled: filtered ? 1 : 51, published: 0, failed: 0, limit: 50, offset,
        items: offset ? [row('51')] : Array.from({ length: filtered ? 1 : 50 }, (_, index) => row(String(index + 1))),
      },
    })
  })
  const wrapper = mountDashboard(fetch)
  await flushPromises()
  expect(wrapper.findAll('tbody tr')).toHaveLength(50)
  expect(wrapper.text()).toContain('1–50 de 51')
  await wrapper.findAll('button').find(button => button.text() === 'Siguiente')!.trigger('click')
  await flushPromises()
  expect(wrapper.get('tbody').text()).toContain('content-51')
  expect(wrapper.text()).toContain('51–51 de 51')
  await wrapper.get('tbody button').trigger('click')
  expect(wrapper.getComponent(DashboardView).emitted('track')).toEqual([['51']])
  expect(wrapper.get('time').text()).toContain('17/12/2026')
  await wrapper.findAll('[role=tab]').find(tab => tab.text().startsWith('Programadas'))!.trigger('click')
  await flushPromises()
  expect(fetch.mock.calls.at(-1)?.[0]).toContain('state=scheduled&limit=50&offset=0')
  expect(wrapper.findAll('tbody tr')).toHaveLength(1)
  await wrapper.get('#dashboard-date-from').setValue('2026-12-17')
  await wrapper.findAll('button').find(button => button.text() === 'Aplicar')!.trigger('click')
  await flushPromises()
  expect(fetch.mock.calls.at(-1)?.[0]).toContain('from=2026-12-17')
  wrapper.unmount()
})

it.each([
  [{ status: 'ok', data: { scheduled: 0, published: 0, failed: 0, items: [], limit: 50, offset: 0 } }, 200, 'No hay publicaciones en este período.', true],
  [{ status: 'ok', data: { scheduled: 1, published: 0, failed: 0 } }, 200, 'Detalle de publicaciones no disponible', true],
  [{ status: 'error', code: 'DASHBOARD_NOT_SYNCHRONIZED', syncStatus: 'unsynchronized' }, 503, 'Dashboard pendiente de sincronización', false],
] as const)('distingue filas vacías, solo totales y falta de sincronización', async (payload, status, message, showsCounts) => {
  const wrapper = mountDashboard(vi.fn().mockResolvedValue(reply(payload, status)))
  await flushPromises()
  expect(wrapper.text()).toContain(message)
  if (message === 'Detalle de publicaciones no disponible') {
    await wrapper.get('.publication-table__empty button').trigger('click')
    expect(wrapper.getComponent(DashboardView).emitted('track')).toEqual([[null]])
  }
  expect(wrapper.find('.kpi-summary').exists()).toBe(showsCounts)
  wrapper.unmount()
})
