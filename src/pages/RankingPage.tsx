import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  BookOpen,
  CheckCircle2,
  Filter,
  Loader2,
  Plus,
  Search,
  Sparkles,
  Trophy,
} from 'lucide-react';
import { CodexModal } from '../components/codex/CodexModal';
import { ClassBadge, RankBadge } from '../components/orv/Badges';
import { OrvWindow } from '../components/orv/OrvWindow';
import { PortraitImage } from '../components/orv/PortraitImage';
import { StudentModal } from '../components/ranking/StudentModal';
import { buildGraphEntityRefs } from '../components/relations/EntityRelationsSection';
import { useAuth } from '../contexts/AuthContext';
import {
  fetchCodexEntries,
  fetchEntityRelations,
  fetchNpcs,
  fetchOrganizationMembers,
  fetchOrganizations,
  fetchStudents,
  fetchTop10Powers,
  subscribeStudentsRealtime,
} from '../data/dataService';
import type {
  CodexEntry,
  EntityRelation,
  Npc,
  Organization,
  OrganizationMember,
  Student,
  Top10Power,
} from '../types/database';

type ScopeMode = 'top100' | 'all' | 'unranked';
type DeityFilter = 'all' | 'unknown' | 'known' | 'confirmed' | 'Majeur' | 'Mineur' | 'Aucun';

export function RankingPage() {
  const { isAuthenticated, isAdmin, isViewingAs, role, effectiveUserId } = useAuth();
  const currentUserId = effectiveUserId;
  const [searchParams, setSearchParams] = useSearchParams();

  const [students, setStudents] = useState<Student[]>([]);
  const [npcs, setNpcs] = useState<Npc[]>([]);
  const [codex, setCodex] = useState<CodexEntry[]>([]);
  const [powers, setPowers] = useState<Top10Power[]>([]);
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [orgMembers, setOrgMembers] = useState<OrganizationMember[]>([]);
  const [relations, setRelations] = useState<EntityRelation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filtres (uniquement sur les champs publics)
  const [scope, setScope] = useState<ScopeMode>('top100');
  const [showEmptySlots, setShowEmptySlots] = useState(false);
  const [search, setSearch] = useState('');
  const [classFilter, setClassFilter] = useState('ALL');
  const [raceFilter, setRaceFilter] = useState('ALL');
  const [deityFilter, setDeityFilter] = useState<DeityFilter>('all');

  // Modales
  const [selectedStudent, setSelectedStudent] = useState<Student | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [createInitialRank, setCreateInitialRank] = useState<number | null>(null);
  const [codexTargetStudent, setCodexTargetStudent] = useState<Student | null>(null);
  const [codexModalOpen, setCodexModalOpen] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [stuList, npcList, codexList, top10List, orgList, memberList, relList] =
        await Promise.all([
          fetchStudents(),
          fetchNpcs(isAdmin, currentUserId),
          fetchCodexEntries(role, currentUserId),
          fetchTop10Powers(),
          fetchOrganizations(isAdmin, currentUserId),
          fetchOrganizationMembers(isAdmin, currentUserId),
          fetchEntityRelations(isAdmin, currentUserId),
        ]);
      setStudents(stuList);
      setNpcs(npcList);
      setCodex(codexList);
      setPowers(top10List);
      setOrganizations(orgList);
      setOrgMembers(memberList);
      setRelations(relList);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur de chargement du classement.');
    } finally {
      setLoading(false);
    }
  }, [role, isAdmin, currentUserId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    return subscribeStudentsRealtime(() => {
      loadData();
    });
  }, [loadData]);

  // Ouverture directe via ?student=<id>
  useEffect(() => {
    const targetId = searchParams.get('student');
    if (!targetId || students.length === 0) return;
    const found = students.find((s) => s.id === targetId);
    if (found) {
      setSelectedStudent(found);
      setCreateInitialRank(null);
      setModalOpen(true);
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, setSearchParams, students]);

  const entities = useMemo(
    () => buildGraphEntityRefs(students, npcs, powers, organizations),
    [students, npcs, powers, organizations],
  );

  const rankCounts = useMemo(() => {
    const counts = new Map<number, number>();
    students.forEach((s) => {
      if (s.rank !== null) counts.set(s.rank, (counts.get(s.rank) ?? 0) + 1);
    });
    return counts;
  }, [students]);

  const codexCountByStudent = useMemo(() => {
    const map = new Map<string, number>();
    codex.forEach((c) => {
      if (c.student_id) map.set(c.student_id, (map.get(c.student_id) ?? 0) + 1);
    });
    return map;
  }, [codex]);

  const classOptions = useMemo(() => {
    const set = new Set<string>();
    students.forEach((s) => {
      if (s.school_class) set.add(s.school_class);
    });
    return [...set].sort();
  }, [students]);

  const raceOptions = useMemo(() => {
    const set = new Set<string>();
    students.forEach((s) => {
      if (s.race) set.add(s.race);
    });
    return [...set].sort((a, b) => a.localeCompare(b));
  }, [students]);

  const filteredStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return students
      .filter((s) => {
        if (scope === 'top100') {
          if (s.rank === null || s.rank > 100) return false;
        } else if (scope === 'unranked') {
          if (s.rank !== null) return false;
        }

        if (classFilter !== 'ALL' && s.school_class !== classFilter) return false;
        if (raceFilter === 'UNKNOWN' && s.race) return false;
        if (raceFilter !== 'ALL' && raceFilter !== 'UNKNOWN' && s.race !== raceFilter) return false;

        // Filtre strictement basé sur les champs publics (jamais sur gm_deity)
        const hasPublicDeity = Boolean(s.deity) || s.deity_tier === 'Aucun';
        if (deityFilter === 'unknown' && hasPublicDeity) return false;
        if (deityFilter === 'known' && !s.deity) return false;
        if (deityFilter === 'confirmed' && !s.deity_confirmed) return false;
        if (deityFilter === 'Majeur' && s.deity_tier !== 'Majeur') return false;
        if (deityFilter === 'Mineur' && s.deity_tier !== 'Mineur') return false;
        if (deityFilter === 'Aucun' && s.deity_tier !== 'Aucun') return false;

        if (q) {
          const haystack = [
            s.name,
            s.school_class,
            s.race,
            s.deity,
            s.role_title,
            ...(s.tags || []),
            s.rank !== null ? `#${s.rank}` : '',
          ]
            .filter(Boolean)
            .join(' ')
            .toLowerCase();
          if (!haystack.includes(q)) return false;
        }

        return true;
      })
      .sort((a, b) => {
        if (a.rank === null && b.rank === null) return a.name.localeCompare(b.name);
        if (a.rank === null) return 1;
        if (b.rank === null) return -1;
        if (a.rank !== b.rank) return a.rank - b.rank;
        return a.name.localeCompare(b.name);
      });
  }, [students, scope, classFilter, raceFilter, deityFilter, search]);

  const slotRows = useMemo(() => {
    if (!showEmptySlots || scope !== 'top100') return null;
    const byRank = new Map<number, Student[]>();
    filteredStudents.forEach((s) => {
      if (s.rank !== null && s.rank >= 0 && s.rank <= 100) {
        const arr = byRank.get(s.rank) ?? [];
        arr.push(s);
        byRank.set(s.rank, arr);
      }
    });

    const hasActiveFilter =
      search.trim() !== '' || classFilter !== 'ALL' || raceFilter !== 'ALL' || deityFilter !== 'all';

    const slots: { rank: number; occupants: Student[] }[] = [];
    if (byRank.has(0)) {
      slots.push({ rank: 0, occupants: byRank.get(0)! });
    }
    for (let r = 1; r <= 100; r++) {
      const occupants = byRank.get(r) ?? [];
      if (hasActiveFilter && occupants.length === 0) continue;
      slots.push({ rank: r, occupants });
    }
    return slots;
  }, [showEmptySlots, scope, filteredStudents, search, classFilter, raceFilter, deityFilter]);

  const openStudent = (s: Student) => {
    setSelectedStudent(s);
    setCreateInitialRank(null);
    setModalOpen(true);
  };

  const openCreateStudent = (rank: number | null = null) => {
    setSelectedStudent(null);
    setCreateInitialRank(rank);
    setModalOpen(true);
  };

  const statsSummary = useMemo(() => {
    const top100Count = students.filter((s) => s.rank !== null && s.rank <= 100).length;
    const unrankedCount = students.filter((s) => s.rank === null).length;
    return { total: students.length, top100Count, unrankedCount };
  }, [students]);

  const renderDeityLine = (s: Student) => {
    if (s.deity) {
      return (
        <span className="flex items-center gap-1.5 truncate">
          <span className="truncate text-sky-200">
            {s.deity}
            {s.deity_tier ? ` (${s.deity_tier})` : ''}
          </span>
          {s.deity_confirmed ? (
            <span title="Confirmée par le MJ" className="inline-flex shrink-0">
              <CheckCircle2 className="h-3 w-3 text-emerald-400" />
            </span>
          ) : (
            <span className="shrink-0 rounded border border-amber-400/40 bg-amber-500/10 px-1 font-mono text-[9px] text-amber-200">
              Supposée
            </span>
          )}
        </span>
      );
    }
    if (s.deity_tier === 'Aucun') {
      return <span className="text-slate-300">Sans divinité</span>;
    }
    return <span className="italic text-slate-400">Divinité inconnue</span>;
  };

  return (
    <div className="space-y-6">
      <OrvWindow
        title="Classement de l’Académie"
        subtitle="Shining Diamond · Top 1 à 100"
        headerRight={
          isAuthenticated && !isViewingAs && (
            <button
              type="button"
              onClick={() => openCreateStudent(null)}
              className="orv-btn-primary px-3 py-1.5 text-xs"
            >
              <Plus className="h-3.5 w-3.5" />
              Ajouter un élève
            </button>
          )
        }
      >
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setScope('top100')}
              className={`rounded-md border px-3 py-1.5 font-display text-xs font-bold uppercase tracking-wider transition ${scope === 'top100'
                ? 'border-orv-cyan bg-orv-cyan/20 text-cyan-100 shadow-[0_0_12px_rgba(0,210,255,0.2)]'
                : 'border-sky-400/20 bg-slate-900/60 text-slate-300 hover:border-sky-400/50'
                }`}
            >
              Top 100 ({statsSummary.top100Count})
            </button>
            <button
              type="button"
              onClick={() => {
                setScope('all');
                setShowEmptySlots(false);
              }}
              className={`rounded-md border px-3 py-1.5 font-display text-xs font-bold uppercase tracking-wider transition ${scope === 'all'
                ? 'border-orv-cyan bg-orv-cyan/20 text-cyan-100 shadow-[0_0_12px_rgba(0,210,255,0.2)]'
                : 'border-sky-400/20 bg-slate-900/60 text-slate-300 hover:border-sky-400/50'
                }`}
            >
              Tous ({statsSummary.total})
            </button>
            <button
              type="button"
              onClick={() => {
                setScope('unranked');
                setShowEmptySlots(false);
              }}
              className={`rounded-md border px-3 py-1.5 font-display text-xs font-bold uppercase tracking-wider transition ${scope === 'unranked'
                ? 'border-orv-cyan bg-orv-cyan/20 text-cyan-100 shadow-[0_0_12px_rgba(0,210,255,0.2)]'
                : 'border-sky-400/20 bg-slate-900/60 text-slate-300 hover:border-sky-400/50'
                }`}
            >
              Non classés ({statsSummary.unrankedCount})
            </button>
          </div>

          {scope === 'top100' && (
            <label className="flex cursor-pointer items-center gap-2 rounded-md border border-sky-400/20 bg-[#040a1a]/70 px-3 py-1.5 text-xs text-slate-300">
              <input
                type="checkbox"
                checked={showEmptySlots}
                onChange={(e) => setShowEmptySlots(e.target.checked)}
                className="accent-cyan-400"
              />
              Afficher les rangs vacants (1–100)
            </label>
          )}
        </div>

        <div className="grid gap-3 md:grid-cols-4">
          <div className="relative md:col-span-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-sky-400/70" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Nom, divinité connue, #rang..."
              className="orv-input pl-9"
            />
          </div>

          <div className="relative">
            <Filter className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-sky-400/70" />
            <select
              value={classFilter}
              onChange={(e) => setClassFilter(e.target.value)}
              className="orv-input pl-8"
            >
              <option value="ALL">Toutes les classes</option>
              {classOptions.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div>
            <select
              value={raceFilter}
              onChange={(e) => setRaceFilter(e.target.value)}
              className="orv-input"
            >
              <option value="ALL">Toutes les races</option>
              <option value="UNKNOWN">Inconnue</option>
              {raceOptions.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>

          <div>
            <select
              value={deityFilter}
              onChange={(e) => setDeityFilter(e.target.value as DeityFilter)}
              className="orv-input"
            >
              <option value="all">Toutes divinités (public)</option>
              <option value="unknown">Divinité inconnue</option>
              <option value="known">Divinité renseignée</option>
              <option value="confirmed">Confirmée par le MJ</option>
              <option value="Majeur">Dieu Majeur</option>
              <option value="Mineur">Dieu Mineur</option>
              <option value="Aucun">Sans divinité</option>
            </select>
          </div>
        </div>
      </OrvWindow>

      {error && (
        <OrvWindow title="Erreur Système" variant="crimson">
          <p className="text-sm text-rose-200">{error}</p>
        </OrvWindow>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-16 text-sky-300">
          <Loader2 className="mr-2 h-5 w-5 animate-spin" />
          Synchronisation des registres de Shining Diamond...
        </div>
      ) : slotRows ? (
        <div className="space-y-2">
          {slotRows.map(({ rank, occupants }) =>
            occupants.length > 0 ? (
              occupants.map((student) => {
                const isTie = (rankCounts.get(rank) ?? 0) > 1;
                const linkedCount = codexCountByStudent.get(student.id) ?? 0;
                return (
                  <button
                    key={student.id}
                    type="button"
                    onClick={() => openStudent(student)}
                    className="orv-window flex w-full flex-wrap items-center justify-between gap-3 rounded-lg px-4 py-3 text-left transition hover:border-orv-cyan/70 hover:bg-sky-500/10"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <RankBadge rank={student.rank} isTie={isTie} />
                      <div className="h-10 w-10 shrink-0 overflow-hidden rounded border border-sky-400/30 bg-[#040a1a]">
                        <PortraitImage
                          src={student.avatar_url}
                          alt={student.name}
                          className="h-full w-full object-cover"
                          iconClassName="h-5 w-5"
                        />
                      </div>
                      <div className="min-w-0">
                        <div className="truncate font-display text-base font-bold text-white">
                          {student.name}
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                          <span className="inline-flex items-center gap-1">
                            {student.race || 'Inconnue'}
                            {student.race && !student.race_confirmed && (
                              <span className="rounded border border-violet-400/40 bg-violet-500/15 px-1 py-0 font-mono text-[9px] uppercase text-violet-200">
                                Supposée
                              </span>
                            )}
                          </span>
                          <span>·</span>
                          {renderDeityLine(student)}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      {linkedCount > 0 && (
                        <span className="inline-flex items-center gap-1 rounded border border-sky-400/30 bg-sky-500/10 px-2 py-0.5 font-mono text-[11px] text-sky-200">
                          <BookOpen className="h-3 w-3" />
                          {linkedCount}
                        </span>
                      )}
                      <ClassBadge schoolClass={student.school_class} />
                    </div>
                  </button>
                );
              })
            ) : (
              <div
                key={`empty-${rank}`}
                className="flex items-center justify-between rounded-lg border border-dashed border-sky-400/20 bg-[#040a1a]/45 px-4 py-2.5 text-xs text-slate-500"
              >
                <div className="flex items-center gap-3">
                  <RankBadge rank={rank} />
                  <span className="font-mono uppercase tracking-wider">
                    Emplacement non recensé
                  </span>
                </div>
                {isAuthenticated && (
                  <button
                    type="button"
                    onClick={() => openCreateStudent(rank)}
                    className="rounded border border-sky-400/25 px-2.5 py-1 font-display text-xs text-sky-300 transition hover:border-orv-cyan hover:text-white"
                  >
                    + Assigner
                  </button>
                )}
              </div>
            ),
          )}
        </div>
      ) : filteredStudents.length === 0 ? (
        <OrvWindow title="Aucun Résultat">
          <p className="text-sm text-slate-400">
            Aucun élève ne correspond aux filtres sélectionnés.
          </p>
        </OrvWindow>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filteredStudents.map((student) => {
            const isTie = student.rank !== null && (rankCounts.get(student.rank) ?? 0) > 1;
            const linkedCount = codexCountByStudent.get(student.id) ?? 0;

            return (
              <button
                key={student.id}
                type="button"
                onClick={() => openStudent(student)}
                className="orv-window group flex flex-col justify-between rounded-lg p-4 text-left transition duration-200 hover:-translate-y-0.5 hover:border-orv-cyan/75"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <RankBadge rank={student.rank} isTie={isTie} />
                    <ClassBadge schoolClass={student.school_class} />
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="h-14 w-14 shrink-0 overflow-hidden rounded-md border border-sky-400/30 bg-[#040a1a] transition group-hover:border-orv-cyan/70">
                      <PortraitImage
                        src={student.avatar_url}
                        alt={student.name}
                        className="h-full w-full object-cover"
                        iconClassName="h-6 w-6"
                      />
                    </div>
                    <div className="min-w-0">
                      <h3 className="truncate font-display text-lg font-bold tracking-wide text-white group-hover:text-orv-cyan">
                        {student.name}
                      </h3>
                      <p className="flex items-center gap-1 truncate text-xs text-slate-400">
                        <span className="truncate">{student.race || 'Inconnue'}</span>
                        {student.race && !student.race_confirmed && (
                          <span className="shrink-0 rounded border border-violet-400/40 bg-violet-500/15 px-1 py-0 font-mono text-[9px] uppercase text-violet-200">
                            Supposée
                          </span>
                        )}
                      </p>
                    </div>
                  </div>

                  <div className="rounded border border-sky-400/15 bg-[#040a1a]/65 px-2.5 py-2 text-xs">
                    <div className="flex items-center gap-1.5 text-slate-300">
                      <Sparkles className="h-3.5 w-3.5 shrink-0 text-sky-400" />
                      {renderDeityLine(student)}
                    </div>
                  </div>
                </div>

                <div className="mt-3 flex items-center justify-between border-t border-sky-400/15 pt-2.5 text-[11px] text-slate-400">
                  <span className="flex items-center gap-1 font-mono">
                    <Trophy className="h-3 w-3 text-orv-sky" />
                    {student.initial_score !== null ? `Indice ${student.initial_score}` : 'Fiche ouverte'}
                  </span>
                  {linkedCount > 0 && (
                    <span className="inline-flex items-center gap-1 font-mono text-sky-300">
                      <BookOpen className="h-3 w-3" />
                      {linkedCount} note{linkedCount > 1 ? 's' : ''}
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      )}

      <StudentModal
        open={modalOpen}
        student={selectedStudent}
        initialRank={createInitialRank}
        isTie={
          selectedStudent?.rank !== null && selectedStudent?.rank !== undefined
            ? (rankCounts.get(selectedStudent.rank) ?? 0) > 1
            : false
        }
        linkedCodex={
          selectedStudent ? codex.filter((c) => c.student_id === selectedStudent.id) : []
        }
        relations={relations}
        entities={entities}
        organizations={organizations}
        orgMembers={orgMembers}
        onClose={() => setModalOpen(false)}
        onSaved={(saved) => {
          setSelectedStudent(saved);
          loadData();
        }}
        onDeleted={() => {
          setSelectedStudent(null);
          loadData();
        }}
        onCreateCodexForStudent={(stu) => {
          setCodexTargetStudent(stu);
          setCodexModalOpen(true);
        }}
        onRelationsRefresh={() => loadData()}
      />

      <CodexModal
        open={codexModalOpen}
        entry={null}
        students={students}
        powers={powers}
        defaultStudentId={codexTargetStudent?.id ?? null}
        onClose={() => setCodexModalOpen(false)}
        onSaved={() => loadData()}
      />
    </div>
  );
}
