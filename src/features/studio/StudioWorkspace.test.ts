import { describe, expect, it } from 'vitest'
import { shallowMount } from '@vue/test-utils'
import StudioWorkspace from './StudioWorkspace.vue'

describe('navegación de PubTube Studio', () => {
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
