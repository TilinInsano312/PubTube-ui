import { computed, type Ref } from 'vue'
import { PASSWORD_MIN_LENGTH } from './sessionErrors'

const LABELS = ['Pendiente', 'Débil', 'Media', 'Fuerte'] as const

/** Indicador visual de la contraseña al crear la cuenta. No bloquea el envío. */
export function usePasswordStrength(password: Ref<string>) {
  return computed(() => {
    const p = password.value
    if (!p) return { score: 0, label: LABELS[0] }
    let score = 0
    if (p.length >= PASSWORD_MIN_LENGTH) score++
    if (/[a-z]/.test(p) && /[A-Z]/.test(p)) score++
    if (/\d/.test(p) && /[^A-Za-z0-9]/.test(p)) score++
    // Con algo escrito se muestra al menos la primera barra, igual que la etiqueta.
    score = Math.max(score, 1)
    return { score, label: LABELS[score] }
  })
}
