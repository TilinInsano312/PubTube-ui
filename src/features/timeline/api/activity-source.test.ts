import { afterEach, describe, expect, it, vi } from 'vitest'
import { MockActivitySource } from './activity-source'

describe('MockActivitySource', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('emite conexión, lote inicial y una actualización posterior, y permite cerrar', () => {
    vi.useFakeTimers()
    const source = new MockActivitySource({ initialDelay: 10, followUpDelay: 20 })
    const observer = {
      onEvents: vi.fn(),
      onState: vi.fn(),
      onError: vi.fn(),
    }

    const subscription = source.subscribe(observer)
    expect(observer.onState).toHaveBeenCalledWith('connecting')

    vi.advanceTimersByTime(10)
    expect(observer.onState).toHaveBeenCalledWith('connected')
    expect(observer.onEvents).toHaveBeenCalledTimes(1)

    vi.advanceTimersByTime(20)
    expect(observer.onEvents).toHaveBeenCalledTimes(2)

    subscription.close()
    source.emit({
      id: 'after-close',
      type: 'video.uploaded',
      version: 1,
      timestamp: '2026-12-08T10:00:00.000Z',
      correlationId: 'corr',
      causationId: null,
      source: 'test',
    })
    expect(observer.onEvents).toHaveBeenCalledTimes(2)
    source.close()
  })

  it('expone fallo inicial y estado de reconexión recuperable', () => {
    vi.useFakeTimers()
    const source = new MockActivitySource({ initialDelay: 5, failInitial: true })
    const observer = {
      onEvents: vi.fn(),
      onState: vi.fn(),
      onError: vi.fn(),
    }

    source.subscribe(observer)
    vi.advanceTimersByTime(5)
    expect(observer.onError).toHaveBeenCalledOnce()
    expect(observer.onState).toHaveBeenLastCalledWith('disconnected')

    source.reconnect()
    expect(observer.onState).toHaveBeenLastCalledWith('reconnecting')
    vi.advanceTimersByTime(5)
    expect(observer.onState).toHaveBeenLastCalledWith('connected')
    source.close()
  })
})
