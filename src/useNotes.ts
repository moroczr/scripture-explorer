import { useCallback, useEffect, useRef, useState } from 'react'
import { notebook } from './bridge'
import type { Note } from './model'

export function useNotes() {
  const [notes, setNotes] = useState<Note[]>()
  const [loadError, setLoadError] = useState(false)
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')
  const latest = useRef<Note[] | undefined>(undefined)
  const queue = useRef(Promise.resolve())
  const revision = useRef(0)

  const load = useCallback(async () => {
    setLoadError(false)
    try {
      const loaded = await notebook.load()
      latest.current = loaded
      setNotes(loaded)
    } catch (error) {
      console.error(error)
      setLoadError(true)
    }
  }, [])
  useEffect(() => { void load() }, [load])

  const persist = useCallback((value: Note[]) => {
    const next = ++revision.current
    setSaveState('saving')
    queue.current = queue.current.then(async () => {
      if (next !== revision.current) return
      try {
        await notebook.save(value)
        if (next === revision.current) setSaveState('saved')
      } catch (error) {
        console.error(error)
        if (next === revision.current) setSaveState('error')
      }
    })
  }, [])

  function edit(update: (previous: Note[]) => Note[]) {
    if (!latest.current) return
    const value = update(latest.current)
    latest.current = value
    setNotes(value)
    persist(value)
  }

  function retry() {
    if (latest.current) persist(latest.current)
  }

  return { notes, loadError, load, saveState, edit, retry }
}
