import { useCallback, useEffect, useState, type KeyboardEvent, type RefObject } from 'react'
import { BookOpen, BookmarkPlus, ChevronLeft, ChevronRight, Download, LibraryBig } from 'lucide-react'
import { useLanguage } from './i18n'
import type { BibleEdition, Book, Location, ScriptureItem, Verse } from './model'
import { adjacentChapter, verseLabel } from './scripture'
import { SearchBox } from './SearchBox'
import { useChapterPages, type Chapter } from './useChapterPages'

type VerseSelection = Location & { verse: number; anchor: number }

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

export function Reader({ enabled, translation, changeTranslation, books, booksLoading, searchInput, location, navigate, jump, onLocationChange,
  installed, settingsLoading, settingsError, openLibrary, addPassage, notice }: {
  enabled: BibleEdition[]
  translation: string
  changeTranslation: (id: string) => void
  books: Book[]
  booksLoading: boolean
  searchInput: RefObject<HTMLInputElement | null>
  location?: Location
  navigate: (location: Location) => void
  jump: number
  onLocationChange: (location: Location) => void
  installed: boolean
  settingsLoading: boolean
  settingsError: boolean
  openLibrary: () => void
  addPassage: (item: Omit<ScriptureItem, 'id'>) => void
  notice: string
}) {
  const { t } = useLanguage()
  const [selection, setSelection] = useState<{ translation: string; jump: number; range?: VerseSelection }>({ translation, jump })
  const { range } = selection
  const { book, pages, viewport, end, syncChapter, retryChapter } = useChapterPages({
    translation, books, location, jump, onChapterChange: onLocationChange,
  })
  if (selection.translation !== translation || selection.jump !== jump || (!range && location?.verse !== undefined)) {
    setSelection({
      translation,
      jump,
      range: location?.verse === undefined ? undefined : { ...location, verse: location.verse, anchor: location.verse },
    })
  }

  const clearSelection = useCallback(() => {
    setSelection(current => ({ ...current, range: undefined }))
    if (location?.verse !== undefined) onLocationChange({ book: location.book, chapter: location.chapter })
  }, [location, onLocationChange])

  useEffect(() => {
    if (!range) return
    function handleOutsideClick(event: MouseEvent) {
      if (event.target instanceof Element && !event.target.closest('.verse-list [data-verse], .save-passage')) {
        clearSelection()
      }
    }
    // Let navigation triggered by the same click select a new passage after clearing the old one.
    document.addEventListener('click', handleOutsideClick, true)
    return () => document.removeEventListener('click', handleOutsideClick, true)
  }, [range, clearSelection])

  const chapter = location?.chapter ?? 1
  const previous = book ? adjacentChapter(books, { book, chapter }, -1) : undefined
  const next = book ? adjacentChapter(books, { book, chapter }, 1) : undefined
  const selectedPage = range && pages.find(page => page.book.id === range.book && page.chapter === range.chapter)
  const selectionLabel = range && selectedPage?.status === 'ready'
    && selectedPage.verses.some(row => row.verse >= range.verse && row.verse <= (range.endVerse ?? range.verse))
    ? verseLabel({ ...selectedPage, verse: range.verse, endVerse: range.endVerse }) : undefined
  const edition = enabled.find(value => value.id === translation)

  function selectVerse(page: Chapter, verse: number, extend: boolean, start = verse) {
    const sameChapter = range?.book === page.book.id && range.chapter === page.chapter
    const anchor = extend ? (sameChapter ? range.anchor : start) : verse
    const next = {
      book: page.book.id,
      chapter: page.chapter,
      verse: Math.min(anchor, verse),
      endVerse: anchor === verse ? undefined : Math.max(anchor, verse),
    }
    setSelection({ translation, jump, range: { ...next, anchor } })
    onLocationChange(next)
  }

  function save(page: Chapter, verse: number, endVerse?: number) {
    if (page.status !== 'ready') return
    const excerpt = page.verses.filter(row => row.verse >= verse && row.verse <= (endVerse ?? verse))
      .map(row => row.text).join('\n')
    addPassage({
      kind: 'scripture',
      reference: { translation, book: page.book.id, chapter: page.chapter, verse, endVerse },
      label: verseLabel({ ...page, verse, endVerse }),
      excerpt,
    })
  }

  return <section className="reader surface">
    <div className="reader-toolbar">
      <div className="reader-search">
        {!!translation
          ? <SearchBox key={translation} books={books} translation={translation} onSelect={navigate} inputRef={searchInput} />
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
        <button type="button" className="button save-passage" disabled={!selectionLabel}
          title={selectionLabel ? t('Add {reference} to a note', { reference: selectionLabel }) : undefined}
          onClick={() => {
            if (!selectedPage || !range) return
            save(selectedPage, range.verse, range.endVerse)
            clearSelection()
          }}>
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
    <div className={book ? 'reading-viewport paged-reader' : 'reading-viewport'} ref={viewport} onScroll={syncChapter}>
      {settingsLoading ? <p className="panel-status" role="status">{t('Loading translations…')}</p>
        : settingsError ? <p className="panel-status" role="alert">{t('Could not load translations.')}</p>
          : !translation ? <div className="empty-state">
            <span className="empty-icon"><LibraryBig size={27} /></span>
            <h1>{t(installed ? 'Enable a Bible translation' : 'Download a Bible translation')}</h1>
            <p>{t(installed ? 'Choose which installed translations are available in the reader.' : 'Download a translation to start reading and searching offline.')}</p>
            <button type="button" className="button primary" onClick={openLibrary}><Download size={17} />{t('Manage translations')}</button>
          </div> : booksLoading ? <p className="panel-status" role="status">{t('Loading books…')}</p>
            : !book ? <p className="panel-status" role="alert">{t('Could not load the books in this translation.')}</p>
              : <>
                {pages.map(page => <ChapterPage key={`${translation}/${page.book.id}/${page.chapter}`} page={page}
                  edition={edition?.name} selection={page === selectedPage ? range : undefined}
                  select={(verse, extend, start) => selectVerse(page, verse, extend, start)}
                  save={(verse, endVerse) => save(page, verse, endVerse)} retry={retryChapter} />)}
                <div className="chapter-end" ref={end} aria-hidden="true" />
              </>}
    </div>
    {notice && <div className="toast" role="status">{notice}</div>}
  </section>
}

function ChapterPage({ page, edition, selection, select, save, retry }: {
  page: Chapter
  edition?: string
  selection?: VerseSelection
  select: (verse: number, extend: boolean, start?: number) => void
  save: (verse: number, endVerse?: number) => void
  retry: () => void
}) {
  const { t } = useLanguage()
  const firstChapter = page.chapter === 1
  const chapterLabel = t('Chapter {number}', { number: page.chapter })

  function extendWithArrow(event: KeyboardEvent<HTMLButtonElement>, verses: Verse[], index: number) {
    if (!event.shiftKey || event.altKey || event.ctrlKey || event.metaKey || event.nativeEvent.isComposing) return
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return
    const next = verses[index + (event.key === 'ArrowUp' ? -1 : 1)]
    if (!next) return
    event.preventDefault()
    select(next.verse, true, verses[index].verse)
    event.currentTarget.closest('ol')?.querySelector<HTMLButtonElement>(`[data-verse="${next.verse}"] .verse-row`)?.focus()
  }

  return <article className="chapter">
    <header className="chapter-heading">
      {edition && <p>{edition}</p>}
      <h1 aria-label={firstChapter ? undefined : `${page.book.name} ${chapterLabel}`}>
        {firstChapter && `${page.book.name} `}
        <span>{chapterLabel}</span>
      </h1>
      <div className="chapter-rule" />
    </header>
    {page.status === 'ready' ? page.verses.length ? <ol className="verse-list">
      {page.verses.map((verse, index) => {
        const active = !!selection && verse.verse >= selection.verse && verse.verse <= (selection.endVerse ?? selection.verse)
        const reference = verseLabel({ ...page, verse: verse.verse })
        const saveVerse = active ? selection.verse : verse.verse
        const saveEndVerse = active ? selection.endVerse : undefined
        const saveLabel = t('Add {reference} to a note', {
          reference: active ? verseLabel({ ...page, verse: saveVerse, endVerse: saveEndVerse }) : reference,
        })
        return <li key={verse.verse} data-verse={verse.verse} className={active ? 'highlighted' : undefined}>
          <button type="button" className="verse-row" aria-pressed={active} aria-label={`${reference} ${verse.text}`}
            onClick={event => select(verse.verse, event.shiftKey)} onKeyDown={event => extendWithArrow(event, page.verses, index)}>
            <span className="verse-number">{verse.verse}</span><span className="verse-text">{verse.text}</span>
          </button>
          <button type="button" className="icon-button verse-save" aria-label={saveLabel}
            title={saveLabel} onClick={() => save(saveVerse, saveEndVerse)}><BookmarkPlus size={17} /></button>
        </li>
      })}
    </ol> : <p className="panel-status">{t('No verses are available in this chapter.')}</p>
      : page.status === 'error' ? <div className="panel-status chapter-error">
        <p role="alert">{t('Could not load this chapter.')}</p>
        <button type="button" className="button" onClick={retry}>{t('Retry')}</button>
      </div> : <p className="panel-status" role="status">{t('Loading chapter…')}</p>}
  </article>
}
