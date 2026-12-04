import { useEffect, useRef, useState } from 'react'
import { BookOpen, BookmarkPlus, ChevronLeft, ChevronRight, Download, LibraryBig } from 'lucide-react'
import { bible } from './bridge'
import { useLanguage } from './i18n'
import type { BibleEdition, Book, Location, ScriptureItem, Verse } from './model'
import { adjacentChapter } from './scripture'
import { SearchBox } from './SearchBox'

type Chapter = { key: string; verses?: Verse[] }

export function TranslationPicker({ enabled, translation, onChange }: {
  enabled: BibleEdition[]
  translation: string
  onChange: (id: string) => void
}) {
  const { t } = useLanguage()
  return <label className="translation-picker" title={enabled.find(edition => edition.id === translation)?.name}>
    <BookOpen size={17} />
    <select aria-label={t('Reading translation')} value={translation} onChange={event => onChange(event.target.value)} disabled={!enabled.length}>
      {!enabled.length && <option value="">{t('Translations')}</option>}
      {enabled.map(edition => <option key={edition.id} value={edition.id}>{edition.name}</option>)}
    </select>
  </label>
}

export function Reader({ enabled, translation, changeTranslation, books, booksLoading, location, navigate,
  installed, settingsLoading, settingsError, openLibrary, addPassage, notice }: {
  enabled: BibleEdition[]
  translation: string
  changeTranslation: (id: string) => void
  books: Book[]
  booksLoading: boolean
  location?: Location
  navigate: (location: Location) => void
  installed: boolean
  settingsLoading: boolean
  settingsError: boolean
  openLibrary: () => void
  addPassage: (item: Omit<ScriptureItem, 'id'>) => void
  notice: string
}) {
  const { t } = useLanguage()
  const [chapterResult, setChapter] = useState<Chapter>()
  const viewport = useRef<HTMLDivElement>(null)
  const book = books.find(entry => entry.id === location?.book)
  const chapter = location?.chapter ?? 1
  const key = book ? `${translation}/${book.id}/${chapter}` : ''
  const result = chapterResult?.key === key ? chapterResult : undefined
  const verses = result?.verses
  const first = location?.verse
  const last = location?.endVerse ?? first
  const previous = book ? adjacentChapter(books, { book, chapter }, -1) : undefined
  const next = book ? adjacentChapter(books, { book, chapter }, 1) : undefined
  const selected = first === undefined ? [] : verses?.filter(row => row.verse >= first && row.verse <= (last ?? first)) ?? []
  const edition = enabled.find(value => value.id === translation)

  useEffect(() => {
    if (!key || !book) return
    let current = true
    void bible.verses(translation, book.id, chapter)
      .then(verses => { if (current) setChapter({ key, verses }) })
      .catch(() => { if (current) setChapter({ key }) })
    return () => { current = false }
  }, [book, chapter, key, translation])

  useEffect(() => {
    if (!result?.verses || !viewport.current) return
    const row = first === undefined ? null : viewport.current.querySelector<HTMLElement>(`[data-verse="${first}"]`)
    if (row) row.scrollIntoView({ block: 'center' })
    else viewport.current.scrollTop = 0
  }, [result, first])

  function save(verse: number, endVerse?: number) {
    if (!book || !verses) return
    const excerpt = verses.filter(row => row.verse >= verse && row.verse <= (endVerse ?? verse))
      .map(row => row.text).join('\n')
    addPassage({
      kind: 'scripture',
      reference: { translation, book: book.id, chapter, verse, endVerse },
      label: `${book.name} ${chapter}:${verse}${endVerse === undefined ? '' : `–${endVerse}`}`,
      excerpt,
    })
  }

  return <section className="reader surface">
    <div className="reader-toolbar">
      <div className="reader-search">
        {!!translation
          ? <SearchBox key={translation} books={books} translation={translation} onSelect={navigate} />
          : <h1 className="toolbar-title">{t('Reader')}</h1>}
      </div>
      <TranslationPicker enabled={enabled} translation={translation} onChange={changeTranslation} />
    </div>
    {book && <div className="chapter-toolbar">
      <div className="chapter-location">
        <select className="book-picker" aria-label={t('Choose a book')} value={book.id}
          onChange={event => navigate({ book: event.target.value, chapter: 1 })}>
          {books.map(entry => <option value={entry.id} key={entry.id}>{entry.name}</option>)}
        </select>
        <span className="chapter-divider" aria-hidden="true">/</span>
        <select aria-label={t('Chapter')} value={chapter}
          onChange={event => navigate({ book: book.id, chapter: Number(event.target.value) })}>
          {Array.from({ length: book.chapters }, (_, index) => <option key={index + 1} value={index + 1}>
            {t('Chapter {number}', { number: index + 1 })}
          </option>)}
        </select>
      </div>
      <div className="chapter-actions">
        <button type="button" className="button save-passage" disabled={!selected.length || first === undefined}
          onClick={() => { if (first !== undefined) save(first, location?.endVerse) }}>
          <BookmarkPlus size={16} /><span>{t('Add to note')}</span>
        </button>
        <div className="chapter-arrows">
          <button type="button" className="icon-button" disabled={!previous} title={t('Previous chapter')} aria-label={t('Previous chapter')}
            onClick={() => { if (previous) navigate({ book: previous.book.id, chapter: previous.chapter }) }}><ChevronLeft size={18} /></button>
          <button type="button" className="icon-button" disabled={!next} title={t('Next chapter')} aria-label={t('Next chapter')}
            onClick={() => { if (next) navigate({ book: next.book.id, chapter: next.chapter }) }}><ChevronRight size={18} /></button>
        </div>
      </div>
    </div>}
    <div className="reading-viewport" ref={viewport}>
      {settingsLoading ? <p className="panel-status" role="status">{t('Loading translations…')}</p>
        : settingsError ? <p className="panel-status" role="alert">{t('Could not load translations.')}</p>
          : !translation ? <div className="empty-state">
            <span className="empty-icon"><LibraryBig size={27} /></span>
            <h1>{t(installed ? 'Enable a Bible translation' : 'Download a Bible translation')}</h1>
            <p>{t(installed ? 'Choose which installed translations are available in the reader.' : 'Download a translation to start reading and searching offline.')}</p>
            <button type="button" className="button primary" onClick={openLibrary}><Download size={17} />{t('Manage translations')}</button>
          </div> : booksLoading ? <p className="panel-status" role="status">{t('Loading books…')}</p>
            : !book ? <p className="panel-status" role="alert">{t('Could not load the books in this translation.')}</p>
              : <article className="chapter">
                <header className="chapter-heading">
                  {edition && <p>{edition.name}</p>}
                  <h1>{book.name} <span>{chapter}</span></h1>
                  <div className="chapter-rule" />
                </header>
                {!result ? <p className="panel-status" role="status">{t('Loading chapter…')}</p>
                  : !verses ? <p className="panel-status" role="alert">{t('Could not load this chapter.')}</p>
                    : !verses.length ? <p className="panel-status">{t('No verses are available in this chapter.')}</p>
                      : <ol className="verse-list">
                        {verses.map(verse => {
                          const active = first !== undefined && verse.verse >= first && verse.verse <= (last ?? first)
                          const reference = `${book.name} ${chapter}:${verse.verse}`
                          return <li key={verse.verse} data-verse={verse.verse} className={active ? 'highlighted' : undefined}>
                            <button type="button" className="verse-row" aria-pressed={active} aria-label={`${reference} ${verse.text}`}
                              onClick={() => navigate({ book: book.id, chapter, verse: verse.verse })}>
                              <span className="verse-number">{verse.verse}</span><span className="verse-text">{verse.text}</span>
                            </button>
                            <button type="button" className="icon-button verse-save" aria-label={t('Add {reference} to a note', { reference })}
                              title={t('Add to note')} onClick={() => save(verse.verse)}><BookmarkPlus size={17} /></button>
                          </li>
                        })}
                      </ol>}
              </article>}
    </div>
    {notice && <div className="toast" role="status">{notice}</div>}
  </section>
}
