import { invoke } from '@tauri-apps/api/core'
import { listen } from '@tauri-apps/api/event'
import type { BibleCatalog, BibleSettings, Book, DownloadProgress, Note, Verse } from './model'
import type { PassageVerse } from './scripture'
import { createVerseSearch, type BibleVerseRow } from './verseSearch'

let indexed: { translation: string; request: Promise<(query: string) => PassageVerse[]> } | undefined

function searchIndex(translation: string) {
  if (indexed?.translation === translation) return indexed.request
  const request = invoke<{ books: Book[]; verses: BibleVerseRow[] }>('bible_search_data', { translation })
    .then(({ books, verses }) => createVerseSearch(books, verses))
  indexed = { translation, request }
  void request.catch(() => { if (indexed?.request === request) indexed = undefined })
  return request
}

export const bible = {
  settings: () => invoke<BibleSettings>('load_bible_settings'),
  setEnabled: (id: string, enabled: boolean) => invoke<BibleSettings>('set_bible_enabled', { id, enabled }),
  setDefault: (id: string) => invoke<BibleSettings>('set_default_bible', { id }),
  catalog: () => invoke<BibleCatalog>('fetch_bible_catalog'),
  download: (revision: string, id: string) => invoke<BibleSettings>('download_bible', { revision, id }),
  progress: (callback: (progress: DownloadProgress) => void) =>
    listen<DownloadProgress>('bible-download-progress', event => callback(event.payload)),
  books: (translation: string) => invoke<Book[]>('books', { translation }),
  verses: (translation: string, book: string, chapter: number) =>
    invoke<Verse[]>('verses', { translation, book, chapter }),
  search: async (translation: string, query: string) => (await searchIndex(translation))(query),
  clearSearchIndex: () => { indexed = undefined },
}

export const notebook = {
  load: () => invoke<Note[]>('load_notes'),
  save: (notes: Note[]) => invoke<void>('save_notes', { notes }),
}
