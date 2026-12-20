import { useMemo, useState } from 'react';
import {
  EyeOff,
  Gamepad2,
  Loader2,
  RotateCcw,
  Settings2,
  Sparkles,
  User,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import {
  resetInterclasseDraftAndBracket,
  submitDraftPick,
  updateDraftSlot,
} from '../../data/dataService';
import type {
  Profile,
  TournamentDraftSlot,
  TournamentMatch,
  TournamentParticipant,
  TournamentSmashLoadout,
} from '../../types/database';
import { PortraitImage } from '../orv/PortraitImage';
import { NativeBracket } from './NativeBracket';
import { SmashLoadoutModal } from './SmashLoadoutModal';

interface Top16BracketProps {
  tournamentId: string;
  participants: TournamentParticipant[];
  slots: TournamentDraftSlot[];
  matches: TournamentMatch[];
  smashLoadouts: TournamentSmashLoadout[];
  profiles: Profile[];
  onSelectParticipant?: (participant: TournamentParticipant) => void;
  onRefresh: () => void;
}

const ROUND_LABELS: Record<number, { title: string; format: string }> = {
  1: { title: 'Huitièmes de Finale', format: 'Bo3' },
  2: { title: 'Quarts de Finale', format: 'Bo3' },
  3: { title: 'Demi-Finales', format: 'Bo3' },
  4: { title: 'Grande Finale', format: 'Bo5' },
};

const ROUND1_SEED_LABELS: Record<number, [number, number]> = {
  1: [1, 16],
  2: [8, 9],
  3: [4, 13],
  4: [5, 12],
  5: [2, 15],
  6: [7, 10],
  7: [3, 14],
  8: [6, 11],
};

export function Top16Bracket({
  tournamentId,
  participants,
  slots,
  matches,
  smashLoadouts,
  profiles,
  onSelectParticipant,
  onRefresh,
}: Top16BracketProps) {
  const { isAdmin, isViewingAs, effectiveUserId } = useAuth();
  const canEdit = isAdmin && !isViewingAs;
  const [busyId, setBusyId] = useState<string | null>(null);
  const [resetting, setResetting] = useState(false);
  const [showSlotConfig, setShowSlotConfig] = useState(false);
  const [showGmSmashPanel, setShowGmSmashPanel] = useState(false);
  const [smashTarget, setSmashTarget] = useState<TournamentParticipant | null>(null);
  const [adminForcedSlot, setAdminForcedSlot] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const top16Pool = useMemo(
    () =>
      participants.filter(
        (p) =>
          p.is_lcq_wildcard ||
          p.eliminated_at_stage_order === null ||
          p.repeched_at_stage_order !== null,
      ),
    [participants],
  );

  const smashLoadoutFor = (p: TournamentParticipant): TournamentSmashLoadout | null => {
    const nameLow = p.display_name.trim().toLowerCase();
    return (
      smashLoadouts.find(
        (sl) =>
          (sl.participant_id && sl.participant_id === p.id) ||
          (p.student_id && sl.student_id && sl.student_id === p.student_id) ||
          sl.character_name.trim().toLowerCase() === nameLow,
      ) ?? null
    );
  };

  const sortedSlots = useMemo(
    () => [...slots].sort((a, b) => a.pick_order - b.pick_order),
    [slots],
  );

  const undraftedPool = useMemo(
    () => top16Pool.filter((p) => p.drafted_by_slot === null),
    [top16Pool],
  );

  const pickedCount = top16Pool.filter((p) => p.drafted_by_slot !== null).length;
  const isDraftComplete = pickedCount >= 16;

  // Après la draft (16 picks), cliquer un participant ouvre sa fiche Smash (avec bouton vers StudentModal/NpcModal)
  const handleParticipantClick = (p: TournamentParticipant) => {
    if (isDraftComplete) {
      setSmashTarget(p);
    } else {
      onSelectParticipant?.(p);
    }
  };
  const activeTurnSlot = useMemo(() => {
    if (sortedSlots.length === 0 || undraftedPool.length === 0) return null;
    if (adminForcedSlot !== null) {
      return sortedSlots.find((s) => s.slot_number === adminForcedSlot) ?? null;
    }
    const nextOrder = (pickedCount % sortedSlots.length) + 1;
    return sortedSlots.find((s) => s.pick_order === nextOrder) ?? sortedSlots[0];
  }, [sortedSlots, undraftedPool.length, pickedCount, adminForcedSlot]);

  const canUserPick =
    !isViewingAs &&
    activeTurnSlot !== null &&
    (isAdmin || (effectiveUserId !== null && activeTurnSlot.assigned_user_id === effectiveUserId));

  const handleDraftPick = async (participant: TournamentParticipant) => {
    if (!activeTurnSlot || !canUserPick) return;
    setBusyId(participant.id);
    setError(null);
    try {
      await submitDraftPick(
        tournamentId,
        participant.id,
        isAdmin && adminForcedSlot !== null ? adminForcedSlot : undefined,
      );
      onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible de valider ce pick.');
    } finally {
      setBusyId(null);
    }
  };

  const handleReset = async () => {
    if (!isAdmin) return;
    if (
      !window.confirm(
        'Réinitialiser toute la draft et tous les matchs du Top 16 ? Les éliminations précédentes seront conservées.',
      )
    ) {
      return;
    }
    setResetting(true);
    setError(null);
    try {
      await resetInterclasseDraftAndBracket(tournamentId);
      setAdminForcedSlot(null);
      onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de la réinitialisation.');
    } finally {
      setResetting(false);
    }
  };

  const handleSlotPatch = async (
    slot: TournamentDraftSlot,
    patch: Partial<Pick<TournamentDraftSlot, 'slot_name' | 'slot_color' | 'assigned_user_id'>>,
  ) => {
    if (!isAdmin) return;
    try {
      await updateDraftSlot(slot.id, patch);
      onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de la mise à jour du slot.');
    }
  };

  return (
    <div className="space-y-6">
      {error && (
        <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">
          {error}
        </div>
      )}

      {/* Panneau Draft des 4 capitaines */}
      <div className="space-y-4 rounded-xl border border-sky-400/25 bg-[#040a1a]/75 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="flex items-center gap-2 font-display text-base font-bold uppercase tracking-wider text-white">
              <Sparkles className="h-4 w-4 text-orv-cyan" />
              Draft du Top 16 ({pickedCount} / {Math.min(16, top16Pool.length)} picks)
            </h3>
            {top16Pool.length !== 16 && (
              <p className="mt-0.5 text-xs text-amber-300">
                Actuellement {top16Pool.length} élèves qualifiés (objectif : 16).
              </p>
            )}
          </div>

          {canEdit && (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setShowGmSmashPanel((v) => !v)}
                className="orv-btn-ghost min-h-[44px] border-amber-400/35 px-3 py-1.5 text-xs text-amber-200 sm:min-h-0 sm:px-2.5 sm:py-1"
              >
                <Gamepad2 className="h-3.5 w-3.5 text-amber-300" />
                Persos Smash (MJ)
              </button>
              <button
                type="button"
                onClick={() => setShowSlotConfig((v) => !v)}
                className="orv-btn-ghost min-h-[44px] px-3 py-1.5 text-xs sm:min-h-0 sm:px-2.5 sm:py-1"
              >
                <Settings2 className="h-3.5 w-3.5" />
                Configurer capitaines
              </button>
              <button
                type="button"
                disabled={resetting}
                onClick={handleReset}
                className="orv-btn-danger min-h-[44px] px-3 py-1.5 text-xs sm:min-h-0 sm:px-2.5 sm:py-1"
              >
                {resetting ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <RotateCcw className="h-3.5 w-3.5" />
                )}
                Reset Draft / Arbre
              </button>
            </div>
          )}
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {sortedSlots.map((slot) => {
            const isTurn = activeTurnSlot?.slot_number === slot.slot_number;
            const slotPicks = top16Pool.filter((p) => p.drafted_by_slot === slot.slot_number);
            const assignedProfile = profiles.find((pr) => pr.id === slot.assigned_user_id);

            return (
              <div
                key={slot.id}
                className={`rounded-lg border p-3 transition ${
                  isTurn
                    ? 'bg-sky-500/10 shadow-[0_0_16px_rgba(0,210,255,0.2)]'
                    : 'bg-slate-950/60'
                }`}
                style={{ borderColor: isTurn ? slot.slot_color : `${slot.slot_color}55` }}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className="h-3 w-3 rounded-full"
                      style={{ backgroundColor: slot.slot_color }}
                    />
                    <span className="font-display text-sm font-bold text-white">
                      {slot.slot_name}
                    </span>
                  </div>
                  <span className="font-mono text-[10px] text-slate-400">
                    Ordre #{slot.pick_order}
                  </span>
                </div>

                <div className="mt-1 flex items-center justify-between text-[11px] text-slate-400">
                  <span className="truncate">
                    {assignedProfile
                      ? assignedProfile.username || assignedProfile.id.slice(0, 8)
                      : 'Non assigné'}
                  </span>
                  <span className="font-mono text-slate-300">{slotPicks.length}/4</span>
                </div>

                <div className="mt-2 space-y-1">
                  {slotPicks.map((pick) => (
                    <button
                      key={pick.id}
                      type="button"
                      onClick={() => handleParticipantClick(pick)}
                      className="flex w-full items-center justify-between rounded bg-black/35 px-2 py-1 text-left text-[11px] text-slate-200 transition hover:text-orv-cyan"
                    >
                      <span className="truncate">{pick.display_name}</span>
                      <span className="ml-1 font-mono text-[10px] text-sky-300">
                        S{pick.seed}
                      </span>
                    </button>
                  ))}
                </div>

                {isAdmin && undraftedPool.length > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      setAdminForcedSlot((cur) =>
                        cur === slot.slot_number ? null : slot.slot_number,
                      )
                    }
                    className={`mt-2 min-h-[44px] w-full rounded border px-2 py-1 font-mono text-[10px] transition sm:min-h-0 ${
                      adminForcedSlot === slot.slot_number
                        ? 'border-orv-cyan bg-orv-cyan/20 text-cyan-100'
                        : 'border-slate-700 bg-slate-900/70 text-slate-400 hover:text-white'
                    }`}
                  >
                    {adminForcedSlot === slot.slot_number
                      ? 'Pick forcé actif (auto)'
                      : 'Forcer le pick ici'}
                  </button>
                )}

                {showSlotConfig && isAdmin && (
                  <div className="mt-3 space-y-2 border-t border-slate-700/60 pt-2">
                    <input
                      type="text"
                      defaultValue={slot.slot_name}
                      onBlur={(e) => {
                        const v = e.target.value.trim();
                        if (v && v !== slot.slot_name) handleSlotPatch(slot, { slot_name: v });
                      }}
                      className="orv-input py-1 text-xs"
                      placeholder="Nom du capitaine"
                    />
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={slot.slot_color}
                        onChange={(e) => handleSlotPatch(slot, { slot_color: e.target.value })}
                        className="h-7 w-10 cursor-pointer rounded border border-slate-600 bg-transparent"
                      />
                      <select
                        value={slot.assigned_user_id || ''}
                        onChange={(e) =>
                          handleSlotPatch(slot, { assigned_user_id: e.target.value || null })
                        }
                        className="orv-input py-1 text-xs"
                      >
                        <option value="">Compte non lié</option>
                        {profiles.map((pr) => (
                          <option key={pr.id} value={pr.id}>
                            {pr.username || pr.id.slice(0, 8)}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {undraftedPool.length > 0 && (
          <div className="space-y-2 pt-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-mono uppercase text-slate-300">
                Élèves disponibles ({undraftedPool.length})
              </span>
              {activeTurnSlot && (
                <span className="inline-flex items-center gap-1.5 rounded border border-sky-400/35 bg-sky-500/10 px-2.5 py-1 font-display font-semibold text-white">
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: activeTurnSlot.slot_color }}
                  />
                  Au tour de {activeTurnSlot.slot_name}
                  {canUserPick ? ' (vous pouvez sélectionner)' : ' (en attente)'}
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
              {undraftedPool.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  disabled={!canUserPick || busyId === p.id}
                  onClick={() => handleDraftPick(p)}
                  className={`flex min-h-[48px] items-center gap-2 rounded-lg border p-2 text-left transition ${
                    canUserPick
                      ? 'border-sky-400/30 bg-slate-950/70 hover:border-orv-cyan hover:bg-sky-500/15'
                      : 'cursor-not-allowed border-slate-800 bg-slate-950/40 opacity-70'
                  }`}
                >
                  <div className="h-9 w-9 shrink-0 overflow-hidden rounded border border-sky-400/25 bg-[#040a1a]">
                    <PortraitImage
                      src={p.avatar_url}
                      alt={p.display_name}
                      className="h-full w-full object-cover"
                      fallback={
                        <div className="flex h-full w-full items-center justify-center text-sky-400/40">
                          <User className="h-4 w-4" />
                        </div>
                      }
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-display text-xs font-bold text-white">
                      {p.display_name}
                    </div>
                    <div className="truncate font-mono text-[10px] text-slate-400">
                      {p.is_lcq_wildcard ? 'Hors Top 32' : p.school_class || '—'}
                    </div>
                  </div>
                  {busyId === p.id && (
                    <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-orv-cyan" />
                  )}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Panneau MJ de préparation des personnages Smash (strictement invisible aux joueurs avant 16 picks) */}
      {canEdit && showGmSmashPanel && (
        <div className="space-y-3 rounded-xl border border-amber-400/35 bg-amber-500/5 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-display text-sm font-bold uppercase tracking-wider text-amber-200">
              <Gamepad2 className="h-4 w-4 text-amber-300" />
              Gestion des personnages Smash (MJ)
            </div>
            {!isDraftComplete && (
              <span className="inline-flex items-center gap-1 rounded border border-amber-400/40 bg-black/30 px-2 py-0.5 font-mono text-[10px] text-amber-200">
                <EyeOff className="h-3 w-3" />
                Masqué aux joueurs jusqu’à la fin de la draft ({pickedCount}/16)
              </span>
            )}
          </div>

          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {top16Pool.map((p) => {
              const sl = smashLoadoutFor(p);
              const hasData = Boolean(
                sl && (sl.main_characters.length > 0 || sl.side_characters.length > 0),
              );
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setSmashTarget(p)}
                  className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left transition ${
                    hasData
                      ? 'border-orv-cyan/35 bg-[#040a1a]/80 hover:border-orv-cyan'
                      : 'border-slate-700 bg-slate-950/60 hover:border-amber-400/60'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="truncate font-display text-xs font-bold text-white">
                      {p.display_name}
                    </div>
                    <div className="truncate font-mono text-[10px] text-slate-400">
                      {hasData
                        ? `Main : ${sl!.main_characters.join(', ') || '—'}`
                        : 'Non renseigné'}
                    </div>
                  </div>
                  <Gamepad2
                    className={`h-3.5 w-3.5 shrink-0 ${
                      hasData ? 'text-orv-cyan' : 'text-slate-600'
                    }`}
                  />
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Arbre Top 16 natif ORV */}
      <NativeBracket
        title="Tournoi Interclasse — Top 16"
        participants={participants}
        matches={matches}
        slots={slots}
        roundMetaOverride={ROUND_LABELS}
        seedPairLabels={ROUND1_SEED_LABELS}
        onSelectParticipant={handleParticipantClick}
        onRefresh={onRefresh}
      />

      {smashTarget && (
        <SmashLoadoutModal
          open={Boolean(smashTarget)}
          tournamentId={tournamentId}
          participant={smashTarget}
          loadout={smashLoadoutFor(smashTarget)}
          isDraftComplete={isDraftComplete}
          onClose={() => setSmashTarget(null)}
          onOpenProfile={onSelectParticipant}
          onRefresh={onRefresh}
        />
      )}
    </div>
  );
}
