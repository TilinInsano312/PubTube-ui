import { afterEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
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
})
