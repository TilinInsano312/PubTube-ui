import { afterEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import * as dashboardApi from '../../api/dashboard.api'
import StudioWorkspace from './StudioWorkspace.vue'

describe('navegación de PubTube Studio', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('inicia en el dashboard y conecta su menú y actualiza al regresar', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }))
    const request = vi.spyOn(dashboardApi, 'getDashboardCounts').mockRejectedValue(new Error('Sin conexión'))
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('Sin conexión')))
    const wrapper = mount(StudioWorkspace, {
      global: { stubs: { LibraryScreen: true } },
      attachTo: document.body,
      slots: { activity: '<span data-test="activity">Actividad</span>' },
    })
    const panel = wrapper.get('[aria-label="Dashboard"]')
    const rail = wrapper.get('.navigation-rail').element
    expect(wrapper.get('[aria-current="page"]').attributes('aria-label')).toBe('Dashboard')
    expect(request).toHaveBeenCalledTimes(1)
    expect(wrapper.find('library-screen-stub').exists()).toBe(false)
    expect(wrapper.get('[data-test="activity"]').isVisible()).toBe(false)
    await wrapper.get('[aria-label="Publicaciones"]').trigger('click')
    expect(wrapper.get('[aria-current="page"]').attributes('aria-label')).toBe('Publicaciones')
    await panel.trigger('click')
    expect(request).toHaveBeenCalledTimes(2)
    expect(wrapper.get('.navigation-rail').element).toBe(rail)
    expect(wrapper.get('[aria-current="page"]').attributes('aria-label')).toBe('Dashboard')
    expect(wrapper.get('.app-shell [aria-label="Ajustes"]').attributes('disabled')).toBeDefined()
    await wrapper.get('.app-shell [aria-label="Actividad"]').trigger('click')
    expect(wrapper.get('[data-test="activity"]').isVisible()).toBe(true)
    expect(wrapper.get('.navigation-rail').element).toBe(rail)
    expect(wrapper.get('[aria-current="page"]').attributes('aria-label')).toBe('Actividad')
    await wrapper.get('[aria-label="Biblioteca"]').trigger('click')
    expect(panel.isVisible()).toBe(true)
    await panel.trigger('click')
    expect(request).toHaveBeenCalledTimes(3)
    await wrapper.get('.app-shell [aria-label="Biblioteca"]').trigger('click')
    expect(wrapper.get('.studio-content').attributes('aria-label')).toBe('Biblioteca')
    expect(panel.isVisible()).toBe(true)
    wrapper.unmount()
  })

  it('cierra el menú móvil y conserva la carga al volver desde Actividad', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() }))
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('Sin conexión')))
    const wrapper = mount(StudioWorkspace, {
      global: { stubs: { LibraryScreen: true, UploadScreen: true } },
    })
    await wrapper.get('[aria-label="Abrir navegación"]').trigger('click')
    await wrapper.get('[aria-label="Biblioteca"]').trigger('click')
    await wrapper.get('.action-label').trigger('click')
    const upload = wrapper.get('upload-screen-stub').element
    for (const label of ['Actividad', 'Biblioteca']) {
      await wrapper.get('[aria-label="Abrir navegación"]').trigger('click')
      expect(wrapper.find('.app-shell__overlay').exists()).toBe(true)
      await wrapper.get(`[aria-label="${label}"]`).trigger('click')
      expect(wrapper.find('.app-shell__overlay').exists()).toBe(false)
      expect(wrapper.get('[aria-current="page"]').attributes('aria-label')).toBe(label)
    }
    expect(wrapper.get('upload-screen-stub').element).toBe(upload)
    expect(wrapper.get('.studio-content').isVisible()).toBe(true)
    wrapper.unmount()
  })
})
