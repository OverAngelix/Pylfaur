import './style.css'
import './theme.css'
import './menu.css'
import './screens.css'
import './raid.css'
import './replay.css'
import './editor.css'
import { createApp } from 'vue'
import App from './App.vue'
import { lockMobileGestures } from './input/mobile.ts'

// ?touch affiche les contrôles tactiles sur ordinateur (pour les essayer sans téléphone).
if (new URLSearchParams(location.search).has('touch')) document.body.classList.add('force-touch')
lockMobileGestures()
createApp(App).mount('#app')
