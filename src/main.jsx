import React from 'react'
import ReactDOM from 'react-dom/client'
import { DirectionProvider } from '@radix-ui/react-direction'
import ThemeProvider from '@/components/ThemeProvider'
import { dir, loadLanguage } from '@/i18n'
import { t } from "@/i18n";
import { followVisibleScreen } from '@/lib/visibleScreen'
import '@/index.css'

followVisibleScreen()

// The language is in the saved setting now, so keep it out of links people copy.
const url = new URL(window.location.href)
if (url.searchParams.has('lang')) {
  url.searchParams.delete('lang')
  window.history.replaceState(window.history.state, '', url)
}

// A tab opened before a deploy asks for files that are gone. Load the page again to get the
// new ones, but not over and over if that doesn't help.
window.addEventListener('vite:preloadError', (event) => {
  try {
    if (Date.now() - Number(sessionStorage.getItem('shelf_reloaded_at')) < 60_000) return
    sessionStorage.setItem('shelf_reloaded_at', String(Date.now()))
  } catch { return }
  event.preventDefault()
  window.location.reload()
})

// The app is imported after the dictionary because its modules call t() as they load.
loadLanguage()
  .catch((e) => console.error('Could not load translations', e))
  .then(() => import('@/App.jsx'))
  .then(({ default: App }) => {
    ReactDOM.createRoot(document.getElementById('root')).render(
      <DirectionProvider dir={dir}>
        <ThemeProvider>
          <App />
        </ThemeProvider>
      </DirectionProvider>
    )
  })
