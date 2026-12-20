import React, { useEffect, useMemo, useState } from 'react';
import { Eye, Loader2, PenLine, Save, X } from 'lucide-react';
import { saveChronicleChapter } from '../../data/dataService';
import type { ChronicleChapter } from '../../types/database';
import { computeReadingStats } from '../../utils/markdownChapterParser';
import { LiteraryMarkdown } from './LiteraryMarkdown';

interface ChapterEditorModalProps {
  open: boolean;
  bookId: string;
  chapter: ChronicleChapter | null;
  defaultChapterNumber: number;
  onClose: () => void;
  onSaved: (chapter: ChronicleChapter) => void;
}

export function ChapterEditorModal({
  open,
  bookId,
  chapter,
  defaultChapterNumber,
  onClose,
  onSaved,
}: ChapterEditorModalProps) {
  const isNew = !chapter;
  const [chapterNumber, setChapterNumber] = useState(defaultChapterNumber);
  const [title, setTitle] = useState('');
  const [contentMd, setContentMd] = useState('');
  const [isPublished, setIsPublished] = useState(true);
  const [mobilePane, setMobilePane] = useState<'edit' | 'preview'>('edit');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setMobilePane('edit');
    if (chapter) {
      setChapterNumber(chapter.chapter_number);
      setTitle(chapter.title);
      setContentMd(chapter.content_md);
      setIsPublished(chapter.is_published);
    } else {
      setChapterNumber(defaultChapterNumber);
      setTitle('');
      setContentMd('');
      setIsPublished(true);
    }
  }, [open, chapter, defaultChapterNumber]);

  const stats = useMemo(() => computeReadingStats(contentMd), [contentMd]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError('Le titre du chapitre est obligatoire.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const saved = await saveChronicleChapter({
        id: chapter?.id,
        book_id: bookId,
        chapter_number: Math.max(1, Math.round(chapterNumber)),
        title: title.trim(),
        content_md: contentMd,
        is_published: isPublished,
      });
      onSaved(saved);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de l’enregistrement du chapitre.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#02050d]/90 p-2 backdrop-blur-sm sm:p-5"
      onClick={onClose}
    >
      <form
        onSubmit={handleSubmit}
        className="orv-window animate-orv-open flex h-[92vh] w-full max-w-6xl flex-col rounded-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-sky-400/20 px-4 py-3 sm:px-5">
          <div>
            <h2 className="font-display text-base font-bold uppercase tracking-wider text-white sm:text-lg">
              {isNew ? 'Nouveau chapitre' : `Éditer — Chapitre ${chapter.chapter_number}`}
            </h2>
            <p className="font-mono text-[11px] text-sky-400/80">
              {stats.wordCount.toLocaleString('fr-FR')} mots · ~{stats.readingTimeMin} min de lecture
            </p>
          </div>
          <div className="flex items-center gap-2">
            <label className="flex cursor-pointer items-center gap-1.5 rounded border border-sky-400/25 bg-slate-950/70 px-2.5 py-1.5 text-xs text-slate-200">
              <input
                type="checkbox"
                checked={isPublished}
                onChange={(e) => setIsPublished(e.target.checked)}
                className="h-3.5 w-3.5 accent-cyan-400"
              />
              <span>{isPublished ? 'Publié' : 'Brouillon'}</span>
            </label>
            <button
              type="button"
              onClick={onClose}
              className="flex h-9 w-9 items-center justify-center rounded border border-sky-400/25 text-slate-300 hover:bg-sky-500/15 hover:text-white"
              aria-label="Fermer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="shrink-0 space-y-3 border-b border-sky-400/15 px-4 py-3 sm:px-5">
          {error && (
            <div className="rounded border border-rose-500/40 bg-rose-500/10 p-2 text-xs text-rose-200">
              {error}
            </div>
          )}
          <div className="grid gap-2.5 sm:grid-cols-[100px_1fr]">
            <input
              type="number"
              min={1}
              value={chapterNumber}
              onChange={(e) => setChapterNumber(Math.max(1, parseInt(e.target.value, 10) || 1))}
              className="orv-input font-mono text-sm"
              aria-label="Numéro du chapitre"
            />
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Titre du chapitre (ex. Les Mensonges d'Okada)"
              className="orv-input text-sm"
            />
          </div>

          <div className="flex gap-1.5 lg:hidden">
            <button
              type="button"
              onClick={() => setMobilePane('edit')}
              className={`flex-1 rounded border py-1.5 font-display text-xs font-semibold uppercase ${
                mobilePane === 'edit'
                  ? 'border-orv-cyan bg-orv-cyan/20 text-cyan-100'
                  : 'border-sky-400/20 text-slate-400'
              }`}
            >
              <PenLine className="mr-1 inline h-3.5 w-3.5" />
              Markdown
            </button>
            <button
              type="button"
              onClick={() => setMobilePane('preview')}
              className={`flex-1 rounded border py-1.5 font-display text-xs font-semibold uppercase ${
                mobilePane === 'preview'
                  ? 'border-orv-cyan bg-orv-cyan/20 text-cyan-100'
                  : 'border-sky-400/20 text-slate-400'
              }`}
            >
              <Eye className="mr-1 inline h-3.5 w-3.5" />
              Aperçu
            </button>
          </div>
        </div>

        {/* Éditeur + Aperçu côte à côte */}
        <div className="grid min-h-0 flex-1 lg:grid-cols-2 lg:divide-x lg:divide-sky-400/20">
          <div className={`flex min-h-0 flex-col p-3 sm:p-4 ${mobilePane === 'preview' ? 'hidden lg:flex' : ''}`}>
            <div className="mb-1.5 font-mono text-[10px] uppercase tracking-wider text-slate-400">
              Source Markdown (`***` pour une pause de scène)
            </div>
            <textarea
              value={contentMd}
              onChange={(e) => setContentMd(e.target.value)}
              placeholder="Écrivez ou collez le texte Markdown du chapitre..."
              className="orv-input min-h-0 flex-1 resize-none font-mono text-xs leading-relaxed"
            />
          </div>

          <div
            className={`min-h-0 overflow-y-auto bg-[#040814]/80 p-5 sm:p-7 ${
              mobilePane === 'edit' ? 'hidden lg:block' : ''
            }`}
            style={
              {
                '--chronicle-accent': '#38bdf8',
                '--chronicle-muted': '#8da2c0',
                '--chronicle-quote-bg': 'rgba(56, 189, 248, 0.08)',
              } as React.CSSProperties
            }
          >
            <div className="mb-6 text-center">
              <div className="font-mono text-[10px] uppercase tracking-[0.28em] text-sky-400/80">
                Chapitre {chapterNumber}
              </div>
              <h3 className="mt-1 font-stele text-xl font-bold text-white sm:text-2xl">
                {title || 'Sans titre'}
              </h3>
            </div>
            <div className="mx-auto max-w-[66ch] font-newsreader text-[17px] leading-[1.75] text-slate-200">
              {contentMd.trim() ? (
                <LiteraryMarkdown content={contentMd} align="justify" dropCap />
              ) : (
                <p className="text-center font-sans text-xs italic text-slate-500">
                  L’aperçu littéraire apparaîtra ici en direct.
                </p>
              )}
            </div>
          </div>
        </div>

        <div className="flex shrink-0 justify-end gap-2 border-t border-sky-400/15 px-4 py-3 sm:px-5">
          <button type="button" onClick={onClose} className="orv-btn-ghost">
            Annuler
          </button>
          <button type="submit" disabled={saving} className="orv-btn-primary">
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            Enregistrer le chapitre
          </button>
        </div>
      </form>
    </div>
  );
}
