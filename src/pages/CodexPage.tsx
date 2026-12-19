import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  BookOpen,
  Crown,
  Edit3,
  Globe,
  KeyRound,
  Loader2,
  Lock,
  Plus,
  Save,
  Search,
  Shield,
  Sparkles,
  Trash2,
  Trophy,
  User,
  Users,
} from 'lucide-react';
import { CodexModal } from '../components/codex/CodexModal';
import { ThreatBadge } from '../components/orv/Badges';
import { OrvModal } from '../components/orv/OrvModal';
import { OrvWindow } from '../components/orv/OrvWindow';
import { PortraitImage } from '../components/orv/PortraitImage';
import { useAuth } from '../contexts/AuthContext';
import {
  deleteBingoBook,
  deleteCodexEntry,
  fetchBingoBooks,
  fetchCodexEntries,
  fetchNpcs,
  fetchStudents,
  fetchTop10Powers,
  redeemBingoToken,
  saveBingoBook,
  subscribeBingoBooksRealtime,
} from '../data/dataService';
import type {
  BingoBook,
  CodexCategory,
  CodexEntry,
  CodexVisibility,
  Npc,
  Student,
  ThreatLevel,
  Top10Power,
} from '../types/database';

const CATEGORY_LABELS: Record<CodexCategory, string> = {
  bingo_book: 'Bingo Book',
  rumeur: 'Rumeur',
  lore: 'Lore',
  faction: 'Faction',
  lieu: 'Lieu',
  autre: 'Autre',
};

type BookScope = 'mine' | 'shared' | 'all_gm';

export function CodexPage() {
  const {
    isAuthenticated,
    isAdmin,
    canEditBingoBook,
    isPreviewMode,
    isViewingAs,
    role,
    profile,
    effectiveUserId,
    setPreviewRole,
    refreshProfile,
  } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const currentUserId = effectiveUserId;

  const [books, setBooks] = useState<BingoBook[]>([]);
  const [entries, setEntries] = useState<CodexEntry[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [npcs, setNpcs] = useState<Npc[]>([]);
  const [powers, setPowers] = useState<Top10Power[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Navigation carnets
  const [scope, setScope] = useState<BookScope>(() => (canEditBingoBook ? 'mine' : 'shared'));
  const [selectedBookId, setSelectedBookId] = useState<string | null>(null);

  // Déblocage par token MJ
  const [tokenInput, setTokenInput] = useState('');
  const [tokenBusy, setTokenBusy] = useState(false);
  const [tokenFeedback, setTokenFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  // Modale création/édition de Bingo Book
  const [bookModalOpen, setBookModalOpen] = useState(false);
  const [editingBook, setEditingBook] = useState<BingoBook | null>(null);
  const [bookTitle, setBookTitle] = useState('');
  const [bookDesc, setBookDesc] = useState('');
  const [bookShared, setBookShared] = useState(false);
  const [savingBook, setSavingBook] = useState(false);

  // Filtres fiches
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState<'ALL' | CodexCategory>('ALL');
  const [threatFilter, setThreatFilter] = useState<'ALL' | ThreatLevel>('ALL');
  const [visFilter, setVisFilter] = useState<'ALL' | CodexVisibility>('ALL');
  const [studentFilter, setStudentFilter] = useState<string>(searchParams.get('student') || 'ALL');

  // Modale fiche
  const [modalOpen, setModalOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<CodexEntry | null>(null);

  useEffect(() => {
    if (!canEditBingoBook && scope === 'mine') setScope('shared');
    if (isAdmin && scope === 'shared' && books.length > 0 && !selectedBookId) {
      setScope('all_gm');
    }
  }, [canEditBingoBook, isAdmin, scope, books.length, selectedBookId]);

  const loadData = useCallback(async () => {
    if (!isAuthenticated) {
      setBooks([]);
      setEntries([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [bookList, codexList, stuList, npcList, top10List] = await Promise.all([
        fetchBingoBooks(isAdmin, currentUserId),
        fetchCodexEntries(role, currentUserId),
        fetchStudents(),
        fetchNpcs(isAdmin, currentUserId),
        fetchTop10Powers(),
      ]);
      setBooks(bookList);
      setEntries(codexList);
      setStudents(stuList);
      setNpcs(npcList);
      setPowers(top10List);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur de chargement du Bingo Book.');
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated, isAdmin, currentUserId, role]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (!isAuthenticated) return;
    return subscribeBingoBooksRealtime(() => {
      loadData();
    });
  }, [isAuthenticated, loadData]);

  useEffect(() => {
    const stuParam = searchParams.get('student');
    if (stuParam) setStudentFilter(stuParam);
  }, [searchParams]);

  const myBooks = useMemo(
    () => books.filter((b) => currentUserId && b.owner_id === currentUserId),
    [books, currentUserId],
  );
  const sharedBooks = useMemo(
    () => books.filter((b) => b.is_shared && (!currentUserId || b.owner_id !== currentUserId)),
    [books, currentUserId],
  );

  const visibleBooks = useMemo(() => {
    if (scope === 'mine') return myBooks;
    if (scope === 'all_gm' && isAdmin) return books;
    return sharedBooks;
  }, [scope, myBooks, sharedBooks, books, isAdmin]);

  const activeBook = useMemo(() => {
    if (selectedBookId) {
      const found = visibleBooks.find((b) => b.id === selectedBookId);
      if (found) return found;
    }
    return visibleBooks[0] ?? null;
  }, [visibleBooks, selectedBookId]);

  const studentById = useMemo(() => new Map(students.map((s) => [s.id, s])), [students]);
  const npcById = useMemo(() => new Map(npcs.map((n) => [n.id, n])), [npcs]);
  const powerByRank = useMemo(() => new Map(powers.map((p) => [p.rank, p])), [powers]);

  const entriesCountByBook = useMemo(() => {
    const map = new Map<string, number>();
    entries.forEach((e) => {
      if (e.bingo_book_id) map.set(e.bingo_book_id, (map.get(e.bingo_book_id) ?? 0) + 1);
    });
    return map;
  }, [entries]);

  const filteredEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return entries.filter((e) => {
      // Filtrer sur le Bingo Book actif (si un carnet est sélectionné)
      if (activeBook) {
        if (e.bingo_book_id !== activeBook.id) return false;
      } else if (scope === 'mine') {
        return false;
      }

      if (catFilter !== 'ALL' && e.category !== catFilter) return false;
      if (threatFilter !== 'ALL' && e.threat_level !== threatFilter) return false;
      if (visFilter !== 'ALL' && e.visibility !== visFilter) return false;
      if (studentFilter !== 'ALL' && e.student_id !== studentFilter) return false;

      if (q) {
        const stu = e.student_id ? studentById.get(e.student_id) : undefined;
        const npc = e.npc_id ? npcById.get(e.npc_id) : undefined;
        const haystack = [e.title, e.content, e.author_name, stu?.name, npc?.name, ...(e.tags || [])]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [
    entries,
    activeBook,
    scope,
    catFilter,
    threatFilter,
    visFilter,
    studentFilter,
    search,
    studentById,
    npcById,
  ]);

  const canManageBook = (book: BingoBook | null) =>
    !isViewingAs &&
    Boolean(book && (isAdmin || (canEditBingoBook && currentUserId && book.owner_id === currentUserId)));

  const canModifyEntry = (entry: CodexEntry) =>
    !isViewingAs &&
    (isAdmin || (canEditBingoBook && Boolean(currentUserId && entry.author_id === currentUserId)));

  const openCreateBook = () => {
    setEditingBook(null);
    setBookTitle('');
    setBookDesc('');
    setBookShared(false);
    setBookModalOpen(true);
  };

  const openEditBook = (book: BingoBook) => {
    setEditingBook(book);
    setBookTitle(book.title);
    setBookDesc(book.description || '');
    setBookShared(book.is_shared);
    setBookModalOpen(true);
  };

  const handleSaveBook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bookTitle.trim() || !currentUserId) return;
    setSavingBook(true);
    setError(null);
    try {
      const saved = await saveBingoBook(
        {
          id: editingBook?.id,
          title: bookTitle.trim(),
          description: bookDesc.trim() || null,
          is_shared: bookShared,
        },
        editingBook?.owner_id ?? currentUserId,
        editingBook?.owner_name ?? profile?.username ?? 'Joueur',
      );
      setBookModalOpen(false);
      setScope(isAdmin && editingBook && editingBook.owner_id !== currentUserId ? 'all_gm' : 'mine');
      setSelectedBookId(saved.id);
      loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible de sauvegarder le Bingo Book.');
    } finally {
      setSavingBook(false);
    }
  };

  const handleDeleteBook = async (book: BingoBook) => {
    if (
      !window.confirm(
        `Supprimer définitivement le Bingo Book « ${book.title} » et toutes ses fiches ?`,
      )
    ) {
      return;
    }
    try {
      await deleteBingoBook(book.id);
      if (selectedBookId === book.id) setSelectedBookId(null);
      loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible de supprimer ce carnet.');
    }
  };

  const handleRedeemToken = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isViewingAs) {
      setTokenFeedback({
        ok: false,
        text: 'Lecture seule en mode aperçu MJ — validation du code désactivée.',
      });
      return;
    }
    setTokenBusy(true);
    setTokenFeedback(null);
    try {
      const res = await redeemBingoToken(tokenInput);
      setTokenFeedback({ ok: true, text: res.message });
      setTokenInput('');
      if (isPreviewMode) {
        setPreviewRole('ILLISIO');
        setScope('mine');
      } else {
        await refreshProfile();
        setScope('mine');
      }
    } catch (err) {
      setTokenFeedback({
        ok: false,
        text: err instanceof Error ? err.message : 'Code invalide.',
      });
    } finally {
      setTokenBusy(false);
    }
  };

  const handleDeleteEntry = async (entry: CodexEntry) => {
    if (!window.confirm(`Supprimer la fiche « ${entry.title} » ?`)) return;
    try {
      await deleteCodexEntry(entry.id);
      loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible de supprimer cette fiche.');
    }
  };

  return (
    <div className="space-y-6">
      {/* En-tête & Sélecteur d'espace */}
      <OrvWindow
        title="Bingo Books & Codex"
        subtitle="Carnets de renseignements personnels & partagés"
        headerRight={
          isAuthenticated && canEditBingoBook ? (
            <button
              type="button"
              onClick={openCreateBook}
              className="orv-btn-primary px-3 py-1.5 text-xs"
            >
              <Plus className="h-3.5 w-3.5" />
              Créer un Bingo Book
            </button>
          ) : undefined
        }
      >
        {!isAuthenticated ? (
          <div className="flex items-center gap-3 rounded-lg border border-sky-400/25 bg-[#040a1a]/80 p-4 text-sm text-slate-300">
            <Lock className="h-5 w-5 shrink-0 text-orv-cyan" />
            <span>
              Les Bingo Books sont réservés aux joueurs connectés. Utilisez le bouton{' '}
              <strong>Connexion</strong> en haut à droite pour consulter les carnets partagés ou
              activer votre token personnel.
            </span>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2">
              {canEditBingoBook && (
                <button
                  type="button"
                  onClick={() => {
                    setScope('mine');
                    setSelectedBookId(null);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 font-display text-xs font-bold uppercase tracking-wider transition ${
                    scope === 'mine'
                      ? 'border-orv-cyan bg-orv-cyan/20 text-cyan-100'
                      : 'border-sky-400/20 bg-slate-900/60 text-slate-300 hover:border-sky-400/50'
                  }`}
                >
                  <BookOpen className="h-3.5 w-3.5" />
                  Mon Bingo Book ({myBooks.length})
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setScope('shared');
                  setSelectedBookId(null);
                }}
                className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 font-display text-xs font-bold uppercase tracking-wider transition ${
                  scope === 'shared'
                    ? 'border-emerald-400 bg-emerald-500/20 text-emerald-100'
                    : 'border-sky-400/20 bg-slate-900/60 text-slate-300 hover:border-sky-400/50'
                }`}
              >
                <Globe className="h-3.5 w-3.5" />
                Bingo Books partagés ({sharedBooks.length})
              </button>

              {isAdmin && (
                <button
                  type="button"
                  onClick={() => {
                    setScope('all_gm');
                    setSelectedBookId(null);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 font-display text-xs font-bold uppercase tracking-wider transition ${
                    scope === 'all_gm'
                      ? 'border-amber-400 bg-amber-500/20 text-amber-100'
                      : 'border-amber-400/25 bg-amber-500/5 text-amber-200 hover:border-amber-300'
                  }`}
                >
                  <Shield className="h-3.5 w-3.5" />
                  Tous les carnets MJ ({books.length})
                </button>
              )}
            </div>

            {canEditBingoBook ? (
              <span className="inline-flex items-center gap-1.5 font-mono text-xs text-slate-400">
                <Sparkles className="h-3.5 w-3.5 text-orv-cyan" />
                {isViewingAs ? 'Lecture seule en mode aperçu MJ' : 'Carnet personnel disponible'}
              </span>
            ) : (
              <span className="font-mono text-xs text-slate-400">
                {isViewingAs ? 'Lecture seule en mode aperçu MJ' : 'Lecture seule'}
              </span>
            )}
          </div>
        )}
      </OrvWindow>

      {/* Déblocage par code d'accès si connecté sans carnet */}
      {isAuthenticated && !canEditBingoBook && (
        <OrvWindow
          title="Activer mon Bingo Book personnel"
          subtitle="Code d'accès délivré par le MJ"
          variant="cyan"
        >
          <form
            onSubmit={handleRedeemToken}
            className="flex flex-col gap-3 sm:flex-row sm:items-center"
          >
            <div className="flex flex-1 items-center gap-2">
              <KeyRound className="h-5 w-5 shrink-0 text-orv-cyan" />
              <input
                type="text"
                disabled={isViewingAs}
                value={tokenInput}
                onChange={(e) => setTokenInput(e.target.value.toUpperCase())}
                placeholder={
                  isPreviewMode
                    ? 'Code démo : ORV-BINGO-DEMO'
                    : 'Entrer un code d’accès du MJ'
                }
                className="orv-input font-mono uppercase disabled:opacity-50"
              />
            </div>
            <button
              type="submit"
              disabled={tokenBusy || isViewingAs}
              title={isViewingAs ? 'Lecture seule en mode aperçu MJ' : undefined}
              className="orv-btn-primary shrink-0 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {tokenBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Valider'}
            </button>
          </form>

          {tokenFeedback && (
            <p
              className={`mt-2.5 text-xs ${
                tokenFeedback.ok ? 'text-emerald-300' : 'text-rose-300'
              }`}
            >
              {tokenFeedback.text}
            </p>
          )}
        </OrvWindow>
      )}

      {error && (
        <OrvWindow title="Erreur Système" variant="crimson">
          <p className="text-sm text-rose-200">{error}</p>
        </OrvWindow>
      )}

      {isAuthenticated &&
        (loading ? (
          <div className="flex items-center justify-center py-16 text-sky-300">
            <Loader2 className="mr-2 h-5 w-5 animate-spin" />
            Ouverture des Bingo Books...
          </div>
        ) : (
          <div className="space-y-5">
            {/* Liste des carnets visibles dans l'onglet actuel */}
            {visibleBooks.length === 0 ? (
              <OrvWindow title={scope === 'mine' ? 'Aucun carnet personnel' : 'Aucun carnet partagé'}>
                <div className="flex flex-col items-start gap-3 text-sm text-slate-300 sm:flex-row sm:items-center sm:justify-between">
                  <p>
                    {scope === 'mine'
                      ? 'Créez votre carnet personnel pour consigner vos renseignements.'
                      : 'Aucun joueur n’a encore partagé de Bingo Book avec le groupe.'}
                  </p>
                  {scope === 'mine' && canEditBingoBook && !isViewingAs && (
                    <button
                      type="button"
                      onClick={openCreateBook}
                      className="orv-btn-primary shrink-0 text-xs"
                    >
                      <Plus className="h-4 w-4" />
                      Créer mon Bingo Book
                    </button>
                  )}
                </div>
              </OrvWindow>
            ) : (
              <>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {visibleBooks.map((book) => {
                    const isSelected = activeBook?.id === book.id;
                    const count = entriesCountByBook.get(book.id) ?? 0;
                    const own = currentUserId && book.owner_id === currentUserId;
                    return (
                      <button
                        key={book.id}
                        type="button"
                        onClick={() => setSelectedBookId(book.id)}
                        className={`flex flex-col justify-between rounded-lg border p-4 text-left transition ${
                          isSelected
                            ? 'border-orv-cyan bg-orv-cyan/15 shadow-[0_0_16px_rgba(0,210,255,0.2)]'
                            : 'border-sky-400/20 bg-[#040a1a]/75 hover:border-sky-400/55'
                        }`}
                      >
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 font-mono text-[10px] uppercase ${
                                book.is_shared
                                  ? 'border-emerald-400/40 bg-emerald-500/10 text-emerald-300'
                                  : 'border-amber-400/40 bg-amber-500/10 text-amber-200'
                              }`}
                            >
                              {book.is_shared ? (
                                <>
                                  <Globe className="h-3 w-3" />
                                  Partagé
                                </>
                              ) : (
                                <>
                                  <Lock className="h-3 w-3" />
                                  Privé
                                </>
                              )}
                            </span>
                            <span className="font-mono text-[11px] text-sky-300">
                              {count} fiche{count > 1 ? 's' : ''}
                            </span>
                          </div>
                          <h3 className="font-display text-lg font-bold text-white">{book.title}</h3>
                          {book.description && (
                            <p className="line-clamp-2 text-xs text-slate-400">{book.description}</p>
                          )}
                        </div>
                        <div className="mt-3 border-t border-sky-400/15 pt-2 font-mono text-[10px] text-slate-400">
                          Propriétaire :{' '}
                          <span className={own ? 'text-orv-cyan' : 'text-slate-200'}>
                            {own ? 'Vous' : book.owner_name || 'Joueur'}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Carnet actif + filtres + fiches */}
                {activeBook && (
                  <div className="space-y-4">
                    <OrvWindow
                      title={activeBook.title}
                      subtitle={`Propriétaire : ${
                        currentUserId && activeBook.owner_id === currentUserId
                          ? 'Vous'
                          : activeBook.owner_name || 'Joueur'
                      } · ${activeBook.is_shared ? 'Partagé avec le groupe' : 'Carnet privé'}`}
                      variant={activeBook.is_shared ? 'cyan' : 'gold'}
                      headerRight={
                        canManageBook(activeBook) ? (
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => openEditBook(activeBook)}
                              className="orv-btn-ghost px-2.5 py-1.5 text-xs"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                              Paramètres
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteBook(activeBook)}
                              className="orv-btn-danger px-2.5 py-1.5 text-xs"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingEntry(null);
                                setModalOpen(true);
                              }}
                              className="orv-btn-primary px-3 py-1.5 text-xs"
                            >
                              <Plus className="h-3.5 w-3.5" />
                              Nouvelle fiche
                            </button>
                          </div>
                        ) : undefined
                      }
                    >
                      <div className="grid gap-3 md:grid-cols-5">
                        <div className="relative md:col-span-2">
                          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-sky-400/70" />
                          <input
                            type="text"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="Rechercher titre, élève, PNJ, tag..."
                            className="orv-input pl-9"
                          />
                        </div>
                        <select
                          value={catFilter}
                          onChange={(e) => setCatFilter(e.target.value as 'ALL' | CodexCategory)}
                          className="orv-input"
                        >
                          <option value="ALL">Toutes catégories</option>
                          {(Object.keys(CATEGORY_LABELS) as CodexCategory[]).map((cat) => (
                            <option key={cat} value={cat}>
                              {CATEGORY_LABELS[cat]}
                            </option>
                          ))}
                        </select>
                        <select
                          value={threatFilter}
                          onChange={(e) => setThreatFilter(e.target.value as 'ALL' | ThreatLevel)}
                          className="orv-input"
                        >
                          <option value="ALL">Toutes menaces</option>
                          {(
                            ['Inconnu', 'Faible', 'Modéré', 'Élevé', 'Critique', 'Calamité'] as ThreatLevel[]
                          ).map((t) => (
                            <option key={t} value={t}>
                              {t}
                            </option>
                          ))}
                        </select>
                        <select
                          value={visFilter}
                          onChange={(e) => setVisFilter(e.target.value as 'ALL' | CodexVisibility)}
                          className="orv-input"
                        >
                          <option value="ALL">Toutes visibilités</option>
                          <option value="shared">Partagées</option>
                          <option value="private">Privées</option>
                        </select>
                      </div>

                      <div className="mt-3">
                        <select
                          value={studentFilter}
                          onChange={(e) => {
                            const val = e.target.value;
                            setStudentFilter(val);
                            if (val === 'ALL') setSearchParams({}, { replace: true });
                          }}
                          className="orv-input max-w-xs text-xs"
                        >
                          <option value="ALL">Filtrer par élève lié (Tous)</option>
                          {[...students]
                            .sort((a, b) => (a.rank ?? 999) - (b.rank ?? 999))
                            .map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.rank !== null ? `#${s.rank}` : '[N/C]'} {s.name}
                              </option>
                            ))}
                        </select>
                      </div>
                    </OrvWindow>

                    {filteredEntries.length === 0 ? (
                      <OrvWindow title="Carnet vide">
                        <p className="text-sm text-slate-400">
                          Aucune fiche ne correspond aux filtres dans ce Bingo Book.
                        </p>
                      </OrvWindow>
                    ) : (
                      <div className="grid gap-4 md:grid-cols-2">
                        {filteredEntries.map((entry) => {
                          const linkedStudent = entry.student_id
                            ? studentById.get(entry.student_id)
                            : undefined;
                          const linkedNpc = entry.npc_id ? npcById.get(entry.npc_id) : undefined;
                          const linkedPower = entry.power_rank
                            ? powerByRank.get(entry.power_rank)
                            : undefined;

                          return (
                            <OrvWindow
                              key={entry.id}
                              variant={entry.threat_level === 'Calamité' ? 'crimson' : 'cyan'}
                              className="flex flex-col justify-between"
                            >
                              <div className="space-y-3">
                                <div className="flex flex-wrap items-start justify-between gap-2">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="rounded border border-sky-400/35 bg-sky-500/10 px-2 py-0.5 font-display text-[11px] font-bold uppercase tracking-wider text-sky-200">
                                      {CATEGORY_LABELS[entry.category]}
                                    </span>
                                    <ThreatBadge level={entry.threat_level} />
                                  </div>
                                  <span
                                    className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 font-mono text-[10px] uppercase ${
                                      entry.visibility === 'private'
                                        ? 'border-amber-400/40 bg-amber-500/10 text-amber-300'
                                        : 'border-emerald-400/35 bg-emerald-500/10 text-emerald-300'
                                    }`}
                                  >
                                    {entry.visibility === 'private' ? (
                                      <>
                                        <Lock className="h-3 w-3" />
                                        Privée
                                      </>
                                    ) : (
                                      <>
                                        <Users className="h-3 w-3" />
                                        Groupe
                                      </>
                                    )}
                                  </span>
                                </div>

                                <div className="flex gap-3">
                                  {entry.image_url && (
                                    <div className="h-20 w-20 shrink-0 overflow-hidden rounded border border-sky-400/30 bg-[#040a1a]">
                                      <PortraitImage
                                        src={entry.image_url}
                                        alt={entry.title}
                                        className="h-full w-full object-cover"
                                      />
                                    </div>
                                  )}
                                  <div className="min-w-0 flex-1">
                                    <h3 className="font-display text-lg font-bold tracking-wide text-white">
                                      {entry.title}
                                    </h3>
                                    <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-slate-300">
                                      {entry.content}
                                    </p>
                                  </div>
                                </div>

                                {(linkedStudent || linkedNpc || linkedPower) && (
                                  <div className="flex flex-wrap gap-2 pt-1">
                                    {linkedStudent && (
                                      <Link
                                        to={`/ranking?student=${linkedStudent.id}`}
                                        className="inline-flex items-center gap-1.5 rounded border border-orv-cyan/40 bg-orv-cyan/10 px-2.5 py-1 font-display text-xs font-semibold text-cyan-100 transition hover:bg-orv-cyan/20"
                                      >
                                        <Trophy className="h-3.5 w-3.5 text-orv-cyan" />
                                        {linkedStudent.rank !== null ? `#${linkedStudent.rank} ` : ''}
                                        {linkedStudent.name}
                                      </Link>
                                    )}
                                    {linkedNpc && (
                                      <Link
                                        to={`/glossary?npc=${linkedNpc.id}`}
                                        className="inline-flex items-center gap-1.5 rounded border border-emerald-400/40 bg-emerald-500/10 px-2.5 py-1 font-display text-xs font-semibold text-emerald-200 transition hover:bg-emerald-500/20"
                                      >
                                        <User className="h-3.5 w-3.5 text-emerald-300" />
                                        PNJ : {linkedNpc.name}
                                      </Link>
                                    )}
                                    {linkedPower && (
                                      <Link
                                        to={`/stele?power=${linkedPower.rank}`}
                                        className="inline-flex items-center gap-1.5 rounded border border-amber-400/40 bg-amber-500/10 px-2.5 py-1 font-display text-xs font-semibold text-amber-200 transition hover:bg-amber-500/20"
                                      >
                                        <Crown className="h-3.5 w-3.5 text-amber-300" />
                                        #{linkedPower.rank} {linkedPower.title}
                                      </Link>
                                    )}
                                  </div>
                                )}

                                {entry.tags && entry.tags.length > 0 && (
                                  <div className="flex flex-wrap gap-1.5">
                                    {entry.tags.map((tag) => (
                                      <span
                                        key={tag}
                                        className="rounded border border-sky-400/20 bg-slate-900/70 px-2 py-0.5 font-mono text-[10px] text-slate-300"
                                      >
                                        #{tag}
                                      </span>
                                    ))}
                                  </div>
                                )}
                              </div>

                              <div className="mt-4 flex items-center justify-between border-t border-sky-400/15 pt-2.5 text-xs text-slate-400">
                                <div className="flex items-center gap-1.5 font-mono text-[11px]">
                                  <BookOpen className="h-3.5 w-3.5 text-sky-400/80" />
                                  <span>{entry.author_name || 'Anonyme'}</span>
                                  <span>·</span>
                                  <span>
                                    {new Date(entry.created_at).toLocaleDateString('fr-FR')}
                                  </span>
                                </div>

                                {canModifyEntry(entry) && (
                                  <div className="flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditingEntry(entry);
                                        setModalOpen(true);
                                      }}
                                      className="rounded border border-sky-400/25 p-1.5 text-sky-300 transition hover:border-orv-cyan hover:text-white"
                                      title="Modifier"
                                    >
                                      <Edit3 className="h-3.5 w-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteEntry(entry)}
                                      className="rounded border border-rose-500/30 p-1.5 text-rose-300 transition hover:bg-rose-500/15"
                                      title="Supprimer"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </button>
                                  </div>
                                )}
                              </div>
                            </OrvWindow>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        ))}

      {/* Modale création/paramètres Bingo Book */}
      <OrvModal
        open={bookModalOpen}
        onClose={() => setBookModalOpen(false)}
        title={editingBook ? 'Paramètres du Bingo Book' : 'Créer mon Bingo Book'}
        subtitle="Carnet de renseignements personnel"
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={handleSaveBook} className="space-y-4">
          <div>
            <label className="mb-1 block font-display text-xs font-semibold uppercase tracking-wider text-sky-300">
              Titre du carnet *
            </label>
            <input
              type="text"
              required
              value={bookTitle}
              onChange={(e) => setBookTitle(e.target.value)}
              placeholder="Ex: Carnet d'ombres de Kayn..."
              className="orv-input"
            />
          </div>

          <div>
            <label className="mb-1 block font-display text-xs font-semibold uppercase tracking-wider text-sky-300">
              Description
            </label>
            <textarea
              rows={3}
              value={bookDesc}
              onChange={(e) => setBookDesc(e.target.value)}
              placeholder="Objectif, zone d'enquête, notes générales..."
              className="orv-input"
            />
          </div>

          <label className="flex cursor-pointer items-center gap-2 rounded border border-sky-400/25 bg-[#040a1a] px-3 py-2.5 text-xs text-slate-200">
            <input
              type="checkbox"
              checked={bookShared}
              onChange={(e) => setBookShared(e.target.checked)}
              className="accent-cyan-400"
            />
            Partager ce Bingo Book en lecture avec le reste du groupe (les fiches marquées « Privée »
            restent cachées)
          </label>

          <div className="flex justify-end gap-2 border-t border-sky-400/20 pt-3">
            <button
              type="button"
              onClick={() => setBookModalOpen(false)}
              className="orv-btn-ghost"
            >
              Annuler
            </button>
            <button type="submit" disabled={savingBook} className="orv-btn-primary">
              {savingBook ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              Enregistrer
            </button>
          </div>
        </form>
      </OrvModal>

      {/* Modale fiche */}
      <CodexModal
        open={modalOpen}
        entry={editingEntry}
        students={students}
        powers={powers}
        npcs={npcs}
        bingoBookId={activeBook?.id ?? null}
        defaultStudentId={studentFilter !== 'ALL' ? studentFilter : null}
        onClose={() => setModalOpen(false)}
        onSaved={() => loadData()}
      />
    </div>
  );
}
