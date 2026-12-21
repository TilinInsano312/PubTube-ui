import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '../../../shared/api/http'
import MetadataEditorScreen from './MetadataEditorScreen.vue'
import * as contentApi from '../api/content.api'

const CONTENT_ID = '11111111-1111-4111-8111-111111111111'

function baseHistory(status: contentApi.VideoStatus = 'listo'): contentApi.ContentHistoryResponse {
  return {
    contentId: CONTENT_ID,
    status,
    currentMetadata: {
      id: 'mv-2',
      version: 2,
      title: 'Título vigente v2',
      description: 'Descripción v2',
      tags: ['pubtube', 'v2'],
      visibility: 'public',
      createdAt: '2026-10-16T14:00:00.000Z',
    },
    history: [
      {
        id: 'mv-2',
        version: 2,
        title: 'Título vigente v2',
        description: 'Descripción v2',
        tags: ['pubtube', 'v2'],
        visibility: 'public',
        createdAt: '2026-10-16T14:00:00.000Z',
      },
      {
        id: 'mv-1',
        version: 1,
        title: 'Borrador inicial v1',
        description: 'Descripción histórica v1',
        tags: ['borrador'],
        visibility: 'private',
        createdAt: '2026-10-15T09:30:00.000Z',
      },
    ],
  }
}

describe('US-A2.5 y US-A3: historial de versiones y miniatura del contenido', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('consulta GET /api/content/{id}/history, resalta el estado actual y despliega versiones pasadas', async () => {
    vi.spyOn(contentApi, 'getContentHistory').mockResolvedValue(baseHistory('listo'))

    const wrapper = mount(MetadataEditorScreen, {
      props: { initialContentId: CONTENT_ID },
    })
    await flushPromises()

    expect(wrapper.text()).toContain('Estado: Listo')
    expect(wrapper.text()).toContain('Versión activa: v2')
    expect(wrapper.text()).toContain('Miniatura por defecto')
    expect(wrapper.findAll('.timeline-item')).toHaveLength(2)

    const inspectButtons = wrapper.findAll('.timeline-toggle')
    await inspectButtons[1].trigger('click')

    const snapshot = wrapper.get('#version-detail-1')
    expect(snapshot.text()).toContain('Borrador inicial v1')
    expect(snapshot.text()).toContain('Descripción histórica v1')
    expect(snapshot.text()).toContain('Privado')
    expect(snapshot.text()).toContain('borrador')
  })

  it('impide aplicar datos de un video a un ID aún sin consultar', async () => {
    vi.spyOn(contentApi, 'getContentHistory').mockResolvedValue(baseHistory())
    const save = vi.spyOn(contentApi, 'updateMetadata')
    const wrapper = mount(MetadataEditorScreen, { props: { initialContentId: CONTENT_ID } })
    await flushPromises()
    await wrapper.get('#content-id').setValue('22222222-2222-4222-8222-222222222222')
    await wrapper.get('.form-card').trigger('submit')
    expect(save).not.toHaveBeenCalled()
    expect(wrapper.get('#thumbnail-file').attributes('disabled')).toBeDefined()
    expect(wrapper.get('.form-footer button').attributes('disabled')).toBeDefined()
  })

  it('sube una miniatura PNG/JPG válida y muestra la referencia asociada al video', async () => {
    vi.spyOn(contentApi, 'getContentHistory').mockResolvedValue(baseHistory('borrador'))
    const uploadSpy = vi.spyOn(contentApi, 'uploadThumbnail').mockResolvedValue({
      contentId: CONTENT_ID,
      thumbnailUrl: `s3://thumbnails/${CONTENT_ID}/thumbnail.png`,
    })

    const wrapper = mount(MetadataEditorScreen, {
      props: { initialContentId: CONTENT_ID },
    })
    await flushPromises()

    const input = wrapper.get('#thumbnail-file')
    const pngFile = new File(['png-bytes'], 'portada.png', { type: 'image/png' })
    Object.defineProperty(input.element, 'files', { configurable: true, value: [pngFile] })
    await input.trigger('change')
    await flushPromises()

    expect(uploadSpy).toHaveBeenCalledWith(CONTENT_ID, pngFile)
    expect(wrapper.text()).toContain('Miniatura asociada al video correctamente.')
    expect(wrapper.text()).toContain(`s3://thumbnails/${CONTENT_ID}/thumbnail.png`)
  })

  it('rechaza formatos distintos de JPG/PNG y deshabilita cambios si el video ya está publicado', async () => {
    vi.spyOn(contentApi, 'getContentHistory').mockResolvedValue(baseHistory('listo'))
    const uploadSpy = vi.spyOn(contentApi, 'uploadThumbnail')

    const wrapper = mount(MetadataEditorScreen, {
      props: { initialContentId: CONTENT_ID },
    })
    await flushPromises()

    const input = wrapper.get('#thumbnail-file')
    const gifFile = new File(['gif'], 'animacion.gif', { type: 'image/gif' })
    Object.defineProperty(input.element, 'files', { configurable: true, value: [gifFile] })
    await input.trigger('change')
    await flushPromises()

    expect(uploadSpy).not.toHaveBeenCalled()
    expect(wrapper.text()).toContain('Solo se permiten imágenes en formato JPG o PNG.')

    vi.spyOn(contentApi, 'getContentHistory').mockResolvedValueOnce(baseHistory('publicado'))
    const publishedWrapper = mount(MetadataEditorScreen, {
      props: { initialContentId: CONTENT_ID },
    })
    await flushPromises()

    expect(publishedWrapper.get('#thumbnail-file').attributes('disabled')).toBeDefined()
    expect(publishedWrapper.text()).toContain('El video ya está publicado: su miniatura no se puede cambiar.')
  })

  it('muestra error descriptivo ante 404 CONTENT_NOT_FOUND o fallo de red', async () => {
    vi.spyOn(contentApi, 'getContentHistory').mockRejectedValueOnce(
      new ApiError('Contenido no encontrado', 404, {
        statusCode: 404,
        error: 'CONTENT_NOT_FOUND',
      }),
    )

    const wrapper = mount(MetadataEditorScreen, {
      props: { initialContentId: CONTENT_ID },
    })
    await flushPromises()

    expect(wrapper.find('[role="alert"]').text()).toContain('No se encontró ningún contenido con ese ID.')
  })

  it('deshabilita guardar y evita el PUT cuando los campos no cambian', async () => {
    const history = baseHistory()
    history.currentMetadata!.description = null
    history.currentMetadata!.tags = null
    history.history[0].description = null
    history.history[0].tags = null
    vi.spyOn(contentApi, 'getContentHistory').mockResolvedValue(history)
    const save = vi.spyOn(contentApi, 'updateMetadata')
    const wrapper = mount(MetadataEditorScreen, { props: { initialContentId: CONTENT_ID } })
    await flushPromises()

    const saveButton = wrapper.get('.form-footer button')
    expect(saveButton.attributes('disabled')).toBeDefined()
    expect(wrapper.text()).toContain('No hay cambios para guardar.')

    await wrapper.get('#video-title').setValue('Título editado')
    expect(saveButton.attributes('disabled')).toBeUndefined()
    await wrapper.get('#video-title').setValue('Título vigente v2')
    expect(saveButton.attributes('disabled')).toBeDefined()

    await wrapper.get('.form-card').trigger('submit')
    expect(save).not.toHaveBeenCalled()
  })

  it('permite guardar cuando cambia un campo de metadatos', async () => {
    const current = baseHistory().currentMetadata!
    vi.spyOn(contentApi, 'getContentHistory').mockResolvedValue(baseHistory())
    const save = vi.spyOn(contentApi, 'updateMetadata').mockResolvedValue({
      status: 200,
      contentId: CONTENT_ID,
      metadata: current,
    })
    const wrapper = mount(MetadataEditorScreen, { props: { initialContentId: CONTENT_ID } })
    await flushPromises()

    await wrapper.get('#video-title').setValue('Título actualizado')
    await wrapper.get('.form-card').trigger('submit')
    await flushPromises()

    expect(save).toHaveBeenCalledWith(CONTENT_ID, {
      title: 'Título actualizado',
      description: 'Descripción v2',
      tags: ['pubtube', 'v2'],
      visibility: 'public',
    })
  })
})
