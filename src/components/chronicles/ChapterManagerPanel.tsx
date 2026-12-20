import { useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  Edit3,
  Eye,
  EyeOff,
  Loader2,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  deleteChronicleChapter,
  reorderChronicleChapters,
  saveChronicleChapter,
} from '../../data/dataService';
import type { ChronicleBook, ChronicleChapter } from '../../types/database';
import { parseMarkdownChapter } from '../../utils/markdownChapterParser';

interface ChapterManagerPanelProps {
  book: ChronicleBook;
  chapters: ChronicleChapter[];
  onEditChapter: (chapter: ChronicleChapter) => void;
  onRefresh: () => void;
}

export function ChapterManagerPanel({
  book,
  chapters,
  onEditChapter,
  onRefresh,
}: ChapterManagerPanelProps) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fileInputsRef = useRef<Record<string, HTMLInputElement | null>>({});

  const move = async (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= chapters.length) return;
    const reordered = [...chapters];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(target, 0, moved);
    setBusyId(moved.id);
    setError(null);
    try {
      await reorderChronicleChapters(
        book.id,
        reordered.map((c) => c.id),
      );
      onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors du réordonnancement.');
    } finally {
      setBusyId(null);
    }
  };

  const togglePublish = async (ch: ChronicleChapter) => {
    setBusyId(ch.id);
    setError(null);
    try {
      await saveChronicleChapter({
        id: ch.id,
        book_id: book.id,
        chapter_number: ch.chapter_number,
        title: ch.title,
        content_md: ch.content_md,
        is_published: !ch.is_published,
      });
      onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible de changer le statut.');
    } finally {
      setBusyId(null);
    }
  };

  const handleReplaceFile = async (ch: ChronicleChapter, file: File) => {
    setBusyId(ch.id);
    setError(null);
    try {
      const text = await file.text();
      const parsed = parseMarkdownChapter(file.name, text, ch.chapter_number);
      await saveChronicleChapter({
        id: ch.id,
        book_id: book.id,
        chapter_number: ch.chapter_number,
        title: parsed.hadH1 ? parsed.title : ch.title,
        content_md: parsed.contentMd,
        is_published: ch.is_published,
      });
      onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible de remplacer le fichier.');
    } finally {
      setBusyId(null);
    }
  };

  const handleCopyLink = async (ch: ChronicleChapter) => {
    const base = `${window.location.origin}${window.location.pathname}`;
    const url = book.share_link_enabled && book.share_token
      ? `${base}#/chroniques/${encodeURIComponent(book.slug)}/partage/${encodeURIComponent(book.share_token)}/chapitre/${ch.chapter_number}`
      : `${base}#/chroniques/${encodeURIComponent(book.slug)}/chapitre/${ch.chapter_number}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(ch.id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      window.prompt('Lien direct du chapitre :', url);
    }
  };

  const handleDelete = async (ch: ChronicleChapter) => {
    if (!window.confirm(`Supprimer définitivement le chapitre ${ch.chapter_number} (« ${ch.title} ») ?`)) {
      return;
    }
    setBusyId(ch.id);
    setError(null);
    try {
      await deleteChronicleChapter(ch.id);
      onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible de supprimer ce chapitre.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-2.5">
      {error && (
        <div className="rounded border border-rose-500/40 bg-rose-500/10 p-2.5 text-xs text-rose-200">
          {error}
        </div>
      )}

      {chapters.length === 0 ? (
        <p className="text-xs italic text-slate-400">
          Aucun chapitre pour le moment. Importez des fichiers `.md` ou créez un chapitre en ligne.
        </p>
      ) : (
        <div className="space-y-2">
          {chapters.map((ch, idx) => {
            const busy = busyId === ch.id;
            return (
              <div
                key={ch.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-sky-400/20 bg-[#040a1a]/75 px-3 py-2.5"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-orv-cyan">
                      #{ch.chapter_number}
                    </span>
                    <span className="truncate font-display text-sm font-bold text-white">
                      {ch.title}
                    </span>
                    <span
                      className={`rounded border px-1.5 py-0.5 font-mono text-[9px] uppercase ${
                        ch.is_published
                          ? 'border-emerald-400/40 bg-emerald-500/10 text-emerald-300'
                          : 'border-amber-400/40 bg-amber-500/10 text-amber-200'
                      }`}
                    >
                      {ch.is_published ? 'Publié' : 'Brouillon'}
                    </span>
                  </div>
                  <div className="mt-0.5 font-mono text-[10px] text-slate-400">
                    {ch.word_count.toLocaleString('fr-FR')} mots · ~{ch.reading_time_min} min
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1">
                  <input
                    ref={(el) => {
                      fileInputsRef.current[ch.id] = el;
                    }}
                    type="file"
                    accept=".md,.markdown,.txt"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleReplaceFile(ch, f);
                      e.target.value = '';
                    }}
                  />
                  {busy && <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin text-orv-cyan" />}
                  <button
                    type="button"
                    disabled={busy || idx === 0}
                    onClick={() => move(idx, -1)}
                    className="rounded border border-sky-400/20 p-1.5 text-slate-300 hover:border-orv-cyan hover:text-white disabled:opacity-35"
                    title="Monter"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={busy || idx === chapters.length - 1}
                    onClick={() => move(idx, 1)}
                    className="rounded border border-sky-400/20 p-1.5 text-slate-300 hover:border-orv-cyan hover:text-white disabled:opacity-35"
                    title="Descendre"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => togglePublish(ch)}
                    className="rounded border border-sky-400/20 p-1.5 text-slate-300 hover:border-orv-cyan hover:text-white"
                    title={ch.is_published ? 'Passer en brouillon' : 'Publier'}
                  >
                    {ch.is_published ? (
                      <EyeOff className="h-3.5 w-3.5" />
                    ) : (
                      <Eye className="h-3.5 w-3.5 text-emerald-300" />
                    )}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => fileInputsRef.current[ch.id]?.click()}
                    className="rounded border border-sky-400/20 p-1.5 text-slate-300 hover:border-orv-cyan hover:text-white"
                    title="Remplacer par un nouveau fichier .md"
                  >
                    <Upload className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onEditChapter(ch)}
                    className="rounded border border-sky-400/20 p-1.5 text-slate-300 hover:border-orv-cyan hover:text-white"
                    title="Éditer le Markdown en ligne"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCopyLink(ch)}
                    className="rounded border border-sky-400/20 p-1.5 text-slate-300 hover:border-orv-cyan hover:text-white"
                    title="Copier le lien direct vers ce chapitre"
                  >
                    {copiedId === ch.id ? (
                      <Check className="h-3.5 w-3.5 text-emerald-300" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleDelete(ch)}
                    className="rounded border border-rose-500/30 p-1.5 text-rose-300 hover:bg-rose-500/15"
                    title="Supprimer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
