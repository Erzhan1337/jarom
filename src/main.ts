import { createApp } from 'vue'
import '@fontsource-variable/golos-text'
import '@fontsource-variable/jetbrains-mono'
import './styles/tokens.css'
import './styles/base.css'
import './styles/code.css'
import './lib/prefs'
import App from './App.vue'
import { router } from './router'
import { connectDb } from './db/live'
import { startSync } from './lib/sync/engine'
import { setupPwa } from './lib/pwa'
import { trackRecent } from './lib/recent'
import { restoreUnsaved } from './lib/rescue'
import { watchIdle } from './lib/vault/vault'
import { listenHotkeys } from './lib/hotkeys'

connectDb()
void restoreUnsaved()
trackRecent()
setupPwa()
startSync()
watchIdle()
listenHotkeys()

// Просим браузер не удалять данные сайта при нехватке места.
void navigator.storage?.persist?.()

createApp(App).use(router).mount('#app')
