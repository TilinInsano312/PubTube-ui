<script setup lang="ts">
import { reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { AlertCircle, Play } from '@lucide/vue'
import AuthLayout from '../components/AuthLayout.vue'
import AuthField from '../components/AuthField.vue'
import { useSession } from '../useSession'
import { PASSWORD_MAX_LENGTH, isEmail, sessionErrorMessage } from '../sessionErrors'
import { safeRedirect } from '../../../router'

const router = useRouter()
const route = useRoute()
const { signIn } = useSession()

const form = reactive({ email: '', password: '', remember: false })
const errors = reactive({ email: '', password: '' })
const submitting = ref(false)
const errorMessage = ref('')

function validate(): boolean {
  errors.email = isEmail(form.email) ? '' : 'Introduce un correo válido.'
  errors.password = form.password ? '' : 'Introduce tu contraseña.'
  return !errors.email && !errors.password
}

async function onSubmit(): Promise<void> {
  if (submitting.value || !validate()) return
  submitting.value = true
  errorMessage.value = ''
  try {
    await signIn({ email: form.email.trim(), password: form.password, remember: form.remember })
    await router.replace(safeRedirect(route.query.redirect))
  } catch (error) {
    errorMessage.value = sessionErrorMessage(error, 'login')
  } finally {
    submitting.value = false
  }
}

// Al corregir un campo se borra su aviso; vuelve a validarse al enviar.
watch(() => form.email, () => { errors.email = '' })
watch(() => form.password, () => { errors.password = '' })
</script>

<template>
  <AuthLayout variant="login">
    <div class="auth-card-head">
      <span class="auth-logo lg" aria-hidden="true"><Play :size="14" fill="currentColor" /></span>
      <h1>Acceder a PubTube</h1>
      <p>Inicia sesión para programar y seguir tus publicaciones.</p>
    </div>

    <form class="auth-form" novalidate @submit.prevent="onSubmit">
      <AuthField v-model="form.email" label="Correo electrónico" type="email" icon="mail" placeholder="tu_correo@ejemplo.com" autocomplete="email" :error="errors.email" />
      <AuthField
        v-model="form.password"
        label="Contraseña"
        type="password"
        icon="lock"
        placeholder="Introduce tu contraseña"
        autocomplete="current-password"
        :maxlength="PASSWORD_MAX_LENGTH"
        :error="errors.password"
      />

      <label class="auth-check"><input v-model="form.remember" type="checkbox" /> Recordar sesión en este equipo</label>

      <div v-if="errorMessage" class="auth-form-error" role="alert"><AlertCircle :size="16" /><span>{{ errorMessage }}</span></div>

      <button type="submit" class="auth-btn" :disabled="submitting">{{ submitting ? 'Enviando…' : 'Iniciar sesión' }}</button>
    </form>

    <p class="auth-alt">
      ¿No tienes una cuenta de PubTube?
      <RouterLink :to="{ name: 'register', query: route.query }">Crear cuenta</RouterLink>
    </p>
  </AuthLayout>
</template>
