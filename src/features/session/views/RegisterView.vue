<script setup lang="ts">
import { reactive, ref, toRef, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { AlertCircle, ArrowRight, Play } from '@lucide/vue'
import AuthLayout from '../components/AuthLayout.vue'
import AuthField from '../components/AuthField.vue'
import { useSession } from '../useSession'
import { usePasswordStrength } from '../usePasswordStrength'
import {
  DISPLAY_NAME_MAX_LENGTH,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  isEmail,
  sessionErrorMessage,
} from '../sessionErrors'
import { safeRedirect } from '../../../router'

const router = useRouter()
const route = useRoute()
const { signUp } = useSession()

const form = reactive({ displayName: '', email: '', password: '', confirm: '', remember: false })
const errors = reactive({ displayName: '', email: '', password: '', confirm: '' })
const submitting = ref(false)
const errorMessage = ref('')
const strength = usePasswordStrength(toRef(form, 'password'))

function validate(): boolean {
  const name = form.displayName.trim()
  errors.displayName = name.length >= 1 && name.length <= DISPLAY_NAME_MAX_LENGTH
    ? ''
    : `El nombre debe tener entre 1 y ${DISPLAY_NAME_MAX_LENGTH} caracteres.`
  errors.email = isEmail(form.email) ? '' : 'Introduce un correo válido.'
  errors.password = form.password.length >= PASSWORD_MIN_LENGTH && form.password.length <= PASSWORD_MAX_LENGTH
    ? ''
    : `La contraseña debe tener entre ${PASSWORD_MIN_LENGTH} y ${PASSWORD_MAX_LENGTH} caracteres.`
  errors.confirm = form.confirm === form.password ? '' : 'Las contraseñas no coinciden.'
  return Object.values(errors).every((e) => !e)
}

async function onSubmit(): Promise<void> {
  if (submitting.value || !validate()) return
  submitting.value = true
  errorMessage.value = ''
  try {
    await signUp({ displayName: form.displayName.trim(), email: form.email.trim(), password: form.password }, form.remember)
    await router.replace(safeRedirect(route.query.redirect))
  } catch (error) {
    errorMessage.value = sessionErrorMessage(error, 'register')
  } finally {
    submitting.value = false
  }
}

watch(() => form.displayName, () => { errors.displayName = '' })
watch(() => form.email, () => { errors.email = '' })
watch(() => form.password, () => { errors.password = '' })
watch(() => form.confirm, () => { errors.confirm = '' })
</script>

<template>
  <AuthLayout variant="register">
    <div class="auth-card-head">
      <span class="auth-brand">
        <span class="auth-logo" aria-hidden="true"><Play :size="12" fill="currentColor" /></span>
        PubTube
      </span>
      <h1>Crea tu cuenta de PubTube</h1>
      <p>Para continuar viendo y publicando videos</p>
    </div>

    <form class="auth-form" novalidate @submit.prevent="onSubmit">
      <AuthField
        v-model="form.displayName"
        label="Nombre"
        icon="user"
        placeholder="Cómo te verán en PubTube"
        autocomplete="name"
        :maxlength="DISPLAY_NAME_MAX_LENGTH"
        :error="errors.displayName"
      />
      <AuthField v-model="form.email" label="Correo electrónico" type="email" icon="mail" placeholder="tu_correo@ejemplo.com" autocomplete="email" :error="errors.email" />
      <AuthField
        v-model="form.password"
        label="Contraseña"
        type="password"
        icon="lock"
        :placeholder="`Mínimo ${PASSWORD_MIN_LENGTH} caracteres`"
        autocomplete="new-password"
        :maxlength="PASSWORD_MAX_LENGTH"
        :error="errors.password"
      />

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
        :error="errors.confirm"
      />

      <label class="auth-check"><input v-model="form.remember" type="checkbox" /> Recordar sesión en este equipo</label>

      <div v-if="errorMessage" class="auth-form-error" role="alert"><AlertCircle :size="16" /><span>{{ errorMessage }}</span></div>

      <button type="submit" class="auth-btn" :disabled="submitting">
        <template v-if="submitting">Enviando…</template>
        <template v-else>Crear cuenta <ArrowRight :size="15" aria-hidden="true" /></template>
      </button>
    </form>

    <p class="auth-alt plain">
      ¿Ya tienes cuenta?
      <RouterLink :to="{ name: 'login', query: route.query }">Iniciar sesión</RouterLink>
    </p>
  </AuthLayout>
</template>
