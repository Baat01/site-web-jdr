import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Edit3,
  ExternalLink,
  EyeOff,
  Gamepad2,
  Loader2,
  Plus,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import {
  saveTournamentSmashLoadout,
  toggleSmashSideCharacterUsed,
} from '../../data/dataService';
import type {
  SmashSideCharacter,
  TournamentParticipant,
  TournamentSmashLoadout,
} from '../../types/database';
import { PortraitImage } from '../orv/PortraitImage';

interface SmashLoadoutModalProps {
  open: boolean;
  tournamentId: string;
  participant: TournamentParticipant | null;
  loadout: TournamentSmashLoadout | null;
  isDraftComplete: boolean;
  onClose: () => void;
  onOpenProfile?: (participant: TournamentParticipant) => void;
  onRefresh: () => void;
}

export function SmashLoadoutModal({
  open,
  tournamentId,
  participant,
  loadout,
  isDraftComplete,
  onClose,
  onOpenProfile,
  onRefresh,
}: SmashLoadoutModalProps) {
  const { isAdmin, isViewingAs } = useAuth();
  const canEdit = isAdmin && !isViewingAs;

  const [editing, setEditing] = useState(false);
  const [mainDraft, setMainDraft] = useState('');
  const [sideDraft, setSideDraft] = useState<SmashSideCharacter[]>([]);
  const [newSideName, setNewSideName] = useState('');
  const [saving, setSaving] = useState(false);
  const [busySideIdx, setBusySideIdx] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !participant) return;
    setError(null);
    setEditing(!loadout && canEdit);
    setMainDraft((loadout?.main_characters ?? []).join(', '));
    setSideDraft((loadout?.side_characters ?? []).map((s) => ({ ...s })));
    setNewSideName('');
  }, [open, participant, loadout, canEdit]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open || !participant) return null;

  const handleToggleSideUsed = async (idx: number, nextUsed: boolean) => {
    if (!canEdit || !loadout) return;
    setBusySideIdx(idx);
    setError(null);
    try {
      await toggleSmashSideCharacterUsed(loadout.id, idx, nextUsed);
      onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur de mise à jour.');
    } finally {
      setBusySideIdx(null);
    }
  };

  const handleAddSideDraft = () => {
    const trimmed = newSideName.trim();
    if (!trimmed) return;
    setSideDraft((prev) => [...prev, { name: trimmed, used: false }]);
    setNewSideName('');
  };

  const handleSave = async () => {
    if (!canEdit) return;
    setSaving(true);
    setError(null);
    try {
      const mains = mainDraft
        .split(/[,/]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      const pendingSide = newSideName.trim()
        ? [...sideDraft, { name: newSideName.trim(), used: false }]
        : sideDraft;

      await saveTournamentSmashLoadout({
        id: loadout?.id,
        tournament_id: tournamentId,
        participant_id: participant.id,
        student_id: participant.student_id,
        character_name: loadout?.character_name ?? participant.display_name,
        main_characters: mains,
        side_characters: pendingSide,
      });
      setNewSideName('');
      setEditing(false);
      onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de la sauvegarde.');
    } finally {
      setSaving(false);
    }
  };

  const canOpenProfile = Boolean(
    onOpenProfile && (participant.student_id || participant.npc_id),
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#02050d]/85 p-3 backdrop-blur-sm sm:p-6"
      onClick={onClose}
    >
      <div
        className="orv-window animate-orv-open my-4 w-full max-w-xl rounded-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-sky-400/20 px-5 py-4">
          <div className="flex min-w-0 items-center gap-3.5">
            <div className="h-14 w-14 shrink-0 overflow-hidden rounded-lg border border-orv-cyan/40 bg-slate-950">
              <PortraitImage
                src={participant.avatar_url}
                alt={participant.display_name}
                className="h-full w-full object-cover"
                fallback={
                  <div className="flex h-full w-full items-center justify-center text-sky-400/40">
                    <User className="h-7 w-7" />
                  </div>
                }
              />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <Gamepad2 className="h-4 w-4 shrink-0 text-orv-cyan" />
                <h2 className="truncate font-display text-xl font-bold text-white">
                  {participant.display_name}
                </h2>
              </div>
              <div className="mt-0.5 flex flex-wrap items-center gap-2 font-mono text-[11px] text-slate-400">
                <span>{participant.school_class || 'Participant'}</span>
                {participant.rank !== null && <span>· Rang #{participant.rank}</span>}
                {participant.seed !== null && (
                  <span className="text-orv-cyan">· Seed #{participant.seed}</span>
                )}
                {participant.is_lcq_wildcard && (
                  <span className="rounded border border-violet-400/45 bg-violet-500/15 px-1.5 py-0.5 text-[9px] uppercase text-violet-200">
                    Repêché · Hors Top 32
                  </span>
                )}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded border border-sky-400/25 text-slate-300 hover:bg-sky-500/15 hover:text-white"
            aria-label="Fermer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-5">
          {canEdit && !isDraftComplete && (
            <div className="flex items-center gap-2 rounded-lg border border-amber-400/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
              <EyeOff className="h-4 w-4 shrink-0" />
              <span>Masqué aux joueurs jusqu’à la fin de la draft (16 picks).</span>
            </div>
          )}

          {error && (
            <div className="rounded border border-rose-500/40 bg-rose-500/10 p-2.5 text-xs text-rose-200">
              {error}
            </div>
          )}

          {editing && canEdit ? (
            <div className="space-y-4 rounded-lg border border-sky-400/20 bg-[#040a1a]/75 p-4">
              <div>
                <label className="mb-1 block font-mono text-[10px] uppercase text-orv-cyan">
                  Perso(s) Principal(aux) — illimité (séparés par des virgules)
                </label>
                <input
                  type="text"
                  value={mainDraft}
                  onChange={(e) => setMainDraft(e.target.value)}
                  placeholder="Ex. Joker, Sephiroth"
                  className="orv-input text-sm"
                />
              </div>

              <div className="space-y-2">
                <label className="block font-mono text-[10px] uppercase text-amber-300">
                  Side Character(s) — 1 utilisation max sur le tournoi
                </label>
                {sideDraft.length > 0 && (
                  <div className="space-y-1.5">
                    {sideDraft.map((s, idx) => (
                      <div
                        key={`${s.name}-${idx}`}
                        className="flex items-center justify-between gap-2 rounded border border-sky-400/20 bg-slate-950/70 px-3 py-1.5 text-xs"
                      >
                        <span className={s.used ? 'text-slate-500 line-through' : 'text-slate-100'}>
                          {s.name}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              setSideDraft((prev) =>
                                prev.map((it, i) => (i === idx ? { ...it, used: !it.used } : it)),
                              )
                            }
                            className="rounded border border-amber-400/35 px-2 py-0.5 font-mono text-[10px] text-amber-200 hover:bg-amber-500/15"
                          >
                            {s.used ? 'Déjà utilisé' : 'Disponible'}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setSideDraft((prev) => prev.filter((_, i) => i !== idx))
                            }
                            className="rounded p-1 text-rose-300 hover:bg-rose-500/15"
                            title="Retirer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newSideName}
                    onChange={(e) => setNewSideName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddSideDraft();
                      }
                    }}
                    placeholder="Ajouter un Side Character (ex. Bayonetta)"
                    className="orv-input text-xs"
                  />
                  <button
                    type="button"
                    onClick={handleAddSideDraft}
                    className="orv-btn-ghost shrink-0 px-3 text-xs"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Ajouter
                  </button>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                {loadout && (
                  <button
                    type="button"
                    onClick={() => setEditing(false)}
                    className="orv-btn-ghost px-3 py-1.5 text-xs"
                  >
                    Annuler
                  </button>
                )}
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleSave}
                  className="orv-btn-primary px-4 py-1.5 text-xs"
                >
                  {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                  Enregistrer
                </button>
              </div>
            </div>
          ) : !loadout || (loadout.main_characters.length === 0 && loadout.side_characters.length === 0) ? (
            <div className="rounded-lg border border-slate-700/70 bg-[#040a1a]/60 p-6 text-center text-sm text-slate-400">
              Aucun personnage Smash n’est encore renseigné pour ce participant.
            </div>
          ) : (
            <div className="space-y-4">
              {/* Perso(s) Principal(aux) */}
              <div className="space-y-2 rounded-lg border border-orv-cyan/30 bg-orv-cyan/5 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-display text-xs font-bold uppercase tracking-wider text-orv-cyan">
                    <Sparkles className="h-3.5 w-3.5" />
                    Principal (illimité)
                  </span>
                  <span className="font-mono text-[10px] text-cyan-200/80">
                    Jouable à tout moment
                  </span>
                </div>
                {loadout.main_characters.length === 0 ? (
                  <p className="text-xs italic text-slate-400">Non renseigné.</p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {loadout.main_characters.map((name) => (
                      <span
                        key={name}
                        className="rounded-md border border-orv-cyan/60 bg-orv-cyan/15 px-3 py-1.5 font-display text-sm font-bold text-cyan-50 shadow-[0_0_12px_rgba(0,210,255,0.18)]"
                      >
                        {name}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* Side Character(s) */}
              <div className="space-y-2 rounded-lg border border-amber-400/30 bg-amber-500/5 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-display text-xs font-bold uppercase tracking-wider text-amber-300">
                    Side Characters (1× max)
                  </span>
                  <span className="font-mono text-[10px] text-amber-200/80">
                    1 utilisation max sur tout le tournoi
                  </span>
                </div>
                {loadout.side_characters.length === 0 ? (
                  <p className="text-xs italic text-slate-400">Aucun Side Character renseigné.</p>
                ) : (
                  <div className="space-y-2">
                    {loadout.side_characters.map((side, idx) => (
                      <div
                        key={`${side.name}-${idx}`}
                        className={`flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2 transition ${
                          side.used
                            ? 'border-slate-700 bg-slate-950/60 opacity-65'
                            : 'border-violet-400/45 bg-violet-500/10'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <span
                            className={`font-display text-sm font-bold ${
                              side.used ? 'text-slate-400 line-through' : 'text-violet-100'
                            }`}
                          >
                            {side.name}
                          </span>
                          {side.used && (
                            <span className="inline-flex items-center gap-1 rounded border border-rose-500/45 bg-rose-500/15 px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase text-rose-300">
                              Déjà utilisé
                            </span>
                          )}
                        </div>

                        {canEdit && (
                          <button
                            type="button"
                            disabled={busySideIdx === idx}
                            onClick={() => handleToggleSideUsed(idx, !side.used)}
                            className={`inline-flex min-h-[34px] items-center gap-1.5 rounded border px-2.5 py-1 font-mono text-[10px] font-semibold transition ${
                              side.used
                                ? 'border-emerald-400/45 bg-emerald-500/10 text-emerald-200 hover:bg-emerald-500/20'
                                : 'border-amber-400/45 bg-amber-500/10 text-amber-100 hover:bg-amber-500/20'
                            }`}
                          >
                            {busySideIdx === idx ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : side.used ? (
                              <>
                                <RotateCcw className="h-3 w-3" />
                                Annuler
                              </>
                            ) : (
                              <>
                                <CheckCircle2 className="h-3 w-3" />
                                Marquer utilisé
                              </>
                            )}
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Actions de pied de modale */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-sky-400/15 pt-3">
            <div className="flex flex-wrap gap-2">
              {canOpenProfile && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenProfile?.(participant);
                  }}
                  className="orv-btn-ghost px-3 py-1.5 text-xs"
                >
                  <ExternalLink className="h-3.5 w-3.5 text-orv-cyan" />
                  Ouvrir la fiche personnage
                </button>
              )}
              {canEdit && !editing && (
                <button
                  type="button"
                  onClick={() => setEditing(true)}
                  className="orv-btn-ghost px-3 py-1.5 text-xs"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  Éditer les persos Smash
                </button>
              )}
            </div>
            <button type="button" onClick={onClose} className="orv-btn-primary px-4 py-1.5 text-xs">
              Fermer
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
