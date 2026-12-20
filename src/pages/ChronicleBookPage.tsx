import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  BookOpen,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  FileText,
  Loader2,
  Plus,
  Settings2,
  Upload,
} from 'lucide-react';
import { BookCover } from '../components/chronicles/BookCover';
import { BookFormModal, buildShareLinkUrl } from '../components/chronicles/BookFormModal';
import { ChapterEditorModal } from '../components/chronicles/ChapterEditorModal';
import { ChapterImportModal } from '../components/chronicles/ChapterImportModal';
import { ChapterManagerPanel } from '../components/chronicles/ChapterManagerPanel';
import { OrvWindow } from '../components/orv/OrvWindow';
import { useAuth } from '../contexts/AuthContext';
import {
  fetchChronicleBookByShareLink,
  fetchChronicleBookBySlug,
} from '../data/dataService';
import type { ChronicleBook, ChronicleChapter } from '../types/database';
import { downloadChronicleEpub } from '../utils/exportChronicleEpub';
import { loadBookProgress } from '../utils/readerStorage';

export function ChronicleBookPage() {
  const { slug = '', token } = useParams<{ slug: string; token?: string }>();
  const navigate = useNavigate();
  const { isAdmin, isAuthenticated, isViewingAs, effectiveUserId } = useAuth();
  const isShareMode = Boolean(token);
  const canEdit = isAdmin && !isViewingAs && !isShareMode;

  const [book, setBook] = useState<ChronicleBook | null>(null);
  const [chapters, setChapters] = useState<ChronicleChapter[]>([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [exportingEpub, setExportingEpub] = useState(false);

  const [bookModalOpen, setBookModalOpen] = useState(false);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingChapter, setEditingChapter] = useState<ChronicleChapter | null>(null);
  const [studioTab, setStudioTab] = useState<'toc' | 'manage'>('toc');

  const loadBook = useCallback(async () => {
    if (!slug) return;
    setLoading(true);
    setError(null);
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
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur de chargement du livre.');
    } finally {
      setLoading(false);
    }
  }, [slug, token, isAdmin, effectiveUserId, isAuthenticated]);

  useEffect(() => {
    loadBook();
  }, [loadBook]);

  const progress = useMemo(
    () => (book ? loadBookProgress(book.id) : null),
    [book],
  );

  const publishedChapters = useMemo(
    () => chapters.filter((c) => c.is_published),
    [chapters],
  );

  const totalWords = useMemo(
    () => publishedChapters.reduce((s, c) => s + (c.word_count || 0), 0),
    [publishedChapters],
  );
  const totalTimeMin = useMemo(
    () => publishedChapters.reduce((s, c) => s + (c.reading_time_min || 1), 0),
    [publishedChapters],
  );

  const chapterBasePath = token
    ? `/chroniques/${encodeURIComponent(slug)}/partage/${encodeURIComponent(token)}/chapitre`
    : `/chroniques/${encodeURIComponent(slug)}/chapitre`;

  const resumeChapter = useMemo(() => {
    if (!progress) return null;
    return (
      publishedChapters.find((c) => c.chapter_number === progress.lastChapterNumber) ?? null
    );
  }, [progress, publishedChapters]);

  const firstChapter = publishedChapters[0] ?? (canEdit ? chapters[0] ?? null : null);

  const handleCopyShareLink = async () => {
    if (!book) return;
    const url = buildShareLinkUrl(book.slug, book.share_token);
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      window.prompt('Lien de partage :', url);
    }
  };

  const handleDownloadEpub = async () => {
    if (!book || publishedChapters.length === 0) return;
    setExportingEpub(true);
    setError(null);
    try {
      await downloadChronicleEpub(book, publishedChapters);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de la génération EPUB.');
    } finally {
      setExportingEpub(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center text-sky-300">
        <Loader2 className="mr-2 h-5 w-5 animate-spin text-orv-cyan" />
        Ouverture du volume…
      </div>
    );
  }

  if (notFound || !book) {
    return (
      <div className={`mx-auto max-w-2xl ${isShareMode ? 'px-4 py-16' : ''}`}>
        <OrvWindow title="Chronique inaccessible" variant="crimson">
          <div className="space-y-4 py-4 text-center">
            <BookOpen className="mx-auto h-10 w-10 text-rose-400/70" />
            <p className="text-sm text-slate-300">
              Ce livre est introuvable, privé, ou le lien de partage a été désactivé / régénéré.
            </p>
            <Link to="/chroniques" className="orv-btn-ghost inline-flex text-xs">
              <ArrowLeft className="h-3.5 w-3.5" />
              Retour aux Chroniques
            </Link>
          </div>
        </OrvWindow>
      </div>
    );
  }

  return (
    <div className={`space-y-6 ${isShareMode ? 'mx-auto min-h-screen max-w-5xl px-4 py-8 sm:px-6' : ''}`}>
      {/* Barre discrète de retour */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          to={isShareMode ? '/' : '/chroniques'}
          className="inline-flex items-center gap-1.5 font-mono text-xs text-slate-400 transition hover:text-orv-cyan"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          {isShareMode ? 'Retour au site' : 'Bibliothèque des Chroniques'}
        </Link>

        {canEdit && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCopyShareLink}
              className="orv-btn-ghost px-3 py-1.5 text-xs"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-300" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? 'Lien copié' : 'Lien de partage'}
            </button>
            <button
              type="button"
              onClick={() => setBookModalOpen(true)}
              className="orv-btn-ghost px-3 py-1.5 text-xs"
            >
              <Settings2 className="h-3.5 w-3.5 text-orv-cyan" />
              Configurer
            </button>
            <button
              type="button"
              onClick={() => setImportModalOpen(true)}
              className="orv-btn-primary px-3 py-1.5 text-xs"
            >
              <Upload className="h-3.5 w-3.5" />
              Importer .md
            </button>
          </div>
        )}
      </div>

      {error && (
        <OrvWindow title="Erreur" variant="crimson">
          <p className="text-sm text-rose-200">{error}</p>
        </OrvWindow>
      )}

      {/* Page de garde */}
      <section className="orv-window overflow-hidden rounded-2xl p-5 sm:p-8">
        <div className="grid gap-6 md:grid-cols-[220px_1fr] md:gap-8 lg:grid-cols-[250px_1fr]">
          <div className="mx-auto w-48 md:w-full">
            <BookCover
              title={book.title}
              subtitle={book.subtitle}
              povCharacter={book.pov_character}
              authorName={book.author_name}
              coverUrl={book.cover_url}
              accentColor={book.accent_color}
              size="lg"
              className="w-full"
            />
          </div>

          <div className="flex flex-col justify-between gap-5">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                {book.pov_character && (
                  <span
                    className="rounded-full border px-2.5 py-0.5 font-mono text-[11px] uppercase tracking-wider"
                    style={{
                      borderColor: `${book.accent_color}70`,
                      color: book.accent_color,
                      backgroundColor: `${book.accent_color}14`,
                    }}
                  >
                    POV · {book.pov_character}
                  </span>
                )}
                {book.author_name && (
                  <span className="font-mono text-xs text-slate-400">
                    par {book.author_name}
                  </span>
                )}
              </div>

              <h1 className="font-stele text-2xl font-bold tracking-wide text-white sm:text-4xl">
                {book.title}
              </h1>

              {book.subtitle && (
                <p className="font-newsreader text-base italic text-slate-300 sm:text-lg">
                  {book.subtitle}
                </p>
              )}

              {book.synopsis && (
                <p className="max-w-2xl whitespace-pre-line font-newsreader text-sm leading-relaxed text-slate-300/95 sm:text-base">
                  {book.synopsis}
                </p>
              )}
            </div>

            <div className="space-y-4">
              <div className="flex flex-wrap gap-3 font-mono text-xs text-slate-300">
                <div className="rounded-lg border border-sky-400/20 bg-[#040a1a]/75 px-3 py-2">
                  <span className="text-slate-400">Chapitres : </span>
                  <strong className="text-white">{publishedChapters.length}</strong>
                </div>
                <div className="rounded-lg border border-sky-400/20 bg-[#040a1a]/75 px-3 py-2">
                  <span className="text-slate-400">Mots : </span>
                  <strong className="text-white">{totalWords.toLocaleString('fr-FR')}</strong>
                </div>
                <div className="rounded-lg border border-sky-400/20 bg-[#040a1a]/75 px-3 py-2">
                  <Clock className="mr-1 inline h-3.5 w-3.5 text-orv-cyan" />
                  <strong className="text-white">~{totalTimeMin} min</strong>
                </div>
              </div>

              <div className="flex flex-wrap gap-3">
                {resumeChapter ? (
                  <>
                    <Link
                      to={`${chapterBasePath}/${resumeChapter.chapter_number}`}
                      className="orv-btn-primary px-5 py-2.5 text-sm"
                    >
                      <BookOpen className="h-4 w-4" />
                      Reprendre — Chapitre {resumeChapter.chapter_number} (
                      {progress?.lastScrollPercent ?? 0} %)
                    </Link>
                    {firstChapter && firstChapter.chapter_number !== resumeChapter.chapter_number && (
                      <Link
                        to={`${chapterBasePath}/${firstChapter.chapter_number}`}
                        className="orv-btn-ghost px-4 py-2.5 text-sm"
                      >
                        Relire depuis le début
                      </Link>
                    )}
                  </>
                ) : firstChapter ? (
                  <Link
                    to={`${chapterBasePath}/${firstChapter.chapter_number}`}
                    className="orv-btn-primary px-5 py-2.5 text-sm"
                  >
                    <BookOpen className="h-4 w-4" />
                    Commencer la lecture
                  </Link>
                ) : (
                  <span className="rounded-md border border-slate-700 bg-slate-900/70 px-4 py-2 text-xs text-slate-400">
                    Aucun chapitre publié pour le moment.
                  </span>
                )}

                {book.allow_epub_export && publishedChapters.length > 0 && (
                  <button
                    type="button"
                    disabled={exportingEpub}
                    onClick={handleDownloadEpub}
                    className="orv-btn-ghost px-4 py-2.5 text-sm"
                  >
                    {exportingEpub ? (
                      <Loader2 className="h-4 w-4 animate-spin text-orv-cyan" />
                    ) : (
                      <Download className="h-4 w-4 text-orv-cyan" />
                    )}
                    {exportingEpub ? 'Génération EPUB…' : 'Télécharger en EPUB'}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Sommaire / Studio Gestion */}
      <OrvWindow
        title={studioTab === 'manage' && canEdit ? 'Gestion des Chapitres (MJ)' : 'Sommaire'}
        subtitle={`${chapters.length} entrée${chapters.length > 1 ? 's' : ''}`}
        headerRight={
          canEdit ? (
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex rounded-md border border-sky-400/25 bg-slate-950/70 p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setStudioTab('toc')}
                  className={`rounded px-2.5 py-1 font-display transition ${
                    studioTab === 'toc' ? 'bg-orv-cyan/20 text-cyan-100' : 'text-slate-400'
                  }`}
                >
                  Sommaire
                </button>
                <button
                  type="button"
                  onClick={() => setStudioTab('manage')}
                  className={`rounded px-2.5 py-1 font-display transition ${
                    studioTab === 'manage' ? 'bg-amber-400/20 text-amber-100' : 'text-slate-400'
                  }`}
                >
                  Studio MJ
                </button>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEditingChapter(null);
                  setEditorOpen(true);
                }}
                className="orv-btn-ghost px-2.5 py-1.5 text-xs"
              >
                <Plus className="h-3.5 w-3.5 text-orv-cyan" />
                Chapitre
              </button>
            </div>
          ) : undefined
        }
      >
        {canEdit && studioTab === 'manage' ? (
          <ChapterManagerPanel
            book={book}
            chapters={chapters}
            onEditChapter={(ch) => {
              setEditingChapter(ch);
              setEditorOpen(true);
            }}
            onRefresh={loadBook}
          />
        ) : (canEdit ? chapters : publishedChapters).length === 0 ? (
          <p className="py-6 text-center text-sm italic text-slate-400">
            Ce livre ne contient pas encore de chapitre publié.
          </p>
        ) : (
          <div className="divide-y divide-sky-400/10">
            {(canEdit ? chapters : publishedChapters).map((ch) => {
              const isRead = progress?.readChapters.includes(ch.chapter_number) ?? false;
              const chScroll = progress?.chapterScrollMap[ch.chapter_number] ?? 0;
              const isInProgress = !isRead && chScroll > 3;

              return (
                <Link
                  key={ch.id}
                  to={`${chapterBasePath}/${ch.chapter_number}`}
                  className="group flex flex-wrap items-center justify-between gap-3 px-2 py-3.5 transition hover:bg-sky-500/10 sm:px-3"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <span className="w-10 shrink-0 font-mono text-xs font-semibold text-orv-cyan">
                      #{ch.chapter_number}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="truncate font-newsreader text-base font-medium text-slate-100 group-hover:text-white">
                          {ch.title}
                        </span>
                        {!ch.is_published && canEdit && (
                          <span className="rounded border border-amber-400/40 bg-amber-500/10 px-1.5 py-0.5 font-mono text-[9px] uppercase text-amber-200">
                            Brouillon
                          </span>
                        )}
                      </div>
                      <div className="font-mono text-[10px] text-slate-500">
                        {ch.word_count.toLocaleString('fr-FR')} mots · ~{ch.reading_time_min} min
                      </div>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    {isRead ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/40 bg-emerald-500/10 px-2.5 py-0.5 font-mono text-[10px] text-emerald-300">
                        <CheckCircle2 className="h-3 w-3" />
                        Lu
                      </span>
                    ) : isInProgress ? (
                      <span className="rounded-full border border-orv-cyan/40 bg-orv-cyan/10 px-2.5 py-0.5 font-mono text-[10px] text-cyan-200">
                        En cours · {chScroll} %
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 font-mono text-[10px] text-slate-500 group-hover:text-orv-cyan">
                        <FileText className="h-3 w-3" />
                        Lire
                      </span>
                    )}
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </OrvWindow>

      {canEdit && (
        <>
          <BookFormModal
            open={bookModalOpen}
            book={book}
            onClose={() => setBookModalOpen(false)}
            onSaved={(updated) => {
              if (updated.slug !== slug) {
                navigate(`/chroniques/${encodeURIComponent(updated.slug)}`, { replace: true });
              } else {
                setBook(updated);
              }
            }}
          />
          <ChapterImportModal
            open={importModalOpen}
            bookId={book.id}
            bookTitle={book.title}
            existingChapters={chapters}
            onClose={() => setImportModalOpen(false)}
            onImported={loadBook}
          />
          <ChapterEditorModal
            open={editorOpen}
            bookId={book.id}
            chapter={editingChapter}
            defaultChapterNumber={
              chapters.reduce((m, c) => Math.max(m, c.chapter_number), 0) + 1
            }
            onClose={() => setEditorOpen(false)}
            onSaved={loadBook}
          />
        </>
      )}
    </div>
  );
}
