import { useEffect, useLayoutEffect, useRef, useState, type UIEvent } from 'react'
import { bible } from './bridge'
import type { Book, Location, Verse } from './model'
import { adjacentChapter, type ChapterPosition } from './scripture'

export type Chapter = ChapterPosition & (
  { status: 'loading' | 'error' } | { status: 'ready'; verses: Verse[] }
)

function matches(page: Chapter, location: Location) {
  return page.book.id === location.book && page.chapter === location.chapter
}

export function useChapterPages({ translation, books, location, jump, onChapterChange }: {
  translation: string
  books: Book[]
  location?: Location
  jump: number
  onChapterChange: (location: Location) => void
}) {
  const [reading, setReading] = useState<{ translation: string; jump: number; pages: Chapter[]; target?: Location }>(
    { translation, jump, pages: [] },
  )
  const viewport = useRef<HTMLDivElement>(null)
  const end = useRef<HTMLDivElement>(null)
  const lastScrollTop = useRef(0)
  const book = books.find(entry => entry.id === location?.book)
  const { pages, target } = reading
  const tail = pages.at(-1)

  // Only an explicit jump or a translation change can reset the page sequence.
  if (reading.translation !== translation || reading.jump !== jump || (!pages.length && book && location)) {
    const alreadyLoaded = reading.translation === translation && location && pages.some(page => matches(page, location))
    setReading({
      translation,
      jump,
      pages: alreadyLoaded ? pages : book && location ? [{ book, chapter: location.chapter, status: 'loading' }] : [],
      target: book ? location : undefined,
    })
  }

  useEffect(() => {
    if (tail?.status !== 'loading') return
    let active = true
    function finish(page: Chapter) {
      if (active) setReading(current => current.pages.at(-1) === tail
        ? { ...current, pages: [...current.pages.slice(0, -1), page] } : current)
    }
    void bible.verses(translation, tail.book.id, tail.chapter)
      .then(verses => finish({ ...tail, status: 'ready', verses }))
      .catch(() => finish({ ...tail, status: 'error' }))
    return () => { active = false }
  }, [translation, tail])

  useLayoutEffect(() => {
    const container = viewport.current
    if (!target || !container) return
    const index = pages.findIndex(page => matches(page, target))
    const article = container.children[index] as HTMLElement | undefined
    if (!article || pages[index].status === 'loading') return

    const row = target.verse === undefined ? null : article.querySelector(`[data-verse="${target.verse}"]`)
    if (row) row.scrollIntoView({ block: 'center' })
    else container.scrollTop = index === 0 ? 0 : article.offsetTop
    lastScrollTop.current = container.scrollTop
    setReading(current => current.target === target ? { ...current, target: undefined } : current)
  }, [pages, target])

  useEffect(() => {
    const container = viewport.current
    const marker = end.current
    if (!container || !marker || tail?.status !== 'ready') return
    const next = adjacentChapter(books, tail, 1)
    if (!next) return

    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return
      observer.disconnect()
      setReading(current => current.pages.at(-1) === tail
        ? { ...current, pages: [...current.pages, { ...next, status: 'loading' }] } : current)
    }, { root: container })
    observer.observe(marker)
    return () => observer.disconnect()
  }, [books, tail])

  function syncChapter({ currentTarget: container }: UIEvent<HTMLDivElement>) {
    if (target || container.scrollTop === lastScrollTop.current) return
    lastScrollTop.current = container.scrollTop
    const readingLine = container.scrollTop + Math.min(120, container.clientHeight / 3)
    const atBottom = container.scrollHeight - container.clientHeight - container.scrollTop <= 1
    const page = atBottom && tail && !adjacentChapter(books, tail, 1) ? tail : pages.find((_, index) => {
      const article = container.children[index] as HTMLElement
      return article.offsetTop + article.offsetHeight > readingLine
    }) ?? tail
    if (page && location && !matches(page, location)) onChapterChange({ book: page.book.id, chapter: page.chapter })
  }

  function retryChapter() {
    setReading(current => {
      const page = current.pages.at(-1)
      return page?.status === 'error'
        ? { ...current, pages: [...current.pages.slice(0, -1), { ...page, status: 'loading' }] } : current
    })
  }

  return { book, pages, viewport, end, syncChapter, retryChapter }
}
