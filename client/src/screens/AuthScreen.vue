<script setup lang="ts">
import { ref } from 'vue'
import { login, registerAccount } from '../auth-api.ts'
import type { Session } from '../session.ts'
import Banner from '../components/Banner.vue'
import Icon from '../ui/Icon.vue'

const props = defineProps<{ notice?: string }>()
const emit = defineEmits<{ authenticated: [session: Session] }>()

type Mode = 'login' | 'register'
const mode = ref<Mode>('login')
const username = ref('')
const password = ref('')
const confirm = ref('')
const error = ref<string | undefined>(undefined)
const busy = ref(false)

function setMode(next: Mode): void {
  mode.value = next
  error.value = undefined
  confirm.value = ''
}

async function submit(): Promise<void> {
  if (busy.value) return
  error.value = undefined
  if (mode.value === 'register' && password.value !== confirm.value) {
    error.value = 'Les deux mots de passe sont différents.'
    return
  }
  busy.value = true
  try {
    const action = mode.value === 'register' ? registerAccount : login
    emit('authenticated', await action(username.value.trim(), password.value))
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Erreur inconnue'
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <main class="screen auth-screen themed">
    <header class="menu-header">
      <span class="menu-crest" aria-hidden="true"><Icon name="castle" /></span>
      <h1 class="menu-title">Burgle Burg</h1>
      <p class="menu-subtitle">Connecte-toi pour jouer.</p>
    </header>
    <Banner v-if="props.notice" kind="info" class="auth-notice">{{ props.notice }}</Banner>

    <div class="auth-card card">
    <div class="auth-tabs" role="tablist">
      <button type="button" role="tab" data-tab="login" :aria-selected="mode === 'login'" :class="{ active: mode === 'login' }" @click="setMode('login')">
        Se connecter
      </button>
      <button type="button" role="tab" data-tab="register" :aria-selected="mode === 'register'" :class="{ active: mode === 'register' }" @click="setMode('register')">
        Créer un compte
      </button>
    </div>

    <form class="auth-form" @submit.prevent="submit">
      <label>
        Pseudo
        <input v-model="username" name="username" type="text" autocomplete="username" autocapitalize="off" spellcheck="false" maxlength="20" required />
      </label>
      <label>
        Mot de passe
        <input
          v-model="password"
          name="password"
          type="password"
          :autocomplete="mode === 'register' ? 'new-password' : 'current-password'"
          maxlength="128"
          required
        />
      </label>
      <label v-if="mode === 'register'">
        Confirme le mot de passe
        <input v-model="confirm" name="confirm" type="password" autocomplete="new-password" maxlength="128" required />
      </label>
      <p v-if="mode === 'register'" class="auth-hint">
        Pseudo visible des autres joueurs : 3 à 20 caractères (lettres, chiffres, _ et -), au moins 2 lettres, sans mot réservé ni grossier. Mot de passe : 8 caractères minimum. Pas d’e-mail : un mot de passe perdu ne se récupère pas.
      </p>
      <Banner v-if="error" kind="error" class="auth-error">{{ error }}</Banner>
      <button type="submit" class="btn btn-primary" :disabled="busy">{{ mode === 'register' ? 'Créer mon compte' : 'Se connecter' }}</button>
    </form>
    </div>
  </main>
</template>
