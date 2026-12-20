import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, FileText, Loader2, Trash2, Upload, X } from 'lucide-react';
import { importChronicleChapters, type ChronicleImportItem } from '../../data/dataService';
import type { ChronicleChapter } from '../../types/database';
import {
  naturalSortFiles,
  parseMarkdownChapter,
} from '../../utils/markdownChapterParser';

interface ChapterImportModalProps {
  open: boolean;
  bookId: string;
  bookTitle: string;
  existingChapters: ChronicleChapter[];
  onClose: () => void;
  onImported: () => void;
}

interface PendingRow {
  uid: string;
  filename: string;
  chapterNumber: number;
  title: string;
  contentMd: string;
  wordCount: number;
  readingTimeMin: number;
  isPublished: boolean;
  conflictMode: 'replace' | 'append';
}

export function ChapterImportModal({
  open,
  bookId,
  bookTitle,
  existingChapters,
  onClose,
  onImported,
}: ChapterImportModalProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [rows, setRows] = useState<PendingRow[]>([]);
  const [parsing, setParsing] = useState(false);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setRows([]);
      setError(null);
      setDragOver(false);
    }
  }, [open]);

  const existingNumbers = useMemo(
    () => new Set(existingChapters.map((c) => c.chapter_number)),
    [existingChapters],
  );

  const conflictCount = useMemo(
    () => rows.filter((r) => existingNumbers.has(r.chapterNumber)).length,
    [rows, existingNumbers],
  );

  if (!open) return null;

  const handleFiles = async (fileList: FileList | File[]) => {
    const rawFiles = Array.from(fileList).filter((f) =>
      /\.(md|markdown|txt)$/i.test(f.name),
    );
    if (rawFiles.length === 0) {
      setError('Sélectionnez au moins un fichier Markdown (.md).');
      return;
    }

    setError(null);
    setParsing(true);
    try {
      const sorted = naturalSortFiles(rawFiles);
      const maxExisting = existingChapters.reduce((m, c) => Math.max(m, c.chapter_number), 0);
      const existingRowsMax = rows.reduce((m, r) => Math.max(m, r.chapterNumber), 0);
      let nextFallback = Math.max(maxExisting, existingRowsMax) + 1;

      const parsedRows: PendingRow[] = [];
      for (const file of sorted) {
        const text = await file.text();
        const parsed = parseMarkdownChapter(file.name, text, nextFallback);
        nextFallback = Math.max(nextFallback + 1, parsed.chapterNumber + 1);
        parsedRows.push({
          uid: `${file.name}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          filename: parsed.filename,
          chapterNumber: parsed.chapterNumber,
          title: parsed.title,
          contentMd: parsed.contentMd,
          wordCount: parsed.wordCount,
          readingTimeMin: parsed.readingTimeMin,
          isPublished: true,
          conflictMode: 'replace',
        });
      }
      setRows((prev) => [...prev, ...parsedRows]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de la lecture des fichiers.');
    } finally {
      setParsing(false);
    }
  };

  const applyGlobalConflictMode = (mode: 'replace' | 'append') => {
    setRows((prev) =>
      prev.map((r) =>
        existingNumbers.has(r.chapterNumber) ? { ...r, conflictMode: mode } : r,
      ),
    );
  };

  const updateRow = (uid: string, patch: Partial<PendingRow>) => {
    setRows((prev) => prev.map((r) => (r.uid === uid ? { ...r, ...patch } : r)));
  };

  const removeRow = (uid: string) => {
    setRows((prev) => prev.filter((r) => r.uid !== uid));
  };

  const handleImport = async () => {
    if (rows.length === 0) return;
    setImporting(true);
    setError(null);
    try {
      const items: ChronicleImportItem[] = [...rows]
        .sort((a, b) => a.chapterNumber - b.chapterNumber)
        .map((r) => ({
          chapter_number: Math.max(1, Math.round(r.chapterNumber)),
          title: r.title.trim() || `Chapitre ${r.chapterNumber}`,
          content_md: r.contentMd,
          is_published: r.isPublished,
          conflictMode: r.conflictMode,
        }));
      await importChronicleChapters(bookId, items);
      onImported();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de l’import.');
    } finally {
      setImporting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-[#02050d]/85 p-3 backdrop-blur-sm sm:p-6"
      onClick={onClose}
    >
      <div
        className="orv-window animate-orv-open my-4 w-full max-w-5xl rounded-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-sky-400/20 px-5 py-3.5">
          <div>
            <h2 className="font-display text-lg font-bold uppercase tracking-wider text-white">
              Import multi-chapitres (.md)
            </h2>
            <p className="font-mono text-[11px] text-sky-400/80">
              {bookTitle} · Tri naturel automatique & extraction du premier titre # H1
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

        <div className="space-y-4 p-5">
          {error && (
            <div className="rounded-md border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">
              {error}
            </div>
          )}

          {/* Zone Drag & Drop */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              if (e.dataTransfer.files) handleFiles(e.dataTransfer.files);
            }}
            className={`flex flex-col items-center justify-center gap-2.5 rounded-xl border-2 border-dashed p-6 text-center transition ${
              dragOver
                ? 'border-orv-cyan bg-orv-cyan/10'
                : 'border-sky-400/30 bg-[#040a1a]/60 hover:border-orv-cyan/60'
            }`}
          >
            <input
              ref={inputRef}
              type="file"
              accept=".md,.markdown,.txt"
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files) handleFiles(e.target.files);
                if (inputRef.current) inputRef.current.value = '';
              }}
            />
            {parsing ? (
              <Loader2 className="h-8 w-8 animate-spin text-orv-cyan" />
            ) : (
              <Upload className="h-8 w-8 text-orv-cyan" />
            )}
            <div className="font-display text-sm font-semibold text-white">
              Glissez-déposez vos fichiers Markdown (.md) ici
            </div>
            <p className="max-w-lg text-xs text-slate-400">
              Accepte 1 ou 30 chapitres à la fois. Les numéros et titres sont détectés depuis le
              premier <code className="text-sky-300"># Chapitre X — Titre</code> (ou le nom de
              fichier), et le <code className="text-sky-300"># H1</code> redondant est retiré.
            </p>
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="orv-btn-ghost mt-1 text-xs"
            >
              <FileText className="h-3.5 w-3.5 text-orv-cyan" />
              Parcourir les fichiers .md
            </button>
          </div>

          {rows.length > 0 && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-xs text-slate-300">
                  {rows.length} chapitre{rows.length > 1 ? 's' : ''} prêt{rows.length > 1 ? 's' : ''}{' '}
                  · {rows.reduce((s, r) => s + r.wordCount, 0).toLocaleString('fr-FR')} mots
                </span>
                {conflictCount > 0 && (
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="inline-flex items-center gap-1 font-mono text-[11px] text-amber-300">
                      <AlertTriangle className="h-3.5 w-3.5" />
                      {conflictCount} conflit{conflictCount > 1 ? 's' : ''} :
                    </span>
                    <button
                      type="button"
                      onClick={() => applyGlobalConflictMode('replace')}
                      className="rounded border border-amber-400/40 bg-amber-500/10 px-2 py-1 font-mono text-[11px] text-amber-100 hover:bg-amber-500/20"
                    >
                      Tout remplacer
                    </button>
                    <button
                      type="button"
                      onClick={() => applyGlobalConflictMode('append')}
                      className="rounded border border-sky-400/35 bg-sky-500/10 px-2 py-1 font-mono text-[11px] text-sky-100 hover:bg-sky-500/20"
                    >
                      Tout ajouter à la suite
                    </button>
                  </div>
                )}
              </div>

              <div className="max-h-[42vh] overflow-x-auto overflow-y-auto rounded-lg border border-sky-400/20 bg-[#040a1a]/75">
                <table className="w-full min-w-[680px] text-left text-xs">
                  <thead className="sticky top-0 z-10 border-b border-sky-400/20 bg-[#060f24] font-mono text-[10px] uppercase tracking-wider text-sky-300">
                    <tr>
                      <th className="w-20 px-3 py-2.5">N°</th>
                      <th className="px-3 py-2.5">Titre extrait</th>
                      <th className="w-28 px-3 py-2.5">Volume</th>
                      <th className="w-24 px-3 py-2.5 text-center">Publié</th>
                      <th className="w-48 px-3 py-2.5">Conflit</th>
                      <th className="w-12 px-2 py-2.5" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-sky-400/10">
                    {rows.map((r) => {
                      const hasConflict = existingNumbers.has(r.chapterNumber);
                      return (
                        <tr key={r.uid} className={hasConflict ? 'bg-amber-500/5' : ''}>
                          <td className="px-3 py-2">
                            <input
                              type="number"
                              min={1}
                              value={r.chapterNumber}
                              onChange={(e) =>
                                updateRow(r.uid, {
                                  chapterNumber: Math.max(1, parseInt(e.target.value, 10) || 1),
                                })
                              }
                              className="orv-input px-2 py-1 font-mono text-xs"
                            />
                          </td>
                          <td className="px-3 py-2">
                            <input
                              type="text"
                              value={r.title}
                              onChange={(e) => updateRow(r.uid, { title: e.target.value })}
                              className="orv-input px-2 py-1 text-xs"
                            />
                            <div className="mt-0.5 truncate font-mono text-[10px] text-slate-500">
                              {r.filename}
                            </div>
                          </td>
                          <td className="px-3 py-2 font-mono text-[11px] text-slate-300">
                            {r.wordCount.toLocaleString('fr-FR')} mots
                            <div className="text-[10px] text-slate-500">~{r.readingTimeMin} min</div>
                          </td>
                          <td className="px-3 py-2 text-center">
                            <input
                              type="checkbox"
                              checked={r.isPublished}
                              onChange={(e) =>
                                updateRow(r.uid, { isPublished: e.target.checked })
                              }
                              className="h-4 w-4 accent-cyan-400"
                            />
                          </td>
                          <td className="px-3 py-2">
                            {hasConflict ? (
                              <select
                                value={r.conflictMode}
                                onChange={(e) =>
                                  updateRow(r.uid, {
                                    conflictMode: e.target.value as 'replace' | 'append',
                                  })
                                }
                                className="orv-input px-2 py-1 text-[11px]"
                              >
                                <option value="replace">Remplacer le chapitre existant</option>
                                <option value="append">Ajouter à la suite</option>
                              </select>
                            ) : (
                              <span className="font-mono text-[10px] text-emerald-400">
                                Nouveau
                              </span>
                            )}
                          </td>
                          <td className="px-2 py-2 text-right">
                            <button
                              type="button"
                              onClick={() => removeRow(r.uid)}
                              className="rounded p-1 text-rose-300 hover:bg-rose-500/15"
                              title="Retirer de l'import"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <div className="flex flex-wrap justify-end gap-2 border-t border-sky-400/15 pt-4">
            <button type="button" onClick={onClose} className="orv-btn-ghost">
              Annuler
            </button>
            <button
              type="button"
              disabled={rows.length === 0 || importing}
              onClick={handleImport}
              className="orv-btn-primary"
            >
              {importing ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Upload className="h-4 w-4" />
              )}
              Importer {rows.length > 0 ? `${rows.length} chapitre${rows.length > 1 ? 's' : ''}` : ''}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
