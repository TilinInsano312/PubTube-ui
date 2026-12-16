import type { VideoStatus, VideoVisibility } from '../api/content.api'

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 MB'
  const mb = bytes / (1024 * 1024)
  return mb >= 1 ? `${mb.toFixed(0)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`
}

export function formatDateTime(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat('es-ES', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date)
}

export function videoStatusLabel(status: VideoStatus): string {
  return {
    borrador: 'Borrador',
    listo: 'Listo',
    programado: 'Programado',
    publicado: 'Publicado',
  }[status]
}

export function visibilityLabel(visibility: VideoVisibility): string {
  return {
    public: 'Público',
    unlisted: 'No listado',
    private: 'Privado',
  }[visibility]
}