import { useEffect, useId, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { ArrowDownRight, Search, X } from 'lucide-react'
import { bible } from './bridge'
import { useLanguage } from './i18n'
import type { Book, Location, Verse } from './model'
import { lookupReference, referenceSuggestions, verseLabel, verseSpan, type PassageVerse } from './scripture'
import { canSearchVerseText } from './verseSearch'

type Option = { id: string; label: string; excerpt?: string; location?: Location; input?: string }
type Result<T> = { key: string; values: T[] | null }

export function SearchBox({ books, translation, onSelect, allowChapter = true, autoFocus = false }: {
  books: Book[]
  translation: string
  onSelect: (location: Location) => void
  allowChapter?: boolean
  autoFocus?: boolean
}) {
  const { t } = useLanguage()
  const id = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const [mode, setMode] = useState<'reference' | 'text'>('reference')
  const [query, setQuery] = useState('')
  const [expanded, setExpanded] = useState(false)
  const [active, setActive] = useState(-1)
  const [chapterResult, setChapter] = useState<Result<Verse>>()
  const [textResult, setTextResult] = useState<Result<PassageVerse>>()
  const reference = useMemo(() => lookupReference(query, books), [query, books])
  const bookId = reference.book?.id
  const { chapter, verseText } = reference
  const seekingVerses = expanded && mode === 'reference' && verseText !== undefined
  const chapterKey = seekingVerses && bookId && chapter ? `${translation}/${bookId}/${chapter}` : ''
  const textKey = expanded && mode === 'text' && canSearchVerseText(query) ? `${translation}/${query}` : ''
  const rows = chapterKey && chapterResult?.key === chapterKey ? chapterResult.values : undefined
  const matchingText = textKey && textResult?.key === textKey ? textResult.values : undefined

  useEffect(() => {
    if (!chapterKey || !bookId || !chapter) return
    let current = true
    void bible.verses(translation, bookId, chapter)
      .then(values => { if (current) setChapter({ key: chapterKey, values }) })
      .catch(() => { if (current) setChapter({ key: chapterKey, values: null }) })
    return () => { current = false }
  }, [bookId, chapter, chapterKey, translation])

  useEffect(() => {
    if (!textKey) return
    let current = true
    const timer = window.setTimeout(() => {
      void bible.search(translation, query)
        .then(values => { if (current) setTextResult({ key: textKey, values }) })
        .catch(() => { if (current) setTextResult({ key: textKey, values: null }) })
    }, 140)
    return () => { current = false; window.clearTimeout(timer) }
  }, [query, textKey, translation])

  const span = verseSpan(verseText)
  const first = rows?.find(row => row.verse === span?.verse)
  const last = span?.endVerse === undefined ? first : rows?.find(row => row.verse === span.endVerse)
  const exactVerse = span && first && last && reference.book && chapter ? {
    id: 'exact-verse',
    label: `${reference.book.name} ${chapter}:${span.verse}${span.endVerse === undefined ? '' : `–${span.endVerse}`}`,
    excerpt: rows?.filter(row => row.verse >= span.verse && row.verse <= (span.endVerse ?? span.verse))
      .map(row => row.text).join(' '),
    location: { book: reference.book.id, chapter, ...span },
  } : undefined
  const exactChapter = allowChapter && reference.book && chapter && verseText === undefined ? {
    id: 'exact-chapter',
    label: `${reference.book.name} ${chapter}`,
    location: { book: reference.book.id, chapter },
  } : undefined

  let options: Option[] = []
  if (expanded && query.trim()) {
    if (mode === 'text') {
      options = matchingText?.map(passage => ({
        id: `${passage.book.id}/${passage.chapter}/${passage.verse}`,
        label: verseLabel(passage),
        excerpt: passage.text,
        location: { book: passage.book.id, chapter: passage.chapter, verse: passage.verse },
      })) ?? []
    } else {
      options = referenceSuggestions(reference, rows ?? [])
        .filter(option => !(option.exact && (exactVerse || exactChapter)))
        .map(option => {
          if (reference.book && chapter && reference.segment === 'verse') {
            return {
              id: option.id,
              label: `${reference.book.name} ${chapter}:${option.label}`,
              excerpt: rows?.find(row => row.verse === Number(option.id))?.text,
              location: { book: reference.book.id, chapter, verse: Number(option.id) },
            }
          }
          return { id: option.id, label: reference.segment === 'chapter' ? t('Chapter {number}', { number: option.label }) : option.label, input: option.value }
        })
      if (exactVerse) options.unshift(exactVerse)
      if (exactChapter) options.unshift(exactChapter)
    }
  }

  const showResults = expanded && !!query.trim()
  let status = ''
  if (showResults) {
    if (mode === 'text' && !textKey) status = t('Enter at least 3 letters or numbers.')
    else if (rows === null || matchingText === null) status = t('Could not search this translation.')
    else if ((chapterKey && rows === undefined) || (textKey && matchingText === undefined)) status = t('Searching…')
    else if (!options.length) status = mode === 'text' ? t('No verses found.')
      : span && rows ? t('This verse is unavailable in the selected translation.') : t('No matching reference.')
  }

  function changeQuery(value: string) {
    setQuery(value)
    setExpanded(true)
    setActive(-1)
  }

  function choose(option: Option) {
    if (option.location) {
      setQuery('')
      setExpanded(false)
      setActive(-1)
      onSelect(option.location)
    } else if (option.input !== undefined) {
      changeQuery(option.input)
      inputRef.current?.focus()
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    if (!showResults) {
      setExpanded(true)
      return
    }
    const option = options[active] ?? (mode === 'reference' ? exactVerse ?? exactChapter ?? options[0] : options[0])
    if (option) choose(option)
  }

  function handleKeys(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Escape') {
      setActive(-1)
      setExpanded(false)
      return
    }
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
    event.preventDefault()
    if (!expanded) {
      setExpanded(true)
      return
    }
    if (!options.length) return
    const direction = event.key === 'ArrowDown' ? 1 : -1
    const index = active < 0 && direction < 0 ? options.length - 1
      : (active + direction + options.length) % options.length
    setActive(index)
    document.getElementById(`${id}-option-${index}`)?.scrollIntoView({ block: 'nearest' })
  }

  return <form className="search" role="search" onSubmit={submit}
    onBlur={event => {
      if (!event.currentTarget.contains(event.relatedTarget)) {
        setExpanded(false)
        setActive(-1)
      }
    }}>
    <div className="search-modes" role="group" aria-label={t('Search mode')}>
      {(['reference', 'text'] as const).map(value => <button key={value} type="button" aria-pressed={mode === value}
        onClick={() => { setMode(value); setActive(-1); setExpanded(true); inputRef.current?.focus() }}>
        {t(value === 'reference' ? 'Reference' : 'Verse text')}
      </button>)}
    </div>
    <div className="search-field">
      <button type="submit" className="icon-button search-submit" title={t('Search')} aria-label={t('Search')}><Search size={17} /></button>
      <input ref={inputRef} autoFocus={autoFocus}
        aria-label={t(mode === 'reference' ? 'Reference' : 'Verse text')}
        role="combobox" aria-expanded={showResults} aria-controls={showResults ? id : undefined}
        aria-activedescendant={showResults && options[active] ? `${id}-option-${active}` : undefined}
        autoComplete="off" spellCheck={false} value={query} onChange={event => changeQuery(event.target.value)}
        onFocus={() => setExpanded(true)} onKeyDown={handleKeys}
        placeholder={t(mode === 'reference' ? 'Find a reference, e.g. John 3:16' : 'Search for words or a phrase')} />
      {query && <button className="icon-button" type="button" aria-label={t('Clear search')}
        onClick={() => { changeQuery(''); inputRef.current?.focus() }}><X size={15} /></button>}
      {showResults && <div className="search-results">
        {status && <p role="status">{status}</p>}
        <div id={id} role="listbox" aria-label={t('Search results')}>
          {options.map((option, index) => <button key={option.id} id={`${id}-option-${index}`} role="option"
            aria-selected={index === active} type="button" tabIndex={-1}
            onMouseDown={event => event.preventDefault()} onClick={() => choose(option)}>
            <span><strong>{option.label}</strong>{option.excerpt && <span className="search-excerpt">{option.excerpt}</span>}</span>
            <ArrowDownRight size={15} />
          </button>)}
        </div>
      </div>}
    </div>
  </form>
}
