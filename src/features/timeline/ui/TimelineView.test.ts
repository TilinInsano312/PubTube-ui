import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { MockActivitySource } from '../api/activity-source'
import type { ActivityEnvelope } from '../model/activity'
import TimelineView from './TimelineView.vue'

function followUp(): ActivityEnvelope {
  return {
    id: 'activity-late-404',
    type: 'publish.completed',
    version: 1,
    timestamp: '2026-12-08T20:00:00.000Z',
    correlationId: 'corr-demo-101',
    causationId: 'activity-scheduled-101',
    source: 'test',
    payload: { contentId: 'content-101', publishedAt: '2026-12-08T20:00:00.000Z' },
  }
}

describe('TimelineView', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
    vi.useRealTimers()
  })

  it('renderiza grupos, aplica filtros locales y conserva el filtro al volver del detalle', async () => {
    vi.useFakeTimers()
    vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined)
    const source = new MockActivitySource({ initialDelay: 0, followUpEvent: null })
    const wrapper = mount(TimelineView, { props: { source } })
    vi.runOnlyPendingTimers()
    await wrapper.vm.$nextTick()

    expect(wrapper.text()).toContain('Historial de actividad')
    expect(wrapper.text()).toContain('Introducción a PubTube')
    expect(wrapper.text()).toContain('corr-demo-101')

    await wrapper.find('#activity-type').setValue('publish.failed')
    expect(wrapper.text()).toContain('Publicación fallida')
    expect(wrapper.text()).not.toContain('Introducción a PubTube')

    await wrapper.find('[data-event-id="activity-failed-202"]').trigger('click')
    expect(wrapper.text()).toContain('Consulta de solo lectura')
    expect(wrapper.text()).toContain('Se alcanzó la cuota de la plataforma de publicación.')
    expect(wrapper.text()).not.toContain('rawPayload')

    await wrapper.findAll('button').find((button) => button.text().includes('Volver al historial'))?.trigger('click')
    expect(wrapper.find('#activity-type').element).toHaveProperty('value', 'publish.failed')
    source.close()
  })

  it('acumula una llegada nueva durante la lectura y la incorpora al pulsar Ver actividad nueva', async () => {
    vi.useFakeTimers()
    vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined)
    const source = new MockActivitySource({ initialDelay: 0, followUpEvent: null })
    const wrapper = mount(TimelineView, { props: { source } })
    vi.runOnlyPendingTimers()
    await wrapper.vm.$nextTick()

    const list = wrapper.find('.timeline-view__list')
    Object.defineProperty(list.element, 'scrollTop', { value: 100, writable: true })
    await list.trigger('scroll')
    source.emit(followUp())
    await wrapper.vm.$nextTick()

    expect(wrapper.text()).toContain('Hay 1 actividad nueva')
    expect(wrapper.find('[data-event-id="activity-late-404"]').exists()).toBe(false)

    await wrapper.get('.timeline-view__new button').trigger('click')
    expect(wrapper.find('[data-event-id="activity-late-404"]').exists()).toBe(true)
    expect(wrapper.text()).not.toContain('Hay 1 actividad nueva')
    source.close()
  })

  it('conserva filas ante una desconexión y muestra una recuperación explícita', async () => {
    const source = new MockActivitySource({ initialDelay: 0, followUpEvent: null })
    const wrapper = mount(TimelineView, { props: { source } })
    await new Promise((resolve) => setTimeout(resolve, 0))
    await wrapper.vm.$nextTick()

    source.fail()
    await wrapper.vm.$nextTick()
    expect(wrapper.text()).toContain('La conexión se interrumpió')
    expect(wrapper.text()).toContain('Introducción a PubTube')
    expect(wrapper.text()).toContain('Reintentar')
    source.close()
  })

  it('abre el historial desde el seguimiento y permite volver a consultar la misma referencia', async () => {
    const reference = '00112233-4455-4677-8899-aabbccddeeff'
    const source = new MockActivitySource({ initialDelay: 0, followUpEvent: null })
    const fetch = vi.fn(async () => new Response(JSON.stringify({ correlationId: reference, events: [] })))
    vi.stubGlobal('fetch', fetch)
    vi.stubEnv('VITE_API_BASE_URL', '/')
    const wrapper = mount(TimelineView, { props: { source, historyQuery: { reference } } })
    await flushPromises()
    expect(fetch.mock.calls[0]).toContain(`/api/events/${reference}`)
    await wrapper.setProps({ historyQuery: { reference } })
    await flushPromises()
    expect(fetch).toHaveBeenCalledTimes(2)
    wrapper.unmount()
    source.close()
  })

  it('consulta el historial, ordena los eventos y elimina duplicados del SSE', async () => {
    const reference = '00112233-4455-4677-8899-aabbccddeeff'
    const later = { ...followUp(), correlationId: reference }
    const earlier = { ...later, id: 'earlier-event', timestamp: '2026-12-08T19:00:00Z' }
    const fetch = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      correlationId: reference,
      events: [later, { ...earlier, correlationId: undefined, correlation_id: reference }],
    })))
    vi.stubGlobal('fetch', fetch)
    vi.stubEnv('VITE_API_BASE_URL', '/')
    const source = new MockActivitySource({ initialDelay: 0, followUpEvent: null })
    const wrapper = mount(TimelineView, { props: { source } })
    const toggle = wrapper.get('[aria-controls="reference-panel"]')
    expect(toggle.attributes('aria-expanded')).toBe('false')
    await toggle.trigger('click')
    expect(toggle.attributes('aria-expanded')).toBe('true')
    await wrapper.get('#activity-history-reference').setValue(reference.toUpperCase())
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(fetch.mock.calls[0][0]).toBe(`/api/events/${reference}`)
    source.emit(later)
    await wrapper.vm.$nextTick()
    expect(wrapper.findAll('[data-event-id]').map((row) => row.attributes('data-event-id')))
      .toEqual([earlier.id, later.id])
    wrapper.unmount()
    source.close()
  })

  it.each([
    [404, 'No se encontraron eventos para esta referencia.'],
    [403, 'No se encontraron eventos para esta referencia.'],
    [503, 'El historial no está disponible. Intenta de nuevo.'],
  ])('maneja HTTP %s sin detener el SSE', async (status, message) => {
    const reference = '00112233-4455-4677-8899-aabbccddeeff'
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{}', { status })))
    vi.stubEnv('VITE_API_BASE_URL', '/')
    const source = new MockActivitySource({ initialDelay: 0, followUpEvent: null })
    const wrapper = mount(TimelineView, { props: { source } })
    await new Promise((resolve) => setTimeout(resolve, 0))
    await wrapper.get('#activity-history-reference').setValue(reference)
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(wrapper.text()).toContain(message)
    const liveEvent = { ...followUp(), correlationId: reference }
    source.emit(liveEvent)
    await wrapper.vm.$nextTick()
    expect(wrapper.find(`[data-event-id="${liveEvent.id}"]`).exists()).toBe(true)
    wrapper.unmount()
    source.close()
  })

})
