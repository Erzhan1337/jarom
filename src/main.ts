import { createApp } from 'vue'
import '@fontsource-variable/golos-text'
import './styles/tokens.css'
import './styles/base.css'
import './lib/prefs'
import App from './App.vue'
import { router } from './router'
import { connectDb } from './db/live'
import { listenHotkeys } from './lib/hotkeys'

connectDb()
listenHotkeys()

// Просим браузер не удалять данные сайта при нехватке места.
void navigator.storage?.persist?.()

createApp(App).use(router).mount('#app')
