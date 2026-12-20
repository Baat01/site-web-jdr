import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Edit3,
  Eye,
  EyeOff,
  Loader2,
  Plus,
  RotateCcw,
  Save,
  Search,
  Trash2,
  User,
  UserPlus,
  UserX,
  Users,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import {
  deleteTournamentParticipant,
  saveTournamentParticipant,
  toggleParticipantElimination,
  toggleParticipantRepechage,
  updateTournament,
  updateTournamentStage,
} from '../../data/dataService';
import { resolveAssetUrl } from '../../lib/supabase';
import type {
  Npc,
  Profile,
  Student,
  Tournament,
  TournamentDraftSlot,
  TournamentMatch,
  TournamentParticipant,
  TournamentSmashLoadout,
  TournamentStage,
} from '../../types/database';
import { ImagePicker } from '../orv/ImagePicker';
import { PortraitImage } from '../orv/PortraitImage';
import { Top16Bracket } from './Top16Bracket';

interface InterclasseEngineProps {
  tournament: Tournament;
  stages: TournamentStage[];
  participants: TournamentParticipant[];
  slots: TournamentDraftSlot[];
  matches: TournamentMatch[];
  students: Student[];
  npcs: Npc[];
  smashLoadouts: TournamentSmashLoadout[];
  profiles: Profile[];
  onSelectParticipant?: (participant: TournamentParticipant) => void;
  onRefresh: () => void;
}

export function InterclasseEngine({
  tournament,
  stages,
  participants,
  slots,
  matches,
  students,
  npcs,
  smashLoadouts,
  profiles,
  onSelectParticipant,
  onRefresh,
}: InterclasseEngineProps) {
  const { isAdmin, isViewingAs } = useAuth();
  const canEdit = isAdmin && !isViewingAs;
  const [selectedOrder, setSelectedOrder] = useState<number>(tournament.current_stage_index ?? 0);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [editingStage, setEditingStage] = useState(false);
  const [editingBanner, setEditingBanner] = useState(false);
  const [bannerDraft, setBannerDraft] = useState<string | null>(tournament.banner_url);
  const [addStudentId, setAddStudentId] = useState('');
  const [lcqSearch, setLcqSearch] = useState('');
  const [error, setError] = useState<string | null>(null);

  const [stageDraft, setStageDraft] = useState({
    title: '',
    description: '',
    rules_markdown: '',
    image_url: null as string | null,
    target_eliminations: '' as string,
    target_repicks: '' as string,
  });

  useEffect(() => {
    setBannerDraft(tournament.banner_url);
  }, [tournament.banner_url]);

  const sortedStages = useMemo(
    () => [...stages].sort((a, b) => a.stage_order - b.stage_order),
    [stages],
  );

  const activeStage = useMemo(
    () =>
      sortedStages.find((s) => s.stage_order === selectedOrder) ??
      sortedStages[0] ??
      null,
    [sortedStages, selectedOrder],
  );

  useEffect(() => {
    if (!activeStage) return;
    setEditingStage(false);
    setStageDraft({
      title: activeStage.title,
      description: activeStage.description || '',
      rules_markdown: activeStage.rules_markdown || '',
      image_url: activeStage.image_url,
      target_eliminations:
        activeStage.target_eliminations !== null ? String(activeStage.target_eliminations) : '',
      target_repicks:
        activeStage.target_repicks !== null ? String(activeStage.target_repicks) : '',
    });
  }, [activeStage]);

  // Élèves disponibles à l'étape courante (un wildcard LCQ n'apparaît JAMAIS dans les étapes 0 à 2)
  const stageParticipants = useMemo(() => {
    if (!activeStage) return [];
    if (activeStage.stage_type === 'presentation') {
      return participants.filter((p) => (p.entered_at_stage_order ?? 0) === 0);
    }
    if (activeStage.stage_type === 'elimination') {
      return participants.filter(
        (p) =>
          (p.entered_at_stage_order ?? 0) <= activeStage.stage_order &&
          (p.eliminated_at_stage_order === null ||
            p.eliminated_at_stage_order >= activeStage.stage_order),
      );
    }
    if (activeStage.stage_type === 'repechage') {
      // Éliminés du Top 32 (Épreuves 1 & 2) + candidats wildcards repêchés hors Top 32
      return participants.filter(
        (p) =>
          p.is_lcq_wildcard ||
          (p.eliminated_at_stage_order !== null &&
            p.eliminated_at_stage_order < activeStage.stage_order),
      );
    }
    return participants;
  }, [activeStage, participants]);

  const top32Count = useMemo(
    () => participants.filter((p) => (p.entered_at_stage_order ?? 0) === 0).length,
    [participants],
  );

  const eliminatedHereCount = useMemo(() => {
    if (!activeStage || activeStage.stage_type !== 'elimination') return 0;
    return participants.filter((p) => p.eliminated_at_stage_order === activeStage.stage_order)
      .length;
  }, [activeStage, participants]);

  const repickedHereCount = useMemo(() => {
    if (!activeStage || activeStage.stage_type !== 'repechage') return 0;
    return participants.filter(
      (p) => p.repeched_at_stage_order === activeStage.stage_order || p.is_lcq_wildcard,
    ).length;
  }, [activeStage, participants]);

  const qualifiedTotalCount = useMemo(
    () =>
      participants.filter(
        (p) =>
          p.is_lcq_wildcard ||
          p.eliminated_at_stage_order === null ||
          p.repeched_at_stage_order !== null,
      ).length,
    [participants],
  );

  const directQualifiedCount = useMemo(
    () =>
      participants.filter(
        (p) => (p.entered_at_stage_order ?? 0) === 0 && p.eliminated_at_stage_order === null,
      ).length,
    [participants],
  );

  const handleSaveBanner = async () => {
    if (!isAdmin) return;
    setBusyId('banner');
    try {
      await updateTournament(tournament.id, { banner_url: bannerDraft });
      setEditingBanner(false);
      onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur de mise à jour de la bannière.');
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveStage = async () => {
    if (!isAdmin || !activeStage) return;
    setBusyId('stage-save');
    setError(null);
    try {
      await updateTournamentStage(activeStage.id, {
        title: stageDraft.title.trim() || activeStage.title,
        description: stageDraft.description.trim() || null,
        rules_markdown: stageDraft.rules_markdown.trim() || null,
        image_url: stageDraft.image_url,
        target_eliminations: stageDraft.target_eliminations
          ? parseInt(stageDraft.target_eliminations, 10)
          : null,
        target_repicks: stageDraft.target_repicks
          ? parseInt(stageDraft.target_repicks, 10)
          : null,
      });
      setEditingStage(false);
      onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur de sauvegarde de l’épreuve.');
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleStageVisibility = async (stage: TournamentStage) => {
    if (!isAdmin) return;
    setBusyId(stage.id);
    try {
      await updateTournamentStage(stage.id, {
        is_visible_to_players: !stage.is_visible_to_players,
      });
      onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur de visibilité.');
    } finally {
      setBusyId(null);
    }
  };

  const handleEliminateClick = async (p: TournamentParticipant) => {
    if (!isAdmin || !activeStage) return;
    setBusyId(p.id);
    setError(null);
    try {
      const isElimHere = p.eliminated_at_stage_order === activeStage.stage_order;
      await toggleParticipantElimination(p.id, activeStage.stage_order, !isElimHere);
      onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de la mise à jour.');
    } finally {
      setBusyId(null);
    }
  };

  const handleRepechageClick = async (p: TournamentParticipant) => {
    if (!isAdmin || !activeStage) return;
    setBusyId(p.id);
    setError(null);
    try {
      const isRepickedHere = p.repeched_at_stage_order === activeStage.stage_order;
      await toggleParticipantRepechage(p.id, activeStage.stage_order, !isRepickedHere);
      onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors du repêchage.');
    } finally {
      setBusyId(null);
    }
  };

  const handleAddParticipant = async () => {
    if (!isAdmin || !addStudentId) return;
    const stu = students.find((s) => s.id === addStudentId);
    if (!stu) return;
    setBusyId('add-participant');
    try {
      await saveTournamentParticipant({
        tournament_id: tournament.id,
        student_id: stu.id,
        display_name: stu.name,
        school_class: stu.school_class,
        rank: stu.rank,
        avatar_url: stu.avatar_url,
      });
      setAddStudentId('');
      onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible d’ajouter l’élève.');
    } finally {
      setBusyId(null);
    }
  };

  const handleRemoveParticipant = async (p: TournamentParticipant) => {
    if (!isAdmin) return;
    if (!window.confirm(`Retirer ${p.display_name} du tournoi ?`)) return;
    setBusyId(p.id);
    try {
      await deleteTournamentParticipant(p.id);
      onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible de retirer l’élève.');
    } finally {
      setBusyId(null);
    }
  };

  const nextStage = useMemo(() => {
    if (!activeStage) return null;
    return sortedStages.find((s) => s.stage_order > activeStage.stage_order) ?? null;
  }, [activeStage, sortedStages]);

  const handleAdvanceStage = async () => {
    if (!isAdmin || !nextStage || !activeStage) return;
    if (
      activeStage.stage_type === 'elimination' &&
      activeStage.target_eliminations !== null &&
      eliminatedHereCount !== activeStage.target_eliminations
    ) {
      const ok = window.confirm(
        `Le compteur d'éliminations est à ${eliminatedHereCount} / ${activeStage.target_eliminations}. Passer tout de même à « ${nextStage.title} » ?`,
      );
      if (!ok) return;
    }
    if (
      activeStage.stage_type === 'repechage' &&
      activeStage.target_repicks !== null &&
      repickedHereCount !== activeStage.target_repicks
    ) {
      const ok = window.confirm(
        `Le compteur de repêchages est à ${repickedHereCount} / ${activeStage.target_repicks}. Passer tout de même à « ${nextStage.title} » ?`,
      );
      if (!ok) return;
    }
    setBusyId('advance');
    try {
      await updateTournament(tournament.id, { current_stage_index: nextStage.stage_order });
      if (!nextStage.is_visible_to_players) {
        await updateTournamentStage(nextStage.id, { is_visible_to_players: true });
      }
      setSelectedOrder(nextStage.stage_order);
      onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible de passer à l’épreuve suivante.');
    } finally {
      setBusyId(null);
    }
  };

  const availableStudentsToAdd = useMemo(() => {
    const existingIds = new Set(participants.map((p) => p.student_id).filter(Boolean));
    return students.filter((s) => !existingIds.has(s.id));
  }, [students, participants]);

  const lcqCandidates = useMemo(() => {
    const q = lcqSearch.trim().toLowerCase();
    if (!q) {
      return {
        students: availableStudentsToAdd.slice(0, 8),
        npcs: [] as Npc[],
      };
    }
    const existingNpcIds = new Set(participants.map((p) => p.npc_id).filter(Boolean));
    const matchedStu = availableStudentsToAdd
      .filter(
        (s) =>
          s.name.toLowerCase().includes(q) ||
          (s.school_class || '').toLowerCase().includes(q),
      )
      .slice(0, 8);
    const matchedNpc = npcs
      .filter(
        (n) =>
          !existingNpcIds.has(n.id) &&
          (n.name.toLowerCase().includes(q) || (n.category || '').toLowerCase().includes(q)),
      )
      .slice(0, 6);
    return { students: matchedStu, npcs: matchedNpc };
  }, [lcqSearch, availableStudentsToAdd, npcs, participants]);

  const handleAddLcqWildcard = async (candidate: {
    student_id: string | null;
    npc_id: string | null;
    display_name: string;
    school_class: string | null;
    rank: number | null;
    avatar_url: string | null;
  }) => {
    if (!canEdit || !activeStage) return;
    setBusyId('lcq-add');
    setError(null);
    try {
      await saveTournamentParticipant({
        tournament_id: tournament.id,
        student_id: candidate.student_id,
        npc_id: candidate.npc_id,
        display_name: candidate.display_name,
        school_class: candidate.school_class,
        rank: candidate.rank,
        avatar_url: candidate.avatar_url,
        entered_at_stage_order: activeStage.stage_order,
        repeched_at_stage_order: activeStage.stage_order,
        is_lcq_wildcard: true,
      });
      setLcqSearch('');
      onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible d’ajouter ce candidat LCQ.');
    } finally {
      setBusyId(null);
    }
  };

  if (!activeStage) {
    return (
      <div className="rounded-lg border border-sky-400/20 bg-[#040a1a]/60 p-6 text-center text-sm text-slate-400">
        Aucune épreuve visible pour le moment.
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {error && (
        <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">
          {error}
        </div>
      )}

      {/* Stepper des étapes */}
      <div className="flex flex-wrap gap-2">
        {sortedStages.map((st) => {
          const isActive = st.stage_order === activeStage.stage_order;
          const isCurrentLive = st.stage_order === tournament.current_stage_index;
          return (
            <button
              key={st.id}
              type="button"
              onClick={() => setSelectedOrder(st.stage_order)}
              className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-left text-xs transition ${
                isActive
                  ? 'border-orv-cyan bg-orv-cyan/20 text-cyan-100 shadow-[0_0_12px_rgba(0,210,255,0.2)]'
                  : 'border-sky-400/20 bg-[#040a1a]/70 text-slate-300 hover:border-sky-400/50'
              }`}
            >
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-current font-mono text-[10px] font-bold">
                {st.stage_order}
              </span>
              <span className="font-display font-semibold">{st.title}</span>
              {isCurrentLive && (
                <span className="rounded bg-emerald-500/25 px-1.5 py-0.5 font-mono text-[9px] uppercase text-emerald-300">
                  Live
                </span>
              )}
              {isAdmin && !st.is_visible_to_players && (
                <EyeOff className="h-3.5 w-3.5 text-amber-300" />
              )}
            </button>
          );
        })}
      </div>

      {/* Bannière principale sur l'étape 0 */}
      {activeStage.stage_type === 'presentation' && (
        <div className="overflow-hidden rounded-xl border border-sky-400/30 bg-[#040a1a]">
          {tournament.banner_url ? (
            <img
              src={resolveAssetUrl(tournament.banner_url)}
              alt={tournament.title}
              referrerPolicy="no-referrer"
              className="max-h-64 w-full object-cover"
            />
          ) : (
            <div className="flex h-36 flex-col items-center justify-center bg-gradient-to-br from-[#06122c] via-[#0a1d42] to-[#050b1d] px-4 text-center">
              <div className="font-mono text-[11px] uppercase tracking-[0.25em] text-orv-cyan">
                Scénario Spécial · Shining Diamond
              </div>
              <div className="mt-1 font-display text-2xl font-bold uppercase text-white sm:text-3xl">
                {tournament.title}
              </div>
            </div>
          )}

          {isAdmin && (
            <div className="border-t border-sky-400/20 p-3">
              {editingBanner ? (
                <div className="space-y-3">
                  <ImagePicker
                    value={bannerDraft}
                    onChange={setBannerDraft}
                    folder="top10"
                    label="Bannière du Tournoi Interclasse"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingBanner(false)}
                      className="orv-btn-ghost px-3 py-1 text-xs"
                    >
                      Annuler
                    </button>
                    <button
                      type="button"
                      disabled={busyId === 'banner'}
                      onClick={handleSaveBanner}
                      className="orv-btn-primary px-3 py-1 text-xs"
                    >
                      <Save className="h-3.5 w-3.5" />
                      Enregistrer
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setEditingBanner(true)}
                  className="orv-btn-ghost px-2.5 py-1 text-xs"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  Modifier la bannière du tournoi
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* Carte d'en-tête de l'épreuve */}
      <div className="rounded-xl border border-sky-400/30 bg-[#040a1a]/80 p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded border border-orv-cyan/40 bg-orv-cyan/10 px-2 py-0.5 font-mono text-[10px] uppercase text-cyan-200">
                Étape {activeStage.stage_order}
              </span>
              {activeStage.stage_type === 'elimination' && activeStage.target_eliminations !== null && (
                <span
                  className={`rounded border px-2 py-0.5 font-mono text-[11px] font-bold ${
                    eliminatedHereCount === activeStage.target_eliminations
                      ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-300'
                      : 'border-amber-400/45 bg-amber-500/15 text-amber-200'
                  }`}
                >
                  Éliminés : {eliminatedHereCount} / {activeStage.target_eliminations}
                </span>
              )}
              {activeStage.stage_type === 'repechage' && activeStage.target_repicks !== null && (
                <span
                  className={`rounded border px-2 py-0.5 font-mono text-[11px] font-bold ${
                    repickedHereCount === activeStage.target_repicks
                      ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-300'
                      : 'border-amber-400/45 bg-amber-500/15 text-amber-200'
                  }`}
                >
                  Repêchés : {repickedHereCount} / {activeStage.target_repicks} · Qualifiés :{' '}
                  {directQualifiedCount} + {repickedHereCount} = {qualifiedTotalCount}
                </span>
              )}
              {activeStage.stage_type === 'presentation' && (
                <span className="rounded border border-sky-400/35 bg-sky-500/10 px-2 py-0.5 font-mono text-[11px] text-sky-200">
                  {top32Count} qualifiés · {directQualifiedCount} encore en lice
                </span>
              )}
            </div>
            <h2 className="font-display text-2xl font-bold text-white">{activeStage.title}</h2>
            {activeStage.description && (
              <p className="text-sm text-slate-300">{activeStage.description}</p>
            )}
          </div>

          {isAdmin && (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={busyId === activeStage.id}
                onClick={() => handleToggleStageVisibility(activeStage)}
                className="orv-btn-ghost px-2.5 py-1.5 text-xs"
              >
                {activeStage.is_visible_to_players ? (
                  <>
                    <Eye className="h-3.5 w-3.5 text-emerald-300" />
                    Visible joueurs
                  </>
                ) : (
                  <>
                    <EyeOff className="h-3.5 w-3.5 text-amber-300" />
                    Cachée joueurs
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => setEditingStage((v) => !v)}
                className="orv-btn-ghost px-2.5 py-1.5 text-xs"
              >
                <Edit3 className="h-3.5 w-3.5" />
                Éditer épreuve / image
              </button>
              {nextStage && (
                <button
                  type="button"
                  disabled={busyId === 'advance'}
                  onClick={handleAdvanceStage}
                  className="orv-btn-primary px-3 py-1.5 text-xs"
                >
                  Passer à l’épreuve suivante
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          )}
        </div>

        {editingStage && isAdmin ? (
          <div className="space-y-3 rounded-lg border border-amber-400/30 bg-amber-500/5 p-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block font-mono text-[10px] uppercase text-amber-200">
                  Titre
                </label>
                <input
                  type="text"
                  value={stageDraft.title}
                  onChange={(e) => setStageDraft((d) => ({ ...d, title: e.target.value }))}
                  className="orv-input text-xs"
                />
              </div>
              {activeStage.stage_type === 'elimination' && (
                <div>
                  <label className="mb-1 block font-mono text-[10px] uppercase text-amber-200">
                    Quota d’éliminations
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={stageDraft.target_eliminations}
                    onChange={(e) =>
                      setStageDraft((d) => ({ ...d, target_eliminations: e.target.value }))
                    }
                    className="orv-input text-xs"
                  />
                </div>
              )}
              {activeStage.stage_type === 'repechage' && (
                <div>
                  <label className="mb-1 block font-mono text-[10px] uppercase text-amber-200">
                    Quota de repêchages
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={stageDraft.target_repicks}
                    onChange={(e) =>
                      setStageDraft((d) => ({ ...d, target_repicks: e.target.value }))
                    }
                    className="orv-input text-xs"
                  />
                </div>
              )}
            </div>
            <div>
              <label className="mb-1 block font-mono text-[10px] uppercase text-amber-200">
                Résumé court
              </label>
              <input
                type="text"
                value={stageDraft.description}
                onChange={(e) => setStageDraft((d) => ({ ...d, description: e.target.value }))}
                className="orv-input text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block font-mono text-[10px] uppercase text-amber-200">
                Règles & déroulement
              </label>
              <textarea
                rows={4}
                value={stageDraft.rules_markdown}
                onChange={(e) =>
                  setStageDraft((d) => ({ ...d, rules_markdown: e.target.value }))
                }
                className="orv-input text-xs"
              />
            </div>
            <ImagePicker
              value={stageDraft.image_url}
              onChange={(url) => setStageDraft((d) => ({ ...d, image_url: url }))}
              folder="top10"
              label="Visuel de l'épreuve"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingStage(false)}
                className="orv-btn-ghost px-3 py-1 text-xs"
              >
                Annuler
              </button>
              <button
                type="button"
                disabled={busyId === 'stage-save'}
                onClick={handleSaveStage}
                className="orv-btn-primary px-3 py-1 text-xs"
              >
                {busyId === 'stage-save' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Save className="h-3.5 w-3.5" />
                )}
                Enregistrer
              </button>
            </div>
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-[260px_1fr]">
            {activeStage.stage_type !== 'presentation' && (
              <div className="overflow-hidden rounded-lg border border-sky-400/25 bg-slate-950">
                {activeStage.image_url ? (
                  <img
                    src={resolveAssetUrl(activeStage.image_url)}
                    alt={activeStage.title}
                    referrerPolicy="no-referrer"
                    className="h-44 w-full object-cover md:h-full"
                  />
                ) : (
                  <div className="flex h-36 flex-col items-center justify-center bg-gradient-to-br from-sky-950/60 to-slate-950 p-4 text-center">
                    <Users className="h-8 w-8 text-orv-cyan/50" />
                    <span className="mt-2 font-mono text-[10px] uppercase text-slate-400">
                      {activeStage.title}
                    </span>
                  </div>
                )}
              </div>
            )}
            <div
              className={`rounded-lg border border-sky-400/15 bg-slate-950/60 p-4 text-sm leading-relaxed text-slate-200 ${
                activeStage.stage_type === 'presentation' ? 'md:col-span-2' : ''
              }`}
            >
              <div className="mb-1.5 font-mono text-[10px] uppercase tracking-wider text-sky-400">
                Règles & déroulement
              </div>
              <p className="whitespace-pre-line">
                {activeStage.rules_markdown || 'Les règles détaillées seront affichées par le MJ.'}
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Corps interactif selon le type d'étape */}
      {activeStage.stage_type === 'draft_bracket' ? (
        <Top16Bracket
          tournamentId={tournament.id}
          participants={participants}
          slots={slots}
          matches={matches}
          smashLoadouts={smashLoadouts}
          profiles={profiles}
          onSelectParticipant={onSelectParticipant}
          onRefresh={onRefresh}
        />
      ) : (
        <div className="space-y-4">
          {activeStage.stage_type === 'presentation' && isAdmin && availableStudentsToAdd.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 rounded-lg border border-sky-400/20 bg-[#040a1a]/60 p-3">
              <select
                value={addStudentId}
                onChange={(e) => setAddStudentId(e.target.value)}
                className="orv-input max-w-xs text-xs"
              >
                <option value="">Ajouter un élève qualifié...</option>
                {availableStudentsToAdd.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.school_class || '—'})
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={!addStudentId || busyId === 'add-participant'}
                onClick={handleAddParticipant}
                className="orv-btn-primary px-3 py-1.5 text-xs"
              >
                <Plus className="h-3.5 w-3.5" />
                Ajouter
              </button>
            </div>
          )}

          {activeStage.stage_type === 'elimination' && isAdmin && (
            <div className="flex items-center gap-2 rounded-lg border border-amber-400/25 bg-amber-500/5 px-3 py-2 text-xs text-amber-200">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              Cliquez sur un élève pour le marquer <strong>Éliminé</strong> à cette épreuve (re-cliquez pour annuler).
            </div>
          )}

          {activeStage.stage_type === 'repechage' && canEdit && (
            <div className="space-y-3 rounded-lg border border-violet-400/35 bg-violet-500/5 p-3.5">
              <div className="flex items-center gap-2 text-xs text-emerald-200">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-300" />
                <span>
                  Cliquez sur un élève éliminé des Épreuves 1 & 2 pour le <strong>Repêcher</strong> vers le Top 16 (objectif : {activeStage.target_repicks ?? 4}), ou ajoutez un candidat <strong>hors Top 32</strong> ci-dessous.
                </span>
              </div>

              <div className="space-y-2 border-t border-violet-400/20 pt-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 font-display text-xs font-bold uppercase tracking-wider text-violet-200">
                    <UserPlus className="h-3.5 w-3.5 text-violet-300" />
                    Repêcher un candidat hors Top 32
                  </span>
                </div>

                <div className="flex flex-col gap-2 sm:flex-row">
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={lcqSearch}
                      onChange={(e) => setLcqSearch(e.target.value)}
                      placeholder="Rechercher un élève, un PNJ ou taper un nom libre..."
                      className="orv-input min-h-[40px] pl-9 text-xs"
                    />
                  </div>
                  {lcqSearch.trim() && (
                    <button
                      type="button"
                      disabled={busyId === 'lcq-add'}
                      onClick={() =>
                        handleAddLcqWildcard({
                          student_id: null,
                          npc_id: null,
                          display_name: lcqSearch.trim(),
                          school_class: 'Hors Top 32',
                          rank: null,
                          avatar_url: null,
                        })
                      }
                      className="orv-btn-ghost min-h-[40px] shrink-0 px-3 text-xs"
                    >
                      <Plus className="h-3.5 w-3.5 text-violet-300" />
                      Ajouter « {lcqSearch.trim()} »
                    </button>
                  )}
                </div>

                {(lcqCandidates.students.length > 0 || lcqCandidates.npcs.length > 0) && (
                  <div className="grid gap-1.5 sm:grid-cols-2 md:grid-cols-4">
                    {lcqCandidates.students.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        disabled={busyId === 'lcq-add'}
                        onClick={() =>
                          handleAddLcqWildcard({
                            student_id: s.id,
                            npc_id: null,
                            display_name: s.name,
                            school_class: s.school_class,
                            rank: s.rank,
                            avatar_url: s.avatar_url,
                          })
                        }
                        className="flex items-center gap-2 rounded-md border border-sky-400/25 bg-[#040a1a]/80 p-2 text-left transition hover:border-violet-400 hover:bg-violet-500/10"
                      >
                        <div className="h-8 w-8 shrink-0 overflow-hidden rounded border border-sky-400/20 bg-slate-950">
                          <PortraitImage
                            src={s.avatar_url}
                            alt={s.name}
                            className="h-full w-full object-cover"
                            iconClassName="h-3.5 w-3.5"
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="truncate font-display text-xs font-bold text-white">
                            {s.name}
                          </div>
                          <div className="truncate font-mono text-[9px] text-slate-400">
                            Élève · {s.school_class || '—'}
                            {s.rank !== null ? ` · #${s.rank}` : ''}
                          </div>
                        </div>
                        <Plus className="h-3.5 w-3.5 shrink-0 text-violet-300" />
                      </button>
                    ))}

                    {lcqCandidates.npcs.map((n) => (
                      <button
                        key={n.id}
                        type="button"
                        disabled={busyId === 'lcq-add'}
                        onClick={() =>
                          handleAddLcqWildcard({
                            student_id: null,
                            npc_id: n.id,
                            display_name: n.name,
                            school_class: n.category || 'PNJ',
                            rank: null,
                            avatar_url: n.avatar_url,
                          })
                        }
                        className="flex items-center gap-2 rounded-md border border-emerald-400/25 bg-[#040a1a]/80 p-2 text-left transition hover:border-violet-400 hover:bg-violet-500/10"
                      >
                        <div className="h-8 w-8 shrink-0 overflow-hidden rounded border border-emerald-400/20 bg-slate-950">
                          <PortraitImage
                            src={n.avatar_url}
                            alt={n.name}
                            className="h-full w-full object-cover"
                            iconClassName="h-3.5 w-3.5"
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="truncate font-display text-xs font-bold text-white">
                            {n.name}
                          </div>
                          <div className="truncate font-mono text-[9px] text-emerald-300/80">
                            PNJ · {n.category}
                          </div>
                        </div>
                        <Plus className="h-3.5 w-3.5 shrink-0 text-violet-300" />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
            {stageParticipants.map((p) => {
              const isElimThisStage = p.eliminated_at_stage_order === activeStage.stage_order;
              const isElimAnyStage = p.eliminated_at_stage_order !== null;
              const isWildcard = Boolean(p.is_lcq_wildcard);
              const isRepickedHere =
                p.repeched_at_stage_order === activeStage.stage_order || isWildcard;

              const interactiveElim = activeStage.stage_type === 'elimination' && canEdit;
              const interactiveRepick =
                activeStage.stage_type === 'repechage' && canEdit && !isWildcard;
              const canOpenSheet =
                activeStage.stage_type === 'presentation' && Boolean(onSelectParticipant);

              return (
                <div
                  key={p.id}
                  onClick={() => {
                    if (interactiveElim) handleEliminateClick(p);
                    else if (interactiveRepick) handleRepechageClick(p);
                    else if (canOpenSheet) onSelectParticipant?.(p);
                  }}
                  className={`group relative overflow-hidden rounded-lg border p-2.5 transition ${
                    interactiveElim || interactiveRepick || canOpenSheet ? 'cursor-pointer' : ''
                  } ${
                    isRepickedHere
                      ? 'border-emerald-400/70 bg-emerald-500/15 shadow-[0_0_12px_rgba(16,185,129,0.2)]'
                      : isElimThisStage || (activeStage.stage_type === 'presentation' && isElimAnyStage && !p.repeched_at_stage_order)
                        ? 'border-rose-500/50 bg-rose-950/35 opacity-65'
                        : 'border-sky-400/25 bg-[#040a1a]/80 hover:border-orv-cyan/70'
                  }`}
                >
                  <div className="relative mx-auto mb-2 aspect-square w-full overflow-hidden rounded border border-sky-400/20 bg-slate-950">
                    <PortraitImage
                      src={p.avatar_url}
                      alt={p.display_name}
                      className={`h-full w-full object-cover transition ${
                        isElimThisStage || (activeStage.stage_type === 'repechage' && !isRepickedHere)
                          ? 'grayscale'
                          : ''
                      }`}
                      fallback={
                        <div className="flex h-full w-full items-center justify-center text-sky-400/35">
                          <User className="h-8 w-8" />
                        </div>
                      }
                    />

                    {isElimThisStage && (
                      <div className="absolute inset-0 flex items-center justify-center bg-rose-950/55">
                        <UserX className="h-7 w-7 text-rose-300" />
                      </div>
                    )}
                    {isRepickedHere && (
                      <div className="absolute right-1 top-1 rounded-full bg-emerald-500 p-0.5 text-slate-950">
                        <CheckCircle2 className="h-4 w-4" />
                      </div>
                    )}
                    {busyId === p.id && (
                      <div className="absolute inset-0 flex items-center justify-center bg-black/60">
                        <Loader2 className="h-5 w-5 animate-spin text-orv-cyan" />
                      </div>
                    )}
                  </div>

                  <div
                    className={`truncate text-center font-display text-xs font-bold ${
                      isElimThisStage ? 'text-rose-200 line-through' : 'text-white'
                    }`}
                  >
                    {p.display_name}
                  </div>
                  <div className="mt-0.5 flex items-center justify-between font-mono text-[10px] text-slate-400">
                    <span className="truncate">{p.school_class || '—'}</span>
                    {p.rank !== null && <span>#{p.rank}</span>}
                  </div>

                  {activeStage.stage_type === 'presentation' && isAdmin && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleRemoveParticipant(p);
                      }}
                      title="Retirer du tournoi"
                      className="absolute right-1 top-1 rounded bg-black/70 p-1 text-rose-300 opacity-0 transition hover:bg-rose-500/30 group-hover:opacity-100"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  )}

                  {activeStage.stage_type === 'repechage' && isWildcard && canEdit && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleRemoveParticipant(p);
                      }}
                      title="Retirer ce candidat hors Top 32"
                      className="absolute left-1 top-1 rounded bg-black/75 p-1 text-rose-300 transition hover:bg-rose-500/30"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  )}

                  {activeStage.stage_type === 'elimination' && isElimThisStage && (
                    <div className="mt-1 flex items-center justify-center gap-1 font-mono text-[9px] uppercase text-rose-300">
                      <RotateCcw className="h-2.5 w-2.5" />
                      Éliminé
                    </div>
                  )}
                  {activeStage.stage_type === 'repechage' && isRepickedHere && (
                    <div className="mt-1 text-center font-mono text-[9px] uppercase text-emerald-300">
                      {isWildcard ? 'Repêché · Hors Top 32' : 'Repêché !'}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
