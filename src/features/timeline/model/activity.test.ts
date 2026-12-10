import { describe, expect, it } from 'vitest'
import {
  filterActivityGroups,
  getActivityDetails,
  projectActivityEvents,
  type ActivityEnvelope,
} from './activity'

function event(overrides: Partial<ActivityEnvelope> = {}): ActivityEnvelope {
  return {
    id: 'event-1',
    type: 'video.uploaded',
    version: 1,
    timestamp: '2026-12-08T10:00:00.000Z',
    correlationId: 'corr-1',
    causationId: null,
    source: 'module1',
    payload: { contentId: 'content-1', videoReference: 'video-1.mp4' },
    ...overrides,
  }
}

describe('proyección de actividad', () => {
  it('deduplica, excluye notify.team, resuelve títulos y ordena grupos y filas', () => {
    const result = projectActivityEvents([
      event(),
      event({
        id: 'event-2',
        type: 'metadata.updated',
        timestamp: '2026-12-08T10:02:00.000Z',
        payload: { contentId: 'content-1', title: 'Título de prueba' },
      }),
      event({
        id: 'event-3',
        type: 'publish.completed',
        timestamp: '2026-12-08T10:03:00.000Z',
        correlationId: 'corr-2',
        payload: { contentId: 'content-2', platform: 'YouTube' },
      }),
      event({
        id: 'event-notify',
        type: 'notify.team',
        timestamp: '2026-12-08T10:04:00.000Z',
        payload: { contentId: 'content-1', recipientCount: 4 },
      }),
      event({
        id: 'event-unknown',
        type: 'something.new',
        timestamp: '2026-12-08T10:05:00.000Z',
        correlationId: 'corr-3',
        payload: { contentId: 'content-3', videoReference: 'unknown.mp4' },
      }),
      event({ payload: { contentId: 'different-content' } }),
    ])

    expect(result.events).toHaveLength(4)
    expect(result.events.find((item) => item.id === 'event-1')?.summary).toBe('Título de prueba')
    expect(result.events.find((item) => item.id === 'event-unknown')?.label).toBe('Actividad sin identificar')
    expect(result.groups.map((group) => group.correlationId)).toEqual(['corr-3', 'corr-2', 'corr-1'])
    expect(result.groups.find((group) => group.correlationId === 'corr-1')?.events.map((item) => item.id)).toEqual([
      'event-1',
      'event-2',
    ])
    expect(result.diagnostics).toHaveLength(1)
    expect(result.diagnostics[0].id).toBe('event-1')
    expect(result.diagnostics[0].reason).not.toContain('different-content')
  })

  it('combina tipo, búsqueda parcial y correlationId exacto sin perder el orden', () => {
    const result = projectActivityEvents([
      event({ payload: { contentId: 'content-alpha', videoReference: 'alpha.mp4' } }),
      event({
        id: 'event-2',
        type: 'publish.failed',
        correlationId: 'corr-2',
        timestamp: '2026-12-08T11:00:00.000Z',
        payload: { contentId: 'content-beta', videoReference: 'beta.mp4', errorCode: 'QUOTA_EXCEEDED' },
      }),
    ])

    const filtered = filterActivityGroups(result.groups, {
      type: 'publish.failed',
      query: ' BETA ',
      correlationId: 'corr-2',
    })

    expect(filtered).toHaveLength(1)
    expect(filtered[0].events.map((item) => item.id)).toEqual(['event-2'])
    expect(filterActivityGroups(result.groups, {
      type: 'all',
      query: 'no existe',
      correlationId: '',
    })).toEqual([])
  })

  it('expone solo campos permitidos y traduce fallos de cuota', () => {
    const projection = projectActivityEvents([event({
      id: 'failed-1',
      type: 'publish.failed',
      payload: {
        contentId: 'content-1',
        errorCode: 'QUOTA_EXCEEDED',
        attempt: 3,
        reason: 'La cuota diaria se agotó.',
        rawPayload: { token: 'no-renderizar' },
      },
    })])
    const details = getActivityDetails(projection.events[0])
    const text = details.map((detail) => `${detail.label}: ${detail.value}`).join(' | ')

    expect(text).toContain('Se alcanzó la cuota de la plataforma de publicación.')
    expect(text).toContain('Intento: 3')
    expect(text).toContain('La cuota diaria se agotó.')
    expect(text).not.toContain('QUOTA_EXCEEDED')
    expect(text).not.toContain('rawPayload')
    expect(text).not.toContain('no-renderizar')
  })
})
