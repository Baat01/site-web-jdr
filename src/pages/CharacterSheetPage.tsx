import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Eye,
  FileJson,
  Loader2,
  Lock,
  Maximize2,
  RefreshCw,
  ScrollText,
  Trash2,
  Upload,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { SheetCanvas } from '../components/character-sheet/components/canvas/SheetCanvas';
import { BookViewMode } from '../components/character-sheet/components/viewer/BookViewMode';
import {
  readAndValidateSheetFile,
  validateCharacterSheetJson,
} from '../components/character-sheet/validator';
import { OrvWindow } from '../components/orv/OrvWindow';
import { useAuth } from '../contexts/AuthContext';
import {
  assignCharacterSheet,
  deleteCharacterSheet,
  fetchAllProfiles,
  fetchCharacterSheets,
  importCharacterSheet,
  replaceCharacterSheetJson,
} from '../data/dataService';
import type { CharacterSheetRecord, Profile } from '../types/database';

function clampZoom(value: number): number {
  return Math.round(Math.max(0.5, Math.min(1.5, value)) * 100) / 100;
}

export function CharacterSheetPage() {
  const { isAuthenticated, isAdmin, isPreviewMode, effectiveUserId } = useAuth();
  const [sheets, setSheets] = useState<CharacterSheetRecord[]>([]);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [activePageIndex, setActivePageIndex] = useState(0);

  const [zoom, setZoom] = useState(1);
  const [fitToScreen, setFitToScreen] = useState(true);
  const [effectiveZoom, setEffectiveZoom] = useState(1);
  const [fullscreenOpen, setFullscreenOpen] = useState(false);
  const [isMobileViewport, setIsMobileViewport] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false,
  );

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const newFileInputRef = useRef<HTMLInputElement | null>(null);
  const replaceInputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  useEffect(() => {
    const onResize = () => setIsMobileViewport(window.innerWidth < 768);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await fetchCharacterSheets(isAdmin, effectiveUserId);
      setSheets(list);
      setSelectedId((prev) =>
        prev && list.some((s) => s.id === prev) ? prev : list[0]?.id ?? null,
      );
      if (isAdmin) {
        fetchAllProfiles().then(setProfiles).catch(() => {});
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur de chargement des fiches.');
    } finally {
      setLoading(false);
    }
  }, [effectiveUserId, isAdmin]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const selectedRecord = useMemo(
    () => sheets.find((s) => s.id === selectedId) ?? null,
    [sheets, selectedId],
  );

  const validatedSheetResult = useMemo(() => {
    if (!selectedRecord) return null;
    return validateCharacterSheetJson(selectedRecord.sheet_data);
  }, [selectedRecord]);

  useEffect(() => {
    setActivePageIndex(0);
  }, [selectedId]);

  const handleImportFile = async (file: File) => {
    if (!isAdmin) return;
    setError(null);
    setSuccessMsg(null);
    setBusy('import');
    try {
      const result = await readAndValidateSheetFile(file);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      const created = await importCharacterSheet({
        title: result.sheet.sheetTitle || file.name.replace(/\.json$/i, ''),
        character_name: result.sheet.characterName?.trim() || null,
        sheet_data: result.sheet as unknown as Record<string, unknown>,
        assigned_user_id: null,
        uploaded_by: effectiveUserId,
      });
      setSheets((prev) => [created, ...prev]);
      setSelectedId(created.id);
      setSuccessMsg(`Fiche « ${created.title} » importée avec succès.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de l’import JSON.');
    } finally {
      setBusy(null);
    }
  };

  const handleReplaceFile = async (sheet: CharacterSheetRecord, file: File) => {
    if (!isAdmin) return;
    setError(null);
    setSuccessMsg(null);
    setBusy(`replace-${sheet.id}`);
    try {
      const result = await readAndValidateSheetFile(file);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      const updated = await replaceCharacterSheetJson(
        sheet.id,
        result.sheet.sheetTitle || sheet.title,
        result.sheet.characterName?.trim() || null,
        result.sheet as unknown as Record<string, unknown>,
      );
      setSheets((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
      setSelectedId(updated.id);
      setSuccessMsg(`Fiche « ${updated.title} » mise à jour (attribution conservée).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors du ré-import JSON.');
    } finally {
      setBusy(null);
    }
  };

  const handleAssign = async (sheetId: string, assignedUserId: string) => {
    if (!isAdmin) return;
    setError(null);
    setBusy(`assign-${sheetId}`);
    try {
      await assignCharacterSheet(sheetId, assignedUserId || null);
      setSheets((prev) =>
        prev.map((s) =>
          s.id === sheetId ? { ...s, assigned_user_id: assignedUserId || null } : s,
        ),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible de modifier l’attribution.');
    } finally {
      setBusy(null);
    }
  };

  const handleDelete = async (sheet: CharacterSheetRecord) => {
    if (!isAdmin) return;
    if (!window.confirm(`Supprimer définitivement la fiche « ${sheet.title} » ?`)) return;
    setBusy(`delete-${sheet.id}`);
    try {
      await deleteCharacterSheet(sheet.id);
      setSheets((prev) => {
        const next = prev.filter((s) => s.id !== sheet.id);
        if (selectedId === sheet.id) setSelectedId(next[0]?.id ?? null);
        return next;
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible de supprimer la fiche.');
    } finally {
      setBusy(null);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file) void handleImportFile(file);
  };

  const showGuestBlock = !isAuthenticated && !isPreviewMode;

  return (
    <div className="space-y-6">
      <OrvWindow
        title="Fiche de Personnage"
        subtitle="Mode Vue Skill Sheet (lecture seule)"
        headerRight={
          selectedRecord && validatedSheetResult?.ok ? (
            <button
              type="button"
              onClick={() => setFullscreenOpen(true)}
              className="orv-btn-primary px-3 py-1.5 text-xs"
            >
              <Maximize2 className="h-3.5 w-3.5" />
              Mode Livre plein écran
            </button>
          ) : undefined
        }
      >
        <p className="text-sm text-slate-300">
          Consultez votre fiche de compétences importée depuis <strong>Skill Sheet</strong>. Les
          fiches sont strictement privées : chaque joueur voit uniquement celle(s) que le MJ lui a
          attribuée(s).
        </p>
      </OrvWindow>

      {error && (
        <OrvWindow title="Erreur Système" variant="crimson">
          <p className="text-sm text-rose-200">{error}</p>
        </OrvWindow>
      )}

      {successMsg && (
        <div className="rounded-lg border border-emerald-400/40 bg-emerald-500/10 px-4 py-2.5 text-sm text-emerald-200">
          {successMsg}
        </div>
      )}

      {/* Panneau d'administration MJ */}
      {isAdmin && (
        <OrvWindow
          title="Gestion MJ — Import & Attribution des Fiches"
          subtitle="Formats acceptés : export JSON individuel Skill Sheet"
          variant="gold"
        >
          <div className="space-y-4">
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={handleDrop}
              onClick={() => newFileInputRef.current?.click()}
              className={`flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed px-4 py-6 text-center transition ${
                dragOver
                  ? 'border-orv-cyan bg-orv-cyan/10'
                  : 'border-amber-400/40 bg-amber-500/5 hover:border-amber-300'
              }`}
            >
              <input
                ref={newFileInputRef}
                type="file"
                accept="application/json,.json"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void handleImportFile(file);
                  e.target.value = '';
                }}
              />
              {busy === 'import' ? (
                <Loader2 className="h-7 w-7 animate-spin text-amber-300" />
              ) : (
                <Upload className="h-7 w-7 text-amber-300" />
              )}
              <div className="mt-2 font-display text-sm font-bold text-white">
                Glisser-déposer une fiche <code>.json</code> ou cliquer pour importer
              </div>
              <div className="mt-0.5 font-mono text-[11px] text-amber-200/70">
                La fiche est validée avant sauvegarde dans Supabase (RLS privé).
              </div>
            </div>

            {sheets.length > 0 && (
              <div className="overflow-x-auto rounded-lg border border-sky-400/20">
                <table className="w-full min-w-[640px] text-left text-xs">
                  <thead className="border-b border-sky-400/20 bg-[#040a1a] font-mono text-[10px] uppercase text-slate-400">
                    <tr>
                      <th className="px-3 py-2.5">Fiche / Personnage</th>
                      <th className="px-3 py-2.5">Attribution Joueur</th>
                      <th className="px-3 py-2.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-sky-400/15 bg-slate-950/60">
                    {sheets.map((s) => (
                      <tr
                        key={s.id}
                        className={selectedId === s.id ? 'bg-orv-cyan/10' : ''}
                      >
                        <td className="px-3 py-2.5">
                          <div className="flex items-center gap-2">
                            <FileJson className="h-4 w-4 shrink-0 text-orv-cyan" />
                            <div>
                              <div className="font-display text-sm font-bold text-white">
                                {s.title}
                              </div>
                              <div className="font-mono text-[10px] text-slate-400">
                                {s.character_name || 'Personnage non précisé'}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="px-3 py-2.5">
                          <select
                            value={s.assigned_user_id || ''}
                            disabled={busy === `assign-${s.id}`}
                            onChange={(e) => handleAssign(s.id, e.target.value)}
                            className="orv-input max-w-xs py-1 text-xs"
                          >
                            <option value="">Non attribuée (MJ uniquement)</option>
                            {profiles.map((pr) => (
                              <option key={pr.id} value={pr.id}>
                                {pr.username || pr.id.slice(0, 8)}
                                {pr.role === 'ADMIN' ? ' (MJ)' : ''}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => setSelectedId(s.id)}
                              className="orv-btn-ghost px-2.5 py-1 text-[11px]"
                            >
                              <Eye className="h-3.5 w-3.5" />
                              Voir
                            </button>
                            <input
                              ref={(el) => {
                                replaceInputRefs.current[s.id] = el;
                              }}
                              type="file"
                              accept="application/json,.json"
                              className="hidden"
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                if (file) void handleReplaceFile(s, file);
                                e.target.value = '';
                              }}
                            />
                            <button
                              type="button"
                              disabled={busy === `replace-${s.id}`}
                              onClick={() => replaceInputRefs.current[s.id]?.click()}
                              title="Ré-importer un nouveau JSON sans perdre l'attribution"
                              className="orv-btn-ghost px-2.5 py-1 text-[11px]"
                            >
                              {busy === `replace-${s.id}` ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <RefreshCw className="h-3.5 w-3.5" />
                              )}
                              Mettre à jour
                            </button>
                            <button
                              type="button"
                              disabled={busy === `delete-${s.id}`}
                              onClick={() => handleDelete(s)}
                              className="orv-btn-danger px-2 py-1 text-[11px]"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </OrvWindow>
      )}

      {/* Zone de visualisation */}
      {showGuestBlock ? (
        <OrvWindow title="Accès Restreint">
          <div className="flex items-center gap-3 text-sm text-slate-300">
            <Lock className="h-5 w-5 shrink-0 text-orv-cyan" />
            <span>
              Connectez-vous à votre compte joueur pour consulter la fiche de personnage qui vous a
              été attribuée par le Maître du Jeu.
            </span>
          </div>
        </OrvWindow>
      ) : loading ? (
        <div className="flex items-center justify-center py-16 text-sky-300">
          <Loader2 className="mr-2 h-5 w-5 animate-spin" />
          Chargement de la fiche de personnage...
        </div>
      ) : sheets.length === 0 ? (
        <OrvWindow title="Aucune Fiche Attribuée">
          <div className="flex items-center gap-3 text-sm text-slate-300">
            <ScrollText className="h-5 w-5 shrink-0 text-sky-400" />
            <span>
              {isAdmin
                ? 'Importez une première fiche JSON Skill Sheet ci-dessus pour la visualiser et l’attribuer à un joueur.'
                : 'Aucune fiche de personnage ne vous est encore attribuée. Demandez au MJ de lier votre fiche.'}
            </span>
          </div>
        </OrvWindow>
      ) : (
        <div className="space-y-4">
          {/* Sélecteur si plusieurs fiches + contrôles de zoom */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-sky-400/20 bg-[#040a1a]/80 px-4 py-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <BookOpen className="h-4 w-4 text-orv-cyan" />
              {sheets.length > 1 ? (
                <select
                  value={selectedId || ''}
                  onChange={(e) => setSelectedId(e.target.value)}
                  className="orv-input max-w-xs py-1 text-xs"
                >
                  {sheets.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.title}
                      {s.character_name ? ` — ${s.character_name}` : ''}
                    </option>
                  ))}
                </select>
              ) : (
                <span className="font-display text-sm font-bold text-white">
                  {selectedRecord?.title}
                  {selectedRecord?.character_name ? ` · ${selectedRecord.character_name}` : ''}
                </span>
              )}
            </div>

            {!isMobileViewport && (
              <div className="flex items-center gap-1 rounded-md border border-slate-700 bg-slate-950/80 px-1.5 py-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setFitToScreen(false);
                    setZoom(clampZoom(effectiveZoom - 0.1));
                  }}
                  aria-label="Zoom arrière"
                  className="rounded p-1 text-slate-300 hover:bg-slate-800 hover:text-white"
                >
                  <ZoomOut className="h-3.5 w-3.5" />
                </button>
                <span className="min-w-[42px] text-center font-mono text-[11px] text-slate-300">
                  {Math.round(effectiveZoom * 100)}%
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setFitToScreen(false);
                    setZoom(clampZoom(effectiveZoom + 0.1));
                  }}
                  aria-label="Zoom avant"
                  className="rounded p-1 text-slate-300 hover:bg-slate-800 hover:text-white"
                >
                  <ZoomIn className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setFitToScreen((v) => !v)}
                  className={`rounded px-2 py-0.5 font-mono text-[10px] transition ${
                    fitToScreen
                      ? 'border border-orv-cyan/50 bg-orv-cyan/20 text-cyan-200'
                      : 'text-slate-400 hover:bg-slate-800 hover:text-white'
                  }`}
                >
                  Ajuster
                </button>
              </div>
            )}
          </div>

          {validatedSheetResult && !validatedSheetResult.ok ? (
            <OrvWindow title="Format de Fiche Invalide" variant="crimson">
              <p className="text-sm text-rose-200">{validatedSheetResult.error}</p>
            </OrvWindow>
          ) : validatedSheetResult?.ok ? (
            <div className="relative min-h-[560px] overflow-hidden rounded-xl border border-sky-400/30 bg-[#070609] shadow-[0_0_28px_rgba(0,210,255,0.12)]">
              <SheetCanvas
                sheet={validatedSheetResult.sheet}
                zoom={zoom}
                fitToScreen={fitToScreen}
                activePageIndex={activePageIndex}
                onChangePageIndex={setActivePageIndex}
                readOnly
                isMobileViewport={isMobileViewport}
                onEffectiveZoomChange={setEffectiveZoom}
              />
            </div>
          ) : null}
        </div>
      )}

      {fullscreenOpen && validatedSheetResult?.ok && (
        <BookViewMode
          sheet={validatedSheetResult.sheet}
          activePageIndex={activePageIndex}
          onChangePageIndex={setActivePageIndex}
          isMobileViewport={isMobileViewport}
          onExit={() => setFullscreenOpen(false)}
        />
      )}
    </div>
  );
}
