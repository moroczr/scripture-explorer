import { createContext, useContext, useLayoutEffect, useMemo, useState, type ReactNode } from 'react'

const hungarian = {
  'Scripture Explorer': 'Bibliafelfedező',
  'Reader': 'Olvasó',
  'Notes': 'Jegyzetek',
  'Translations': 'Fordítások',
  'Settings': 'Beállítások',
  'Appearance': 'Megjelenés',
  'Theme': 'Téma',
  'Classic': 'Klasszikus',
  'Forest': 'Erdő',
  'Midnight Blue': 'Éjkék',
  'Ember': 'Parázs',
  'Green and cream': 'Zöld és krémszín',
  'Misty evergreens': 'Ködös fenyves',
  'Mountain lake at dusk': 'Hegyi tó alkonyatkor',
  'Desert canyon at sunset': 'Sivatagi kanyon naplementekor',
  'Language': 'Nyelv',
  'Sections': 'Nézetek',
  'Books': 'Könyvek',
  'Choose a book': 'Válassz könyvet',
  'Chapter': 'Fejezet',
  'Chapter {number}': '{number}. Fejezet',
  'Previous chapter': 'Előző fejezet',
  'Next chapter': 'Következő fejezet',
  'Reference': 'Hivatkozás',
  'Verse text': 'Igevers szövege',
  'Search mode': 'Keresési mód',
  'Find a reference, e.g. John 3:16': 'Igehely keresése, pl. János 3:16',
  'Search for words or a phrase': 'Szavak vagy kifejezés keresése',
  'Search': 'Keresés',
  'Clear search': 'Keresés törlése',
  'Search results': 'Keresési találatok',
  'Searching…': 'Keresés…',
  'Enter at least 3 letters or numbers.': 'Adj meg legalább 3 betűt vagy számot.',
  'No verses found.': 'Nem található igevers.',
  'No matching reference.': 'Nincs megfelelő igehely.',
  'This verse is unavailable in the selected translation.': 'Ez az igevers nem érhető el a kiválasztott fordításban.',
  'Could not search this translation.': 'Nem sikerült keresni ebben a fordításban.',
  'Reading translation': 'Olvasási fordítás',
  'Loading translations…': 'Fordítások betöltése…',
  'Loading books…': 'Könyvek betöltése…',
  'Loading chapter…': 'Fejezet betöltése…',
  'Could not load translations.': 'Nem sikerült betölteni a fordításokat.',
  'Could not load the books in this translation.': 'Nem sikerült betölteni a fordítás könyveit.',
  'Could not load this chapter.': 'Nem sikerült betölteni a fejezetet.',
  'No verses are available in this chapter.': 'Ebben a fejezetben nincsenek elérhető igeversek.',
  'Download a Bible translation': 'Tölts le egy bibliafordítást',
  'Enable a Bible translation': 'Engedélyezz egy bibliafordítást',
  'Download a translation to start reading and searching offline.': 'Tölts le egy fordítást az offline olvasáshoz és kereséshez.',
  'Choose which installed translations are available in the reader.': 'Válaszd ki, mely telepített fordítások legyenek elérhetők az olvasóban.',
  'Manage translations': 'Fordítások kezelése',
  'Add to note': 'Hozzáadás jegyzethez',
  'Add {reference} to a note': '{reference} hozzáadása jegyzethez',
  'Added to {title}': 'Hozzáadva ehhez a jegyzethez: {title}',
  'Read {reference}': '{reference} megnyitása',
  'Enable {id} in Translations to open this passage.': 'Az igehely megnyitásához engedélyezd ezt a fordítást: {id}.',
  'Install {id} to open this passage.': 'Az igehely megnyitásához telepítsd ezt a fordítást: {id}.',
  'Open notes': 'Jegyzetek megnyitása',
  'Study notes': 'Tanulmányi jegyzetek',
  'New note': 'Új jegyzet',
  'Untitled note': 'Névtelen jegyzet',
  'No notes yet': 'Még nincsenek jegyzetek',
  'Create a note for your thoughts and Bible references.': 'Hozz létre egy jegyzetet a gondolataidnak és bibliai hivatkozásaidnak.',
  'Note title': 'Jegyzet címe',
  'Add text': 'Szöveg hozzáadása',
  'Add reference': 'Hivatkozás hozzáadása',
  'Write your thoughts…': 'Írd le a gondolataidat…',
  'Add a text entry or save a passage from the reader.': 'Adj hozzá szöveget, vagy ments egy igehelyet az olvasóból.',
  'Move up': 'Mozgatás felfelé',
  'Move down': 'Mozgatás lefelé',
  'Drag to reorder': 'Húzd át a sorrend módosításához',
  'Remove item': 'Elem eltávolítása',
  'Delete note': 'Jegyzet törlése',
  'Delete “{title}” and its entries?': 'Törlöd a(z) „{title}” jegyzetet és az elemeit?',
  'Cancel': 'Mégse',
  'Loading notes…': 'Jegyzetek betöltése…',
  'Saving…': 'Mentés…',
  'Saved': 'Mentve',
  'Could not load notes.': 'Nem sikerült betölteni a jegyzeteket.',
  'Could not save your notes.': 'Nem sikerült menteni a jegyzeteket.',
  'Retry': 'Újra',
  'Shared with Lighthouse Media Center': 'A Lighthouse Media Centerrel közös',
  'Installed': 'Telepítve',
  'Available to download': 'Letölthető fordítások',
  'Refresh translations': 'Fordítások frissítése',
  'Filter translations': 'Fordítások szűrése',
  'All languages': 'Minden nyelv',
  'Translation language': 'A fordítás nyelve',
  'Default': 'Alapértelmezett',
  'Set as default': 'Beállítás alapértelmezettként',
  'Enable {name}': '{name} engedélyezése',
  'No translations installed.': 'Nincsenek telepített fordítások.',
  'Loading translation catalog…': 'Fordítási katalógus betöltése…',
  'Could not load the translation catalog.': 'Nem sikerült betölteni a fordítási katalógust.',
  'Could not save translation settings.': 'Nem sikerült menteni a fordítási beállításokat.',
  'Download failed.': 'A letöltés sikertelen.',
  'No translations are available to download.': 'Nincsenek letölthető fordítások.',
  'No translations match these filters.': 'Nincs a szűrőknek megfelelő fordítás.',
  'Download': 'Letöltés',
  'Download {name}': '{name} letöltése',
  'Downloading…': 'Letöltés…',
  '{count} books': '{count} könyv',
  'Complete Bible': 'Teljes Biblia',
  'New Testament': 'Újszövetség',
  'Old Testament': 'Ószövetség',
  'Open Scripture Explorer in the desktop app.': 'Nyisd meg a Bibliafelfedező asztali alkalmazást.',
} as const

type Message = keyof typeof hungarian
type Language = 'en' | 'hu'
type Translate = (message: Message, values?: Record<string, string | number>) => string
const languageKey = 'scripture-explorer-language'
const LanguageContext = createContext<{ language: Language; setLanguage: (language: Language) => void; t: Translate } | null>(null)

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguage] = useState<Language>(() => localStorage.getItem(languageKey) === 'hu' ? 'hu' : 'en')

  useLayoutEffect(() => {
    document.documentElement.lang = language
    document.title = language === 'hu' ? hungarian['Scripture Explorer'] : 'Scripture Explorer'
  }, [language])

  const value = useMemo(() => ({
    language,
    setLanguage(next: Language) {
      localStorage.setItem(languageKey, next)
      setLanguage(next)
    },
    t: ((message, values) => {
      const text = language === 'hu' ? hungarian[message] : message
      return values ? text.replace(/\{(\w+)\}/g, (match, key: string) => String(values[key] ?? match)) : text
    }) as Translate,
  }), [language])

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>
}

export function useLanguage() {
  const value = useContext(LanguageContext)
  if (!value) throw new Error('LanguageProvider is missing')
  return value
}
