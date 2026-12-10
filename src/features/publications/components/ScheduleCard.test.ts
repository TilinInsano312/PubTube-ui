import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { resetSessionForTests, useSession } from '../../session/useSession'
import { ACCOUNT, ACCOUNT_RESPONSE, installFakeBackend, tokenResponse } from '../fakeBackend.testutil'
import { resetRecentPublicationsForTests } from '../recentPublications'
import ScheduleCard from './ScheduleCard.vue'

const SESSION_ROUTES = {
  'POST /api/auth/login': tokenResponse('token-ana'),
  'GET /api/auth/me': ACCOUNT_RESPONSE,
}

beforeEach(() => {
  resetSessionForTests()
  resetRecentPublicationsForTests()
  globalThis.localStorage.clear()
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

describe('tarjeta Programar publicación', () => {
  it('sin sesión pide iniciar sesión y no deja programar', async () => {
    installFakeBackend({ 'POST /api/auth/refresh': { status: 401, body: { status: 'error', code: 'UNAUTHORIZED', message: 'Sin sesión' } } })
    await useSession().restoreSession()
    const wrapper = mount(ScheduleCard, { props: { contentId: 'c-0001' } })
    await flushPromises()

    expect(wrapper.get('.schedule-submit').attributes('disabled')).toBeDefined()
    await wrapper.get('.schedule-note .text-button').trigger('click')
    expect(useSession().session.dialogOpen).toBe(true)
  })

  it('muestra el motivo de bloqueo que indica el editor', async () => {
    installFakeBackend(SESSION_ROUTES)
    await useSession().signIn({ email: ACCOUNT.email, password: 'clave-segura-1', remember: false })
    const wrapper = mount(ScheduleCard, { props: { contentId: null, blockedReason: 'Guarda los metadatos antes de programar.' } })

    expect(wrapper.text()).toContain('Guarda los metadatos antes de programar.')
    expect(wrapper.get('.schedule-submit').attributes('disabled')).toBeDefined()
  })

  it('programa el contenido, recuerda el publishId y ofrece el seguimiento', async () => {
    const { calls } = installFakeBackend({
      ...SESSION_ROUTES,
      'POST /api/publish/schedule': (call) => ({
        status: 202,
        body: { publishId: 'pub-77', state: 'pending', scheduleAt: '2099-01-10T21:30:00Z', timezone: (call.body as { timezone: string }).timezone, correlationId: 'corr-77' },
      }),
    })
    await useSession().signIn({ email: ACCOUNT.email, password: 'clave-segura-1', remember: false })
    const wrapper = mount(ScheduleCard, { props: { contentId: null, editableContentId: true } })

    await wrapper.get('input[maxlength="64"]').setValue('c-0001')
    await wrapper.get('input[type="date"]').setValue('2099-01-10')
    await wrapper.get('input[type="time"]').setValue('18:30')
    await wrapper.get('select').setValue('America/Santiago')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    const call = calls.find((entry) => entry.path === '/api/publish/schedule')!
    expect(call.body).toEqual({ contentId: 'c-0001', scheduleAt: '2099-01-10T18:30:00', timezone: 'America/Santiago' })
    expect(wrapper.text()).toContain('pub-77')
    expect(wrapper.emitted('scheduled')?.[0]?.[0]).toMatchObject({ publishId: 'pub-77', contentId: 'c-0001' })
    expect(globalThis.localStorage.getItem(`pubtube.module3.recent.${ACCOUNT.id}`)).toContain('pub-77')

    await wrapper.get('.schedule-success .text-button').trigger('click')
    expect(wrapper.emitted('track')?.[0]).toEqual(['pub-77'])
  })

  it('rechaza una hora que ya pasó sin llamar al Módulo 3', async () => {
    const { calls } = installFakeBackend(SESSION_ROUTES)
    await useSession().signIn({ email: ACCOUNT.email, password: 'clave-segura-1', remember: false })
    const wrapper = mount(ScheduleCard, { props: { contentId: 'c-0001' } })

    await wrapper.get('input[type="date"]').setValue('2020-01-01')
    await wrapper.get('input[type="time"]').setValue('10:00')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(wrapper.get('[role="alert"]').text()).toContain('ya pasó')
    expect(calls.some((call) => call.path === '/api/publish/schedule')).toBe(false)
  })
})
