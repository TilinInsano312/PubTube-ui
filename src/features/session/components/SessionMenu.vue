<script setup lang="ts">
import { computed, nextTick, reactive, ref, toRef, watch } from 'vue'
import { AlertCircle, ArrowRight, LogIn, LogOut, Play, X } from '@lucide/vue'
import AuthField from './AuthField.vue'
import { useSession, type SessionDialogMode } from '../useSession'
import { usePasswordStrength } from '../usePasswordStrength'
import {
  DISPLAY_NAME_MAX_LENGTH,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  isEmail,
  sessionErrorMessage,
} from '../sessionErrors'

const { session, signIn, signUp, signOut, openSessionDialog, closeSessionDialog } = useSession()

const form = reactive({ displayName: '', email: '', password: '', confirm: '', remember: false })
const fieldErrors = reactive({ displayName: '', email: '', password: '', confirm: '' })
const submitting = ref(false)
const errorMessage = ref('')
const dialogEl = ref<HTMLElement | null>(null)
const strength = usePasswordStrength(toRef(form, 'password'))

const isRegister = computed(() => session.dialogMode === 'register')
const initials = computed(() => {
  const name = session.account?.displayName.trim() ?? ''
  return name.split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase() ?? '').join('') || '?'
})

function resetForm(): void {
  form.password = ''
  form.confirm = ''
  errorMessage.value = ''
  fieldErrors.displayName = ''
  fieldErrors.email = ''
  fieldErrors.password = ''
  fieldErrors.confirm = ''
}

function switchMode(mode: SessionDialogMode): void {
  resetForm()
  openSessionDialog(mode)
}

function validate(): boolean {
  fieldErrors.email = isEmail(form.email) ? '' : 'Introduce un correo válido.'
  if (isRegister.value) {
    const name = form.displayName.trim()
    fieldErrors.displayName = name.length >= 1 && name.length <= DISPLAY_NAME_MAX_LENGTH
      ? ''
      : `El nombre debe tener entre 1 y ${DISPLAY_NAME_MAX_LENGTH} caracteres.`
    fieldErrors.password = form.password.length >= PASSWORD_MIN_LENGTH && form.password.length <= PASSWORD_MAX_LENGTH
      ? ''
      : `La contraseña debe tener entre ${PASSWORD_MIN_LENGTH} y ${PASSWORD_MAX_LENGTH} caracteres.`
    fieldErrors.confirm = form.confirm === form.password ? '' : 'Las contraseñas no coinciden.'
  } else {
    fieldErrors.displayName = ''
    fieldErrors.confirm = ''
    fieldErrors.password = form.password ? '' : 'Introduce tu contraseña.'
  }
  return !fieldErrors.displayName && !fieldErrors.email && !fieldErrors.password && !fieldErrors.confirm
}

async function submit(): Promise<void> {
  if (submitting.value || !validate()) return
  submitting.value = true
  errorMessage.value = ''
  try {
    if (isRegister.value) {
      await signUp({ displayName: form.displayName.trim(), email: form.email.trim(), password: form.password }, form.remember)
    } else {
      await signIn({ email: form.email.trim(), password: form.password, remember: form.remember })
    }
    resetForm()
  } catch (error) {
    errorMessage.value = sessionErrorMessage(error, isRegister.value ? 'register' : 'login')
  } finally {
    submitting.value = false
  }
}

function close(): void {
  resetForm()
  closeSessionDialog()
}

watch(
  () => session.dialogOpen,
  async (open) => {
    if (!open) return
    await nextTick()
    dialogEl.value?.querySelector('input')?.focus()
  },
)

// Al corregir un campo se borra su aviso; vuelve a validarse al enviar.
watch(() => form.displayName, () => { fieldErrors.displayName = '' })
watch(() => form.email, () => { fieldErrors.email = '' })
watch(() => form.password, () => { fieldErrors.password = '' })
watch(() => form.confirm, () => { fieldErrors.confirm = '' })

watch(
  () => session.dialogMode,
  async () => {
    if (!session.dialogOpen) return
    await nextTick()
    dialogEl.value?.querySelector('input')?.focus()
  },
)
</script>

<template>
  <div class="session-menu">
    <span v-if="session.status === 'restoring' || session.status === 'unknown'" class="session-pending" role="status">Comprobando sesión…</span>
    <template v-else-if="session.status === 'authenticated' && session.account">
      <span class="session-account" :title="session.account.email">
        <span class="session-avatar" aria-hidden="true">{{ initials }}</span>
        <span class="session-name">{{ session.account.displayName }}</span>
      </span>
      <button class="session-button" type="button" aria-label="Cerrar sesión" title="Cerrar sesión" @click="signOut"><LogOut :size="17" /></button>
    </template>
    <button v-else class="session-button session-button--primary" type="button" @click="switchMode('login')"><LogIn :size="17" /> Iniciar sesión</button>

    <div v-if="session.dialogOpen" class="session-overlay" @click.self="close" @keydown.esc="close">
      <section ref="dialogEl" class="auth-card" role="dialog" aria-modal="true" aria-labelledby="session-title">
        <button class="icon-close" type="button" aria-label="Cerrar" @click="close"><X :size="18" /></button>

        <header class="auth-card-head">
          <span class="auth-brand">
            <span class="auth-logo" aria-hidden="true"><Play :size="12" fill="currentColor" /></span>
            PubTube
          </span>
          <h2 id="session-title">{{ isRegister ? 'Crea tu cuenta de PubTube' : 'Inicia sesión en PubTube' }}</h2>
          <p>Las publicaciones que programes quedan asociadas a tu cuenta: solo tú puedes ver su estado.</p>
        </header>

        <form class="auth-form" novalidate @submit.prevent="submit">
          <AuthField
            v-if="isRegister"
            v-model="form.displayName"
            label="Nombre"
            icon="user"
            placeholder="Cómo te verán en PubTube"
            autocomplete="name"
            :maxlength="DISPLAY_NAME_MAX_LENGTH"
            :error="fieldErrors.displayName"
          />
          <AuthField
            v-model="form.email"
            label="Correo electrónico"
            type="email"
            icon="mail"
            placeholder="tu_correo@ejemplo.com"
            autocomplete="email"
            :error="fieldErrors.email"
          />
          <AuthField
            v-model="form.password"
            label="Contraseña"
            type="password"
            icon="lock"
            :placeholder="isRegister ? `Mínimo ${PASSWORD_MIN_LENGTH} caracteres` : 'Introduce tu contraseña'"
            :autocomplete="isRegister ? 'new-password' : 'current-password'"
            :maxlength="PASSWORD_MAX_LENGTH"
            :error="fieldErrors.password"
          />

          <template v-if="isRegister">
            <div class="auth-strength" aria-live="polite">
              <span>Seguridad: <strong>{{ strength.label }}</strong></span>
              <span class="auth-bars" aria-hidden="true">
                <span v-for="n in 3" :key="n" :class="{ [`on-${strength.score}`]: n <= strength.score }" />
              </span>
            </div>
            <AuthField
              v-model="form.confirm"
              label="Confirmar contraseña"
              type="password"
              icon="lock"
              placeholder="Repite tu contraseña"
              autocomplete="new-password"
              :maxlength="PASSWORD_MAX_LENGTH"
              :error="fieldErrors.confirm"
            />
          </template>

          <label class="auth-check"><input v-model="form.remember" type="checkbox" /> Recordar sesión en este equipo</label>

          <div v-if="errorMessage" class="auth-form-error" role="alert"><AlertCircle :size="16" /><span>{{ errorMessage }}</span></div>

          <button class="auth-btn" type="submit" :disabled="submitting">
            <template v-if="submitting">Enviando…</template>
            <template v-else-if="isRegister">Crear cuenta <ArrowRight :size="15" aria-hidden="true" /></template>
            <template v-else>Iniciar sesión</template>
          </button>
        </form>

        <p class="auth-alt">
          <template v-if="isRegister">¿Ya tienes cuenta? <button type="button" @click="switchMode('login')">Iniciar sesión</button></template>
          <template v-else>¿No tienes una cuenta de PubTube? <button type="button" @click="switchMode('register')">Crear cuenta</button></template>
        </p>
      </section>
    </div>
  </div>
</template>

<style scoped>
/* Botón y cuenta en la barra superior (sin cambios de estética). */
.session-menu { display: inline-flex; align-items: center; gap: 8px; }
.session-pending { color: var(--color-text-secondary); font-size: var(--font-size-caption); }
.session-account { display: inline-flex; align-items: center; gap: 8px; max-width: 220px; }
.session-avatar { display: grid; place-items: center; flex: none; width: 34px; height: 34px; border-radius: 50%; color: var(--color-action-primary); background: var(--color-action-primary-soft); font-size: var(--font-size-caption); font-weight: var(--font-weight-bold); }
.session-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: var(--font-size-small); font-weight: var(--font-weight-medium); }
.session-button { display: inline-flex; align-items: center; justify-content: center; gap: 7px; min-height: 36px; padding: 8px 12px; border: 1px solid var(--color-border-default); border-radius: var(--radius-md); background: var(--color-background-surface); color: var(--color-text-primary); font-weight: var(--font-weight-semibold); cursor: pointer; }
.session-button:hover { background: var(--color-background-sunken); }
.session-button--primary { border-color: transparent; background: var(--color-action-primary); color: var(--color-action-primary-content); }
.session-button--primary:hover { background: var(--color-action-primary-hover); }

/* Modal de login y registro con la estética de feature/auth-views. */
.session-overlay { position: fixed; inset: 0; z-index: var(--z-modal); display: grid; place-items: center; padding: var(--space-4); background: rgb(30 27 46 / 45%); }
.auth-card {
  position: relative;
  width: min(440px, 100%);
  max-height: calc(100vh - 32px);
  overflow: auto;
  padding: 28px var(--space-6);
  border: 1px solid var(--color-border-default);
  border-radius: 14px;
  background: var(--color-background-surface);
  box-shadow: 0 1px 2px rgb(30 27 46 / 4%), 0 8px 24px rgb(109 53 217 / 10%);
}
.icon-close { position: absolute; top: var(--space-3); right: var(--space-3); display: grid; place-items: center; width: 32px; height: 32px; border: 0; border-radius: var(--radius-md); background: transparent; color: var(--color-text-secondary); cursor: pointer; }
.icon-close:hover { background: var(--color-background-sunken); color: var(--color-text-primary); }

.auth-card-head { margin-bottom: var(--space-6); text-align: center; }
.auth-brand { display: inline-flex; align-items: center; gap: var(--space-2); margin-bottom: var(--space-3); color: var(--color-text-primary); font-size: 18px; font-weight: var(--font-weight-bold); letter-spacing: -.5px; }
.auth-logo { display: grid; place-items: center; width: 28px; height: 28px; border-radius: var(--radius-lg); background: var(--color-action-primary); color: var(--color-action-primary-content); }
.auth-card-head h2 { margin: var(--space-2) 0 6px; color: var(--color-text-primary); font-size: 22px; font-weight: var(--font-weight-bold); letter-spacing: -.4px; }
.auth-card-head p { margin: 0; color: var(--color-text-secondary); font-size: var(--font-size-small); line-height: 1.4; }

.auth-form { display: grid; gap: 14px; }

.auth-strength { display: flex; align-items: center; justify-content: space-between; margin-top: -6px; color: var(--color-text-secondary); font-size: var(--font-size-caption); }
.auth-bars { display: flex; gap: var(--space-1); }
.auth-bars span { width: 28px; height: 4px; border-radius: 2px; background: var(--color-border-default); }
.auth-bars span.on-1 { background: var(--color-status-danger-solid); }
.auth-bars span.on-2 { background: var(--color-status-warning-solid); }
.auth-bars span.on-3 { background: var(--color-status-success-solid); }

.auth-check { display: flex; align-items: center; gap: var(--space-2); color: var(--color-text-secondary); font-size: var(--font-size-caption); }
.auth-check input { flex: none; width: 16px; height: 16px; margin: 0; accent-color: var(--color-action-primary); }

.auth-form-error { display: flex; align-items: flex-start; gap: var(--space-2); padding: 10px var(--space-3); border-radius: var(--radius-lg); background: var(--color-status-danger-soft); color: var(--color-status-danger-text); font-size: var(--font-size-small); }

.auth-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: var(--space-2);
  width: 100%;
  height: 42px;
  border: 0;
  border-radius: 10px;
  background: var(--color-action-primary);
  color: var(--color-action-primary-content);
  font: inherit;
  font-size: var(--font-size-small);
  font-weight: var(--font-weight-semibold);
  cursor: pointer;
}
.auth-btn:hover:not(:disabled) { background: var(--color-action-primary-hover); }
.auth-btn:focus-visible { outline: none; box-shadow: 0 0 0 3px var(--color-action-primary-soft-strong); }
.auth-btn:disabled { opacity: .6; cursor: progress; }

.auth-alt { margin: var(--space-4) 0 0; padding-top: 14px; border-top: 1px solid var(--color-border-default); color: var(--color-text-secondary); font-size: var(--font-size-caption); text-align: center; }
.auth-alt button { padding: 0; border: 0; background: transparent; color: var(--color-action-primary); font: inherit; font-weight: var(--font-weight-semibold); cursor: pointer; }
.auth-alt button:hover { text-decoration: underline; }

@media (max-width: 680px) { .session-name { display: none; } }
@media (max-width: 480px) { .auth-card { padding: 22px var(--space-4); } }
@media (prefers-reduced-motion: no-preference) {
  .auth-btn { transition: background-color .15s, box-shadow .15s, opacity .15s; }
}
</style>
