import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Eye,
  EyeOff,
  Info,
  Loader2,
  Radio,
  ShieldAlert,
  Swords,
  Trophy,
} from 'lucide-react';
import { CodexModal } from '../components/codex/CodexModal';
import { NpcModal } from '../components/glossary/NpcModal';
import { OrvWindow } from '../components/orv/OrvWindow';
import { StudentModal } from '../components/ranking/StudentModal';
import { buildGraphEntityRefs } from '../components/relations/EntityRelationsSection';
import { InterclasseEngine } from '../components/tournaments/InterclasseEngine';
import { NativeBracket } from '../components/tournaments/NativeBracket';
import { useAuth } from '../contexts/AuthContext';
import {
  fetchAllProfiles,
  fetchCodexEntries,
  fetchEntityRelations,
  fetchNpcs,
  fetchOrganizationMembers,
  fetchOrganizations,
  fetchStudents,
  fetchTop10Powers,
  fetchTournamentDetail,
  fetchTournamentGmNotes,
  fetchTournaments,
  subscribeTournamentRealtime,
  updateTournament,
} from '../data/dataService';
import type {
  CodexEntry,
  EntityRelation,
  Npc,
  Organization,
  OrganizationMember,
  Profile,
  Student,
  Top10Power,
  Tournament,
  TournamentDraftSlot,
  TournamentGmNotes,
  TournamentMatch,
  TournamentParticipant,
  TournamentSmashLoadout,
  TournamentStage,
  TournamentStatus,
} from '../types/database';

const STATUS_META: Record<TournamentStatus, { label: string; className: string }> = {
  completed: {
    label: 'Terminé',
    className: 'border-slate-500/40 bg-slate-800/70 text-slate-300',
  },
  ongoing: {
    label: 'En cours',
    className: 'border-emerald-400/50 bg-emerald-500/15 text-emerald-300',
  },
  upcoming: {
    label: 'À venir',
    className: 'border-amber-400/50 bg-amber-500/15 text-amber-200',
  },
};

export function TournamentsPage() {
  const { isAdmin, isPreviewMode, role, effectiveUserId } = useAuth();
  const currentUserId = effectiveUserId;
  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [subTab, setSubTab] = useState<'interactive' | 'bracket'>('interactive');

  const [stages, setStages] = useState<TournamentStage[]>([]);
  const [participants, setParticipants] = useState<TournamentParticipant[]>([]);
  const [slots, setSlots] = useState<TournamentDraftSlot[]>([]);
  const [matches, setMatches] = useState<TournamentMatch[]>([]);
  const [smashLoadouts, setSmashLoadouts] = useState<TournamentSmashLoadout[]>([]);
  const [gmNotes, setGmNotes] = useState<TournamentGmNotes | null>(null);

  // Données partagées pour ouvrir directement les fiches élèves/PNJ depuis un arbre
  const [students, setStudents] = useState<Student[]>([]);
  const [npcs, setNpcs] = useState<Npc[]>([]);
  const [powers, setPowers] = useState<Top10Power[]>([]);
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [orgMembers, setOrgMembers] = useState<OrganizationMember[]>([]);
  const [codex, setCodex] = useState<CodexEntry[]>([]);
  const [relations, setRelations] = useState<EntityRelation[]>([]);
  const [profiles, setProfiles] = useState<Profile[]>([]);

  // Modales personnage cliqué depuis un tournoi
  const [activeStudent, setActiveStudent] = useState<Student | null>(null);
  const [activeNpc, setActiveNpc] = useState<Npc | null>(null);
  const [codexTargetStudent, setCodexTargetStudent] = useState<Student | null>(null);

  const [loading, setLoading] = useState(true);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [busyTournamentId, setBusyTournamentId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadList = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [list, stuList, npcList, top10List, orgList, memberList, codexList, relList] =
        await Promise.all([
          fetchTournaments(isAdmin),
          fetchStudents(),
          fetchNpcs(isAdmin, currentUserId),
          fetchTop10Powers(),
          fetchOrganizations(isAdmin, currentUserId),
          fetchOrganizationMembers(isAdmin, currentUserId),
          fetchCodexEntries(role, currentUserId),
          fetchEntityRelations(isAdmin, currentUserId),
        ]);
      setTournaments(list);
      setStudents(stuList);
      setNpcs(npcList);
      setPowers(top10List);
      setOrganizations(orgList);
      setOrgMembers(memberList);
      setCodex(codexList);
      setRelations(relList);
      setSelectedId((prev) => {
        if (prev && list.some((t) => t.id === prev)) return prev;
        const ongoing = list.find((t) => t.is_interactive) ?? list[0];
        return ongoing?.id ?? null;
      });
      if (isAdmin) {
        fetchAllProfiles().then(setProfiles).catch(() => { });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur de chargement des tournois.');
    } finally {
      setLoading(false);
    }
  }, [isAdmin, role, currentUserId]);

  useEffect(() => {
    loadList();
  }, [loadList]);

  const selectedTournament = tournaments.find((t) => t.id === selectedId) ?? null;

  const loadDetail = useCallback(async () => {
    if (!selectedTournament) return;
    setLoadingDetail(true);
    try {
      const detail = await fetchTournamentDetail(selectedTournament.id, isAdmin);
      setStages(detail.stages);
      setParticipants(detail.participants);
      setSlots(detail.slots);
      setMatches(detail.matches);
      setSmashLoadouts(detail.smashLoadouts);

      if (isAdmin && !isPreviewMode) {
        fetchTournamentGmNotes(selectedTournament.id)
          .then(setGmNotes)
          .catch(() => setGmNotes(null));
      } else {
        setGmNotes(null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur de chargement des détails.');
    } finally {
      setLoadingDetail(false);
    }
  }, [selectedTournament, isAdmin, isPreviewMode]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  useEffect(() => {
    return subscribeTournamentRealtime(() => {
      fetchTournaments(isAdmin).then(setTournaments).catch(() => { });
      loadDetail();
    });
  }, [isAdmin, loadDetail]);

  const entities = useMemo(
    () => buildGraphEntityRefs(students, npcs, powers, organizations),
    [students, npcs, powers, organizations],
  );

  const npcCategories = useMemo(
    () => [...new Set(npcs.map((n) => n.category))].sort((a, b) => a.localeCompare(b)),
    [npcs],
  );

  const handleToggleTournamentVisibility = async (t: Tournament) => {
    if (!isAdmin) return;
    setBusyTournamentId(t.id);
    setError(null);
    try {
      const updated = await updateTournament(t.id, {
        is_visible_to_players: !t.is_visible_to_players,
      });
      setTournaments((prev) => prev.map((x) => (x.id === updated.id ? updated : x)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible de modifier la visibilité.');
    } finally {
      setBusyTournamentId(null);
    }
  };

  const handleChangeTournamentStatus = async (t: Tournament, status: TournamentStatus) => {
    if (!isAdmin) return;
    setBusyTournamentId(t.id);
    setError(null);
    try {
      const updated = await updateTournament(t.id, { status });
      setTournaments((prev) => prev.map((x) => (x.id === updated.id ? updated : x)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible de modifier le statut.');
    } finally {
      setBusyTournamentId(null);
    }
  };

  const handleSelectParticipant = (p: TournamentParticipant) => {
    // Anti-spoiler strict : le nom historique "Rael Leukos" ne doit jamais ouvrir Illisio ni un PNJ caché
    if (!p.student_id && !p.npc_id && /^rael\s+leukos$/i.test(p.display_name.trim()) && !isAdmin) {
      return;
    }
    if (p.student_id) {
      const stu = students.find((s) => s.id === p.student_id);
      if (stu) {
        setActiveStudent(stu);
        return;
      }
    }
    if (p.npc_id) {
      const npc = npcs.find((n) => n.id === p.npc_id);
      if (npc) {
        setActiveNpc(npc);
        return;
      }
    }
    if (/^rael\s+leukos$/i.test(p.display_name.trim())) {
      return;
    }
    // Fallback par correspondance de nom
    const norm = p.display_name.trim().toLowerCase();
    const stuByName = students.find((s) => s.name.trim().toLowerCase() === norm);
    if (stuByName) {
      setActiveStudent(stuByName);
      return;
    }
    const npcByName = npcs.find((n) => n.name.trim().toLowerCase() === norm);
    if (npcByName) {
      setActiveNpc(npcByName);
    }
  };

  return (
    <div className="space-y-6">
      <OrvWindow
        title="Tournois & Arènes"
        subtitle="Arbres natifs ORV — Championnats de Shining Diamond et du Continent"
        headerRight={
          <span className="inline-flex items-center gap-1.5 rounded border border-emerald-400/35 bg-emerald-500/10 px-2.5 py-1 font-mono text-[11px] text-emerald-300">
            <Radio className="h-3 w-3 animate-pulse" />
            {isPreviewMode ? 'Aperçu local' : 'Sync Realtime'}
          </span>
        }
      >
        {loading ? (
          <div className="flex items-center gap-2 py-4 text-sm text-sky-300">
            <Loader2 className="h-4 w-4 animate-spin" />
            Chargement des tournois...
          </div>
        ) : tournaments.length === 0 ? (
          <p className="py-4 text-sm text-slate-400">
            Aucun tournoi n’est actuellement visible aux joueurs.
          </p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {tournaments.map((t) => {
              const active = t.id === selectedId;
              const badge = STATUS_META[t.status] ?? STATUS_META.upcoming;
              return (
                <div
                  key={t.id}
                  className={`flex flex-col justify-between rounded-lg border p-3.5 text-left transition ${active
                    ? 'border-orv-cyan bg-orv-cyan/15 shadow-[0_0_16px_rgba(0,210,255,0.22)]'
                    : !t.is_visible_to_players
                      ? 'border-amber-400/40 bg-amber-500/5 hover:border-amber-300'
                      : 'border-sky-400/20 bg-[#040a1a]/70 hover:border-sky-400/55'
                    }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedId(t.id);
                      setSubTab('interactive');
                    }}
                    className="text-left"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`rounded border px-2 py-0.5 font-mono text-[10px] font-bold uppercase ${badge.className}`}
                      >
                        {badge.label}
                      </span>
                      {t.is_interactive ? (
                        <Swords className="h-4 w-4 text-orv-cyan" />
                      ) : (
                        <Trophy className="h-4 w-4 text-amber-300/70" />
                      )}
                    </div>
                    <div className="mt-2.5">
                      <div className="font-display text-base font-bold text-white">{t.title}</div>
                      {t.subtitle && (
                        <div className="mt-0.5 font-mono text-[11px] text-slate-400">
                          {t.subtitle}
                        </div>
                      )}
                    </div>
                  </button>

                  {isAdmin && (
                    <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-sky-400/15 pt-2">
                      <button
                        type="button"
                        disabled={busyTournamentId === t.id}
                        onClick={() => handleToggleTournamentVisibility(t)}
                        className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 font-mono text-[10px] transition ${t.is_visible_to_players
                          ? 'border-emerald-400/40 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20'
                          : 'border-amber-400/45 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25'
                          }`}
                      >
                        {t.is_visible_to_players ? (
                          <>
                            <Eye className="h-3 w-3" />
                            Visible
                          </>
                        ) : (
                          <>
                            <EyeOff className="h-3 w-3" />
                            Masqué
                          </>
                        )}
                      </button>

                      <select
                        value={t.status}
                        disabled={busyTournamentId === t.id}
                        onChange={(e) =>
                          handleChangeTournamentStatus(t, e.target.value as TournamentStatus)
                        }
                        className="rounded border border-sky-400/25 bg-[#040a1a] px-1.5 py-0.5 font-mono text-[10px] text-slate-200"
                      >
                        <option value="upcoming">À venir</option>
                        <option value="ongoing">En cours</option>
                        <option value="completed">Terminé</option>
                      </select>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </OrvWindow>

      {error && (
        <OrvWindow title="Erreur Système" variant="crimson">
          <p className="text-sm text-rose-200">{error}</p>
        </OrvWindow>
      )}

      {selectedTournament && (
        <OrvWindow
          title={selectedTournament.title}
          subtitle={selectedTournament.subtitle || undefined}
          variant={selectedTournament.status === 'upcoming' ? 'gold' : 'cyan'}
          headerRight={
            selectedTournament.is_interactive ? (
              <div className="flex rounded-md border border-sky-400/25 bg-[#040a1a] p-1 text-xs">
                <button
                  type="button"
                  onClick={() => setSubTab('interactive')}
                  className={`rounded px-3 py-1 font-display font-semibold transition ${subTab === 'interactive'
                    ? 'bg-orv-cyan/20 text-cyan-100'
                    : 'text-slate-400 hover:text-white'
                    }`}
                >
                  Mode Interactif
                </button>
                <button
                  type="button"
                  onClick={() => setSubTab('bracket')}
                  className={`rounded px-3 py-1 font-display font-semibold transition ${subTab === 'bracket'
                    ? 'bg-orv-cyan/20 text-cyan-100'
                    : 'text-slate-400 hover:text-white'
                    }`}
                >
                  Arbre Top 16
                </button>
              </div>
            ) : undefined
          }
        >
          <div className="space-y-5">
            {isAdmin && !selectedTournament.is_visible_to_players && (
              <div className="flex items-center gap-2 rounded-lg border border-amber-400/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
                <EyeOff className="h-4 w-4 shrink-0" />
                Ce tournoi est actuellement <strong>masqué aux joueurs</strong> (visible uniquement
                par le MJ). Activez le bouton <strong>Visible</strong> sur sa carte pour le publier.
              </div>
            )}

            {selectedTournament.description && (
              <p className="text-sm leading-relaxed text-slate-300">
                {selectedTournament.description}
              </p>
            )}

            {selectedTournament.official_note && (
              <div className="flex items-start gap-2.5 rounded-lg border border-amber-400/40 bg-amber-500/10 p-3.5 text-sm text-amber-100">
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
                <div>
                  <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-amber-300">
                    Note officielle
                  </div>
                  <p className="mt-0.5 leading-relaxed">{selectedTournament.official_note}</p>
                </div>
              </div>
            )}

            {loadingDetail ? (
              <div className="flex items-center justify-center py-12 text-sky-300">
                <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                Chargement des données du tournoi...
              </div>
            ) : selectedTournament.is_interactive && subTab === 'interactive' ? (
              <InterclasseEngine
                tournament={selectedTournament}
                stages={stages}
                participants={participants}
                slots={slots}
                matches={matches}
                students={students}
                npcs={npcs}
                smashLoadouts={smashLoadouts}
                profiles={profiles}
                onSelectParticipant={handleSelectParticipant}
                onRefresh={() => {
                  fetchTournaments(isAdmin).then(setTournaments).catch(() => { });
                  loadDetail();
                }}
              />
            ) : (
              <NativeBracket
                title={selectedTournament.title}
                participants={participants}
                matches={matches}
                slots={slots}
                onSelectParticipant={handleSelectParticipant}
                onRefresh={loadDetail}
              />
            )}

            {isAdmin && gmNotes?.secret_notes && (
              <div className="rounded-lg border border-amber-400/40 bg-amber-500/5 p-4">
                <div className="mb-2 flex items-center gap-2 font-display text-xs font-bold uppercase tracking-wider text-amber-300">
                  <ShieldAlert className="h-4 w-4" />
                  Notes secrètes MJ (tournament_gm_notes)
                </div>
                <p className="whitespace-pre-line text-xs leading-relaxed text-amber-100/90">
                  {gmNotes.secret_notes}
                </p>
              </div>
            )}
          </div>
        </OrvWindow>
      )}

      {/* Modales fiches personnages ouvertes depuis l'arbre */}
      <StudentModal
        open={activeStudent !== null}
        student={activeStudent}
        linkedCodex={activeStudent ? codex.filter((c) => c.student_id === activeStudent.id) : []}
        relations={relations}
        entities={entities}
        organizations={organizations}
        orgMembers={orgMembers}
        onClose={() => setActiveStudent(null)}
        onSaved={(saved) => {
          setActiveStudent(saved);
          loadList();
        }}
        onDeleted={() => {
          setActiveStudent(null);
          loadList();
        }}
        onCreateCodexForStudent={(stu) => setCodexTargetStudent(stu)}
        onRelationsRefresh={loadList}
      />

      <NpcModal
        open={activeNpc !== null}
        npc={activeNpc}
        categories={npcCategories}
        relations={relations}
        entities={entities}
        organizations={organizations}
        orgMembers={orgMembers}
        onClose={() => setActiveNpc(null)}
        onSaved={(saved) => {
          setActiveNpc(saved);
          loadList();
        }}
        onDeleted={() => {
          setActiveNpc(null);
          loadList();
        }}
        onRelationsRefresh={loadList}
      />

      <CodexModal
        open={codexTargetStudent !== null}
        entry={null}
        students={students}
        powers={powers}
        npcs={npcs}
        defaultStudentId={codexTargetStudent?.id ?? null}
        onClose={() => setCodexTargetStudent(null)}
        onSaved={loadList}
      />
    </div>
  );
}
