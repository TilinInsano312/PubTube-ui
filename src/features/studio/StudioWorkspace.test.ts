import { afterEach, describe, expect, it, vi } from 'vitest'
import { mount, shallowMount } from '@vue/test-utils'
import * as dashboardApi from '../../api/dashboard.api'
import StudioWorkspace from './StudioWorkspace.vue'

describe('navegación de PubTube Studio', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('carga el panel bajo demanda y conecta su menú sin repetir la consulta', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }))
    const request = vi.spyOn(dashboardApi, 'getDashboardCounts').mockRejectedValue(new Error('Sin conexión'))
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('Sin conexión')))
    const wrapper = mount(StudioWorkspace, {
      global: { stubs: { LibraryScreen: true } },
      slots: { activity: '<span data-test="activity">Actividad</span>' },
    })
    const panel = wrapper.get('[aria-label="Panel Módulo 4"]')
    expect(request).not.toHaveBeenCalled()
    expect(wrapper.find('[data-test="activity"]').exists()).toBe(false)
    await panel.trigger('click')
    expect(request).toHaveBeenCalledTimes(1)
    expect(wrapper.get('.app-shell [aria-label="Ajustes"]').attributes('disabled')).toBeDefined()
    await wrapper.get('.app-shell [aria-label="Actividad"]').trigger('click')
    expect(wrapper.get('[data-test="activity"]').isVisible()).toBe(true)
    await wrapper.get('.module4-toolbar button').trigger('click')
    expect(panel.isVisible()).toBe(true)
    await panel.trigger('click')
    expect(request).toHaveBeenCalledTimes(1)
    await wrapper.get('.app-shell [aria-label="Biblioteca"]').trigger('click')
    expect(wrapper.get('.studio-content').attributes('aria-label')).toBe('Biblioteca')
    expect(panel.isVisible()).toBe(true)
    wrapper.unmount()
  })

  it('habilita Actividad y conserva el retorno a la biblioteca', async () => {
    const wrapper = shallowMount(StudioWorkspace, {
      slots: { activity: '<span data-test="timeline-slot">Timeline</span>' },
    })
    const activityButton = wrapper.find('button[aria-label="Actividad"]')

    expect(activityButton.exists()).toBe(true)
    expect(activityButton.attributes('disabled')).toBeUndefined()

    await activityButton.trigger('click')
    expect(wrapper.find('[data-test="timeline-slot"]').exists()).toBe(true)
    expect(wrapper.find('[aria-label="Actividad"]').classes()).toContain('active')

    await wrapper.find('button[aria-label="Biblioteca"]').trigger('click')
    expect(wrapper.find('[aria-label="Biblioteca"]').classes()).toContain('active')
    expect(wrapper.find('[aria-label="Actividad"]').classes()).not.toContain('active')
  })
})
