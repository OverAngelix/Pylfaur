<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { login, registerAccount } from '../auth-api.ts'
import type { Session } from '../session.ts'
import PasswordField from '../components/PasswordField.vue'
import Banner from '../components/Banner.vue'

const props = defineProps<{ notice?: string }>()
const emit = defineEmits<{ authenticated: [session: Session] }>()

type Mode = 'login' | 'register'
const mode = ref<Mode>('login')
const username = ref('')
const password = ref('')
const confirm = ref('')
const error = ref<string | undefined>(undefined)
const busy = ref(false)
const registerHint = 'Pseudo visible des autres joueurs : 3 à 20 caractères (lettres, chiffres, _ et -), au moins 2 lettres, sans mot réservé ni grossier. Mot de passe : 8 caractères minimum. Pas d’e-mail : un mot de passe perdu ne se récupère pas.'

const screen = ref<HTMLElement | null>(null)
const column = ref<HTMLElement | null>(null)
const panel = ref<HTMLElement | null>(null)
let viewport: VisualViewport | null = null

// Sur téléphone, le clavier réduit la zone visible sans toujours redimensionner la page.
function fitViewport(): void {
  if (!screen.value || !column.value || !viewport) return
  screen.value.style.setProperty('--auth-visible-height', `${viewport.height}px`)
  screen.value.style.setProperty('--auth-visible-top', `${viewport.offsetTop}px`)
  const field = document.activeElement
  if (!(field instanceof HTMLInputElement) || !column.value.contains(field)) return
  const scrollArea = panel.value && getComputedStyle(panel.value).overflowY === 'auto' ? panel.value : column.value
  const visible = scrollArea.getBoundingClientRect()
  const bounds = field.getBoundingClientRect()
  if (bounds.bottom > visible.bottom) scrollArea.scrollTop += bounds.bottom - visible.bottom + 8
  else if (bounds.top < visible.top) scrollArea.scrollTop += bounds.top - visible.top - 8
}

onMounted(() => {
  if (!window.matchMedia?.('(max-width: 859px), (pointer: coarse)').matches) return
  viewport = window.visualViewport
  viewport?.addEventListener('resize', fitViewport)
  viewport?.addEventListener('scroll', fitViewport)
  fitViewport()
})
onBeforeUnmount(() => {
  viewport?.removeEventListener('resize', fitViewport)
  viewport?.removeEventListener('scroll', fitViewport)
})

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
  <main ref="screen" class="screen auth-screen themed">
    <div ref="column" class="auth-column">
      <header class="menu-header">
        <h1 class="menu-title">Pylfaur</h1>
        <p class="menu-subtitle">Bâtis · Piège · Pille</p>
        <p v-if="mode === 'register'" class="auth-hint auth-hint-landscape">{{ registerHint }}</p>
      </header>
      <div ref="panel" class="auth-panel">
        <Banner v-if="props.notice" kind="info" class="auth-notice" inline>{{ props.notice }}</Banner>

        <div class="auth-card card">
          <p class="auth-lead">Connecte-toi pour jouer.</p>
          <div class="auth-tabs" role="tablist">
            <button type="button" role="tab" data-tab="login" :aria-selected="mode === 'login'" :class="{ active: mode === 'login' }" @click="setMode('login')">
              Se connecter
            </button>
            <button type="button" role="tab" data-tab="register" :aria-selected="mode === 'register'" :class="{ active: mode === 'register' }" @click="setMode('register')">
              Créer un compte
            </button>
          </div>

          <form autocomplete="off" class="auth-form" :data-mode="mode" @submit.prevent="submit">
            <label>
              Pseudo
              <input v-model="username" name="username" type="text" autocapitalize="off" spellcheck="false" maxlength="20" required />
            </label>
            <PasswordField :key="mode" v-model="password" name="password" label="Mot de passe" />
            <PasswordField v-if="mode === 'register'" v-model="confirm" name="confirm" label="Confirmation" />
            <p v-if="mode === 'register'" class="auth-hint auth-hint-form">{{ registerHint }}</p>
            <Banner v-if="error" kind="error" class="auth-error">{{ error }}</Banner>
            <button type="submit" class="btn btn-primary" :disabled="busy">{{ mode === 'register' ? 'Créer mon compte' : 'Se connecter' }}</button>
          </form>
        </div>
      </div>
    </div>
  </main>
</template>
