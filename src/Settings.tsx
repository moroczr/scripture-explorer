import { useLayoutEffect, useState } from 'react'
import { BookOpen } from 'lucide-react'
import { useLanguage } from './i18n'

const themes = [
  { id: 'classic', name: 'Classic', description: 'Green and cream' },
  { id: 'forest', name: 'Forest', description: 'Misty evergreens' },
  { id: 'midnight', name: 'Midnight Blue', description: 'Mountain lake at dusk' },
  { id: 'ember', name: 'Ember', description: 'Desert canyon at sunset' },
] as const

type Theme = (typeof themes)[number]['id']
const themeKey = 'scripture-explorer-theme'

function readTheme(): Theme {
  try {
    const stored = localStorage.getItem(themeKey)
    return themes.find(theme => theme.id === stored)?.id ?? 'classic'
  } catch {
    return 'classic'
  }
}

export function useTheme() {
  const [theme, setTheme] = useState(readTheme)

  useLayoutEffect(() => {
    document.documentElement.dataset.theme = theme
    try {
      localStorage.setItem(themeKey, theme)
    } catch {
      // The selected theme still applies for this session.
    }
  }, [theme])

  return { theme, setTheme }
}

export function Settings({ theme, setTheme }: { theme: Theme; setTheme: (theme: Theme) => void }) {
  const { t } = useLanguage()

  return <section className="surface settings-panel" aria-labelledby="settings-title">
    <div className="settings-inner">
      <header className="settings-header"><h1 id="settings-title">{t('Settings')}</h1></header>
      <fieldset className="theme-fieldset">
        <legend>{t('Appearance')}</legend>
        <div className="theme-options" role="radiogroup" aria-label={t('Theme')}>
          {themes.map(({ id, name, description }) => <label key={id} className="theme-option">
            <span className="theme-preview" data-theme={id} aria-hidden="true">
              <span className="theme-preview-sidebar"><BookOpen size={17} strokeWidth={1.7} /></span>
              <span className="theme-preview-workspace"><span className="theme-preview-page" /></span>
            </span>
            <span className="theme-option-details">
              <span>
                <strong id={`theme-${id}-name`}>{t(name)}</strong>
                <small id={`theme-${id}-description`}>{t(description)}</small>
              </span>
              <input type="radio" name="theme" value={id} checked={theme === id}
                aria-labelledby={`theme-${id}-name`} aria-describedby={`theme-${id}-description`}
                onChange={() => setTheme(id)} />
            </span>
          </label>)}
        </div>
      </fieldset>
    </div>
  </section>
}
