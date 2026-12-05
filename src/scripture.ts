import type { Book, Verse } from './model'

// Book aliases and reference completion follow Lighthouse Media Center.
const abbreviations: Readonly<Record<string, string>> = {
  JDG: 'judg',
  SOL: 'songofsongs',
  MAT: 'mt',
  MAR: 'mk',
  LUK: 'lk',
  JOH: 'jn',
  PHI: 'php',
  JAM: 'jas',
}

const referenceAliases: Readonly<Record<string, readonly string[]>> = {
  ROM: ['Rome', 'Róma'],
}

// The book must contain a letter so the leading number in "1 Peter" stays with the book.
const referencePattern = /^((?:[1-5]\.?)?\s*\p{L}[\p{L}\p{M}\d\s.'’-]*?)\s*(\d+)(?:\s*:\s*(.*))?$/u

export function normalizeBook(value: string) {
  return value.toLowerCase().normalize('NFD').replace(/[.\s]|\p{M}/gu, '')
}

function bookNames(book: Book) {
  return [book.name, book.abbreviation, book.alternateName, ...(referenceAliases[book.id] ?? [])]
    .flatMap(name => name ? [normalizeBook(name)] : [])
}

function isExactBook(book: Book, input: string) {
  return book.id.toLowerCase() === input || abbreviations[book.id] === input || bookNames(book).includes(input)
}

function numericPrefix(value: string) {
  return value.replace(/^0+(?=\d)/, '')
}

export function lookupReference(input: string, books: readonly Book[]) {
  const text = input.trim().normalize('NFC')
  let match = referencePattern.exec(text)
  const wholeName = normalizeBook(text)
  // A trailing number can still be part of a book name, as in "Mózes 1. könyve".
  if (match && match[3] === undefined && books.some(book => normalizeBook(book.name).startsWith(wholeName))) {
    match = null
  }
  const bookText = match ? normalizeBook(match[1]) : wholeName
  const candidates = bookText ? books.filter(book => (
    bookNames(book).some(name => name.startsWith(bookText)) || isExactBook(book, bookText)
  )) : []
  const exact = candidates.find(book => normalizeBook(book.name) === bookText)
    ?? candidates.find(book => isExactBook(book, bookText))
  const book = exact ?? (candidates.length === 1 ? candidates[0] : undefined)
  const chapterText = match?.[2] ?? ''
  const verseText = match?.[3]
  const chapter = book && Number(chapterText) >= 1 && Number(chapterText) <= book.chapters
    ? Number(chapterText) : undefined
  const bookComplete = book && (match || (exact && /\s$/.test(input)))
  const segment = !bookComplete ? 'book' : chapter !== undefined && verseText !== undefined ? 'verse' : 'chapter'

  return { book, bookText, candidates, chapter, chapterText, verseText, segment } as const
}

export interface ReferenceSuggestion {
  id: string
  label: string
  value: string
  exact?: boolean
  remainingLetters?: string[]
}

export function referenceSuggestions(reference: ReturnType<typeof lookupReference>, verses: readonly Verse[]): ReferenceSuggestion[] {
  const { book, bookText, candidates, chapter, chapterText, verseText, segment } = reference
  const verseSuffix = verseText === undefined ? '' : `:${verseText}`
  if (segment === 'book' || !book) {
    return candidates.map(option => {
      const remainingLetters = bookNames(option)
        .filter(name => name.startsWith(bookText) && name.length > bookText.length)
        .map(name => name.slice(bookText.length))
      return {
        id: option.id,
        label: option.name,
        value: `${option.name} ${chapterText}${verseSuffix}`,
        exact: isExactBook(option, bookText),
        remainingLetters: chapterText ? undefined : remainingLetters,
      }
    })
  }
  if (segment === 'chapter') {
    return Array.from({ length: book.chapters }, (_, index) => String(index + 1))
      .filter(number => number.startsWith(numericPrefix(chapterText)))
      .map(number => ({
        id: number, label: number, exact: number === numericPrefix(chapterText),
        value: `${book.name} ${number}:${verseText ?? ''}`,
      }))
  }
  const prefix = numericPrefix(verseText ?? '')
  return verses.map(row => String(row.verse)).filter(number => number.startsWith(prefix)).map(number => ({
    id: number, label: number, exact: number === prefix, value: `${book.name} ${chapter}:${number}`,
  }))
}

export type ChapterPosition = { book: Book; chapter: number }
export type PassageVerse = ChapterPosition & Verse

export function verseLabel({ book, chapter, verse, endVerse }: ChapterPosition & Pick<Verse, 'verse'> & { endVerse?: number }) {
  return `${book.name} ${chapter}:${verse}${endVerse === undefined ? '' : `–${endVerse}`}`
}

export function adjacentChapter(books: readonly Book[], position: ChapterPosition, direction: -1 | 1): ChapterPosition | undefined {
  const { book } = position
  const chapter = position.chapter + direction
  if (chapter >= 1 && chapter <= book.chapters) return { book, chapter }
  const neighbor = books[books.findIndex(candidate => candidate.id === book.id) + direction]
  if (neighbor) return { book: neighbor, chapter: direction === -1 ? neighbor.chapters : 1 }
}


export function verseSpan(value?: string) {
  const match = /^(\d+)(?:\s*[-–—]\s*(\d+))?$/.exec(value?.trim() ?? '')
  if (!match) return undefined
  const verse = Number(match[1])
  const endVerse = match[2] ? Number(match[2]) : undefined
  if (!Number.isSafeInteger(verse) || verse < 1
    || (endVerse !== undefined && (!Number.isSafeInteger(endVerse) || endVerse < verse))) return undefined
  return { verse, endVerse }
}
