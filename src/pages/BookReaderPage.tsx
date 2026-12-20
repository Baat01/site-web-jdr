import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlignJustify,
  AlignLeft,
  ArrowLeft,
  ArrowRight,
  Bookmark,
  BookmarkPlus,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Columns2,
  EyeOff,
  List,
  Loader2,
  Minus,
  Plus,
  ScrollText,
  Square,
  Trash2,
  Type,
  X,
} from 'lucide-react';
import { LiteraryMarkdown } from '../components/chronicles/LiteraryMarkdown';
import { useAuth } from '../contexts/AuthContext';
import {
  fetchChronicleBookByShareLink,
  fetchChronicleBookBySlug,
} from '../data/dataService';
import type { ChronicleBook, ChronicleChapter } from '../types/database';
import {
  addBookmark,
  loadBookProgress,
  loadBookmarks,
  loadReaderPrefs,
  READER_FONT_META,
  READER_THEME_META,
  READER_WIDTH_CH,
  removeBookmark,
  saveChapterProgress,
  saveReaderPrefs,
  type LocalBookmark,
  type ReaderFont,
  type ReaderPreferences,
  type ReaderTheme,
  type ReaderWidth,
} from '../utils/readerStorage';

const THEME_ORDER: ReaderTheme[] = ['paper', 'sepia', 'night', 'oled', 'orv'];
const FONT_ORDER: ReaderFont[] = ['newsreader', 'garamond', 'inter', 'atkinson'];
const WIDTH_OPTIONS: { value: ReaderWidth; label: string }[] = [
  { value: 'narrow', label: 'Étroite' },
  { value: 'standard', label: 'Standard' },
  { value: 'wide', label: 'Large' },
];

const TEXT_INPUT_TYPES = new Set([
  'text',
  'search',
  'email',
  'password',
  'number',
  'url',
  'tel',
]);

function isTextEntryElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (tag === 'INPUT') {
    const inputType = ((target as HTMLInputElement).type || 'text').toLowerCase();
    return TEXT_INPUT_TYPES.has(inputType);
  }
  return false;
}

export function BookReaderPage() {
  const { slug = '', token, chapterNumber: chParam = '1' } = useParams<{
    slug: string;
    token?: string;
    chapterNumber: string;
  }>();
  const navigate = useNavigate();
  const { isAdmin, isAuthenticated, effectiveUserId } = useAuth();
  const activeChapterNum = Math.max(1, parseInt(chParam, 10) || 1);

  const [book, setBook] = useState<ChronicleBook | null>(null);
  const [chapters, setChapters] = useState<ChronicleChapter[]>([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  const [prefs, setPrefs] = useState<ReaderPreferences>(() => loadReaderPrefs());
  const [hudVisible, setHudVisible] = useState(true);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState<'toc' | 'bookmarks'>('toc');

  const [scrollPercent, setScrollPercent] = useState(0);
  const [readChapters, setReadChapters] = useState<number[]>([]);
  const [bookmarks, setBookmarks] = useState<LocalBookmark[]>([]);
  const [bmNote, setBmNote] = useState('');
  const [bmSavedFlash, setBmSavedFlash] = useState(false);

  // Offsets dynamiques (bannière Aperçu Local / « Voir en tant que… » + barre du lecteur)
  const headerRef = useRef<HTMLElement | null>(null);
  const [bannerOffset, setBannerOffset] = useState(0);
  const [settingsTop, setSettingsTop] = useState(64);
  const [viewportWidth, setViewportWidth] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth : 1280,
  );

  // Mode Livre Paginé
  const stageRef = useRef<HTMLDivElement | null>(null);
  const paginatedContentRef = useRef<HTMLDivElement | null>(null);
  const [stageSize, setStageSize] = useState({ width: 0, height: 0 });
  const [pageIndex, setPageIndex] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const desiredRatioRef = useRef<number | null>(null);
  const openAtLastPageRef = useRef(false);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  const lastScrollYRef = useRef(0);
  const restoredForChapterRef = useRef<string | null>(null);
  const pendingScrollRatioRef = useRef<number | null>(null);

  const isPaginated = prefs.readingMode === 'paginated';
  const isWideDesktop = viewportWidth >= 1100;
  const colsPerView = isPaginated && isWideDesktop && prefs.paginatedSpread === 'double' ? 2 : 1;

  const bookBasePath = token
    ? `/chroniques/${encodeURIComponent(slug)}/partage/${encodeURIComponent(token)}`
    : `/chroniques/${encodeURIComponent(slug)}`;

  const loadBook = useCallback(async () => {
    setLoading(true);
    setNotFound(false);
    try {
      const res = token
        ? await fetchChronicleBookByShareLink(slug, token)
        : await fetchChronicleBookBySlug(slug, isAdmin, effectiveUserId, isAuthenticated);
      if (!res) {
        setBook(null);
        setChapters([]);
        setNotFound(true);
      } else {
        setBook(res.book);
        setChapters(res.chapters);
        const prog = loadBookProgress(res.book.id);
        setReadChapters(prog?.readChapters ?? []);
        setBookmarks(loadBookmarks(res.book.id));
      }
    } catch {
      setNotFound(true);
    } finally {
      setLoading(false);
    }
  }, [slug, token, isAdmin, effectiveUserId, isAuthenticated]);

  useEffect(() => {
    loadBook();
  }, [loadBook]);

  // Suivi dynamique de la largeur d'écran et de la hauteur de bannière au-dessus du lecteur
  useEffect(() => {
    const measureLayout = () => {
      setViewportWidth(window.innerWidth);
      const navHeader = document.querySelector('header');
      let nextOffset = 0;
      if (navHeader && navHeader !== headerRef.current) {
        const rect = navHeader.getBoundingClientRect();
        if (rect.height > 0 && rect.bottom > 0) {
          nextOffset = Math.max(0, Math.round(rect.bottom));
        }
      }
      setBannerOffset(nextOffset);
      if (headerRef.current) {
        const hRect = headerRef.current.getBoundingClientRect();
        setSettingsTop(Math.max(nextOffset + 54, Math.round(hRect.bottom + 8)));
      } else {
        setSettingsTop(nextOffset + 60);
      }
    };

    measureLayout();
    window.addEventListener('resize', measureLayout);
    window.addEventListener('scroll', measureLayout, { passive: true });
    const ro = new ResizeObserver(measureLayout);
    const navHeader = document.querySelector('header');
    if (navHeader && navHeader !== headerRef.current) ro.observe(navHeader);
    if (headerRef.current) ro.observe(headerRef.current);

    return () => {
      window.removeEventListener('resize', measureLayout);
      window.removeEventListener('scroll', measureLayout);
      ro.disconnect();
    };
  }, [book, hudVisible, settingsOpen, isPaginated]);

  // Recalculer la position du panneau Aa juste à l'ouverture
  useEffect(() => {
    if (!settingsOpen) return;
    const hRect = headerRef.current?.getBoundingClientRect();
    if (hRect && hRect.height > 0) {
      setSettingsTop(Math.max(bannerOffset + 54, Math.round(hRect.bottom + 8)));
    } else {
      setSettingsTop(bannerOffset + 60);
    }
  }, [settingsOpen, bannerOffset]);

  const currentIdx = useMemo(
    () => chapters.findIndex((c) => c.chapter_number === activeChapterNum),
    [chapters, activeChapterNum],
  );
  const currentChapter = currentIdx >= 0 ? chapters[currentIdx] : null;
  const prevChapter = currentIdx > 0 ? chapters[currentIdx - 1] : null;
  const nextChapter =
    currentIdx >= 0 && currentIdx < chapters.length - 1 ? chapters[currentIdx + 1] : null;

  const updatePrefs = (patch: Partial<ReaderPreferences>) => {
    if (isPaginated && totalPages > 1) {
      desiredRatioRef.current = pageIndex / (totalPages - 1);
    }
    if (patch.readingMode === 'paginated' && !isPaginated) {
      desiredRatioRef.current = scrollPercent / 100;
      setHudVisible(true);
    }
    setPrefs((prev) => {
      const next = { ...prev, ...patch };
      saveReaderPrefs(next);
      return next;
    });
  };

  // Mesurer la scène paginée avec ResizeObserver
  useEffect(() => {
    if (!isPaginated || !stageRef.current) return;
    const el = stageRef.current;
    const update = () => {
      const rect = el.getBoundingClientRect();
      setStageSize({
        width: Math.max(0, Math.floor(rect.width)),
        height: Math.max(0, Math.floor(rect.height)),
      });
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [isPaginated, book, currentChapter, viewportWidth, prefs.width, prefs.paginatedSpread]);

  // Math exacte de pagination multi-colonnes
  const colGap = colsPerView === 2 ? 64 : 32;
  const colWidth =
    stageSize.width > 0
      ? colsPerView === 2
        ? Math.max(120, Math.floor((stageSize.width - colGap) / 2))
        : Math.max(120, stageSize.width)
      : 0;
  const innerSpreadWidth =
    colWidth > 0 ? colsPerView * colWidth + (colsPerView - 1) * colGap : 0;
  const pageStride = colWidth > 0 ? colsPerView * (colWidth + colGap) : 1;

  // Recalculer totalPages et conserver la position approximative en mode paginé
  useEffect(() => {
    if (!isPaginated || !book || !currentChapter || stageSize.width < 120 || stageSize.height < 120) {
      return;
    }

    const chapterKey = `${book.id}:${currentChapter.chapter_number}`;
    const isFreshChapter = restoredForChapterRef.current !== chapterKey;

    const raf = window.requestAnimationFrame(() => {
      const el = paginatedContentRef.current;
      if (!el) return;

      const computedTotal = Math.max(
        1,
        Math.ceil((el.scrollWidth + colGap - 4) / pageStride),
      );
      setTotalPages(computedTotal);

      let targetPage = pageIndex;
      if (isFreshChapter) {
        restoredForChapterRef.current = chapterKey;
        if (openAtLastPageRef.current) {
          openAtLastPageRef.current = false;
          targetPage = computedTotal - 1;
        } else if (pendingScrollRatioRef.current !== null) {
          const ratio = pendingScrollRatioRef.current / 100;
          pendingScrollRatioRef.current = null;
          targetPage = Math.round(ratio * (computedTotal - 1));
        } else {
          const prog = loadBookProgress(book.id);
          const savedPct = prog?.chapterScrollMap[currentChapter.chapter_number] ?? 0;
          if (savedPct > 2 && savedPct < 98) {
            targetPage = Math.round((savedPct / 100) * (computedTotal - 1));
          } else {
            targetPage = 0;
          }
        }
        desiredRatioRef.current = null;
      } else if (desiredRatioRef.current !== null) {
        targetPage = Math.round(desiredRatioRef.current * (computedTotal - 1));
        desiredRatioRef.current = null;
      } else {
        targetPage = Math.min(pageIndex, computedTotal - 1);
      }

      const clamped = Math.max(0, Math.min(computedTotal - 1, targetPage));
      setPageIndex(clamped);

      const pct =
        computedTotal <= 1 ? 100 : Math.round(((clamped + 1) / computedTotal) * 100);
      setScrollPercent(pct);
      const updated = saveChapterProgress(book.id, currentChapter.chapter_number, pct, 90);
      setReadChapters(updated.readChapters);
    });

    return () => window.cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    isPaginated,
    book,
    currentChapter,
    stageSize.width,
    stageSize.height,
    colWidth,
    colGap,
    pageStride,
    colsPerView,
    prefs.font,
    prefs.fontSize,
    prefs.lineHeight,
    prefs.align,
    prefs.dropCap,
    prefs.width,
  ]);

  // Sauvegarder la progression lorsqu'on tourne une page
  const goToPage = useCallback(
    (nextIdx: number) => {
      if (!book || !currentChapter) return;
      if (nextIdx < 0) {
        if (prevChapter) {
          openAtLastPageRef.current = true;
          restoredForChapterRef.current = null;
          navigate(`${bookBasePath}/chapitre/${prevChapter.chapter_number}`);
        }
        return;
      }
      if (nextIdx >= totalPages) {
        if (nextChapter) {
          openAtLastPageRef.current = false;
          restoredForChapterRef.current = null;
          navigate(`${bookBasePath}/chapitre/${nextChapter.chapter_number}`);
        }
        return;
      }
      setPageIndex(nextIdx);
      const pct = totalPages <= 1 ? 100 : Math.round(((nextIdx + 1) / totalPages) * 100);
      setScrollPercent(pct);
      const updated = saveChapterProgress(book.id, currentChapter.chapter_number, pct, 90);
      setReadChapters(updated.readChapters);
    },
    [book, currentChapter, prevChapter, nextChapter, totalPages, bookBasePath, navigate],
  );

  // Mode défilement : restaurer la position de lecture (ou saut depuis un marque-page)
  useEffect(() => {
    if (isPaginated || !book || !currentChapter) return;
    const key = `${book.id}:${currentChapter.chapter_number}`;
    if (restoredForChapterRef.current === key) return;
    restoredForChapterRef.current = key;

    const timer = window.setTimeout(() => {
      const maxScroll = Math.max(
        0,
        document.documentElement.scrollHeight - window.innerHeight,
      );
      if (pendingScrollRatioRef.current !== null) {
        const targetY = (pendingScrollRatioRef.current / 100) * maxScroll;
        pendingScrollRatioRef.current = null;
        window.scrollTo({ top: targetY, behavior: 'auto' });
        return;
      }

      const prog = loadBookProgress(book.id);
      const savedPct = prog?.chapterScrollMap[currentChapter.chapter_number] ?? 0;
      if (savedPct > 2 && savedPct < 98 && maxScroll > 100) {
        window.scrollTo({ top: (savedPct / 100) * maxScroll, behavior: 'auto' });
        setScrollPercent(savedPct);
      } else {
        window.scrollTo({ top: 0, behavior: 'auto' });
        setScrollPercent(0);
      }
      lastScrollYRef.current = window.scrollY;
    }, 60);

    return () => window.clearTimeout(timer);
  }, [isPaginated, book, currentChapter]);

  // Mode défilement : suivi du scroll + Mode Zen (auto-hide HUD) + sauvegarde locale
  useEffect(() => {
    if (isPaginated || !book || !currentChapter) return;
    let saveTimer: number | null = null;

    const handleScroll = () => {
      const y = window.scrollY;
      const maxScroll = Math.max(
        1,
        document.documentElement.scrollHeight - window.innerHeight,
      );
      const pct = Math.min(100, Math.max(0, Math.round((y / maxScroll) * 100)));
      setScrollPercent(pct);

      const delta = y - lastScrollYRef.current;
      if (y < 70) {
        setHudVisible(true);
      } else if (delta > 16 && !settingsOpen && !drawerOpen) {
        setHudVisible(false);
      } else if (delta < -14) {
        setHudVisible(true);
      }
      lastScrollYRef.current = y;

      if (saveTimer !== null) window.clearTimeout(saveTimer);
      saveTimer = window.setTimeout(() => {
        const updated = saveChapterProgress(book.id, currentChapter.chapter_number, pct, 90);
        setReadChapters(updated.readChapters);
      }, 280);
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', handleScroll);
      if (saveTimer !== null) window.clearTimeout(saveTimer);
    };
  }, [isPaginated, book, currentChapter, settingsOpen, drawerOpen]);

  // Raccourcis clavier (←/→, T, A, H, Escape) — ignore uniquement les vrais champs texte
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isTextEntryElement(e.target)) return;

      if (e.key === 'Escape') {
        setSettingsOpen(false);
        setDrawerOpen(false);
      } else if (e.key === 't' || e.key === 'T') {
        setDrawerOpen((v) => !v);
        setSettingsOpen(false);
      } else if (e.key === 'a' || e.key === 'A') {
        setSettingsOpen((v) => !v);
        setDrawerOpen(false);
      } else if (e.key === 'h' || e.key === 'H') {
        setHudVisible((v) => !v);
      } else if (e.key === 'ArrowLeft') {
        if (isPaginated) {
          e.preventDefault();
          goToPage(pageIndex - 1);
        } else if (prevChapter) {
          navigate(`${bookBasePath}/chapitre/${prevChapter.chapter_number}`);
        }
      } else if (e.key === 'ArrowRight') {
        if (isPaginated) {
          e.preventDefault();
          goToPage(pageIndex + 1);
        } else if (nextChapter) {
          navigate(`${bookBasePath}/chapitre/${nextChapter.chapter_number}`);
        }
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [isPaginated, pageIndex, goToPage, prevChapter, nextChapter, bookBasePath, navigate]);

  const handleAddBookmark = () => {
    if (!book || !currentChapter) return;
    const excerpt = currentChapter.content_md
      .replace(/[#*_>`-]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 90);
    const updated = addBookmark(book.id, {
      chapterNumber: currentChapter.chapter_number,
      chapterTitle: currentChapter.title,
      scrollPercent,
      excerpt: excerpt ? `${excerpt}…` : currentChapter.title,
      note: bmNote.trim(),
    });
    setBookmarks(updated);
    setBmNote('');
    setBmSavedFlash(true);
    setTimeout(() => setBmSavedFlash(false), 1800);
  };

  const handleJumpBookmark = (bm: LocalBookmark) => {
    if (!book) return;
    setDrawerOpen(false);
    if (bm.chapterNumber === activeChapterNum) {
      if (isPaginated) {
        const targetPage = Math.round((bm.scrollPercent / 100) * Math.max(0, totalPages - 1));
        goToPage(targetPage);
      } else {
        const maxScroll = Math.max(
          0,
          document.documentElement.scrollHeight - window.innerHeight,
        );
        window.scrollTo({ top: (bm.scrollPercent / 100) * maxScroll, behavior: 'smooth' });
      }
    } else {
      pendingScrollRatioRef.current = bm.scrollPercent;
      restoredForChapterRef.current = null;
      navigate(`${bookBasePath}/chapitre/${bm.chapterNumber}`);
    }
  };

  const handleCenterTap = (e: React.MouseEvent<HTMLElement>) => {
    const sel = window.getSelection();
    if (sel && sel.toString().length > 0) return;
    const target = e.target as HTMLElement;
    if (target.closest('a, button, input, textarea, select')) return;
    if (settingsOpen || drawerOpen) {
      setSettingsOpen(false);
      setDrawerOpen(false);
      return;
    }

    if (isPaginated) {
      const rect = e.currentTarget.getBoundingClientRect();
      const relX = (e.clientX - rect.left) / Math.max(1, rect.width);
      if (relX <= 0.22) {
        goToPage(pageIndex - 1);
        return;
      }
      if (relX >= 0.78) {
        goToPage(pageIndex + 1);
        return;
      }
    }

    setHudVisible((v) => !v);
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLElement>) => {
    if (!isPaginated || e.touches.length !== 1) return;
    touchStartRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLElement>) => {
    if (!isPaginated || !touchStartRef.current || e.changedTouches.length !== 1) return;
    const dx = e.changedTouches[0].clientX - touchStartRef.current.x;
    const dy = e.changedTouches[0].clientY - touchStartRef.current.y;
    touchStartRef.current = null;
    if (Math.abs(dx) >= 50 && Math.abs(dx) > Math.abs(dy) * 1.2) {
      if (dx < 0) goToPage(pageIndex + 1);
      else goToPage(pageIndex - 1);
    }
  };

  const theme = READER_THEME_META[prefs.theme];
  const font = READER_FONT_META[prefs.font];
  const accent = prefs.theme === 'orv' ? '#00d2ff' : book?.accent_color || '#38bdf8';
  const remainingMin = currentChapter
    ? Math.max(
        scrollPercent >= 98 ? 0 : 1,
        Math.round(((100 - scrollPercent) / 100) * currentChapter.reading_time_min),
      )
    : 0;

  if (loading) {
    return (
      <div
        className="flex min-h-screen items-center justify-center"
        style={{ backgroundColor: theme.bg, color: theme.muted }}
      >
        <Loader2 className="mr-2 h-5 w-5 animate-spin" style={{ color: accent }} />
        Chargement du chapitre…
      </div>
    );
  }

  if (notFound || !book || !currentChapter) {
    return (
      <div
        className="flex min-h-screen flex-col items-center justify-center gap-4 px-4 text-center"
        style={{ backgroundColor: theme.bg, color: theme.text }}
      >
        <p className="font-stele text-xl font-bold">Chapitre introuvable ou inaccessible</p>
        <Link
          to={token ? `/chroniques/${encodeURIComponent(slug)}/partage/${encodeURIComponent(token)}` : '/chroniques'}
          className="rounded-md border px-4 py-2 font-mono text-xs transition hover:opacity-80"
          style={{ borderColor: theme.border, color: theme.text }}
        >
          ← Retour
        </Link>
      </div>
    );
  }

  const chapterHeaderBlock = (
    <div className={isPaginated ? 'mb-6 text-center' : 'mb-12 text-center'}>
      <div
        className="font-mono text-[11px] uppercase tracking-[0.3em]"
        style={{ color: accent }}
      >
        Chapitre {currentChapter.chapter_number}
      </div>
      <h1
        className={
          isPaginated
            ? 'mt-1.5 font-stele text-xl font-bold leading-snug sm:text-2xl'
            : 'mt-2 font-stele text-2xl font-bold leading-snug sm:text-4xl'
        }
        style={{ color: theme.text }}
      >
        {currentChapter.title}
      </h1>
      <div
        className="mt-2 flex items-center justify-center gap-3 font-mono text-[11px]"
        style={{ color: theme.muted }}
      >
        <span>{currentChapter.word_count.toLocaleString('fr-FR')} mots</span>
        <span>·</span>
        <span>~{currentChapter.reading_time_min} min de lecture</span>
      </div>
      <div className={isPaginated ? 'chronicle-scene-break !my-4' : 'chronicle-scene-break !my-6'}>
        <span>✦</span>
      </div>
    </div>
  );

  return (
    <div
      className={`transition-colors duration-300 ${
        isPaginated ? 'relative flex flex-col overflow-hidden' : 'min-h-screen'
      }`}
      style={
        {
          backgroundColor: theme.bg,
          color: theme.text,
          ...(isPaginated ? { height: `calc(100dvh - ${bannerOffset}px)` } : {}),
          '--chronicle-accent': accent,
          '--chronicle-muted': theme.muted,
          '--chronicle-quote-bg': theme.quoteBg,
        } as React.CSSProperties
      }
    >
      {/* Barre de progression ultra-fine en haut de la zone de lecture */}
      <div
        className="fixed left-0 right-0 z-50 h-[3px]"
        style={{ top: `${bannerOffset}px`, backgroundColor: theme.border }}
      >
        <div
          className="h-full transition-[width] duration-150"
          style={{ width: `${scrollPercent}%`, backgroundColor: accent }}
        />
      </div>

      {/* HUD supérieur auto-masquant (Mode Zen) */}
      <header
        ref={headerRef}
        className={`fixed left-0 right-0 z-40 border-b backdrop-blur-md transition-all duration-300 ${
          hudVisible ? 'translate-y-0 opacity-100' : 'pointer-events-none -translate-y-full opacity-0'
        }`}
        style={{
          top: `${bannerOffset + 3}px`,
          backgroundColor: theme.isDark ? `${theme.bg}e8` : `${theme.surface}ee`,
          borderColor: theme.border,
          color: theme.text,
        }}
      >
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-2 px-3 py-2 sm:px-5">
          <div className="flex min-w-0 items-center gap-2">
            <Link
              to={bookBasePath}
              className="flex h-9 shrink-0 items-center gap-1.5 rounded-md border px-2.5 text-xs transition hover:opacity-80"
              style={{ borderColor: theme.border }}
              title="Retour à la page du livre"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Livre</span>
            </Link>
            <div className="min-w-0">
              <div className="truncate font-stele text-xs font-bold sm:text-sm">{book.title}</div>
              <div className="truncate font-mono text-[10px]" style={{ color: theme.muted }}>
                Ch. {currentChapter.chapter_number} · {currentChapter.title}
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <span
              className="hidden font-mono text-[10px] sm:inline"
              style={{ color: theme.muted }}
            >
              {isPaginated
                ? `Page ${pageIndex + 1}/${totalPages} · ${scrollPercent} %`
                : `${scrollPercent} % · ${remainingMin > 0 ? `${remainingMin} min rest.` : 'Terminé'}`}
            </span>
            <button
              type="button"
              onClick={() => {
                setDrawerOpen((v) => !v);
                setSettingsOpen(false);
              }}
              className="flex h-9 w-9 items-center justify-center rounded-md border transition hover:opacity-80"
              style={{
                borderColor: drawerOpen ? accent : theme.border,
                color: drawerOpen ? accent : theme.text,
              }}
              title="Sommaire & marque-pages (T)"
              aria-label="Ouvrir le sommaire et les marque-pages"
            >
              <List className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                setSettingsOpen((v) => !v);
                setDrawerOpen(false);
              }}
              className="flex h-9 items-center gap-1 rounded-md border px-2.5 font-serif text-sm font-bold transition hover:opacity-80"
              style={{
                borderColor: settingsOpen ? accent : theme.border,
                color: settingsOpen ? accent : theme.text,
              }}
              title="Réglages de lecture (A)"
              aria-label="Réglages typographiques"
            >
              <Type className="h-3.5 w-3.5" />
              <span>Aa</span>
            </button>
            <button
              type="button"
              onClick={() => setHudVisible(false)}
              className="hidden h-9 w-9 items-center justify-center rounded-md border transition hover:opacity-80 sm:flex"
              style={{ borderColor: theme.border, color: theme.muted }}
              title="Mode Zen (H)"
              aria-label="Masquer les barres"
            >
              <EyeOff className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Zone de lecture principale (<article> sémantique — pas de <main> imbriqué) */}
      {isPaginated ? (
        <article
          onClick={handleCenterTap}
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
          className="relative flex flex-1 flex-col items-center justify-center overflow-hidden px-5 pb-16 pt-20 select-text sm:px-10 sm:pb-16 sm:pt-20"
        >
          {/* Flèche discrète gauche (desktop) */}
          <button
            type="button"
            disabled={!prevChapter && pageIndex === 0}
            onClick={(e) => {
              e.stopPropagation();
              goToPage(pageIndex - 1);
            }}
            className="absolute left-2 top-1/2 z-20 hidden h-12 w-10 -translate-y-1/2 items-center justify-center rounded-md border opacity-40 transition hover:opacity-100 disabled:pointer-events-none disabled:opacity-0 md:flex"
            style={{
              backgroundColor: theme.surface,
              borderColor: theme.border,
              color: theme.text,
            }}
            aria-label="Page précédente"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>

          {/* Flèche discrète droite (desktop) */}
          <button
            type="button"
            disabled={!nextChapter && pageIndex >= totalPages - 1}
            onClick={(e) => {
              e.stopPropagation();
              goToPage(pageIndex + 1);
            }}
            className="absolute right-2 top-1/2 z-20 hidden h-12 w-10 -translate-y-1/2 items-center justify-center rounded-md border opacity-40 transition hover:opacity-100 disabled:pointer-events-none disabled:opacity-0 md:flex"
            style={{
              backgroundColor: theme.surface,
              borderColor: theme.border,
              color: theme.text,
            }}
            aria-label="Page suivante"
          >
            <ChevronRight className="h-5 w-5" />
          </button>

          {/* Fenêtre paginée multi-colonnes */}
          <div
            ref={stageRef}
            className="relative h-full w-full overflow-hidden"
            style={{
              maxWidth:
                colsPerView === 2
                  ? '1160px'
                  : `calc(${READER_WIDTH_CH[prefs.width]} + 1rem)`,
            }}
          >
            {/* Ombre de reliure centrale en mode double page */}
            {colsPerView === 2 && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 left-1/2 z-10 w-10 -translate-x-1/2"
                style={{
                  background: theme.isDark
                    ? 'linear-gradient(90deg, rgba(0,0,0,0) 0%, rgba(0,0,0,0.42) 50%, rgba(0,0,0,0) 100%)'
                    : 'linear-gradient(90deg, rgba(0,0,0,0) 0%, rgba(0,0,0,0.09) 50%, rgba(0,0,0,0) 100%)',
                }}
              />
            )}

            {innerSpreadWidth > 0 && stageSize.height > 0 && (
              <div className="mx-auto h-full overflow-hidden" style={{ width: `${innerSpreadWidth}px` }}>
                <div
                  ref={paginatedContentRef}
                  data-testid="paginated-columns"
                  style={{
                    height: `${stageSize.height}px`,
                    width: `${innerSpreadWidth}px`,
                    columnWidth: `${colWidth}px`,
                    columnGap: `${colGap}px`,
                    columnFill: 'auto',
                    fontFamily: font.family,
                    fontSize: `${prefs.fontSize}px`,
                    lineHeight: prefs.lineHeight,
                    transform: `translate3d(-${pageIndex * pageStride}px, 0, 0)`,
                    transition: 'transform 260ms cubic-bezier(0.22, 1, 0.36, 1)',
                  }}
                >
                  {chapterHeaderBlock}
                  <LiteraryMarkdown
                    content={currentChapter.content_md}
                    align={prefs.align}
                    dropCap={prefs.dropCap}
                  />
                  <div
                    className="mt-8 border-t pt-4 text-center font-mono text-[10px] uppercase tracking-[0.22em]"
                    style={{ borderColor: theme.border, color: theme.muted, breakInside: 'avoid' }}
                  >
                    ✦ Fin du chapitre {currentChapter.chapter_number} ✦
                  </div>
                </div>
              </div>
            )}
          </div>
        </article>
      ) : (
        <article
          onClick={handleCenterTap}
          className="mx-auto px-5 pb-28 pt-24 sm:px-8 sm:pt-28"
          style={{
            maxWidth: `calc(${READER_WIDTH_CH[prefs.width]} + 4rem)`,
          }}
        >
          {chapterHeaderBlock}

          {/* Corps littéraire */}
          <div
            style={{
              fontFamily: font.family,
              fontSize: `${prefs.fontSize}px`,
              lineHeight: prefs.lineHeight,
            }}
          >
            <LiteraryMarkdown
              content={currentChapter.content_md}
              align={prefs.align}
              dropCap={prefs.dropCap}
            />
          </div>

          {/* Fin de chapitre & Navigation */}
          <div className="mt-16 border-t pt-8" style={{ borderColor: theme.border }}>
            <div
              className="mb-6 text-center font-mono text-[11px] uppercase tracking-[0.25em]"
              style={{ color: theme.muted }}
            >
              ✦ Fin du chapitre {currentChapter.chapter_number} ✦
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              {prevChapter ? (
                <Link
                  to={`${bookBasePath}/chapitre/${prevChapter.chapter_number}`}
                  className="flex items-center gap-3 rounded-xl border p-4 transition hover:opacity-90"
                  style={{ backgroundColor: theme.surface, borderColor: theme.border }}
                >
                  <ArrowLeft className="h-5 w-5 shrink-0" style={{ color: accent }} />
                  <div className="min-w-0">
                    <div className="font-mono text-[10px] uppercase" style={{ color: theme.muted }}>
                      Chapitre précédent
                    </div>
                    <div className="truncate font-stele text-sm font-bold">
                      {prevChapter.chapter_number}. {prevChapter.title}
                    </div>
                  </div>
                </Link>
              ) : (
                <Link
                  to={bookBasePath}
                  className="flex items-center gap-3 rounded-xl border p-4 transition hover:opacity-90"
                  style={{ backgroundColor: theme.surface, borderColor: theme.border }}
                >
                  <ArrowLeft className="h-5 w-5 shrink-0" style={{ color: theme.muted }} />
                  <div className="font-mono text-xs" style={{ color: theme.muted }}>
                    Retour au sommaire
                  </div>
                </Link>
              )}

              {nextChapter ? (
                <Link
                  to={`${bookBasePath}/chapitre/${nextChapter.chapter_number}`}
                  className="flex items-center justify-end gap-3 rounded-xl border p-4 text-right transition hover:opacity-95"
                  style={{ backgroundColor: theme.surface, borderColor: accent }}
                >
                  <div className="min-w-0">
                    <div className="font-mono text-[10px] uppercase" style={{ color: accent }}>
                      Chapitre suivant →
                    </div>
                    <div className="truncate font-stele text-sm font-bold">
                      {nextChapter.chapter_number}. {nextChapter.title}
                    </div>
                  </div>
                  <ArrowRight className="h-5 w-5 shrink-0" style={{ color: accent }} />
                </Link>
              ) : (
                <Link
                  to={bookBasePath}
                  className="flex items-center justify-end gap-3 rounded-xl border p-4 text-right transition hover:opacity-90"
                  style={{ backgroundColor: theme.surface, borderColor: theme.border }}
                >
                  <div>
                    <div className="font-mono text-[10px] uppercase" style={{ color: accent }}>
                      Dernier chapitre disponible
                    </div>
                    <div className="font-stele text-sm font-bold">Retour au livre</div>
                  </div>
                  <CheckCircle2 className="h-5 w-5 shrink-0" style={{ color: accent }} />
                </Link>
              )}
            </div>
          </div>
        </article>
      )}

      {/* HUD inférieur auto-masquant */}
      <footer
        className={`fixed bottom-0 left-0 right-0 z-40 border-t backdrop-blur-md transition-all duration-300 ${
          hudVisible ? 'translate-y-0 opacity-100' : 'pointer-events-none translate-y-full opacity-0'
        }`}
        style={{
          backgroundColor: theme.isDark ? `${theme.bg}e8` : `${theme.surface}ee`,
          borderColor: theme.border,
          color: theme.text,
        }}
      >
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-2 px-3 py-2 sm:px-5">
          {isPaginated ? (
            <button
              type="button"
              disabled={!prevChapter && pageIndex === 0}
              onClick={() => goToPage(pageIndex - 1)}
              className="inline-flex min-h-[36px] items-center gap-1 rounded px-2 font-mono text-xs transition hover:opacity-80 disabled:opacity-35"
              style={{ color: theme.text }}
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">
                {pageIndex === 0 && prevChapter ? 'Chap. préc.' : 'Précédente'}
              </span>
            </button>
          ) : prevChapter ? (
            <Link
              to={`${bookBasePath}/chapitre/${prevChapter.chapter_number}`}
              className="inline-flex min-h-[36px] items-center gap-1 rounded px-2 font-mono text-xs transition hover:opacity-80"
              style={{ color: theme.text }}
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Précédent</span>
            </Link>
          ) : (
            <span className="w-16" />
          )}

          <div className="flex items-center gap-2 font-mono text-[11px]" style={{ color: theme.muted }}>
            {isPaginated ? (
              <span>
                Page {pageIndex + 1} / {totalPages} · {scrollPercent} % du chapitre
              </span>
            ) : (
              <>
                <span>{scrollPercent} %</span>
                <span className="hidden sm:inline">·</span>
                <span className="hidden sm:inline">
                  {remainingMin > 0 ? `~${remainingMin} min restantes` : 'Chapitre terminé'}
                </span>
              </>
            )}
          </div>

          {isPaginated ? (
            <button
              type="button"
              disabled={!nextChapter && pageIndex >= totalPages - 1}
              onClick={() => goToPage(pageIndex + 1)}
              className="inline-flex min-h-[36px] items-center gap-1 rounded px-2 font-mono text-xs font-semibold transition hover:opacity-80 disabled:opacity-35"
              style={{ color: accent }}
            >
              <span className="hidden sm:inline">
                {pageIndex >= totalPages - 1 && nextChapter ? 'Chap. suiv.' : 'Suivante'}
              </span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          ) : nextChapter ? (
            <Link
              to={`${bookBasePath}/chapitre/${nextChapter.chapter_number}`}
              className="inline-flex min-h-[36px] items-center gap-1 rounded px-2 font-mono text-xs font-semibold transition hover:opacity-80"
              style={{ color: accent }}
            >
              <span className="hidden sm:inline">Suivant</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          ) : (
            <span className="w-16" />
          )}
        </div>
      </footer>

      {/* Panneau de réglages Aa (positionné dynamiquement sous la barre du lecteur) */}
      {settingsOpen && (
        <div
          data-testid="reader-settings-panel"
          className="fixed right-3 z-50 max-h-[calc(100dvh-5rem)] w-[calc(100vw-1.5rem)] max-w-sm overflow-y-auto rounded-xl border p-4 shadow-2xl backdrop-blur-md sm:right-5"
          style={{
            top: `${settingsTop}px`,
            backgroundColor: theme.surface,
            borderColor: theme.border,
            color: theme.text,
          }}
        >
          <div className="mb-3 flex items-center justify-between">
            <span className="font-mono text-xs font-bold uppercase tracking-wider">
              Réglages de lecture
            </span>
            <button
              type="button"
              onClick={() => setSettingsOpen(false)}
              className="rounded p-1 hover:opacity-75"
              aria-label="Fermer les réglages"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="space-y-4 text-xs">
            {/* Mode de lecture : Défilement vs Livre paginé */}
            <div>
              <div className="mb-1.5 font-mono text-[10px] uppercase" style={{ color: theme.muted }}>
                Mode de lecture
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => updatePrefs({ readingMode: 'scroll' })}
                  className="flex items-center justify-center gap-1.5 rounded-md border py-2 font-mono text-[11px] transition"
                  style={{
                    borderColor: prefs.readingMode === 'scroll' ? accent : theme.border,
                    backgroundColor: prefs.readingMode === 'scroll' ? `${accent}1a` : 'transparent',
                  }}
                >
                  <ScrollText className="h-3.5 w-3.5" />
                  Défilement
                </button>
                <button
                  type="button"
                  onClick={() => updatePrefs({ readingMode: 'paginated' })}
                  className="flex items-center justify-center gap-1.5 rounded-md border py-2 font-mono text-[11px] transition"
                  style={{
                    borderColor: prefs.readingMode === 'paginated' ? accent : theme.border,
                    backgroundColor: prefs.readingMode === 'paginated' ? `${accent}1a` : 'transparent',
                  }}
                >
                  <BookOpen className="h-3.5 w-3.5" />
                  Livre paginé
                </button>
              </div>

              {isPaginated && isWideDesktop && (
                <div className="mt-2 grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => updatePrefs({ paginatedSpread: 'single' })}
                    className="flex items-center justify-center gap-1.5 rounded-md border py-1.5 font-mono text-[10px] transition"
                    style={{
                      borderColor: prefs.paginatedSpread === 'single' ? accent : theme.border,
                      backgroundColor: prefs.paginatedSpread === 'single' ? `${accent}1a` : 'transparent',
                    }}
                  >
                    <Square className="h-3 w-3" />
                    1 page
                  </button>
                  <button
                    type="button"
                    onClick={() => updatePrefs({ paginatedSpread: 'double' })}
                    className="flex items-center justify-center gap-1.5 rounded-md border py-1.5 font-mono text-[10px] transition"
                    style={{
                      borderColor: prefs.paginatedSpread === 'double' ? accent : theme.border,
                      backgroundColor: prefs.paginatedSpread === 'double' ? `${accent}1a` : 'transparent',
                    }}
                  >
                    <Columns2 className="h-3 w-3" />
                    Double page
                  </button>
                </div>
              )}
            </div>

            {/* 5 Thèmes */}
            <div>
              <div className="mb-1.5 font-mono text-[10px] uppercase" style={{ color: theme.muted }}>
                Thème
              </div>
              <div className="grid grid-cols-5 gap-1.5">
                {THEME_ORDER.map((t) => {
                  const meta = READER_THEME_META[t];
                  const active = prefs.theme === t;
                  return (
                    <button
                      key={t}
                      type="button"
                      onClick={() => updatePrefs({ theme: t })}
                      className="flex flex-col items-center gap-1 rounded-md border p-1.5 transition"
                      style={{
                        backgroundColor: meta.bg,
                        color: meta.text,
                        borderColor: active ? accent : meta.border,
                        boxShadow: active ? `0 0 0 1px ${accent}` : undefined,
                      }}
                      title={meta.label}
                    >
                      <span className="font-serif text-xs font-bold">Aa</span>
                      <span className="w-full truncate text-center text-[9px] leading-none">
                        {meta.label.split(' ')[0]}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 4 Polices */}
            <div>
              <div className="mb-1.5 font-mono text-[10px] uppercase" style={{ color: theme.muted }}>
                Police
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {FONT_ORDER.map((f) => {
                  const meta = READER_FONT_META[f];
                  const active = prefs.font === f;
                  return (
                    <button
                      key={f}
                      type="button"
                      onClick={() => updatePrefs({ font: f })}
                      className="rounded-md border px-2.5 py-2 text-left transition"
                      style={{
                        fontFamily: meta.family,
                        borderColor: active ? accent : theme.border,
                        backgroundColor: active ? `${accent}1a` : 'transparent',
                      }}
                    >
                      <div className="text-xs font-bold">{meta.label}</div>
                      <div className="font-sans text-[10px]" style={{ color: theme.muted }}>
                        {meta.desc}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Taille & Interligne */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <div className="mb-1.5 font-mono text-[10px] uppercase" style={{ color: theme.muted }}>
                  Taille ({prefs.fontSize}px)
                </div>
                <div
                  className="flex items-center justify-between rounded-md border px-1 py-0.5"
                  style={{ borderColor: theme.border }}
                >
                  <button
                    type="button"
                    onClick={() => updatePrefs({ fontSize: Math.max(15, prefs.fontSize - 1) })}
                    className="rounded p-1.5 hover:opacity-75"
                    aria-label="Réduire la taille"
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </button>
                  <span className="font-mono text-xs">{prefs.fontSize}</span>
                  <button
                    type="button"
                    onClick={() => updatePrefs({ fontSize: Math.min(24, prefs.fontSize + 1) })}
                    className="rounded p-1.5 hover:opacity-75"
                    aria-label="Agrandir la taille"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div>
                <div className="mb-1.5 font-mono text-[10px] uppercase" style={{ color: theme.muted }}>
                  Interligne ({prefs.lineHeight.toFixed(2)})
                </div>
                <input
                  type="range"
                  min={1.45}
                  max={2.1}
                  step={0.05}
                  value={prefs.lineHeight}
                  onChange={(e) => updatePrefs({ lineHeight: parseFloat(e.target.value) })}
                  className="mt-2 w-full accent-cyan-400"
                  aria-label="Interligne"
                />
              </div>
            </div>

            {/* Largeur */}
            {(!isPaginated || colsPerView === 1) && (
              <div>
                <div className="mb-1.5 font-mono text-[10px] uppercase" style={{ color: theme.muted }}>
                  Largeur de colonne
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {WIDTH_OPTIONS.map((w) => (
                    <button
                      key={w.value}
                      type="button"
                      onClick={() => updatePrefs({ width: w.value })}
                      className="rounded-md border py-1.5 font-mono text-[11px] transition"
                      style={{
                        borderColor: prefs.width === w.value ? accent : theme.border,
                        backgroundColor: prefs.width === w.value ? `${accent}1a` : 'transparent',
                      }}
                    >
                      {w.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Alignement & Lettrine */}
            <div className="flex items-center justify-between gap-2 pt-1">
              <div className="flex rounded-md border p-0.5" style={{ borderColor: theme.border }}>
                <button
                  type="button"
                  onClick={() => updatePrefs({ align: 'justify' })}
                  className="inline-flex items-center gap-1 rounded px-2.5 py-1 text-[11px]"
                  style={{
                    backgroundColor: prefs.align === 'justify' ? `${accent}24` : 'transparent',
                  }}
                >
                  <AlignJustify className="h-3.5 w-3.5" />
                  Justifié
                </button>
                <button
                  type="button"
                  onClick={() => updatePrefs({ align: 'left' })}
                  className="inline-flex items-center gap-1 rounded px-2.5 py-1 text-[11px]"
                  style={{
                    backgroundColor: prefs.align === 'left' ? `${accent}24` : 'transparent',
                  }}
                >
                  <AlignLeft className="h-3.5 w-3.5" />
                  Gauche
                </button>
              </div>

              <label className="flex cursor-pointer items-center gap-2 font-mono text-[11px]">
                <input
                  type="checkbox"
                  id="reader-dropcap-toggle"
                  checked={prefs.dropCap}
                  onChange={(e) => updatePrefs({ dropCap: e.target.checked })}
                  className="h-3.5 w-3.5 accent-cyan-400"
                />
                Lettrine
              </label>
            </div>
          </div>
        </div>
      )}

      {/* Tiroir Sommaire & Marque-pages locaux */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-xs"
          onClick={() => setDrawerOpen(false)}
        >
          <aside
            className="flex h-full w-full max-w-sm flex-col border-l shadow-2xl"
            style={{
              backgroundColor: theme.surface,
              borderColor: theme.border,
              color: theme.text,
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="flex items-center justify-between border-b px-4 py-3"
              style={{ borderColor: theme.border }}
            >
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => setDrawerTab('toc')}
                  className="rounded-md border px-2.5 py-1 font-mono text-[11px] font-semibold"
                  style={{
                    borderColor: drawerTab === 'toc' ? accent : theme.border,
                    color: drawerTab === 'toc' ? accent : theme.text,
                  }}
                >
                  Sommaire ({chapters.length})
                </button>
                <button
                  type="button"
                  onClick={() => setDrawerTab('bookmarks')}
                  className="inline-flex items-center gap-1 rounded-md border px-2.5 py-1 font-mono text-[11px] font-semibold"
                  style={{
                    borderColor: drawerTab === 'bookmarks' ? accent : theme.border,
                    color: drawerTab === 'bookmarks' ? accent : theme.text,
                  }}
                >
                  <Bookmark className="h-3 w-3" />
                  Signets ({bookmarks.length})
                </button>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="rounded p-1 hover:opacity-75"
                aria-label="Fermer le tiroir"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4">
              {drawerTab === 'toc' ? (
                <div className="space-y-1.5">
                  {chapters.map((ch) => {
                    const isCurrent = ch.chapter_number === activeChapterNum;
                    const isRead = readChapters.includes(ch.chapter_number);
                    return (
                      <Link
                        key={ch.id}
                        to={`${bookBasePath}/chapitre/${ch.chapter_number}`}
                        onClick={() => {
                          openAtLastPageRef.current = false;
                          restoredForChapterRef.current = null;
                          setDrawerOpen(false);
                        }}
                        className="flex items-center justify-between gap-2 rounded-lg border px-3 py-2.5 transition hover:opacity-90"
                        style={{
                          borderColor: isCurrent ? accent : theme.border,
                          backgroundColor: isCurrent ? `${accent}16` : 'transparent',
                        }}
                      >
                        <div className="min-w-0">
                          <div className="truncate font-stele text-xs font-bold">
                            {ch.chapter_number}. {ch.title}
                          </div>
                          <div className="font-mono text-[10px]" style={{ color: theme.muted }}>
                            ~{ch.reading_time_min} min
                          </div>
                        </div>
                        {isRead && (
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                        )}
                      </Link>
                    );
                  })}
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="space-y-2 rounded-lg border p-3" style={{ borderColor: theme.border }}>
                    <div className="font-mono text-[10px] uppercase" style={{ color: theme.muted }}>
                      Épingler la position actuelle ({scrollPercent} %)
                    </div>
                    <input
                      type="text"
                      id="reader-bookmark-note"
                      value={bmNote}
                      onChange={(e) => setBmNote(e.target.value)}
                      placeholder="Petite note personnelle (optionnel)…"
                      className="w-full rounded border bg-transparent px-2.5 py-1.5 text-xs focus:outline-none"
                      style={{ borderColor: theme.border, color: theme.text }}
                    />
                    <button
                      type="button"
                      onClick={handleAddBookmark}
                      className="flex w-full items-center justify-center gap-1.5 rounded-md border py-1.5 font-mono text-xs font-semibold transition hover:opacity-90"
                      style={{ borderColor: accent, color: accent }}
                    >
                      <BookmarkPlus className="h-3.5 w-3.5" />
                      {bmSavedFlash ? 'Marque-page enregistré !' : 'Ajouter un marque-page'}
                    </button>
                  </div>

                  {bookmarks.length === 0 ? (
                    <p className="text-center text-xs italic" style={{ color: theme.muted }}>
                      Aucun marque-page local pour ce livre.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {bookmarks.map((bm) => (
                        <div
                          key={bm.id}
                          className="rounded-lg border p-3"
                          style={{ borderColor: theme.border }}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => handleJumpBookmark(bm)}
                              className="min-w-0 flex-1 text-left"
                            >
                              <div className="font-mono text-[10px] font-semibold" style={{ color: accent }}>
                                Ch. {bm.chapterNumber} · {bm.scrollPercent} %
                              </div>
                              <div className="truncate font-stele text-xs font-bold">
                                {bm.chapterTitle}
                              </div>
                              {bm.note && <p className="mt-1 text-xs">{bm.note}</p>}
                            </button>
                            <button
                              type="button"
                              onClick={() => setBookmarks(removeBookmark(book.id, bm.id))}
                              className="rounded p-1 text-rose-400 hover:opacity-80"
                              title="Supprimer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
