import { useState, type DragEvent } from 'react'
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, BookOpen, FileText, GripVertical, NotebookPen, Plus, Trash2 } from 'lucide-react'
import { bible } from './bridge'
import { useLanguage } from './i18n'
import type { BibleEdition, Book, Location, Note, NoteItem, ScriptureItem, ScriptureReference } from './model'
import { SearchBox } from './SearchBox'
import { TranslationPicker } from './Reader'
import type { useNotes } from './useNotes'

type Notes = ReturnType<typeof useNotes>

export function moveEntry<T>(items: T[], from: number, to: number) {
  if (from === to || from < 0 || from >= items.length || to < 0 || to >= items.length) return items
  const next = [...items]
  const [entry] = next.splice(from, 1)
  next.splice(to, 0, entry)
  return next
}

const dragType = 'application/x-scripture-order'

function useReorder(scope: string, onMove: (from: number, to: number) => void) {
  const [drag, setDrag] = useState<{ from: number; over?: number; after?: boolean }>()
  function begin(event: DragEvent, index: number) {
    event.dataTransfer.setData(dragType, scope)
    event.dataTransfer.effectAllowed = 'move'
    setDrag({ from: index })
  }
  function over(event: DragEvent, index: number) {
    if (!drag || !event.dataTransfer.types.includes(dragType)) return
    event.preventDefault()
    const area = event.currentTarget.getBoundingClientRect()
    const after = event.clientY > area.top + area.height / 2
    event.dataTransfer.dropEffect = 'move'
    if (drag.over !== index || drag.after !== after) setDrag({ from: drag.from, over: index, after })
  }
  function drop(event: DragEvent, index: number) {
    if (!drag || event.dataTransfer.getData(dragType) !== scope) return
    event.preventDefault()
    if (drag.from !== index) {
      const insert = index + (drag.after ? 1 : 0)
      onMove(drag.from, insert > drag.from ? insert - 1 : insert)
    }
    setDrag(undefined)
  }
  return (index: number) => ({
    row: {
      className: drag?.over === index && drag.from !== index ? (drag.after ? 'drop-after' : 'drop-before') : '',
      onDragOver: (event: DragEvent) => over(event, index),
      onDrop: (event: DragEvent) => drop(event, index),
    },
    handle: {
      draggable: true,
      onDragStart: (event: DragEvent) => begin(event, index),
      onDragEnd: () => setDrag(undefined),
    },
  })
}

export function StudySidebar({ notebook, selected, chooseNote, createNote, openNotes, compact = false }: {
  notebook: Notes
  selected?: Note
  chooseNote: (id: string) => void
  createNote: () => void
  openNotes: () => void
  compact?: boolean
}) {
  const { t } = useLanguage()
  function move(from: number, to: number) { notebook.edit(notes => moveEntry(notes, from, to)) }
  const reorder = useReorder('notes', move)

  return <aside className={`study-panel surface ${compact ? 'compact-study' : ''}`} aria-label={t('Study notes')}>
    <header className="study-heading">
      <span className="panel-icon"><NotebookPen size={19} /></span>
      <h2>{t('Study notes')}</h2>
      <button type="button" className="icon-button" disabled={!notebook.notes} title={t('New note')} aria-label={t('New note')} onClick={createNote}><Plus size={19} /></button>
    </header>
    <div className="study-list">
      {notebook.loadError
        ? <p role="alert">{t('Could not load notes.')} <button type="button" className="text-button" onClick={() => void notebook.load()}>{t('Retry')}</button></p>
        : !notebook.notes ? <p role="status">{t('Loading notes…')}</p>
          : !notebook.notes.length ? <div className="study-empty">
            <NotebookPen size={22} />
            <strong>{t('No notes yet')}</strong>
            <p>{t('Create a note for your thoughts and Bible references.')}</p>
            <button type="button" className="button" onClick={createNote}><Plus size={15} />{t('New note')}</button>
          </div> : <ul>
            {notebook.notes.map((note, index) => {
              const drag = reorder(index)
              return <li key={note.id} {...drag.row}>
                {!compact && <span className="drag-handle" {...drag.handle} title={t('Drag to reorder')}><GripVertical size={16} /></span>}
                <button type="button" className="note-choice" aria-pressed={selected?.id === note.id} onClick={() => chooseNote(note.id)}>
                  <FileText size={16} /><span>{note.title.trim() || t('Untitled note')}</span>
                </button>
                {!compact && <span className="note-sort">
                  <button type="button" className="icon-button" aria-label={t('Move up')} title={t('Move up')} disabled={index === 0} onClick={() => move(index, index - 1)}><ArrowUp size={13} /></button>
                  <button type="button" className="icon-button" aria-label={t('Move down')} title={t('Move down')} disabled={index === (notebook.notes?.length ?? 0) - 1} onClick={() => move(index, index + 1)}><ArrowDown size={13} /></button>
                </span>}
              </li>
            })}
          </ul>}
    </div>
    {compact && notebook.saveState === 'error' && <p className="panel-status" role="alert">
      {t('Could not save your notes.')} <button type="button" className="text-button" onClick={notebook.retry}>{t('Retry')}</button>
    </p>}
    {compact && !!notebook.notes?.length && <button type="button" className="study-footer text-button" onClick={openNotes}>
      {t('Open notes')} <ArrowRight size={16} />
    </button>}
  </aside>
}

export function Notebook({ notebook, selected, enabled, translation, books, changeTranslation, createNote, openPassage, openReader }: {
  notebook: Notes
  selected?: Note
  enabled: BibleEdition[]
  translation: string
  books: Book[]
  changeTranslation: (id: string) => void
  createNote: () => void
  openPassage: (reference: ScriptureReference) => void
  openReader: () => void
}) {
  const { t } = useLanguage()
  const [adding, setAdding] = useState(false)
  const [removing, setRemoving] = useState(false)
  const [searchError, setSearchError] = useState(false)
  const [addingPassage, setAddingPassage] = useState(false)
  const [focusItem, setFocusItem] = useState('')
  const reorder = useReorder(`items-${selected?.id ?? ''}`, (from, to) => updateItems(items => moveEntry(items, from, to)))

  function update(updateNote: (note: Note) => Note) {
    if (selected) notebook.edit(notes => notes.map(note => note.id === selected.id ? updateNote(note) : note))
  }

  function updateItems(updateItems: (items: NoteItem[]) => NoteItem[]) {
    update(note => ({ ...note, items: updateItems(note.items) }))
  }

  function addText() {
    const id = crypto.randomUUID()
    updateItems(items => [...items, { id, kind: 'text', text: '' }])
    setFocusItem(id)
  }

  async function addReference(location: Location) {
    const { book, chapter, verse, endVerse } = location
    if (verse === undefined || addingPassage) return
    setAddingPassage(true)
    setSearchError(false)
    try {
      const rows = await bible.verses(translation, book, chapter)
      const excerpt = rows.filter(row => row.verse >= verse && row.verse <= (endVerse ?? verse)).map(row => row.text).join('\n')
      if (!excerpt) throw new Error('Empty passage')
      const name = books.find(entry => entry.id === book)?.name ?? book
      const item: ScriptureItem = {
        id: crypto.randomUUID(), kind: 'scripture',
        reference: { translation, book, chapter, verse, endVerse },
        label: `${name} ${chapter}:${verse}${endVerse === undefined ? '' : `–${endVerse}`}`, excerpt,
      }
      updateItems(items => [...items, item])
      setAdding(false)
    } catch (error) {
      console.error(error)
      setSearchError(true)
    } finally {
      setAddingPassage(false)
    }
  }

  return <section className="notebook surface">
    <div className="page-toolbar">
      <button type="button" className="text-button" onClick={openReader}><ArrowLeft size={17} />{t('Reader')}</button>
      {notebook.saveState !== 'idle' && <div className="save-status" role="status">
        {notebook.saveState === 'saving' ? t('Saving…') : notebook.saveState === 'saved' ? t('Saved')
          : notebook.saveState === 'error' ? <>{t('Could not save your notes.')} <button type="button" className="text-button" onClick={notebook.retry}>{t('Retry')}</button></> : null}
      </div>}
    </div>
    {!selected ? <div className="empty-state">
      <span className="empty-icon"><NotebookPen size={26} /></span>
      <h1>{t('Study notes')}</h1>
      <p>{t('Create a note for your thoughts and Bible references.')}</p>
      <button className="button primary" type="button" disabled={!notebook.notes} onClick={createNote}><Plus size={17} />{t('New note')}</button>
    </div> : <div className="note-editor">
      <div className="note-title">
        <input aria-label={t('Note title')} value={selected.title} placeholder={t('Untitled note')} onChange={event => {
          const title = event.target.value
          update(note => ({ ...note, title }))
        }} />
        <button type="button" className="icon-button" aria-label={t('Delete note')} title={t('Delete note')} onClick={() => setRemoving(!removing)}><Trash2 size={18} /></button>
      </div>
      {removing && <div className="delete-confirmation">
        <span>{t('Delete “{title}” and its entries?', { title: selected.title.trim() || t('Untitled note') })}</span>
        <button type="button" className="button" onClick={() => setRemoving(false)}>{t('Cancel')}</button>
        <button type="button" className="button danger" onClick={() => notebook.edit(notes => notes.filter(note => note.id !== selected.id))}>{t('Delete note')}</button>
      </div>}
      <div className="note-tools">
        <button type="button" className="button primary" onClick={addText}><Plus size={16} />{t('Add text')}</button>
        <button type="button" className="button" aria-expanded={adding} disabled={!translation} onClick={() => setAdding(!adding)}>
          <BookOpen size={16} />{t('Add reference')}
        </button>
      </div>
      {adding && <div className="note-reference-search">
        <TranslationPicker enabled={enabled} translation={translation} onChange={changeTranslation} />
        {translation && <SearchBox key={translation} books={books} translation={translation} allowChapter={false} autoFocus onSelect={location => void addReference(location)} />}
        {addingPassage && <p role="status">{t('Loading chapter…')}</p>}
        {searchError && <p role="alert">{t('Could not load this chapter.')}</p>}
      </div>}
      {!selected.items.length ? <p className="note-empty-copy">{t('Add a text entry or save a passage from the reader.')}</p>
        : <ol className="note-items">
          {selected.items.map((item, index) => {
            const drag = reorder(index)
            function move(to: number) { updateItems(items => moveEntry(items, index, to)) }
            return <li key={item.id} {...drag.row} className={`note-item ${drag.row.className}`}>
              <div className="note-item-bar">
                <span className="drag-handle" {...drag.handle} title={t('Drag to reorder')}><GripVertical size={18} /></span>
                {item.kind === 'scripture' ? <button type="button" className="text-button scripture-link"
                  title={t('Read {reference}', { reference: item.label })} onClick={() => openPassage(item.reference)}>
                  <BookOpen size={16} />{item.label}<span>{item.reference.translation}</span>
                </button> : <FileText className="note-text-icon" size={16} />}
                <div className="item-actions">
                  <button type="button" className="icon-button" title={t('Move up')} aria-label={t('Move up')} disabled={index === 0} onClick={() => move(index - 1)}><ArrowUp size={15} /></button>
                  <button type="button" className="icon-button" title={t('Move down')} aria-label={t('Move down')} disabled={index === selected.items.length - 1} onClick={() => move(index + 1)}><ArrowDown size={15} /></button>
                  <button type="button" className="icon-button" title={t('Remove item')} aria-label={t('Remove item')}
                    onClick={() => updateItems(items => items.filter(value => value.id !== item.id))}><Trash2 size={15} /></button>
                </div>
              </div>
              {item.kind === 'scripture' ? <blockquote>{item.excerpt}</blockquote>
                : <textarea aria-label={t('Write your thoughts…')} autoFocus={focusItem === item.id} rows={3}
                  placeholder={t('Write your thoughts…')} value={item.text} onChange={event => {
                    const text = event.target.value
                    updateItems(items => items.map(value => value.id === item.id && value.kind === 'text' ? { ...value, text } : value))
                  }} />}
            </li>
          })}
        </ol>}
    </div>}
  </section>
}
