import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  BookOpen,
  Check,
  Clock,
  Copy,
  Edit3,
  EyeOff,
  Globe,
  Loader2,
  Lock,
  Plus,
  Search,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import { BookCover } from '../components/chronicles/BookCover';
import { BookFormModal, buildShareLinkUrl } from '../components/chronicles/BookFormModal';
import { ChapterImportModal } from '../components/chronicles/ChapterImportModal';
import { OrvWindow } from '../components/orv/OrvWindow';
import { useAuth } from '../contexts/AuthContext';
import {
  deleteChronicleBook,
  fetchChronicleBookBySlug,
  fetchChronicleBooks,
} from '../data/dataService';
import type {
  ChronicleBook,
  ChronicleBookWithStats,
  ChronicleChapter,
  ChronicleVisibility,
} from '../types/database';
import { loadBookProgress } from '../utils/readerStorage';

const VISIBILITY_BADGE: Record<
  ChronicleVisibility,
  { label: string; className: string; icon: typeof Lock }
> = {
  gm_only: {
    label: 'MJ uniquement',
    className: 'border-amber-400/45 bg-amber-500/10 text-amber-200',
    icon: EyeOff,
  },
  targeted: {
    label: 'Joueurs ciblés',
    className: 'border-violet-400/45 bg-violet-500/10 text-violet-200',
    icon: Users,
  },
  players: {
    label: 'Tous les joueurs',
    className: 'border-sky-400/45 bg-sky-500/10 text-sky-200',
    icon: Lock,
  },
  public: {
    label: 'Public',
    className: 'border-emerald-400/45 bg-emerald-500/10 text-emerald-300',
    icon: Globe,
  },
};

export function ChroniclesLibraryPage() {
  const { isAdmin, isAuthenticated, isViewingAs, effectiveUserId } = useAuth();
  const navigate = useNavigate();
  const canEdit = isAdmin && !isViewingAs;

  const [books, setBooks] = useState<ChronicleBookWithStats[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [povFilter, setPovFilter] = useState('ALL');
  const [visFilter, setVisFilter] = useState<'ALL' | ChronicleVisibility>('ALL');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Modales Studio MJ
  const [bookModalOpen, setBookModalOpen] = useState(false);
  const [editingBook, setEditingBook] = useState<ChronicleBook | null>(null);
  const [importTarget, setImportTarget] = useState<{
    book: ChronicleBook;
    chapters: ChronicleChapter[];
  } | null>(null);

  const loadBooks = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await fetchChronicleBooks(isAdmin, effectiveUserId, isAuthenticated);
      setBooks(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur de chargement des chroniques.');
    } finally {
      setLoading(false);
    }
  }, [isAdmin, effectiveUserId, isAuthenticated]);

  useEffect(() => {
    loadBooks();
  }, [loadBooks]);

  const povOptions = useMemo(() => {
    const set = new Set<string>();
    books.forEach((b) => {
      if (b.pov_character) set.add(b.pov_character);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'fr'));
  }, [books]);

  const filteredBooks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return books.filter((b) => {
      if (povFilter !== 'ALL' && b.pov_character !== povFilter) return false;
      if (canEdit && visFilter !== 'ALL' && b.visibility !== visFilter) return false;
      if (q) {
        const hay = [b.title, b.subtitle, b.pov_character, b.author_name, b.synopsis]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [books, search, povFilter, visFilter, canEdit]);

  const handleOpenImport = async (book: ChronicleBook) => {
    try {
      const detail = await fetchChronicleBookBySlug(book.slug, isAdmin, effectiveUserId, isAuthenticated);
      setImportTarget({ book, chapters: detail?.chapters ?? [] });
    } catch {
      setImportTarget({ book, chapters: [] });
    }
  };

  const handleCopyShareLink = async (book: ChronicleBook) => {
    const url = buildShareLinkUrl(book.slug, book.share_token);
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(book.id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      window.prompt('Lien de partage :', url);
    }
  };

  const handleDelete = async (book: ChronicleBook) => {
    if (!window.confirm(`Supprimer le livre « ${book.title} » et tous ses chapitres ?`)) return;
    try {
      await deleteChronicleBook(book.id);
      await loadBooks();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de la suppression.');
    }
  };

  return (
    <div className="space-y-6">
      <OrvWindow
        title="Bibliothèque des Chroniques"
        subtitle={
          canEdit
            ? 'Studio MJ · Livres POV, import .md & liens secrets'
            : 'Récits & journaux POV · Liseuse littéraire intégrée'
        }
        headerRight={
          canEdit && (
            <button
              type="button"
              onClick={() => {
                setEditingBook(null);
                setBookModalOpen(true);
              }}
              className="orv-btn-primary px-3 py-1.5 text-xs"
            >
              <Plus className="h-3.5 w-3.5" />
              Nouveau livre
            </button>
          )
        }
      >
        <div className="grid gap-3 md:grid-cols-3">
          <div className="relative md:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-sky-400/70" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Rechercher un titre, un personnage POV ou un mot du synopsis..."
              className="orv-input min-h-[42px] pl-10"
            />
          </div>

          <div className="flex gap-2">
            <select
              value={povFilter}
              onChange={(e) => setPovFilter(e.target.value)}
              className="orv-input min-h-[42px] text-xs"
              aria-label="Filtrer par personnage POV"
            >
              <option value="ALL">Tous les POV</option>
              {povOptions.map((pov) => (
                <option key={pov} value={pov}>
                  POV {pov}
                </option>
              ))}
            </select>

            {canEdit && (
              <select
                value={visFilter}
                onChange={(e) => setVisFilter(e.target.value as 'ALL' | ChronicleVisibility)}
                className="orv-input min-h-[42px] text-xs"
                aria-label="Filtrer par visibilité"
              >
                <option value="ALL">Toutes visibilités</option>
                <option value="gm_only">MJ uniquement</option>
                <option value="targeted">Ciblés</option>
                <option value="players">Joueurs</option>
                <option value="public">Public</option>
              </select>
            )}
          </div>
        </div>
      </OrvWindow>

      {error && (
        <OrvWindow title="Erreur Système" variant="crimson">
          <p className="text-sm text-rose-200">{error}</p>
        </OrvWindow>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-20 text-sky-300">
          <Loader2 className="mr-2 h-5 w-5 animate-spin text-orv-cyan" />
          Ouverture de la bibliothèque…
        </div>
      ) : filteredBooks.length === 0 ? (
        <OrvWindow title="Aucun récit disponible">
          <div className="flex flex-col items-center justify-center gap-3 py-10 text-center">
            <BookOpen className="h-10 w-10 text-slate-600" />
            <p className="max-w-md text-sm text-slate-400">
              {books.length === 0
                ? 'Aucune chronique n’est encore accessible avec votre profil.'
                : 'Aucun livre ne correspond à vos filtres de recherche.'}
            </p>
            {canEdit && books.length === 0 && (
              <button
                type="button"
                onClick={() => {
                  setEditingBook(null);
                  setBookModalOpen(true);
                }}
                className="orv-btn-primary mt-1 text-xs"
              >
                <Plus className="h-4 w-4" />
                Créer votre premier livre
              </button>
            )}
          </div>
        </OrvWindow>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {filteredBooks.map((book) => {
            const vis = VISIBILITY_BADGE[book.visibility];
            const VisIcon = vis.icon;
            const progress = loadBookProgress(book.id);
            const chapterCount = isAdmin ? book.total_chapter_count : book.published_chapter_count;

            return (
              <article
                key={book.id}
                className="orv-window group flex h-full flex-col overflow-hidden rounded-xl transition duration-200 hover:-translate-y-0.5 hover:border-orv-cyan/60"
              >
                <Link
                  to={`/chroniques/${encodeURIComponent(book.slug)}`}
                  className="flex flex-1 gap-4 p-4"
                >
                  <div className="w-24 shrink-0 sm:w-28">
                    <BookCover
                      title={book.title}
                      subtitle={book.subtitle}
                      povCharacter={book.pov_character}
                      authorName={book.author_name}
                      coverUrl={book.cover_url}
                      accentColor={book.accent_color}
                      size="sm"
                      className="w-full transition duration-300 group-hover:scale-[1.03]"
                    />
                  </div>

                  <div className="flex min-w-0 flex-1 flex-col justify-between gap-2">
                    <div className="space-y-1.5">
                      {canEdit && (
                        <span
                          className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-mono text-[9px] uppercase ${vis.className}`}
                        >
                          <VisIcon className="h-2.5 w-2.5" />
                          {vis.label}
                        </span>
                      )}
                      {book.pov_character && (
                        <div className="font-mono text-[10px] uppercase tracking-wider text-orv-cyan">
                          POV {book.pov_character}
                        </div>
                      )}
                      <h2 className="line-clamp-2 font-stele text-base font-bold leading-snug text-white group-hover:text-cyan-100">
                        {book.title}
                      </h2>
                      {book.subtitle && (
                        <p className="line-clamp-1 font-newsreader text-xs italic text-slate-400">
                          {book.subtitle}
                        </p>
                      )}
                      {book.synopsis && (
                        <p className="line-clamp-2 text-xs leading-relaxed text-slate-300/90">
                          {book.synopsis}
                        </p>
                      )}
                    </div>

                    <div className="space-y-1.5 pt-1">
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[10px] text-slate-400">
                        <span>
                          {chapterCount} chap.
                          {canEdit && book.total_chapter_count !== book.published_chapter_count && (
                            <span className="ml-1 text-amber-300">
                              ({book.published_chapter_count} pub.)
                            </span>
                          )}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3 w-3" />
                          {book.total_reading_time_min} min
                        </span>
                        <span>{book.total_words.toLocaleString('fr-FR')} mots</span>
                      </div>

                      {progress && (
                        <div className="inline-flex items-center gap-1.5 rounded border border-orv-cyan/35 bg-orv-cyan/10 px-2 py-0.5 font-mono text-[10px] text-cyan-200">
                          Reprendre · Ch. {progress.lastChapterNumber} ({progress.lastScrollPercent} %)
                        </div>
                      )}
                    </div>
                  </div>
                </Link>

                {canEdit && (
                  <div className="flex flex-wrap items-center justify-between gap-1 border-t border-sky-400/15 bg-[#040a1a]/75 px-3 py-2">
                    <div className="flex flex-wrap items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleOpenImport(book)}
                        className="inline-flex items-center gap-1 rounded border border-sky-400/25 px-2 py-1 font-mono text-[10px] text-sky-200 hover:border-orv-cyan hover:bg-orv-cyan/10"
                        title="Importer des chapitres .md"
                      >
                        <Upload className="h-3 w-3" />
                        .md
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingBook(book);
                          setBookModalOpen(true);
                        }}
                        className="inline-flex items-center gap-1 rounded border border-sky-400/25 px-2 py-1 font-mono text-[10px] text-slate-200 hover:border-orv-cyan hover:text-white"
                        title="Configurer ce livre"
                      >
                        <Edit3 className="h-3 w-3" />
                        Éditer
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCopyShareLink(book)}
                        className="inline-flex items-center gap-1 rounded border border-amber-400/30 px-2 py-1 font-mono text-[10px] text-amber-200 hover:bg-amber-500/10"
                        title={
                          book.share_link_enabled
                            ? 'Copier le lien de partage secret'
                            : 'Lien de partage (actuellement désactivé)'
                        }
                      >
                        {copiedId === book.id ? (
                          <Check className="h-3 w-3 text-emerald-300" />
                        ) : (
                          <Copy className="h-3 w-3" />
                        )}
                        Lien
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDelete(book)}
                      className="rounded border border-rose-500/30 p-1 text-rose-300 hover:bg-rose-500/15"
                      title="Supprimer le livre"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Modales Studio MJ */}
      {canEdit && (
        <>
          <BookFormModal
            open={bookModalOpen}
            book={editingBook}
            onClose={() => setBookModalOpen(false)}
            onSaved={(saved) => {
              loadBooks();
              if (!editingBook) {
                navigate(`/chroniques/${encodeURIComponent(saved.slug)}`);
              }
            }}
          />
          {importTarget && (
            <ChapterImportModal
              open={Boolean(importTarget)}
              bookId={importTarget.book.id}
              bookTitle={importTarget.book.title}
              existingChapters={importTarget.chapters}
              onClose={() => setImportTarget(null)}
              onImported={loadBooks}
            />
          )}
        </>
      )}
    </div>
  );
}
