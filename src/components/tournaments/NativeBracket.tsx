import { useMemo, useState } from 'react';
import {
  Ban,
  CheckCircle2,
  Crown,
  Edit3,
  Loader2,
  Save,
  Trophy,
  User,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { advanceBracketMatch, updateTournamentMatch } from '../../data/dataService';
import type {
  ForfeitSide,
  MatchStatus,
  TournamentDraftSlot,
  TournamentMatch,
  TournamentParticipant,
} from '../../types/database';
import { OrvModal } from '../orv/OrvModal';
import { PortraitImage } from '../orv/PortraitImage';

interface NativeBracketProps {
  title: string;
  participants: TournamentParticipant[];
  matches: TournamentMatch[];
  slots?: TournamentDraftSlot[];
  roundMetaOverride?: Record<number, { title: string; format?: string }>;
  seedPairLabels?: Record<number, [number, number]>;
  onSelectParticipant?: (participant: TournamentParticipant) => void;
  onRefresh: () => void;
}

function getDefaultRoundLabel(round: number, totalRounds: number): { title: string; format?: string } {
  const fromEnd = totalRounds - round;
  if (fromEnd === 0) return { title: 'Finale' };
  if (fromEnd === 1) return { title: 'Demi-Finales' };
  if (fromEnd === 2) return { title: 'Quarts de Finale' };
  if (fromEnd === 3) return { title: 'Huitièmes de Finale' };
  if (fromEnd === 4) return { title: 'Seizièmes de Finale' };
  return { title: `Tour ${round}` };
}

export function NativeBracket({
  title,
  participants,
  matches,
  slots = [],
  roundMetaOverride,
  seedPairLabels,
  onSelectParticipant,
  onRefresh,
}: NativeBracketProps) {
  const { isAdmin } = useAuth();
  const [zoom, setZoom] = useState(1);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Modale d'édition MJ d'un match
  const [editingMatch, setEditingMatch] = useState<TournamentMatch | null>(null);
  const [editDraft, setEditDraft] = useState({
    participant_a_id: '',
    participant_b_id: '',
    winner_id: '',
    score_a: '',
    score_b: '',
    status: 'pending' as MatchStatus,
    forfeit_side: '' as '' | 'a' | 'b' | 'both',
    match_note: '',
  });
  const [savingEdit, setSavingEdit] = useState(false);

  const participantMap = useMemo(
    () => new Map(participants.map((p) => [p.id, p])),
    [participants],
  );
  const slotMap = useMemo(() => new Map(slots.map((s) => [s.slot_number, s])), [slots]);

  const roundNumbers = useMemo(() => {
    const set = new Set<number>(matches.map((m) => m.round_number));
    return [...set].sort((a, b) => a - b);
  }, [matches]);

  const matchesByRound = useMemo(() => {
    const map = new Map<number, TournamentMatch[]>();
    for (const r of roundNumbers) {
      map.set(
        r,
        matches
          .filter((m) => m.round_number === r)
          .sort((a, b) => a.match_number - b.match_number),
      );
    }
    return map;
  }, [matches, roundNumbers]);

  const totalRounds = roundNumbers.length;
  const maxRound = roundNumbers[roundNumbers.length - 1] ?? 0;

  // Détecte un tour de barrage (ex: Tournoi Classe A : 3 matchs en Tour 1 -> 8 matchs en Tour 2)
  const hasPlayInRound = useMemo(() => {
    if (roundNumbers.length < 2) return false;
    const r0 = matchesByRound.get(roundNumbers[0])?.length ?? 0;
    const r1 = matchesByRound.get(roundNumbers[1])?.length ?? 0;
    return r0 > 0 && r1 > r0;
  }, [roundNumbers, matchesByRound]);

  const playInRowByMatchId = useMemo(() => {
    const map = new Map<string, number>();
    if (!hasPlayInRound) return map;
    const r0Matches = matchesByRound.get(roundNumbers[0]) ?? [];
    const r1Matches = matchesByRound.get(roundNumbers[1]) ?? [];
    for (const m of r0Matches) {
      const candidateIds = [m.winner_id, m.participant_a_id, m.participant_b_id].filter(
        (id): id is string => Boolean(id),
      );
      let idx = r1Matches.findIndex(
        (nm) =>
          (nm.participant_a_id && candidateIds.includes(nm.participant_a_id)) ||
          (nm.participant_b_id && candidateIds.includes(nm.participant_b_id)),
      );
      if (idx === -1) idx = Math.max(0, Math.min(r1Matches.length - 1, m.match_number - 1));
      map.set(m.id, idx + 1);
    }
    return map;
  }, [hasPlayInRound, matchesByRound, roundNumbers]);

  const baseGridRows = hasPlayInRound
    ? (matchesByRound.get(roundNumbers[1])?.length ?? 8)
    : (matchesByRound.get(roundNumbers[0])?.length ?? 1);

  const champion = useMemo(() => {
    if (!maxRound) return null;
    const finalMatch = matches.find((m) => m.round_number === maxRound && m.match_number === 1);
    if (!finalMatch?.winner_id) return null;
    return participantMap.get(finalMatch.winner_id) ?? null;
  }, [matches, maxRound, participantMap]);

  const openEditMatch = (match: TournamentMatch) => {
    setEditingMatch(match);
    setEditDraft({
      participant_a_id: match.participant_a_id || '',
      participant_b_id: match.participant_b_id || '',
      winner_id: match.winner_id || '',
      score_a: match.score_a !== null ? String(match.score_a) : '',
      score_b: match.score_b !== null ? String(match.score_b) : '',
      status: match.status || 'pending',
      forfeit_side: match.forfeit_side || '',
      match_note: match.match_note || '',
    });
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMatch || !isAdmin) return;
    setSavingEdit(true);
    setError(null);
    try {
      const scoreA = editDraft.score_a.trim() !== '' ? Number(editDraft.score_a) : null;
      const scoreB = editDraft.score_b.trim() !== '' ? Number(editDraft.score_b) : null;
      await updateTournamentMatch(
        editingMatch,
        {
          participant_a_id: editDraft.participant_a_id || null,
          participant_b_id: editDraft.participant_b_id || null,
          winner_id: editDraft.winner_id || null,
          score_a: scoreA !== null && !Number.isNaN(scoreA) ? scoreA : null,
          score_b: scoreB !== null && !Number.isNaN(scoreB) ? scoreB : null,
          status: editDraft.status,
          forfeit_side: (editDraft.forfeit_side || null) as ForfeitSide,
          match_note: editDraft.match_note.trim() || null,
        },
        matches,
      );
      setEditingMatch(null);
      onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de la sauvegarde du match.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleQuickWinner = async (match: TournamentMatch, winnerId: string) => {
    if (!isAdmin) return;
    setBusyId(`${match.id}-${winnerId}`);
    setError(null);
    try {
      await advanceBracketMatch(match, winnerId, matches);
      onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible de faire avancer ce match.');
    } finally {
      setBusyId(null);
    }
  };

  if (matches.length === 0) {
    return (
      <div className="rounded-xl border border-sky-400/20 bg-[#040a1a]/70 p-8 text-center">
        <Trophy className="mx-auto h-8 w-8 text-sky-400/40" />
        <p className="mt-2 font-display text-base font-semibold text-white">
          Arbre non encore renseigné
        </p>
        <p className="mt-1 text-xs text-slate-400">
          Les matchs de <strong>{title}</strong> apparaîtront ici dès que le MJ aura configuré ou
          importé le bracket natif.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {error && (
        <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">
          {error}
        </div>
      )}

      {/* En-tête + zoom */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 font-display text-sm font-bold uppercase tracking-wider text-sky-300">
          <Trophy className="h-4 w-4 text-orv-cyan" />
          Arbre Natif ORV — {title}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onSelectParticipant && (
            <span className="hidden font-mono text-[10px] text-slate-400 sm:inline">
              Cliquez sur un personnage pour ouvrir sa fiche
            </span>
          )}
          <div className="flex items-center gap-1 rounded-md border border-sky-400/25 bg-[#040a1a] px-1.5 py-0.5 text-xs">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.75, Math.round((z - 0.15) * 100) / 100))}
              className="rounded p-1 text-slate-300 hover:bg-sky-500/15 hover:text-white"
              title="Dézoomer"
            >
              <ZoomOut className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setZoom(1)}
              className="min-w-[44px] text-center font-mono text-[11px] text-sky-200"
            >
              {Math.round(zoom * 100)}%
            </button>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(1.3, Math.round((z + 0.15) * 100) / 100))}
              className="rounded p-1 text-slate-300 hover:bg-sky-500/15 hover:text-white"
              title="Zoomer"
            >
              <ZoomIn className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Bannière Vainqueur */}
      {champion && (
        <button
          type="button"
          onClick={() => onSelectParticipant?.(champion)}
          className="flex w-full flex-col items-center gap-2.5 rounded-xl border border-amber-400/60 bg-gradient-to-r from-amber-500/15 via-yellow-500/10 to-amber-500/15 p-4 text-center shadow-[0_0_26px_rgba(251,191,36,0.2)] transition hover:border-amber-300"
        >
          <Crown className="h-7 w-7 text-amber-300" />
          <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-amber-200">
            Champion — {title}
          </div>
          <div className="flex items-center gap-3">
            <div className="h-14 w-14 overflow-hidden rounded-full border-2 border-amber-300 bg-[#040a1a]">
              <PortraitImage
                src={champion.avatar_url}
                alt={champion.display_name}
                className="h-full w-full object-cover"
              />
            </div>
            <div className="text-left">
              <div className="font-display text-2xl font-bold text-white">
                {champion.display_name}
              </div>
              <div className="font-mono text-xs text-amber-200/80">
                {champion.school_class || 'Participant'}
                {champion.rank !== null ? ` · Rang #${champion.rank}` : ''}
              </div>
            </div>
          </div>
        </button>
      )}

      {/* Arbre horizontal avec connecteurs lumineux cyan */}
      <div className="flex items-center justify-between px-1 font-mono text-[11px] text-sky-300/80 sm:hidden">
        <span>Glissez horizontalement pour parcourir l’arbre →</span>
      </div>
      <div className="touch-pan-x overflow-x-auto overscroll-x-contain rounded-xl border border-sky-400/20 bg-[#030816]/85 p-3 sm:p-4">
        <div
          className="flex items-stretch gap-7 transition-transform duration-150"
          style={{
            transform: `scale(${zoom})`,
            transformOrigin: 'top left',
            width: `${Math.max(totalRounds * 255, 680)}px`,
          }}
        >
          {roundNumbers.map((round, roundIdx) => {
            const roundMatches = matchesByRound.get(round) ?? [];
            const meta =
              roundMetaOverride?.[round] ??
              (roundMatches[0]?.round_label
                ? { title: roundMatches[0].round_label! }
                : getDefaultRoundLabel(round, totalRounds));
            const isLastRound = roundIdx === totalRounds - 1;
            const useAlignedGrid = hasPlayInRound && (roundIdx === 0 || roundIdx === 1);

            return (
              <div key={round} className="flex w-[228px] shrink-0 flex-col gap-3">
                <div className="rounded-md border border-orv-cyan/35 bg-[#06122c]/90 px-3 py-2 text-center shadow-[0_0_12px_rgba(0,210,255,0.1)]">
                  <div className="font-display text-xs font-bold uppercase tracking-wider text-white">
                    {meta.title}
                  </div>
                  {meta.format && (
                    <div className="font-mono text-[10px] text-orv-cyan">{meta.format}</div>
                  )}
                </div>

                <div
                  className={
                    useAlignedGrid
                      ? 'grid flex-1 gap-4'
                      : 'flex flex-1 flex-col justify-around gap-4'
                  }
                  style={
                    useAlignedGrid
                      ? { gridTemplateRows: `repeat(${baseGridRows}, minmax(0, 1fr))` }
                      : undefined
                  }
                >
                  {roundMatches.map((match, matchIdx) => {
                    const pA = match.participant_a_id
                      ? participantMap.get(match.participant_a_id) ?? null
                      : null;
                    const pB = match.participant_b_id
                      ? participantMap.get(match.participant_b_id) ?? null
                      : null;
                    const seedPair = roundIdx === 0 ? seedPairLabels?.[match.match_number] : null;
                    const isDoubleForfeit = match.status === 'double_forfeit';
                    const gridRowStyle =
                      hasPlayInRound && roundIdx === 0
                        ? { gridRow: playInRowByMatchId.get(match.id) ?? matchIdx + 1 }
                        : hasPlayInRound && roundIdx === 1
                          ? { gridRow: matchIdx + 1 }
                          : undefined;

                    const renderParticipantRow = (
                      side: 'a' | 'b',
                      p: TournamentParticipant | null,
                      score: number | null,
                      fallbackSeed: number | null,
                    ) => {
                      const isWinner = Boolean(p && match.winner_id === p.id);
                      const isForfeitSide =
                        match.status === 'double_forfeit' ||
                        (match.status === 'forfeit' &&
                          (match.forfeit_side === side || match.forfeit_side === 'both'));
                      const isLoser =
                        isForfeitSide ||
                        Boolean(p && match.winner_id && match.winner_id !== p.id);
                      const slotInfo =
                        p?.drafted_by_slot !== null && p?.drafted_by_slot !== undefined
                          ? slotMap.get(p.drafted_by_slot)
                          : undefined;

                      const expectedSlotInfo =
                        !p && fallbackSeed !== null && !isForfeitSide && slots.length > 0
                          ? (() => {
                              const owner = slots.find((sl) =>
                                (sl.seed_positions || []).includes(fallbackSeed),
                              );
                              if (!owner) return null;
                              const pickIdx = owner.seed_positions.indexOf(fallbackSeed);
                              const shortName = owner.slot_name.replace(/\s*\(.*?\)\s*/g, '').trim() || owner.slot_name;
                              return {
                                color: owner.slot_color,
                                label: `${shortName} ${pickIdx >= 0 ? pickIdx + 1 : ''}`.trim(),
                                fullTitle: `${owner.slot_name} — Pick #${pickIdx + 1} (Seed #${fallbackSeed})`,
                              };
                            })()
                          : null;

                      const canOpenProfile = Boolean(
                        p && onSelectParticipant && (p.student_id || p.npc_id || !/^rael\s+leukos$/i.test(p.display_name.trim())),
                      );

                      return (
                        <div
                          className={`flex items-center gap-1.5 px-2 py-2 transition ${
                            isWinner
                              ? 'bg-emerald-500/20 text-emerald-100'
                              : isForfeitSide
                                ? 'bg-rose-950/35 text-rose-200/75'
                                : isLoser
                                  ? 'bg-slate-950/55 text-slate-400'
                                  : ''
                          }`}
                        >
                          <span className="w-5 shrink-0 font-mono text-[9px] text-slate-500">
                            {p?.seed ?? fallbackSeed ? `#${p?.seed ?? fallbackSeed}` : '—'}
                          </span>

                          <button
                            type="button"
                            disabled={!canOpenProfile}
                            onClick={() => canOpenProfile && p && onSelectParticipant?.(p)}
                            className={`flex min-w-0 flex-1 items-center gap-2 text-left ${
                              canOpenProfile ? 'hover:text-orv-cyan' : 'cursor-default'
                            }`}
                          >
                            <div className="h-7 w-7 shrink-0 overflow-hidden rounded border border-sky-400/30 bg-[#040a1a]">
                              <PortraitImage
                                src={p?.avatar_url}
                                alt={p?.display_name || 'TBD'}
                                className={`h-full w-full object-cover ${
                                  isForfeitSide ? 'grayscale opacity-65' : ''
                                }`}
                                fallback={
                                  <div className="flex h-full w-full items-center justify-center text-slate-600">
                                    <User className="h-3.5 w-3.5" />
                                  </div>
                                }
                              />
                            </div>
                            <div className="min-w-0 flex-1">
                              <div
                                className={`truncate font-display text-xs font-bold leading-tight ${
                                  isForfeitSide ? 'line-through' : ''
                                }`}
                                style={
                                  expectedSlotInfo
                                    ? { color: expectedSlotInfo.color }
                                    : undefined
                                }
                                title={expectedSlotInfo?.fullTitle}
                              >
                                {p
                                  ? p.display_name
                                  : isForfeitSide
                                    ? /\bbye\b/i.test(match.match_note || '')
                                      ? 'Exempt (Bye)'
                                      : 'Aucun adversaire (Forfait)'
                                    : expectedSlotInfo
                                      ? expectedSlotInfo.label
                                      : 'En attente'}
                              </div>
                              {expectedSlotInfo && !p && (
                                <div className="truncate font-mono text-[9px] text-slate-500">
                                  Seed #{fallbackSeed}
                                </div>
                              )}
                              {p && (p.school_class || p.rank !== null) && (
                                <div className="truncate font-mono text-[9px] text-slate-400">
                                  {p.school_class || ''}
                                  {p.school_class && p.rank !== null ? ' · ' : ''}
                                  {p.rank !== null ? `#${p.rank}` : ''}
                                </div>
                              )}
                            </div>
                          </button>

                          {expectedSlotInfo && !p && (
                            <span
                              className="h-2 w-2 shrink-0 rounded-full opacity-80"
                              title={expectedSlotInfo.fullTitle}
                              style={{ backgroundColor: expectedSlotInfo.color }}
                            />
                          )}
                          {slotInfo && (
                            <span
                              className="h-2 w-2 shrink-0 rounded-full"
                              title={`Drafté par ${slotInfo.slot_name}`}
                              style={{ backgroundColor: slotInfo.slot_color }}
                            />
                          )}

                          {score !== null && (
                            <span
                              className={`min-w-[18px] text-center font-mono text-[11px] font-bold ${
                                isWinner ? 'text-emerald-300' : 'text-slate-400'
                              }`}
                            >
                              {score}
                            </span>
                          )}

                          {isWinner && (
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                          )}
                          {isForfeitSide && !isWinner && (
                            <Ban className="h-3.5 w-3.5 shrink-0 text-rose-400" />
                          )}

                          {isAdmin && p && !isWinner && !isForfeitSide && (
                            <button
                              type="button"
                              disabled={busyId === `${match.id}-${p.id}`}
                              onClick={() => handleQuickWinner(match, p.id)}
                              title={`Déclarer ${p.display_name} vainqueur`}
                              className="rounded border border-emerald-400/30 bg-emerald-500/10 p-1 text-emerald-300 transition hover:bg-emerald-500/25"
                            >
                              {busyId === `${match.id}-${p.id}` ? (
                                <Loader2 className="h-2.5 w-2.5 animate-spin" />
                              ) : (
                                <Trophy className="h-2.5 w-2.5" />
                              )}
                            </button>
                          )}
                        </div>
                      );
                    };

                    return (
                      <div
                        key={match.id}
                        style={gridRowStyle}
                        className={`relative ${useAlignedGrid ? 'flex items-center' : ''}`}
                      >
                        <div
                          className={`w-full overflow-hidden rounded-lg border bg-[#040a1a]/95 shadow-[0_0_14px_rgba(0,210,255,0.08)] ${
                            isDoubleForfeit
                              ? 'border-rose-500/55'
                              : match.winner_id
                                ? 'border-orv-cyan/50'
                                : 'border-sky-400/25'
                          }`}
                        >
                          <div className="flex items-center justify-between border-b border-sky-400/15 bg-slate-950/85 px-2.5 py-1">
                            <span className="font-mono text-[9px] uppercase text-slate-500">
                              Match {match.match_number}
                            </span>
                            <div className="flex items-center gap-1.5">
                              {isDoubleForfeit && (
                                <span className="rounded border border-rose-500/45 bg-rose-500/15 px-1.5 py-0.5 font-mono text-[8px] font-bold uppercase text-rose-300">
                                  {/double\s+élim/i.test(match.match_note || '')
                                    ? 'Double élim.'
                                    : 'Double forfait'}
                                </span>
                              )}
                              {match.status === 'forfeit' && (
                                <span className="rounded border border-amber-400/45 bg-amber-500/15 px-1.5 py-0.5 font-mono text-[8px] font-bold uppercase text-amber-200">
                                  {/\bbye\b/i.test(match.match_note || '') ? 'Bye' : 'Forfait'}
                                </span>
                              )}
                              {isAdmin && (
                                <button
                                  type="button"
                                  onClick={() => openEditMatch(match)}
                                  title="Modifier le match (MJ)"
                                  className="rounded p-0.5 text-sky-300/70 transition hover:bg-sky-500/20 hover:text-white"
                                >
                                  <Edit3 className="h-3 w-3" />
                                </button>
                              )}
                            </div>
                          </div>

                          <div className="divide-y divide-sky-400/15">
                            {renderParticipantRow(
                              'a',
                              pA,
                              match.score_a,
                              seedPair ? seedPair[0] : null,
                            )}
                            {renderParticipantRow(
                              'b',
                              pB,
                              match.score_b,
                              seedPair ? seedPair[1] : null,
                            )}
                          </div>

                          {match.match_note && (
                            <div className="border-t border-amber-400/20 bg-amber-500/10 px-2.5 py-1 text-[10px] leading-snug text-amber-200">
                              {match.match_note}
                            </div>
                          )}
                        </div>

                        {/* Connecteur lumineux cyan vers le tour suivant */}
                        {!isLastRound && (
                          <div className="pointer-events-none absolute -right-7 top-1/2 flex h-px w-7 -translate-y-1/2 items-center">
                            <div className="h-px w-full bg-gradient-to-r from-orv-cyan/70 to-sky-400/35 shadow-[0_0_6px_rgba(0,210,255,0.5)]" />
                            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-orv-cyan/80" />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Modale MJ d'édition de match */}
      <OrvModal
        open={editingMatch !== null}
        onClose={() => setEditingMatch(null)}
        title={`Éditer Match ${editingMatch?.match_number ?? ''} — Tour ${editingMatch?.round_number ?? ''}`}
        subtitle={title}
        variant="gold"
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={handleSaveEdit} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-mono text-[10px] uppercase text-sky-300">
                Participant A
              </label>
              <select
                value={editDraft.participant_a_id}
                onChange={(e) =>
                  setEditDraft((d) => ({ ...d, participant_a_id: e.target.value }))
                }
                className="orv-input text-xs"
              >
                <option value="">— En attente —</option>
                {participants.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.display_name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block font-mono text-[10px] uppercase text-sky-300">
                Score A
              </label>
              <input
                type="number"
                value={editDraft.score_a}
                onChange={(e) => setEditDraft((d) => ({ ...d, score_a: e.target.value }))}
                className="orv-input text-xs"
              />
            </div>

            <div>
              <label className="mb-1 block font-mono text-[10px] uppercase text-sky-300">
                Participant B
              </label>
              <select
                value={editDraft.participant_b_id}
                onChange={(e) =>
                  setEditDraft((d) => ({ ...d, participant_b_id: e.target.value }))
                }
                className="orv-input text-xs"
              >
                <option value="">— En attente —</option>
                {participants.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.display_name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block font-mono text-[10px] uppercase text-sky-300">
                Score B
              </label>
              <input
                type="number"
                value={editDraft.score_b}
                onChange={(e) => setEditDraft((d) => ({ ...d, score_b: e.target.value }))}
                className="orv-input text-xs"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-mono text-[10px] uppercase text-sky-300">
                Statut du match
              </label>
              <select
                value={editDraft.status}
                onChange={(e) =>
                  setEditDraft((d) => ({ ...d, status: e.target.value as MatchStatus }))
                }
                className="orv-input text-xs"
              >
                <option value="pending">En attente</option>
                <option value="completed">Terminé</option>
                <option value="forfeit">Forfait / Absence</option>
                <option value="double_forfeit">Double forfait</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block font-mono text-[10px] uppercase text-sky-300">
                Vainqueur (avance auto)
              </label>
              <select
                value={editDraft.winner_id}
                onChange={(e) => setEditDraft((d) => ({ ...d, winner_id: e.target.value }))}
                className="orv-input text-xs"
              >
                <option value="">— Aucun —</option>
                {[editDraft.participant_a_id, editDraft.participant_b_id]
                  .filter(Boolean)
                  .map((id) => {
                    const p = participantMap.get(id);
                    return p ? (
                      <option key={p.id} value={p.id}>
                        {p.display_name}
                      </option>
                    ) : null;
                  })}
              </select>
            </div>
          </div>

          {(editDraft.status === 'forfeit' || editDraft.status === 'double_forfeit') && (
            <div>
              <label className="mb-1 block font-mono text-[10px] uppercase text-amber-300">
                Côté forfait / absent
              </label>
              <select
                value={editDraft.forfeit_side}
                onChange={(e) =>
                  setEditDraft((d) => ({
                    ...d,
                    forfeit_side: e.target.value as '' | 'a' | 'b' | 'both',
                  }))
                }
                className="orv-input text-xs"
              >
                <option value="">Non précisé</option>
                <option value="a">Participant A</option>
                <option value="b">Participant B</option>
                <option value="both">Les deux (Double forfait)</option>
              </select>
            </div>
          )}

          <div>
            <label className="mb-1 block font-mono text-[10px] uppercase text-sky-300">
              Note officielle (ex: Absent, Forfait...)
            </label>
            <textarea
              rows={2}
              value={editDraft.match_note}
              onChange={(e) => setEditDraft((d) => ({ ...d, match_note: e.target.value }))}
              className="orv-input text-xs"
            />
          </div>

          <div className="flex justify-end gap-2 border-t border-sky-400/20 pt-3">
            <button
              type="button"
              onClick={() => setEditingMatch(null)}
              className="orv-btn-ghost px-3 py-1.5 text-xs"
            >
              Annuler
            </button>
            <button type="submit" disabled={savingEdit} className="orv-btn-primary px-3 py-1.5 text-xs">
              {savingEdit ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
              Enregistrer
            </button>
          </div>
        </form>
      </OrvModal>
    </div>
  );
}
