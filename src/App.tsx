import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { BookOpen, Languages, LibraryBig, NotebookPen, Settings as SettingsIcon } from 'lucide-react'
import { isTauri } from '@tauri-apps/api/core'
import { bible } from './bridge'
import { useLanguage } from './i18n'
import type { BibleSettings, Book, Location, ScriptureItem, ScriptureReference } from './model'
import { Notebook, StudySidebar } from './Notebook'
import { Reader } from './Reader'
import { Settings, useTheme } from './Settings'
import { Translations } from './Translations'
import { useNotes } from './useNotes'

const sections = [
  { id: 'reader', title: 'Reader', icon: BookOpen },
  { id: 'notes', title: 'Notes', icon: NotebookPen },
  { id: 'translations', title: 'Translations', icon: LibraryBig },
  { id: 'settings', title: 'Settings', icon: SettingsIcon },
] as const

type Section = (typeof sections)[number]['id']
const noBooks: Book[] = []
const commandKey = /^Mac/i.test(globalThis.navigator?.platform ?? '')
  ? { modifier: 'metaKey', other: 'ctrlKey', shortcut: 'Meta+B' } as const
  : { modifier: 'ctrlKey', other: 'metaKey', shortcut: 'Control+B' } as const

function storedLocation(translation: string): Location | undefined {
  try {
    return JSON.parse(localStorage.getItem(`scripture-explorer-location/${translation}`) ?? 'null') ?? undefined
  } catch {
    return undefined
  }
}

export function App() {
  const { t, language, setLanguage } = useLanguage()
  if (!isTauri()) {
    return <main className="empty-state desktop-only">
      <span className="empty-icon"><BookOpen size={28} /></span>
      <h1>{t('Scripture Explorer')}</h1>
      <p>{t('Open Scripture Explorer in the desktop app.')}</p>
    </main>
  }
  return <DesktopApp language={language} setLanguage={setLanguage} />
}

function DesktopApp({ language, setLanguage }: Pick<ReturnType<typeof useLanguage>, 'language' | 'setLanguage'>) {
  const { t } = useLanguage()
  const { theme, setTheme } = useTheme()
  const [section, setSection] = useState<Section>('reader')
  const searchInput = useRef<HTMLInputElement>(null)
  const focusSearchOnOpen = useRef(false)
  const [settings, setSettings] = useState<BibleSettings>()
  const [settingsError, setSettingsError] = useState(false)
  const [busy, setBusy] = useState(false)
  const pending = useRef(false)
  const version = useRef(0)
  const [requested, setRequested] = useState('')
  const [position, setPosition] = useState<{ translation: string; location: Location; jump: number }>()
  const [bookList, setBookList] = useState<{ translation: string; books?: Book[] }>()
  const [notice, setNotice] = useState('')
  const noticeTimer = useRef<number | undefined>(undefined)
  const notebook = useNotes()
  const [noteId, setNoteId] = useState('')
  const activeNote = notebook.notes?.find(note => note.id === noteId) ?? notebook.notes?.[0]
  const enabled = settings?.databases.filter(edition => edition.enabled) ?? []
  const translation = enabled.some(edition => edition.id === requested) ? requested : settings?.defaultId ?? ''
  const books = bookList?.translation === translation ? bookList.books ?? noBooks : noBooks
  const persisted = position?.translation === translation ? position.location : storedLocation(translation)
  const currentBook = books.find(book => book.id === persisted?.book) ?? books[0]
  const location = currentBook ? persisted?.book === currentBook.id && persisted.chapter >= 1 && persisted.chapter <= currentBook.chapters
    ? persisted : { book: currentBook.id, chapter: 1 } : undefined

  useEffect(() => {
    function focusSearch(event: KeyboardEvent) {
      if (!translation || event.defaultPrevented || event.isComposing || event.repeat || event.shiftKey
        || event.altKey || !event[commandKey.modifier] || event[commandKey.other] || event.key.toLowerCase() !== 'b') return
      event.preventDefault()
      if (searchInput.current) searchInput.current.focus({ preventScroll: true })
      else {
        focusSearchOnOpen.current = true
        setSection('reader')
      }
    }
    window.addEventListener('keydown', focusSearch)
    return () => window.removeEventListener('keydown', focusSearch)
  }, [translation])

  useLayoutEffect(() => {
    if (!focusSearchOnOpen.current || !searchInput.current) return
    focusSearchOnOpen.current = false
    searchInput.current.focus({ preventScroll: true })
  }, [section, translation])

  const refresh = useCallback(async () => {
    if (pending.current) return
    const request = ++version.current
    try {
      const result = await bible.settings()
      if (request === version.current) {
        setSettings(result)
        setSettingsError(false)
      }
    } catch (error) {
      console.error(error)
      if (request === version.current) setSettingsError(true)
    }
  }, [])

  useEffect(() => {
    void refresh()
    const focus = () => { void refresh() }
    window.addEventListener('focus', focus)
    return () => { version.current++; window.removeEventListener('focus', focus) }
  }, [refresh])

  useEffect(() => {
    if (!translation) return
    let current = true
    void bible.books(translation)
      .then(books => { if (current) setBookList({ translation, books }) })
      .catch(error => { console.error(error); if (current) setBookList({ translation }) })
    return () => { current = false }
  }, [translation])

  useEffect(() => () => window.clearTimeout(noticeTimer.current), [])

  function showNotice(message: string) {
    window.clearTimeout(noticeTimer.current)
    setNotice(message)
    noticeTimer.current = window.setTimeout(() => setNotice(''), 3500)
  }

  async function runAction(request: () => Promise<BibleSettings>) {
    if (pending.current) return
    pending.current = true
    version.current++
    setBusy(true)
    try {
      setSettings(await request())
      setSettingsError(false)
      bible.clearSearchIndex()
    } catch (error) {
      console.error(error)
      throw error
    } finally {
      pending.current = false
      setBusy(false)
    }
  }

  function rememberLocation(next: Location, edition: string, jump: boolean) {
    setPosition(current => ({ translation: edition, location: next, jump: (current?.jump ?? 0) + Number(jump) }))
    localStorage.setItem(`scripture-explorer-location/${edition}`, JSON.stringify(next))
  }

  function goTo(next: Location, edition = translation) {
    rememberLocation(next, edition, true)
  }

  function createNote() {
    const id = crypto.randomUUID()
    notebook.edit(notes => [...notes, { id, title: '', items: [] }])
    setNoteId(id)
    setSection('notes')
  }

  function addPassage(item: Omit<ScriptureItem, 'id'>) {
    if (!notebook.notes) {
      showNotice(t(notebook.loadError ? 'Could not load notes.' : 'Loading notes…'))
      return
    }
    const entry = { ...item, id: crypto.randomUUID() }
    const title = activeNote ? activeNote.title.trim() || t('Untitled note') : item.label
    const target = activeNote?.id
    const id = target ?? crypto.randomUUID()
    notebook.edit(notes => target
      ? notes.map(note => note.id === target ? { ...note, items: [...note.items, entry] } : note)
      : [...notes, { id, title, items: [entry] }])
    setNoteId(id)
    showNotice(t('Added to {title}', { title }))
  }

  function openPassage(reference: ScriptureReference) {
    const edition = settings?.databases.find(value => value.id === reference.translation)
    if (!edition?.enabled) {
      showNotice(t(edition ? 'Enable {id} in Translations to open this passage.' : 'Install {id} to open this passage.', { id: reference.translation }))
      return
    }
    setRequested(edition.id)
    goTo(reference, edition.id)
    setSection('reader')
  }

  return <main className="app-shell">
    <aside className="main-sidebar">
      <button type="button" className="brand" onClick={() => setSection('reader')}>
        <span className="brand-mark"><BookOpen size={23} strokeWidth={1.7} /></span>
        <span>{t('Scripture Explorer')}</span>
      </button>
      <nav className="main-navigation" aria-label={t('Sections')}>
        {sections.map(({ id, title, icon: Icon }) => <button key={id} type="button" aria-current={section === id ? 'page' : undefined}
          aria-keyshortcuts={id === 'reader' && translation ? commandKey.shortcut : undefined}
          onClick={() => setSection(id)}><Icon size={18} strokeWidth={1.8} /><span>{t(title)}</span></button>)}
      </nav>
      {section === 'reader' && !!books.length && <section className="contents">
        <h2>{t('Books')}</h2>
        <div className="contents-scroll">
          {books.map(book => <button key={book.id} type="button" aria-current={location?.book === book.id ? 'location' : undefined}
            onClick={() => goTo({ book: book.id, chapter: 1 })}>{book.name}</button>)}
        </div>
      </section>}
      <label className="language-picker"><Languages size={17} /><select aria-label={t('Language')} value={language}
        onChange={event => setLanguage(event.target.value === 'hu' ? 'hu' : 'en')}>
        <option value="en">English</option><option value="hu">Magyar</option>
      </select></label>
    </aside>
    <div className={`workspace ${section === 'reader' || section === 'notes' ? 'with-study ' : ''}${section}-workspace`}>
      {section === 'reader' ? <>
        <Reader enabled={enabled} translation={translation} changeTranslation={setRequested} books={books} searchInput={searchInput}
          booksLoading={!!translation && bookList?.translation !== translation} location={location} navigate={goTo}
          jump={position?.jump ?? 0} onLocationChange={next => rememberLocation(next, translation, false)}
          installed={!!settings?.databases.length} settingsLoading={!settings && !settingsError} settingsError={!settings && settingsError}
          openLibrary={() => setSection('translations')} addPassage={addPassage} notice={notice} />
        <StudySidebar compact notebook={notebook} selected={activeNote} chooseNote={setNoteId}
          createNote={createNote} openNotes={() => setSection('notes')} />
      </> : section === 'notes' ? <>
        <Notebook key={activeNote?.id ?? 'empty'} notebook={notebook} selected={activeNote} enabled={enabled} translation={translation}
          books={books} changeTranslation={setRequested} createNote={createNote} openPassage={openPassage}
          openReader={() => setSection('reader')} />
        <StudySidebar notebook={notebook} selected={activeNote} chooseNote={setNoteId} createNote={createNote}
          openNotes={() => setSection('notes')} />
        {notice && <div className="toast notes-toast" role="status">{notice}</div>}
      </> : section === 'translations'
        ? <Translations settings={settings} refresh={refresh} runAction={runAction} busy={busy} error={settingsError} />
        : <Settings theme={theme} setTheme={setTheme} />}
    </div>
  </main>
}
