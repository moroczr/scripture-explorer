import { describe, expect, it } from 'vitest'
import type { Book } from './model'
import { adjacentChapter, lookupReference, referenceSuggestions, verseSpan } from './scripture'
import { createVerseSearch } from './verseSearch'
import { moveEntry } from './Notebook'

const john: Book = { id: 'JOH', name: 'János', alternateName: 'John', abbreviation: 'Jn', chapters: 21 }
const peter: Book = { id: '1PE', name: '1. Péter', alternateName: '1 Peter', chapters: 5 }
const books = [john, peter]

describe('Scripture lookup', () => {
  it('resolves Lighthouse aliases and local names with or without accents', () => {
    for (const reference of ['John 3:16', 'Janos 3:16', 'Jn 3:16', 'JOH 3:16']) {
      expect(lookupReference(reference, books)).toMatchObject({ book: john, chapter: 3, verseText: '16' })
    }
    expect(lookupReference('1 Peter 2:9', books)).toMatchObject({ book: peter, chapter: 2, verseText: '9' })
    expect(lookupReference('Jn 22:1', books).chapter).toBeUndefined()
    expect(referenceSuggestions(lookupReference('Jn 3:1', books), [{ verse: 16, text: '' }])[0].value)
      .toBe('János 3:16')
  })

  it('opens whole ranges and handles chapter boundaries', () => {
    expect(verseSpan('16–18')).toEqual({ verse: 16, endVerse: 18 })
    expect(verseSpan('18-16')).toBeUndefined()
    expect(verseSpan('0')).toBeUndefined()
    expect(adjacentChapter(books, { book: john, chapter: 21 }, 1)).toEqual({ book: peter, chapter: 1 })
    expect(adjacentChapter(books, { book: john, chapter: 1 }, -1)).toBeUndefined()
  })

  it('ranks exact phrases and recognizes missing accents and transposed letters', () => {
    const search = createVerseSearch(books, [
      ['JOH', 3, 15, 'Az egész világot szerette.'],
      ['JOH', 3, 16, 'Mert úgy szerette Isten a világot.'],
      ['JOH', 3, 17, 'Isten elküldte a Fiút a világba.'],
    ])
    expect(search('szerette isten')[0].verse).toBe(16)
    expect(search('vilgaot').map(result => result.verse)).toEqual([15, 16])
    expect(search('isten vilagot')[0].verse).toBe(16)
    expect(search('a')).toEqual([])
  })
})

it('moves entries in either direction without changing the saved input order', () => {
  const values = ['text', 'scripture', 'second text']
  expect(moveEntry(values, 0, 2)).toEqual(['scripture', 'second text', 'text'])
  expect(moveEntry(values, 2, 0)).toEqual(['second text', 'text', 'scripture'])
  expect(moveEntry(values, 1, 1)).toBe(values)
  expect(values).toEqual(['text', 'scripture', 'second text'])
})
