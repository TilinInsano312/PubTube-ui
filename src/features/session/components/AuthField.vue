<script lang="ts">
let nextId = 0
</script>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { AtSign, Eye, EyeOff, Lock, Mail } from '@lucide/vue'

const props = defineProps<{
  modelValue: string
  label: string
  type?: 'text' | 'email' | 'password'
  placeholder?: string
  icon?: 'user' | 'mail' | 'lock'
  autocomplete?: string
  maxlength?: number
  error?: string
}>()
const emit = defineEmits<{ 'update:modelValue': [value: string] }>()

const id = `auth-field-${nextId++}`
const visible = ref(false)
const isPassword = computed(() => props.type === 'password')
const inputType = computed(() => (isPassword.value && visible.value ? 'text' : props.type ?? 'text'))
const iconComponent = computed(() => ({ user: AtSign, mail: Mail, lock: Lock })[props.icon ?? 'user'])

function onInput(e: Event) {
  emit('update:modelValue', (e.target as HTMLInputElement).value)
}
</script>

<template>
  <div class="auth-field">
    <label :for="id" class="auth-label">{{ label }}</label>

    <div class="auth-input-wrap">
      <component :is="iconComponent" v-if="icon" class="auth-icon" :size="16" aria-hidden="true" />

      <input
        :id="id"
        class="auth-input"
        :class="{ 'has-icon': icon, 'has-toggle': isPassword }"
        :type="inputType"
        :value="modelValue"
        :placeholder="placeholder"
        :autocomplete="autocomplete"
        :maxlength="maxlength"
        :aria-invalid="Boolean(error)"
        :aria-describedby="error ? `${id}-err` : undefined"
        @input="onInput"
      />

      <button
        v-if="isPassword"
        type="button"
        class="auth-eye"
        :aria-label="visible ? 'Ocultar contraseña' : 'Mostrar contraseña'"
        :aria-pressed="visible"
        @click="visible = !visible"
      >
        <EyeOff v-if="visible" :size="16" aria-hidden="true" />
        <Eye v-else :size="16" aria-hidden="true" />
      </button>
    </div>

    <p v-if="error" :id="`${id}-err`" class="auth-error" role="alert">{{ error }}</p>
  </div>
</template>

<style scoped>
.auth-field { display: grid; gap: var(--space-2); }
.auth-label { color: var(--color-text-primary); font-size: var(--font-size-caption); font-weight: var(--font-weight-semibold); }
.auth-input-wrap { position: relative; display: flex; align-items: center; }
.auth-input {
  width: 100%;
  height: 42px;
  padding: 0 var(--space-3);
  border: 1px solid var(--color-border-default);
  border-radius: 10px;
  background: var(--color-background-surface);
  color: var(--color-text-primary);
  font: inherit;
  font-size: var(--font-size-small);
}
.auth-input.has-icon { padding-left: 36px; }
.auth-input.has-toggle { padding-right: 40px; }
.auth-input::placeholder { color: var(--color-text-secondary); opacity: .7; }
.auth-input:hover { border-color: var(--color-primary-200); }
.auth-input:focus-visible { outline: none; border-color: var(--color-action-primary); box-shadow: 0 0 0 3px var(--color-action-primary-soft-strong); }
.auth-input[aria-invalid='true'] { border-color: var(--color-status-danger-solid); }
.auth-input[aria-invalid='true']:focus-visible { box-shadow: 0 0 0 3px var(--color-status-danger-soft); }
.auth-icon { position: absolute; left: var(--space-3); color: var(--color-text-secondary); pointer-events: none; }
.auth-eye { position: absolute; right: var(--space-2); display: grid; padding: 6px; border: 0; border-radius: var(--radius-md); background: none; color: var(--color-text-secondary); cursor: pointer; }
.auth-eye:hover { color: var(--color-action-primary); }
.auth-eye:focus-visible { outline: 2px solid var(--color-focus); outline-offset: 1px; }
.auth-error { margin: 0; color: var(--color-status-danger-text); font-size: var(--font-size-caption); }

@media (prefers-reduced-motion: no-preference) {
  .auth-input { transition: border-color .15s, box-shadow .15s; }
}
</style>
