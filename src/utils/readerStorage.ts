export type ReaderTheme = 'paper' | 'sepia' | 'night' | 'oled' | 'orv';
export type ReaderFont = 'newsreader' | 'garamond' | 'inter' | 'atkinson';
export type ReaderWidth = 'narrow' | 'standard' | 'wide';
export type ReaderAlign = 'justify' | 'left';
export type ReadingMode = 'scroll' | 'paginated';
export type PaginatedSpread = 'single' | 'double';

export interface ReaderPreferences {
  theme: ReaderTheme;
  font: ReaderFont;
  fontSize: number; // 15..24
  lineHeight: number; // 1.45..2.1
  width: ReaderWidth;
  align: ReaderAlign;
  dropCap: boolean;
  readingMode: ReadingMode;
  paginatedSpread: PaginatedSpread;
}

export interface BookReadingProgress {
  lastChapterNumber: number;
  lastScrollPercent: number; // 0..100
  readChapters: number[];
  chapterScrollMap: Record<number, number>;
  updatedAt: string;
}

export interface LocalBookmark {
  id: string;
  chapterNumber: number;
  chapterTitle: string;
  scrollPercent: number;
  excerpt: string;
  note: string;
  createdAt: string;
}

const PREFS_KEY = 'jdr_chronicles_reader_prefs_v1';
const progressKey = (bookIdOrSlug: string) => `jdr_chronicles_progress_v1_${bookIdOrSlug}`;
const bookmarksKey = (bookIdOrSlug: string) => `jdr_chronicles_bookmarks_v1_${bookIdOrSlug}`;

export const DEFAULT_READER_PREFS: ReaderPreferences = {
  theme: 'orv',
  font: 'newsreader',
  fontSize: 18,
  lineHeight: 1.75,
  width: 'standard',
  align: 'justify',
  dropCap: true,
  readingMode: 'scroll',
  paginatedSpread: 'double',
};

export const READER_THEME_META: Record<
  ReaderTheme,
  {
    label: string;
    bg: string;
    surface: string;
    text: string;
    muted: string;
    border: string;
    quoteBg: string;
    isDark: boolean;
  }
> = {
  paper: {
    label: 'Papier',
    bg: '#faf8f5',
    surface: '#ffffff',
    text: '#1f1d1a',
    muted: '#6b655d',
    border: 'rgba(31, 29, 26, 0.12)',
    quoteBg: 'rgba(31, 29, 26, 0.045)',
    isDark: false,
  },
  sepia: {
    label: 'Sépia',
    bg: '#f4ecd8',
    surface: '#efe4c8',
    text: '#3b2f21',
    muted: '#7a6852',
    border: 'rgba(59, 47, 33, 0.15)',
    quoteBg: 'rgba(59, 47, 33, 0.06)',
    isDark: false,
  },
  night: {
    label: 'Nuit',
    bg: '#181a1f',
    surface: '#21242b',
    text: '#d7dbe2',
    muted: '#8c94a3',
    border: 'rgba(215, 219, 226, 0.12)',
    quoteBg: 'rgba(255, 255, 255, 0.04)',
    isDark: true,
  },
  oled: {
    label: 'Encre OLED',
    bg: '#09090b',
    surface: '#111115',
    text: '#d4d4d8',
    muted: '#7c7c85',
    border: 'rgba(212, 212, 216, 0.12)',
    quoteBg: 'rgba(255, 255, 255, 0.04)',
    isDark: true,
  },
  orv: {
    label: 'Système ORV',
    bg: '#040814',
    surface: '#0a1428',
    text: '#e2e8f0',
    muted: '#8da2c0',
    border: 'rgba(56, 189, 248, 0.22)',
    quoteBg: 'rgba(56, 189, 248, 0.07)',
    isDark: true,
  },
};

export const READER_FONT_META: Record<ReaderFont, { label: string; family: string; desc: string }> = {
  newsreader: {
    label: 'Newsreader',
    family: "'Newsreader', Georgia, serif",
    desc: 'Serif moderne',
  },
  garamond: {
    label: 'EB Garamond',
    family: "'EB Garamond', Georgia, serif",
    desc: 'Classique livre',
  },
  inter: {
    label: 'Inter',
    family: "'Inter', system-ui, sans-serif",
    desc: 'Sans-serif',
  },
  atkinson: {
    label: 'Atkinson',
    family: "'Atkinson Hyperlegible', Inter, sans-serif",
    desc: 'Accessibilité',
  },
};

export const READER_WIDTH_CH: Record<ReaderWidth, string> = {
  narrow: '58ch',
  standard: '66ch',
  wide: '76ch',
};

export function loadReaderPrefs(): ReaderPreferences {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return { ...DEFAULT_READER_PREFS };
    const parsed = JSON.parse(raw) as Partial<ReaderPreferences>;
    return {
      theme: parsed.theme && parsed.theme in READER_THEME_META ? parsed.theme : DEFAULT_READER_PREFS.theme,
      font: parsed.font && parsed.font in READER_FONT_META ? parsed.font : DEFAULT_READER_PREFS.font,
      fontSize:
        typeof parsed.fontSize === 'number'
          ? Math.min(24, Math.max(15, Math.round(parsed.fontSize)))
          : DEFAULT_READER_PREFS.fontSize,
      lineHeight:
        typeof parsed.lineHeight === 'number'
          ? Math.min(2.1, Math.max(1.45, Math.round(parsed.lineHeight * 20) / 20))
          : DEFAULT_READER_PREFS.lineHeight,
      width:
        parsed.width === 'narrow' || parsed.width === 'standard' || parsed.width === 'wide'
          ? parsed.width
          : DEFAULT_READER_PREFS.width,
      align: parsed.align === 'justify' || parsed.align === 'left' ? parsed.align : DEFAULT_READER_PREFS.align,
      dropCap: typeof parsed.dropCap === 'boolean' ? parsed.dropCap : DEFAULT_READER_PREFS.dropCap,
      readingMode:
        parsed.readingMode === 'scroll' || parsed.readingMode === 'paginated'
          ? parsed.readingMode
          : DEFAULT_READER_PREFS.readingMode,
      paginatedSpread:
        parsed.paginatedSpread === 'single' || parsed.paginatedSpread === 'double'
          ? parsed.paginatedSpread
          : DEFAULT_READER_PREFS.paginatedSpread,
    };
  } catch {
    return { ...DEFAULT_READER_PREFS };
  }
}

export function saveReaderPrefs(prefs: ReaderPreferences): void {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadBookProgress(bookKey: string): BookReadingProgress | null {
  try {
    const raw = localStorage.getItem(progressKey(bookKey));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<BookReadingProgress>;
    if (typeof parsed.lastChapterNumber !== 'number') return null;
    return {
      lastChapterNumber: parsed.lastChapterNumber,
      lastScrollPercent:
        typeof parsed.lastScrollPercent === 'number'
          ? Math.min(100, Math.max(0, parsed.lastScrollPercent))
          : 0,
      readChapters: Array.isArray(parsed.readChapters) ? parsed.readChapters : [],
      chapterScrollMap:
        parsed.chapterScrollMap && typeof parsed.chapterScrollMap === 'object'
          ? parsed.chapterScrollMap
          : {},
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export function saveChapterProgress(
  bookKey: string,
  chapterNumber: number,
  scrollPercent: number,
  markReadThreshold = 90,
): BookReadingProgress {
  const clamped = Math.min(100, Math.max(0, Math.round(scrollPercent)));
  const current = loadBookProgress(bookKey);
  const readSet = new Set<number>(current?.readChapters ?? []);
  if (clamped >= markReadThreshold) {
    readSet.add(chapterNumber);
  }
  const next: BookReadingProgress = {
    lastChapterNumber: chapterNumber,
    lastScrollPercent: clamped,
    readChapters: Array.from(readSet).sort((a, b) => a - b),
    chapterScrollMap: {
      ...(current?.chapterScrollMap ?? {}),
      [chapterNumber]: clamped,
    },
    updatedAt: new Date().toISOString(),
  };
  try {
    localStorage.setItem(progressKey(bookKey), JSON.stringify(next));
  } catch {
    // Ignore
  }
  return next;
}

export function loadBookmarks(bookKey: string): LocalBookmark[] {
  try {
    const raw = localStorage.getItem(bookmarksKey(bookKey));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as LocalBookmark[]) : [];
  } catch {
    return [];
  }
}

export function addBookmark(
  bookKey: string,
  entry: Omit<LocalBookmark, 'id' | 'createdAt'>,
): LocalBookmark[] {
  const list = loadBookmarks(bookKey);
  const next: LocalBookmark = {
    ...entry,
    id: `bm-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    createdAt: new Date().toISOString(),
  };
  const updated = [next, ...list];
  try {
    localStorage.setItem(bookmarksKey(bookKey), JSON.stringify(updated));
  } catch {
    // Ignore
  }
  return updated;
}

export function removeBookmark(bookKey: string, bookmarkId: string): LocalBookmark[] {
  const updated = loadBookmarks(bookKey).filter((b) => b.id !== bookmarkId);
  try {
    localStorage.setItem(bookmarksKey(bookKey), JSON.stringify(updated));
  } catch {
    // Ignore
  }
  return updated;
}
