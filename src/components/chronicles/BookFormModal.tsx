import React, { useEffect, useState } from 'react';
import { Check, Copy, Link2, Loader2, RefreshCw, Save, Users, X } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import {
  fetchAllProfiles,
  regenerateChronicleShareToken,
  saveChronicleBook,
} from '../../data/dataService';
import type { ChronicleBook, ChronicleVisibility, Profile } from '../../types/database';
import { generateShareToken, slugifyBookTitle } from '../../utils/markdownChapterParser';
import { ImagePicker } from '../orv/ImagePicker';
import { BookCover } from './BookCover';

interface BookFormModalProps {
  open: boolean;
  book: ChronicleBook | null;
  onClose: () => void;
  onSaved: (book: ChronicleBook) => void;
}

const ACCENT_PRESETS = ['#38bdf8', '#00d2ff', '#fbbf24', '#a78bfa', '#34d399', '#f43f5e', '#f97316'];

const VISIBILITY_OPTIONS: {
  value: ChronicleVisibility;
  label: string;
  desc: string;
}[] = [
  { value: 'gm_only', label: 'MJ uniquement', desc: 'Invisible pour tous les joueurs et visiteurs.' },
  { value: 'targeted', label: 'Joueurs ciblés', desc: 'Visible uniquement par les comptes cochés.' },
  { value: 'players', label: 'Tous les joueurs', desc: 'Accessible à tout joueur connecté.' },
  { value: 'public', label: 'Public', desc: 'Accessible même sans compte connecté.' },
];

const PRIORITY_NAMES = ['illisio', 'kayn', 'lios'];

export function buildShareLinkUrl(slug: string, token: string): string {
  const base = `${window.location.origin}${window.location.pathname}`;
  return `${base}#/chroniques/${encodeURIComponent(slug)}/partage/${encodeURIComponent(token)}`;
}

export function BookFormModal({ open, book, onClose, onSaved }: BookFormModalProps) {
  const { effectiveUserId } = useAuth();
  const isNew = !book;

  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [slugTouched, setSlugTouched] = useState(false);
  const [subtitle, setSubtitle] = useState('');
  const [povCharacter, setPovCharacter] = useState('');
  const [authorName, setAuthorName] = useState('');
  const [synopsis, setSynopsis] = useState('');
  const [coverUrl, setCoverUrl] = useState<string | null>(null);
  const [accentColor, setAccentColor] = useState('#38bdf8');
  const [visibility, setVisibility] = useState<ChronicleVisibility>('gm_only');
  const [revealedIds, setRevealedIds] = useState<string[]>([]);
  const [shareLinkEnabled, setShareLinkEnabled] = useState(false);
  const [shareToken, setShareToken] = useState('');
  const [allowEpubExport, setAllowEpubExport] = useState(true);

  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [copied, setCopied] = useState(false);
  const [saving, setSaving] = useState(false);
  const [regenBusy, setRegenBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setCopied(false);
    if (book) {
      setTitle(book.title);
      setSlug(book.slug);
      setSlugTouched(true);
      setSubtitle(book.subtitle || '');
      setPovCharacter(book.pov_character || '');
      setAuthorName(book.author_name || '');
      setSynopsis(book.synopsis || '');
      setCoverUrl(book.cover_url);
      setAccentColor(book.accent_color || '#38bdf8');
      setVisibility(book.visibility);
      setRevealedIds(book.revealed_to_user_ids ?? []);
      setShareLinkEnabled(book.share_link_enabled);
      setShareToken(book.share_token);
      setAllowEpubExport(book.allow_epub_export);
    } else {
      setTitle('');
      setSlug('');
      setSlugTouched(false);
      setSubtitle('');
      setPovCharacter('');
      setAuthorName('');
      setSynopsis('');
      setCoverUrl(null);
      setAccentColor('#38bdf8');
      setVisibility('gm_only');
      setRevealedIds([]);
      setShareLinkEnabled(false);
      setShareToken(generateShareToken(16));
      setAllowEpubExport(true);
    }

    fetchAllProfiles()
      .then((list) => {
        const players = list
          .filter((p) => p.role !== 'ADMIN')
          .sort((a, b) => {
            const ai = PRIORITY_NAMES.indexOf((a.username || '').toLowerCase());
            const bi = PRIORITY_NAMES.indexOf((b.username || '').toLowerCase());
            if (ai !== -1 && bi !== -1) return ai - bi;
            if (ai !== -1) return -1;
            if (bi !== -1) return 1;
            return (a.username || a.id).localeCompare(b.username || b.id);
          });
        setProfiles(players);
      })
      .catch(() => {});
  }, [open, book]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const togglePlayer = (uid: string) => {
    setRevealedIds((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid],
    );
  };

  const handleCopyShareLink = async () => {
    const activeSlug = slug.trim() || slugifyBookTitle(title || 'chronique');
    const url = buildShareLinkUrl(activeSlug, shareToken);
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt('Copiez ce lien de partage :', url);
    }
  };

  const handleRegenerateToken = async () => {
    if (!window.confirm('Régénérer le lien secret ? L’ancien lien cessera de fonctionner.')) return;
    if (book) {
      setRegenBusy(true);
      try {
        const updated = await regenerateChronicleShareToken(book.id);
        setShareToken(updated.share_token);
        onSaved(updated);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Erreur lors de la régénération.');
      } finally {
        setRegenBusy(false);
      }
    } else {
      setShareToken(generateShareToken(16));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError('Le titre du livre est obligatoire.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const saved = await saveChronicleBook(
        {
          id: book?.id,
          slug: slug.trim() || slugifyBookTitle(title),
          title: title.trim(),
          subtitle: subtitle.trim() || null,
          pov_character: povCharacter.trim() || null,
          author_name: authorName.trim() || null,
          synopsis: synopsis.trim() || null,
          cover_url: coverUrl,
          accent_color: accentColor,
          visibility,
          revealed_to_user_ids: visibility === 'targeted' ? revealedIds : [],
          share_link_enabled: shareLinkEnabled,
          share_token: shareToken || generateShareToken(16),
          allow_epub_export: allowEpubExport,
        },
        effectiveUserId,
      );
      onSaved(saved);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de la sauvegarde du livre.');
    } finally {
      setSaving(false);
    }
  };

  const previewSlug = slug.trim() || slugifyBookTitle(title || 'nouveau-livre');

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-[#02050d]/85 p-3 backdrop-blur-sm sm:p-6"
      onClick={onClose}
    >
      <div
        className="orv-window animate-orv-open my-4 w-full max-w-4xl rounded-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-sky-400/20 px-5 py-3.5">
          <div>
            <h2 className="font-display text-lg font-bold uppercase tracking-wider text-white">
              {isNew ? 'Nouveau livre — Studio Chroniques' : `Configurer · ${book.title}`}
            </h2>
            <p className="font-mono text-[11px] text-sky-400/80">
              Métadonnées, couverture, visibilité joueurs & lien de partage secret
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded border border-sky-400/25 text-slate-300 hover:bg-sky-500/15 hover:text-white"
            aria-label="Fermer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5 p-5">
          {error && (
            <div className="rounded-md border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">
              {error}
            </div>
          )}

          <div className="grid gap-6 lg:grid-cols-[200px_1fr]">
            {/* Aperçu couverture */}
            <div className="mx-auto flex w-44 flex-col items-center gap-3 lg:w-full">
              <BookCover
                title={title || 'Titre du livre'}
                subtitle={subtitle || 'Sous-titre POV'}
                povCharacter={povCharacter || null}
                authorName={authorName || null}
                coverUrl={coverUrl}
                accentColor={accentColor}
                className="w-full"
              />
              <div className="w-full space-y-1.5">
                <span className="block text-center font-mono text-[10px] uppercase tracking-wider text-slate-400">
                  Couleur d’accent
                </span>
                <div className="flex flex-wrap items-center justify-center gap-1.5">
                  {ACCENT_PRESETS.map((col) => (
                    <button
                      key={col}
                      type="button"
                      onClick={() => setAccentColor(col)}
                      className={`h-6 w-6 rounded-full border-2 transition ${
                        accentColor === col ? 'scale-110 border-white' : 'border-transparent opacity-80'
                      }`}
                      style={{ backgroundColor: col }}
                      aria-label={`Couleur ${col}`}
                    />
                  ))}
                  <input
                    type="color"
                    value={accentColor}
                    onChange={(e) => setAccentColor(e.target.value)}
                    className="h-6 w-6 cursor-pointer rounded border border-slate-600 bg-transparent"
                    title="Couleur personnalisée"
                  />
                </div>
              </div>
            </div>

            {/* Champs principaux */}
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="mb-1 block font-mono text-[11px] uppercase text-sky-300">
                    Titre du livre *
                  </label>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => {
                      const v = e.target.value;
                      setTitle(v);
                      if (!slugTouched) setSlug(slugifyBookTitle(v));
                    }}
                    placeholder="Ex. Les Ombres de Shining Diamond"
                    className="orv-input"
                  />
                </div>

                <div>
                  <label className="mb-1 block font-mono text-[11px] uppercase text-sky-300">
                    Sous-titre
                  </label>
                  <input
                    type="text"
                    value={subtitle}
                    onChange={(e) => setSubtitle(e.target.value)}
                    placeholder="Ex. POV Kayn — Tome I"
                    className="orv-input"
                  />
                </div>

                <div>
                  <label className="mb-1 block font-mono text-[11px] uppercase text-sky-300">
                    Slug URL
                  </label>
                  <input
                    type="text"
                    value={slug}
                    onChange={(e) => {
                      setSlugTouched(true);
                      setSlug(slugifyBookTitle(e.target.value));
                    }}
                    placeholder="les-ombres-de-shining-diamond"
                    className="orv-input font-mono text-xs"
                  />
                </div>

                <div>
                  <label className="mb-1 block font-mono text-[11px] uppercase text-sky-300">
                    Personnage POV
                  </label>
                  <input
                    type="text"
                    value={povCharacter}
                    onChange={(e) => setPovCharacter(e.target.value)}
                    placeholder="Ex. Kayn, Illisio, Lios…"
                    className="orv-input"
                  />
                </div>

                <div>
                  <label className="mb-1 block font-mono text-[11px] uppercase text-sky-300">
                    Auteur
                  </label>
                  <input
                    type="text"
                    value={authorName}
                    onChange={(e) => setAuthorName(e.target.value)}
                    placeholder="Ex. MJ / Nom de plume"
                    className="orv-input"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="mb-1 block font-mono text-[11px] uppercase text-sky-300">
                    Synopsis
                  </label>
                  <textarea
                    rows={3}
                    value={synopsis}
                    onChange={(e) => setSynopsis(e.target.value)}
                    placeholder="Présentation courte du livre affichée sur la page de garde..."
                    className="orv-input"
                  />
                </div>
              </div>

              <ImagePicker
                value={coverUrl}
                onChange={setCoverUrl}
                folder="book-covers"
                label="Couverture (optionnelle — couverture typographique auto sinon)"
              />
            </div>
          </div>

          {/* Visibilité & partage */}
          <div className="grid gap-4 rounded-lg border border-sky-400/20 bg-[#040a1a]/65 p-4 lg:grid-cols-2">
            <div className="space-y-3">
              <div className="flex items-center gap-2 font-display text-xs font-bold uppercase tracking-wider text-sky-300">
                <Users className="h-4 w-4 text-orv-cyan" />
                Visibilité dans la bibliothèque
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                {VISIBILITY_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setVisibility(opt.value)}
                    className={`rounded-md border p-2.5 text-left transition ${
                      visibility === opt.value
                        ? 'border-orv-cyan bg-orv-cyan/15 text-cyan-100'
                        : 'border-sky-400/20 bg-slate-950/60 text-slate-300 hover:border-sky-400/45'
                    }`}
                  >
                    <div className="font-display text-xs font-bold uppercase">{opt.label}</div>
                    <div className="mt-0.5 text-[11px] text-slate-400">{opt.desc}</div>
                  </button>
                ))}
              </div>

              {visibility === 'targeted' && (
                <div className="space-y-1.5 rounded border border-violet-400/30 bg-violet-500/5 p-3">
                  <div className="font-mono text-[10px] uppercase tracking-wider text-violet-200">
                    Autoriser ces joueurs :
                  </div>
                  {profiles.length === 0 ? (
                    <p className="text-xs text-slate-400">Aucun compte joueur trouvé.</p>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {profiles.map((p) => {
                        const checked = revealedIds.includes(p.id);
                        return (
                          <label
                            key={p.id}
                            className={`flex cursor-pointer items-center gap-2 rounded border px-2.5 py-1.5 text-xs transition ${
                              checked
                                ? 'border-orv-cyan bg-orv-cyan/15 text-cyan-100'
                                : 'border-slate-700 bg-slate-950/70 text-slate-300'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => togglePlayer(p.id)}
                              className="h-3.5 w-3.5 accent-cyan-400"
                            />
                            <span>{p.username || p.id.slice(0, 8)}</span>
                          </label>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="space-y-3">
              <div className="flex items-center gap-2 font-display text-xs font-bold uppercase tracking-wider text-amber-300">
                <Link2 className="h-4 w-4" />
                Lien de partage direct (hors connexion)
              </div>

              <label className="flex cursor-pointer items-start gap-2.5 rounded border border-amber-400/25 bg-amber-500/5 p-3 text-xs text-slate-200">
                <input
                  type="checkbox"
                  checked={shareLinkEnabled}
                  onChange={(e) => setShareLinkEnabled(e.target.checked)}
                  className="mt-0.5 h-4 w-4 shrink-0 accent-amber-400"
                />
                <span>
                  <strong>Activer le lien de partage secret</strong>
                  <span className="mt-0.5 block text-[11px] text-slate-400">
                    Toute personne ayant l’URL exacte peut lire les chapitres publiés sans compte
                    (sans pouvoir lister les autres livres privés).
                  </span>
                </span>
              </label>

              <div className="space-y-2 rounded border border-sky-400/15 bg-slate-950/70 p-2.5">
                <div className="truncate font-mono text-[11px] text-slate-300">
                  {buildShareLinkUrl(previewSlug, shareToken)}
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleCopyShareLink}
                    className="orv-btn-primary px-3 py-1.5 text-xs"
                  >
                    {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    {copied ? 'Lien copié !' : 'Copier le lien'}
                  </button>
                  <button
                    type="button"
                    disabled={regenBusy}
                    onClick={handleRegenerateToken}
                    className="orv-btn-ghost px-3 py-1.5 text-xs"
                  >
                    {regenBusy ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <RefreshCw className="h-3.5 w-3.5" />
                    )}
                    Régénérer le token
                  </button>
                </div>
              </div>

              <label className="flex cursor-pointer items-center gap-2 pt-1 text-xs text-slate-300">
                <input
                  type="checkbox"
                  checked={allowEpubExport}
                  onChange={(e) => setAllowEpubExport(e.target.checked)}
                  className="h-4 w-4 accent-cyan-400"
                />
                <span>Autoriser l’export EPUB (option future)</span>
              </label>
            </div>
          </div>

          <div className="flex flex-wrap justify-end gap-2 border-t border-sky-400/15 pt-4">
            <button type="button" onClick={onClose} className="orv-btn-ghost">
              Annuler
            </button>
            <button type="submit" disabled={saving} className="orv-btn-primary">
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              {isNew ? 'Créer le livre' : 'Enregistrer'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
