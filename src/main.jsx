import React from 'react'
import ReactDOM from 'react-dom/client'
import { DirectionProvider } from '@radix-ui/react-direction'
import ThemeProvider from '@/components/ThemeProvider'
import { dir, loadLanguage } from '@/i18n'
import { t } from "@/i18n";
import '@/index.css'

// The language is in the saved setting now, so keep it out of links people copy.
const url = new URL(window.location.href)
if (url.searchParams.has('lang')) {
  url.searchParams.delete('lang')
  window.history.replaceState(window.history.state, '', url)
}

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
