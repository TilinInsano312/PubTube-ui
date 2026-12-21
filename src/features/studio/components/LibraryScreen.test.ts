import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import LibraryScreen from './LibraryScreen.vue'
import * as contentApi from '../api/content.api'

const sampleCatalog: contentApi.GetContentResponse = {
  items: [
    {
      id: '11111111-1111-4111-8111-111111111111',
      status: 'borrador',
      scheduled_at: null,
      youtube_url: null,
      thumbnail_url: null,
      filename: 'clase_intro.mp4',
      object_key: '11111111/clase_intro.mp4',
      minio_upload_id: 'up-1',
      size_bytes: 104857600,
      checksum_sha256: null,
      checksum_declarado: null,
      created_at: '2026-10-15T10:00:00.000Z',
    },
    {
      id: '22222222-2222-4222-8222-222222222222',
      status: 'programado',
      scheduled_at: '2026-10-20T18:30:00.000Z',
      youtube_url: null,
      thumbnail_url: 'https://cdn.example.com/thumb.png',
      filename: 'lanzamiento.mov',
      object_key: '22222222/lanzamiento.mov',
      minio_upload_id: 'up-2',
      size_bytes: 209715200,
      checksum_sha256: 'a'.repeat(64),
      checksum_declarado: 'a'.repeat(64),
      created_at: '2026-10-16T12:00:00.000Z',
    },
  ],
  totalItems: 12,
  totalPages: 2,
  currentPage: 1,
}

describe('US-A6: catálogo paginado de contenido', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('muestra skeleton de carga y luego renderiza las tarjetas con sus estados y fechas', async () => {
    let resolveCatalog!: (value: contentApi.GetContentResponse) => void
    vi.spyOn(contentApi, 'getContentCatalog').mockImplementation(
      () => new Promise((resolve) => { resolveCatalog = resolve }),
    )

    const wrapper = mount(LibraryScreen)
    expect(wrapper.findAll('.skeleton-card')).toHaveLength(6)

    resolveCatalog(sampleCatalog)
    await flushPromises()

    expect(wrapper.findAll('.video-card')).toHaveLength(2)
    expect(wrapper.text()).toContain('clase_intro.mp4')
    expect(wrapper.text()).toContain('Borrador')
    expect(wrapper.text()).toContain('lanzamiento.mov')
    expect(wrapper.text()).toContain('Programado')
    expect(wrapper.text()).toContain('Página 1 de 2')
  })

  it('alterna la vista sin repetir la consulta y abre el video seleccionado', async () => {
    const spy = vi.spyOn(contentApi, 'getContentCatalog').mockResolvedValue(sampleCatalog)
    const wrapper = mount(LibraryScreen)
    await flushPromises()
    await wrapper.get('[aria-label="Lista"]').trigger('click')
    expect(wrapper.get('[aria-label="Lista"]').attributes('aria-pressed')).toBe('true')
    await wrapper.get('.video-list .card-trigger').trigger('click')
    expect(wrapper.emitted('openContent')).toEqual([[sampleCatalog.items[0].id]])
    expect(spy).toHaveBeenCalledTimes(1)
  })

  it('filtra por estado y cambia página y tamaño de página contra GET /api/content', async () => {
    const spy = vi.spyOn(contentApi, 'getContentCatalog').mockResolvedValue(sampleCatalog)
    const wrapper = mount(LibraryScreen)
    await flushPromises()

    const listoTab = wrapper.findAll('[role="tab"]').find((btn) => btn.text().includes('Listo'))
    await listoTab?.trigger('click')
    await flushPromises()

    expect(spy).toHaveBeenLastCalledWith(
      { status: 'listo', page: 1, size: 10 },
      expect.any(AbortSignal),
    )

    await wrapper.get('select[aria-label="Registros por página"]').setValue('20')
    await flushPromises()
    expect(spy).toHaveBeenLastCalledWith(
      { status: 'listo', page: 1, size: 20 },
      expect.any(AbortSignal),
    )

    await wrapper.get('button[aria-label="Página siguiente"]').trigger('click')
    await flushPromises()
    expect(spy).toHaveBeenLastCalledWith(
      { status: 'listo', page: 2, size: 20 },
      expect.any(AbortSignal),
    )
  })

  it('muestra empty state y error de red con reintento', async () => {
    const spy = vi
      .spyOn(contentApi, 'getContentCatalog')
      .mockRejectedValueOnce(new Error('Fallo de red'))
      .mockResolvedValueOnce({ items: [], totalItems: 0, totalPages: 0, currentPage: 1 })

    const wrapper = mount(LibraryScreen)
    await flushPromises()

    expect(wrapper.find('[role="alert"]').text()).toContain('Fallo de red')

    await wrapper.get('.error-banner button').trigger('click')
    await flushPromises()

    expect(spy).toHaveBeenCalledTimes(2)
    expect(wrapper.text()).toContain('Tu catálogo aún está vacío')
  })
})