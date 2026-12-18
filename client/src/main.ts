import './style.css'
import './theme.css'
import './menu.css'
import './screens.css'
import './heroes.css'
import './workshop.css'
import './raid.css'
import './replay.css'
import './editor.css'
import './editor-panel.css'
import './editor-view.css'
import './volume.css'
import './tutorial.css'
import './feedback.css'
import './talents.css'
import './confirm.css'
import { createApp } from 'vue'
import App from './App.vue'
import { getSoundPlayer } from './audio/sound-player.ts'
import { listenForClicks } from './audio/ui-sounds.ts'
import { lockMobileGestures } from './input/mobile.ts'
import { parseModelPath } from './models/model-route.ts'
import { preloadModels } from './scene/game-models.ts'

// ?touch affiche les contrôles tactiles sur ordinateur (pour les essayer sans téléphone).
if (new URLSearchParams(location.search).has('touch')) document.body.classList.add('force-touch')
if (parseModelPath(location.pathname)) {
  // Lecteur des modèles : sans compte ni son, chargé à part pour ne pas alourdir le jeu.
  void import('./models/mount.ts').then(({ mountModelViewer }) => mountModelViewer('#app'))
} else {
  lockMobileGestures()
  void preloadModels()
  getSoundPlayer().listenForGesture()
  listenForClicks(getSoundPlayer())
  createApp(App).mount('#app')
}
