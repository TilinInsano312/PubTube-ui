<script setup lang="ts">
import { computed, nextTick, reactive, ref, watch } from 'vue'
import { AlertCircle, LogIn, LogOut, X } from '@lucide/vue'
import { useSession, type SessionDialogMode } from '../useSession'
import { isEmail, sessionErrorMessage } from '../sessionErrors'

const { session, signIn, signUp, signOut, openSessionDialog, closeSessionDialog } = useSession()

const form = reactive({ displayName: '', email: '', password: '', remember: false })
const fieldErrors = reactive({ displayName: '', email: '', password: '' })
const submitting = ref(false)
const errorMessage = ref('')
const dialogEl = ref<HTMLElement | null>(null)

const isRegister = computed(() => session.dialogMode === 'register')
const initials = computed(() => {
  const name = session.account?.displayName.trim() ?? ''
  return name.split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase() ?? '').join('') || '?'
})

function resetForm(): void {
  form.password = ''
  errorMessage.value = ''
  fieldErrors.displayName = ''
  fieldErrors.email = ''
  fieldErrors.password = ''
}

function switchMode(mode: SessionDialogMode): void {
  resetForm()
  openSessionDialog(mode)
}

function validate(): boolean {
  fieldErrors.email = isEmail(form.email) ? '' : 'Introduce un correo válido.'
  if (isRegister.value) {
    const name = form.displayName.trim()
    fieldErrors.displayName = name.length >= 1 && name.length <= 80 ? '' : 'El nombre debe tener entre 1 y 80 caracteres.'
    fieldErrors.password = form.password.length >= 8 && form.password.length <= 128 ? '' : 'La contraseña debe tener entre 8 y 128 caracteres.'
  } else {
    fieldErrors.displayName = ''
    fieldErrors.password = form.password ? '' : 'Introduce tu contraseña.'
  }
  return !fieldErrors.displayName && !fieldErrors.email && !fieldErrors.password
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
      <section ref="dialogEl" class="session-dialog" role="dialog" aria-modal="true" aria-labelledby="session-title">
        <header>
          <h2 id="session-title">{{ isRegister ? 'Crear cuenta' : 'Iniciar sesión' }}</h2>
          <button class="icon-close" type="button" aria-label="Cerrar" @click="close"><X :size="18" /></button>
        </header>
        <p class="session-intro">Las publicaciones que programes quedan asociadas a tu cuenta: solo tú puedes ver su estado.</p>

        <form novalidate @submit.prevent="submit">
          <label v-if="isRegister">Nombre
            <input v-model="form.displayName" autocomplete="name" maxlength="80" :aria-invalid="Boolean(fieldErrors.displayName)" />
            <small v-if="fieldErrors.displayName" class="field-error">{{ fieldErrors.displayName }}</small>
          </label>
          <label>Correo electrónico
            <input v-model="form.email" type="email" autocomplete="email" :aria-invalid="Boolean(fieldErrors.email)" />
            <small v-if="fieldErrors.email" class="field-error">{{ fieldErrors.email }}</small>
          </label>
          <label>Contraseña
            <input v-model="form.password" type="password" :autocomplete="isRegister ? 'new-password' : 'current-password'" maxlength="128" :aria-invalid="Boolean(fieldErrors.password)" />
            <small v-if="fieldErrors.password" class="field-error">{{ fieldErrors.password }}</small>
          </label>
          <label class="remember"><input v-model="form.remember" type="checkbox" /> Recordar sesión en este equipo</label>

          <div v-if="errorMessage" class="session-error" role="alert"><AlertCircle :size="16" /><span>{{ errorMessage }}</span></div>

          <button class="session-button session-button--primary session-submit" type="submit" :disabled="submitting">
            {{ submitting ? 'Enviando…' : isRegister ? 'Crear cuenta' : 'Entrar' }}
          </button>
        </form>

        <p class="session-switch">
          <template v-if="isRegister">¿Ya tienes cuenta? <button type="button" @click="switchMode('login')">Inicia sesión</button></template>
          <template v-else>¿No tienes cuenta? <button type="button" @click="switchMode('register')">Crear una</button></template>
        </p>
      </section>
    </div>
  </div>
</template>

<style scoped>
.session-menu { display: inline-flex; align-items: center; gap: 8px; }
.session-pending { color: var(--color-text-secondary); font-size: var(--font-size-caption); }
.session-account { display: inline-flex; align-items: center; gap: 8px; max-width: 220px; }
.session-avatar { display: grid; place-items: center; flex: none; width: 34px; height: 34px; border-radius: 50%; color: var(--color-action-primary); background: var(--color-action-primary-soft); font-size: var(--font-size-caption); font-weight: var(--font-weight-bold); }
.session-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: var(--font-size-small); font-weight: var(--font-weight-medium); }
.session-button { display: inline-flex; align-items: center; justify-content: center; gap: 7px; min-height: 36px; padding: 8px 12px; border: 1px solid var(--color-border-default); border-radius: var(--radius-md); background: var(--color-background-surface); color: var(--color-text-primary); font-weight: var(--font-weight-semibold); cursor: pointer; }
.session-button:hover { background: var(--color-background-sunken); }
.session-button--primary { border-color: transparent; background: var(--color-action-primary); color: var(--color-action-primary-content); }
.session-button--primary:hover { background: var(--color-action-primary-hover); }
.session-button:disabled { opacity: .6; cursor: progress; }
.session-overlay { position: fixed; inset: 0; z-index: var(--z-modal); display: grid; place-items: center; padding: 16px; background: rgb(15 23 42 / 45%); }
.session-dialog { width: min(420px, 100%); max-height: calc(100vh - 32px); overflow: auto; padding: 22px; border-radius: var(--radius-lg); background: var(--color-background-surface); box-shadow: var(--shadow-lg); }
.session-dialog header { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.session-dialog h2 { margin: 0; font-size: var(--font-size-heading-2); }
.icon-close { display: grid; place-items: center; width: 34px; height: 34px; border: 0; border-radius: var(--radius-md); background: transparent; color: var(--color-text-secondary); cursor: pointer; }
.session-intro { margin: 8px 0 18px; color: var(--color-text-secondary); font-size: var(--font-size-small); }
form { display: grid; gap: 14px; }
label { display: grid; gap: 6px; font-size: var(--font-size-small); font-weight: var(--font-weight-medium); }
input:not([type='checkbox']) { width: 100%; min-height: 40px; padding: 8px 11px; border: 1px solid var(--color-border-default); border-radius: var(--radius-md); background: var(--color-background-surface); }
input[aria-invalid='true'] { border-color: var(--color-status-danger-solid); }
.remember { display: flex; align-items: center; gap: 8px; font-weight: var(--font-weight-regular); }
.field-error { color: var(--color-status-danger-text); font-weight: var(--font-weight-regular); }
.session-error { display: flex; align-items: flex-start; gap: 8px; padding: 10px 12px; border-radius: var(--radius-md); color: var(--color-status-danger-text); background: var(--color-status-danger-soft); font-size: var(--font-size-small); }
.session-submit { width: 100%; min-height: 42px; }
.session-switch { margin: 16px 0 0; color: var(--color-text-secondary); font-size: var(--font-size-small); text-align: center; }
.session-switch button { padding: 0; border: 0; background: transparent; color: var(--color-action-primary); font-weight: var(--font-weight-semibold); cursor: pointer; }
@media (max-width: 680px) { .session-name { display: none; } }
</style>
