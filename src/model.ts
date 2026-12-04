export interface Book {
  id: string
  name: string
  chapters: number
  abbreviation?: string
  alternateName?: string
}

export interface Verse {
  verse: number
  text: string
}

export interface Location {
  book: string
  chapter: number
  verse?: number
  endVerse?: number
}

export interface ScriptureReference extends Location {
  translation: string
  verse: number
}

export interface ScriptureItem {
  id: string
  kind: 'scripture'
  reference: ScriptureReference
  label: string
  excerpt: string
}

export type NoteItem = ScriptureItem | { id: string; kind: 'text'; text: string }

export interface Note {
  id: string
  title: string
  items: NoteItem[]
}

export interface BibleEdition {
  id: string
  name: string
  fileName: string
  enabled: boolean
}

export interface BibleSettings {
  databases: BibleEdition[]
  defaultId: string | null
}

export interface CatalogEdition {
  id: string
  name: string
  language: string
  collection: string | null
  books: number
  verses: number
  bytes: number
}

export interface BibleCatalog {
  revision: string
  translations: CatalogEdition[]
}

export interface DownloadProgress {
  id: string
  received: number
  total: number
}
