import './models.css'
import { createApp } from 'vue'
import ModelApp from './ModelApp.vue'

export function mountModelViewer(selector: string): void {
  createApp(ModelApp).mount(selector)
}
