import { useCallback, useEffect, useRef, useState } from 'react'
import { BookOpen, Download, FolderOpen, RefreshCw, Search, Star } from 'lucide-react'
import { bible } from './bridge'
import { useLanguage } from './i18n'
import type { BibleCatalog, BibleSettings, DownloadProgress } from './model'
import { normalizeBook } from './scripture'

type Action = (request: () => Promise<BibleSettings>) => Promise<void>

export function Translations({ settings, refresh, runAction, busy, error }: {
  settings?: BibleSettings
  refresh: () => Promise<void>
  runAction: Action
  busy: boolean
  error: boolean
}) {
  const { t, language } = useLanguage()
  const [catalog, setCatalog] = useState<BibleCatalog>()
  const [catalogError, setCatalogError] = useState(false)
  const [actionError, setActionError] = useState<'settings' | 'download'>()
  const [languageFilter, setLanguageFilter] = useState('')
  const [filter, setFilter] = useState('')
  const [loading, setLoading] = useState(true)
  const [downloadId, setDownloadId] = useState('')
  const [progress, setProgress] = useState<DownloadProgress>()
  const refreshSequence = useRef(0)

  const loadCatalog = useCallback(async () => {
    const sequence = ++refreshSequence.current
    setLoading(true)
    setCatalogError(false)
    try {
      const result = await bible.catalog()
      if (sequence === refreshSequence.current) setCatalog(result)
    } catch (error) {
      console.error(error)
      if (sequence === refreshSequence.current) setCatalogError(true)
    } finally {
      if (sequence === refreshSequence.current) setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadCatalog()
    return () => { refreshSequence.current++ }
  }, [loadCatalog])

  useEffect(() => {
    let current = true
    let unlisten: (() => void) | undefined
    void bible.progress(value => { if (current) setProgress(value) })
      .then(remove => { if (current) unlisten = remove; else remove() })
      .catch(error => console.error(error))
    return () => { current = false; unlisten?.() }
  }, [])

  async function changeSettings(request: () => Promise<BibleSettings>) {
    setActionError(undefined)
    try {
      await runAction(request)
    } catch {
      setActionError('settings')
    }
  }

  async function download(id: string) {
    if (!catalog || busy) return
    setProgress(undefined)
    setDownloadId(id)
    setActionError(undefined)
    try {
      await runAction(() => bible.download(catalog.revision, id))
    } catch {
      setActionError('download')
    } finally {
      setDownloadId('')
    }
  }

  const installed = settings?.databases ?? []
  const installedIds = new Set(installed.map(edition => edition.id.toLowerCase()))
  const remote = catalog?.translations.filter(edition => !installedIds.has(edition.id.toLowerCase())) ?? []
  const languageNames = new Intl.DisplayNames(language, { type: 'language' })
  const languages = [...new Set(remote.map(edition => edition.language))].sort()
  const normalized = normalizeBook(filter)
  const available = remote.filter(edition => (!languageFilter || !languages.includes(languageFilter) || edition.language === languageFilter)
    && normalizeBook(`${edition.id} ${edition.name}`).includes(normalized))

  return <section className="translations surface">
    <div className="library-inner">
      <header className="library-header">
        <div>
          <h1>{t('Translations')}</h1>
          <p><FolderOpen size={16} />{t('Shared with Lighthouse Media Center')} <code>~/.verse-database</code></p>
        </div>
        <button type="button" className="button" disabled={busy || loading}
          onClick={() => { void refresh(); void loadCatalog() }}><RefreshCw size={16} />{t('Refresh translations')}</button>
      </header>
      <section className="library-section">
        <h2>{t('Installed')}</h2>
        <p>{t('Choose which installed translations are available in the reader.')}</p>
        {error && <p className="inline-error" role="alert">{t('Could not load translations.')}</p>}
        {actionError === 'settings' && <p className="inline-error" role="alert">{t('Could not save translation settings.')}</p>}
        {!error && !settings ? <p className="panel-status" role="status">{t('Loading translations…')}</p>
          : settings && !installed.length ? <p className="library-empty">{t('No translations installed.')}</p>
            : <ul className="translation-list">
              {installed.map(edition => <li key={edition.id}>
                <span className="edition-icon"><BookOpen size={17} /></span>
                <span className="edition-description"><strong>{edition.name}</strong><small>{edition.id}</small></span>
                {edition.id === settings?.defaultId ? <span className="default-edition"><Star size={15} />{t('Default')}</span>
                  : <button type="button" className="text-button default-action" disabled={!edition.enabled || busy}
                    onClick={() => void changeSettings(() => bible.setDefault(edition.id))}>{t('Set as default')}</button>}
                <input type="checkbox" className="switch" aria-label={t('Enable {name}', { name: edition.name })}
                  checked={edition.enabled} disabled={busy}
                  onChange={event => {
                    const enabled = event.target.checked
                    void changeSettings(() => bible.setEnabled(edition.id, enabled))
                  }} />
              </li>)}
            </ul>}
      </section>
      <section className="library-section">
        <h2>{t('Available to download')}</h2>
        {catalog && <div className="library-filters">
          <label className="filter-field"><Search size={16} /><input type="search" aria-label={t('Filter translations')}
            placeholder={t('Filter translations')} value={filter} onChange={event => setFilter(event.target.value)} /></label>
          <select aria-label={t('Translation language')} value={languages.includes(languageFilter) ? languageFilter : ''}
            onChange={event => setLanguageFilter(event.target.value)}>
            <option value="">{t('All languages')}</option>
            {languages.map(value => <option value={value} key={value}>{languageNames.of(value) ?? value}</option>)}
          </select>
        </div>}
        {catalogError && <p className="inline-error" role="alert">{t('Could not load the translation catalog.')} <button type="button" className="text-button" onClick={() => void loadCatalog()}>{t('Retry')}</button></p>}
        {actionError === 'download' && <p className="inline-error" role="alert">{t('Download failed.')}</p>}
        {loading && !catalog ? <p className="panel-status" role="status">{t('Loading translation catalog…')}</p>
          : catalog && !available.length ? <p className="library-empty">{t(remote.length ? 'No translations match these filters.' : 'No translations are available to download.')}</p>
            : <ul className="translation-list">
              {available.map(edition => {
                const percent = progress?.id === edition.id ? Math.round(progress.received * 100 / progress.total) : undefined
                const collection = edition.collection === 'Complete Bible' || edition.collection === 'New Testament' || edition.collection === 'Old Testament'
                  ? t(edition.collection) : edition.collection
                const metadata = [languageNames.of(edition.language), collection, t('{count} books', { count: edition.books })].filter(Boolean).join(' · ')
                return <li key={edition.id}>
                  <span className="edition-icon"><BookOpen size={17} /></span>
                  <span className="edition-description"><strong>{edition.name}</strong><small>{metadata}</small></span>
                  {downloadId === edition.id ? <div className="download-progress" role="status">
                    <progress aria-label={t('Downloading…')} value={percent} max={100} />
                    <span>{percent === undefined ? t('Downloading…') : `${percent}%`}</span>
                  </div> : <button type="button" className="button" disabled={busy}
                    aria-label={t('Download {name}', { name: edition.name })}
                    onClick={() => void download(edition.id)}><Download size={15} />{t('Download')}</button>}
                </li>
              })}
            </ul>}
      </section>
    </div>
  </section>
}
