import { createRoot } from 'react-dom/client'
import '@fontsource-variable/manrope'
import { App } from './App'
import { LanguageProvider } from './i18n'
import './styles.css'

createRoot(document.getElementById('root')!).render(<LanguageProvider><App /></LanguageProvider>)
