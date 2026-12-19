import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Building2,
  Crown,
  Eye,
  EyeOff,
  GraduationCap,
  Layers,
  Loader2,
  Network,
  Plus,
  Search,
  Users,
} from 'lucide-react';
import { NpcModal } from '../components/glossary/NpcModal';
import { OrganizationModal } from '../components/glossary/OrganizationModal';
import { RelationsGraph } from '../components/glossary/RelationsGraph';
import { ClassBadge, RankBadge } from '../components/orv/Badges';
import { OrvWindow } from '../components/orv/OrvWindow';
import { PortraitImage } from '../components/orv/PortraitImage';
import { buildGraphEntityRefs } from '../components/relations/EntityRelationsSection';
import { useAuth } from '../contexts/AuthContext';
import {
  fetchAllProfiles,
  fetchEntityRelations,
  fetchNpcs,
  fetchOrganizationMembers,
  fetchOrganizations,
  fetchStudents,
  fetchTop10Powers,
  subscribeNpcsRealtime,
  subscribeOrganizationsRealtime,
  toggleNpcReveal,
  toggleOrganizationReveal,
} from '../data/dataService';
import type {
  EntityRelation,
  Npc,
  NpcStatus,
  Organization,
  OrganizationMember,
  Profile,
  Student,
  Top10Power,
} from '../types/database';

type DirectoryFilter = 'all' | 'npc' | 'student' | 'power' | 'organization';

type DirectoryItem =
  | { kind: 'npc'; data: Npc; searchText: string; sortName: string }
  | { kind: 'student'; data: Student; searchText: string; sortName: string }
  | { kind: 'power'; data: Top10Power; searchText: string; sortName: string }
  | { kind: 'organization'; data: Organization; searchText: string; sortName: string };

export function GlossaryPage() {
  const { isAuthenticated, isAdmin, isViewingAs, effectiveUserId } = useAuth();
  const currentUserId = effectiveUserId;
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const initialTab = searchParams.get('tab') === 'graph' ? 'graph' : 'directory';
  const [tab, setTab] = useState<'directory' | 'graph'>(initialTab);
  const [focusKey, setFocusKey] = useState<string | null>(searchParams.get('focus'));

  const [npcs, setNpcs] = useState<Npc[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [powers, setPowers] = useState<Top10Power[]>([]);
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [orgMembers, setOrgMembers] = useState<OrganizationMember[]>([]);
  const [relations, setRelations] = useState<EntityRelation[]>([]);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filtres Annuaire Unifié
  const [dirFilter, setDirFilter] = useState<DirectoryFilter>('all');
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | NpcStatus>('ALL');
  const [revealFilter, setRevealFilter] = useState<'ALL' | 'revealed' | 'hidden'>('ALL');
  const [portraitFilter, setPortraitFilter] = useState<'ALL' | 'with' | 'without'>('ALL');

  // Modales
  const [selectedNpc, setSelectedNpc] = useState<Npc | null>(null);
  const [npcModalOpen, setNpcModalOpen] = useState(false);
  const [selectedOrg, setSelectedOrg] = useState<Organization | null>(null);
  const [orgModalOpen, setOrgModalOpen] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [npcList, stuList, top10List, orgList, memberList, relList] = await Promise.all([
        fetchNpcs(isAdmin, currentUserId),
        fetchStudents(),
        fetchTop10Powers(),
        fetchOrganizations(isAdmin, currentUserId),
        fetchOrganizationMembers(isAdmin, currentUserId),
        fetchEntityRelations(isAdmin, currentUserId),
      ]);
      setNpcs(npcList);
      setStudents(stuList);
      setPowers(top10List);
      setOrganizations(orgList);
      setOrgMembers(memberList);
      setRelations(relList);
      if (isAdmin) {
        fetchAllProfiles().then(setProfiles).catch(() => { });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur de chargement du glossaire.');
    } finally {
      setLoading(false);
    }
  }, [isAdmin, currentUserId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Realtime PNJ & Organisations
  useEffect(() => {
    const unsubNpcs = subscribeNpcsRealtime(() => {
      fetchNpcs(isAdmin, currentUserId).then(setNpcs).catch(() => { });
    });
    const unsubOrgs = subscribeOrganizationsRealtime(() => {
      Promise.all([
        fetchOrganizations(isAdmin, currentUserId),
        fetchOrganizationMembers(isAdmin, currentUserId),
      ])
        .then(([orgList, memberList]) => {
          setOrganizations(orgList);
          setOrgMembers(memberList);
        })
        .catch(() => { });
    });
    return () => {
      unsubNpcs();
      unsubOrgs();
    };
  }, [isAdmin, currentUserId]);

  const profileNameMap = useMemo(
    () => new Map(profiles.map((p) => [p.id, p.username || p.id.slice(0, 8)])),
    [profiles],
  );

  const formatTargetedLabel = useCallback(
    (userIds?: string[]) => {
      if (!userIds || userIds.length === 0) return null;
      return userIds.map((id) => profileNameMap.get(id) ?? id.slice(0, 6)).join(', ');
    },
    [profileNameMap],
  );

  // Gestion query params (?npc=, ?org=, ?tab=graph&focus=)
  useEffect(() => {
    const t = searchParams.get('tab');
    if (t === 'graph') setTab('graph');
    const f = searchParams.get('focus');
    if (f) setFocusKey(f);

    const targetNpcId = searchParams.get('npc');
    if (targetNpcId && npcs.length > 0) {
      const found = npcs.find((n) => n.id === targetNpcId);
      if (found) {
        setSelectedNpc(found);
        setNpcModalOpen(true);
        setSearchParams({}, { replace: true });
        return;
      }
    }

    const targetOrgId = searchParams.get('org');
    if (targetOrgId && organizations.length > 0) {
      const found = organizations.find((o) => o.id === targetOrgId);
      if (found) {
        setSelectedOrg(found);
        setOrgModalOpen(true);
        setSearchParams({}, { replace: true });
      }
    }
  }, [searchParams, setSearchParams, npcs, organizations]);

  const entities = useMemo(
    () => buildGraphEntityRefs(students, npcs, powers, organizations),
    [students, npcs, powers, organizations],
  );

  const npcCategories = useMemo(() => {
    const set = new Set<string>();
    npcs.forEach((n) => set.add(n.category));
    return [...set].sort((a, b) => a.localeCompare(b));
  }, [npcs]);

  const orgTypes = useMemo(() => {
    const set = new Set<string>();
    organizations.forEach((o) => set.add(o.org_type));
    return [...set].sort((a, b) => a.localeCompare(b));
  }, [organizations]);

  const memberCountByOrg = useMemo(() => {
    const map = new Map<string, number>();
    orgMembers.forEach((m) => {
      map.set(m.organization_id, (map.get(m.organization_id) ?? 0) + 1);
    });
    return map;
  }, [orgMembers]);

  const missingPortraitCount = useMemo(
    () =>
      npcs.filter((n) => !n.avatar_url).length + students.filter((s) => !s.avatar_url).length,
    [npcs, students],
  );

  const directoryItems = useMemo<DirectoryItem[]>(() => {
    const q = search.trim().toLowerCase();
    const items: DirectoryItem[] = [];

    if (dirFilter === 'all' || dirFilter === 'organization') {
      for (const o of organizations) {
        if (dirFilter === 'organization' && categoryFilter !== 'ALL' && o.org_type !== categoryFilter) {
          continue;
        }
        if (isAdmin) {
          if (revealFilter === 'revealed' && !o.is_revealed) continue;
          if (revealFilter === 'hidden' && o.is_revealed) continue;
          if (portraitFilter === 'with' && !o.logo_url) continue;
          if (portraitFilter === 'without' && o.logo_url) continue;
        }
        const searchText = [o.name, o.org_type, o.public_summary, o.player_notes]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (q && !searchText.includes(q)) continue;
        items.push({ kind: 'organization', data: o, searchText, sortName: o.name });
      }
    }

    if (dirFilter === 'all' || dirFilter === 'npc') {
      for (const n of npcs) {
        if (dirFilter === 'npc' && categoryFilter !== 'ALL' && n.category !== categoryFilter) {
          continue;
        }
        if (dirFilter === 'npc' && statusFilter !== 'ALL' && n.status !== statusFilter) {
          continue;
        }
        if (isAdmin) {
          if (revealFilter === 'revealed' && !n.is_revealed) continue;
          if (revealFilter === 'hidden' && n.is_revealed) continue;
          if (portraitFilter === 'with' && !n.avatar_url) continue;
          if (portraitFilter === 'without' && n.avatar_url) continue;
        }
        const searchText = [n.name, n.category, n.role_title, n.affiliation, n.race, n.public_summary]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (q && !searchText.includes(q)) continue;
        items.push({ kind: 'npc', data: n, searchText, sortName: n.name });
      }
    }

    if (dirFilter === 'all' || dirFilter === 'student') {
      for (const s of students) {
        if (isAdmin && revealFilter === 'hidden') continue;
        if (isAdmin && portraitFilter === 'with' && !s.avatar_url) continue;
        if (isAdmin && portraitFilter === 'without' && s.avatar_url) continue;
        const searchText = [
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
        if (q && !searchText.includes(q)) continue;
        items.push({ kind: 'student', data: s, searchText, sortName: s.name });
      }
    }

    if (dirFilter === 'all' || dirFilter === 'power') {
      for (const p of powers) {
        if (isAdmin) {
          if (revealFilter === 'revealed' && !p.is_revealed) continue;
          if (revealFilter === 'hidden' && p.is_revealed) continue;
          if (portraitFilter === 'without') continue;
        }
        const searchText = [
          p.title,
          p.is_revealed ? p.name : '',
          p.is_revealed ? p.epithet : '',
          p.public_lore,
          `#${p.rank}`,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (q && !searchText.includes(q)) continue;
        items.push({
          kind: 'power',
          data: p,
          searchText,
          sortName: `${String(p.rank).padStart(2, '0')} ${p.title}`,
        });
      }
    }

    return items.sort((a, b) => {
      const order: Record<DirectoryItem['kind'], number> = {
        organization: 0,
        power: 1,
        student: 2,
        npc: 3,
      };
      if (dirFilter === 'all' && order[a.kind] !== order[b.kind]) {
        return order[a.kind] - order[b.kind];
      }
      return a.sortName.localeCompare(b.sortName);
    });
  }, [
    dirFilter,
    organizations,
    npcs,
    students,
    powers,
    categoryFilter,
    statusFilter,
    revealFilter,
    portraitFilter,
    isAdmin,
    search,
  ]);

  const handleQuickToggleNpcReveal = async (npc: Npc) => {
    if (!isAdmin) return;
    const updated = await toggleNpcReveal(npc.id, !npc.is_revealed, currentUserId ?? undefined);
    setNpcs((prev) => prev.map((n) => (n.id === updated.id ? updated : n)));
  };

  const handleQuickToggleOrgReveal = async (org: Organization) => {
    if (!isAdmin) return;
    const updated = await toggleOrganizationReveal(org.id, !org.is_revealed, currentUserId ?? undefined);
    setOrganizations((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
  };

  const totalCount = npcs.length + students.length + powers.length + organizations.length;

  const filterChips: { id: DirectoryFilter; label: string; count: number; icon: typeof Users }[] = [
    { id: 'all', label: 'Tout', count: totalCount, icon: Layers },
    { id: 'organization', label: 'Organisations', count: organizations.length, icon: Building2 },
    { id: 'npc', label: 'PNJ', count: npcs.length, icon: Users },
    { id: 'student', label: 'Élèves', count: students.length, icon: GraduationCap },
    { id: 'power', label: 'Top 10', count: powers.length, icon: Crown },
  ];

  return (
    <div className="space-y-6">
      {/* En-tête & Bascule d'onglets */}
      <OrvWindow
        title="Glossaire & Codex"
        subtitle="PNJ, Organisations, Élèves, Top 10 & Relations"
        headerRight={
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex rounded-md border border-sky-400/25 bg-[#040a1a] p-1 text-xs">
              <button
                type="button"
                onClick={() => setTab('directory')}
                className={`flex items-center gap-1.5 rounded px-3 py-1.5 font-display font-semibold tracking-wider transition ${tab === 'directory'
                  ? 'bg-orv-cyan/20 text-cyan-100'
                  : 'text-slate-400 hover:text-slate-200'
                  }`}
              >
                <Layers className="h-3.5 w-3.5" />
                Annuaire ({totalCount})
              </button>
              <button
                type="button"
                onClick={() => setTab('graph')}
                className={`flex items-center gap-1.5 rounded px-3 py-1.5 font-display font-semibold tracking-wider transition ${tab === 'graph'
                  ? 'bg-orv-cyan/20 text-cyan-100'
                  : 'text-slate-400 hover:text-slate-200'
                  }`}
              >
                <Network className="h-3.5 w-3.5" />
                Carte des Relations ({relations.length})
              </button>
            </div>

            {tab === 'directory' && isAuthenticated && !isViewingAs && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedNpc(null);
                    setNpcModalOpen(true);
                  }}
                  className="orv-btn-primary px-3 py-1.5 text-xs"
                >
                  <Plus className="h-3.5 w-3.5" />
                  PNJ
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedOrg(null);
                    setOrgModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-md border border-violet-400/60 bg-violet-500/20 px-3 py-1.5 font-display text-xs font-semibold tracking-wider text-violet-100 transition hover:bg-violet-500/30"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Organisation
                </button>
              </>
            )}
          </div>
        }
      >
        {tab === 'directory' ? (
          <div className="space-y-3">
            {/* Filtres rapides par type */}
            <div className="flex flex-wrap gap-2">
              {filterChips.map(({ id, label, count, icon: Icon }) => {
                const active = dirFilter === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      setDirFilter(id);
                      setCategoryFilter('ALL');
                      setStatusFilter('ALL');
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 font-display text-xs font-bold uppercase tracking-wider transition ${active
                      ? id === 'organization'
                        ? 'border-violet-400 bg-violet-500/20 text-violet-100'
                        : 'border-orv-cyan bg-orv-cyan/20 text-cyan-100 shadow-[0_0_12px_rgba(0,210,255,0.2)]'
                      : 'border-sky-400/20 bg-slate-900/60 text-slate-300 hover:border-sky-400/50'
                      }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {label} ({count})
                  </button>
                );
              })}
            </div>

            <div className="grid gap-3 md:grid-cols-4">
              <div className="relative md:col-span-2">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-sky-400/70" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Recherche globale : nom, faction, rôle, race..."
                  className="orv-input pl-9"
                />
              </div>

              {dirFilter === 'npc' ? (
                <select
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                  className="orv-input"
                >
                  <option value="ALL">Toutes catégories ({npcs.length})</option>
                  {npcCategories.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              ) : dirFilter === 'organization' ? (
                <select
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                  className="orv-input"
                >
                  <option value="ALL">Tous types ({organizations.length})</option>
                  {orgTypes.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              ) : (
                <div className="hidden md:block" />
              )}

              <div className="flex flex-wrap gap-2 md:col-span-4">
                {dirFilter === 'npc' && (
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value as 'ALL' | NpcStatus)}
                    className="orv-input min-w-[140px] flex-1 sm:max-w-[200px]"
                  >
                    <option value="ALL">Tous statuts</option>
                    <option value="Vivant">Vivant</option>
                    <option value="Disparu">Disparu</option>
                    <option value="Décédé">Décédé</option>
                    <option value="Inconnu">Inconnu</option>
                  </select>
                )}

                {isAdmin && (
                  <>
                    <select
                      value={revealFilter}
                      onChange={(e) =>
                        setRevealFilter(e.target.value as 'ALL' | 'revealed' | 'hidden')
                      }
                      className="orv-input min-w-[140px] flex-1 sm:max-w-[200px]"
                    >
                      <option value="ALL">Tous (MJ)</option>
                      <option value="revealed">Révélés</option>
                      <option value="hidden">Cachés</option>
                    </select>
                    <select
                      value={portraitFilter}
                      onChange={(e) =>
                        setPortraitFilter(e.target.value as 'ALL' | 'with' | 'without')
                      }
                      className="orv-input min-w-[160px] flex-1 sm:max-w-[220px]"
                    >
                      <option value="ALL">Portraits : tous</option>
                      <option value="with">Avec portrait</option>
                      <option value="without">Sans portrait ({missingPortraitCount})</option>
                    </select>
                  </>
                )}
              </div>
            </div>
          </div>
        ) : (
          <p className="text-sm text-slate-300">
            Explorez les liens entre élèves de Shining Diamond, PNJ du continent, Organisations et
            Grandes Puissances. Cliquez sur un nœud pour isoler son réseau ou accéder directement à
            sa fiche.
          </p>
        )}
      </OrvWindow>

      {error && (
        <OrvWindow title="Erreur Système" variant="crimson">
          <p className="text-sm text-rose-200">{error}</p>
        </OrvWindow>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-16 text-sky-300">
          <Loader2 className="mr-2 h-5 w-5 animate-spin" />
          Chargement du Glossaire & de la Constellation...
        </div>
      ) : tab === 'graph' ? (
        <RelationsGraph
          entities={entities}
          relations={relations}
          initialFocusKey={focusKey}
          onRefresh={loadData}
        />
      ) : directoryItems.length === 0 ? (
        <OrvWindow title="Aucun résultat">
          <p className="text-sm text-slate-400">
            {isAdmin
              ? 'Aucune entrée ne correspond aux filtres sélectionnés.'
              : 'Aucune entrée visible pour ces critères pour le moment.'}
          </p>
        </OrvWindow>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {directoryItems.map((item) => {
            if (item.kind === 'organization') {
              const org = item.data;
              const mCount = memberCountByOrg.get(org.id) ?? 0;
              return (
                <div
                  key={`org-${org.id}`}
                  className={`orv-window flex flex-col justify-between rounded-lg p-4 transition hover:border-violet-400/75 ${!org.is_revealed ? 'border-amber-400/35 bg-amber-500/5' : 'border-violet-400/30'
                    }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedOrg(org);
                      setOrgModalOpen(true);
                    }}
                    className="flex items-start gap-3 text-left"
                  >
                    <div className="h-14 w-14 shrink-0 overflow-hidden rounded-md border border-violet-400/40 bg-[#040a1a]">
                      <PortraitImage
                        src={org.logo_url}
                        alt={org.name}
                        className="h-full w-full object-cover"
                        fallback={
                          <div className="flex h-full w-full items-center justify-center text-violet-300/60">
                            <Building2 className="h-6 w-6" />
                          </div>
                        }
                      />
                    </div>
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded border border-violet-400/40 bg-violet-500/15 px-1.5 py-0.5 font-mono text-[9px] uppercase text-violet-200">
                          Organisation
                        </span>
                        {isAdmin && !org.is_revealed && formatTargetedLabel(org.revealed_to_user_ids) && (
                          <span className="rounded border border-orv-cyan/45 bg-orv-cyan/15 px-1.5 py-0.5 font-mono text-[9px] text-cyan-200">
                            Ciblé : {formatTargetedLabel(org.revealed_to_user_ids)}
                          </span>
                        )}
                      </div>
                      <h3 className="truncate font-display text-lg font-bold text-white">
                        {org.name}
                      </h3>
                      <p className="truncate font-mono text-[11px] text-violet-300">
                        {org.org_type}
                      </p>
                      {org.public_summary && (
                        <p className="line-clamp-2 text-xs text-slate-400">{org.public_summary}</p>
                      )}
                    </div>
                  </button>

                  <div className="mt-3 flex items-center justify-between border-t border-violet-400/15 pt-2.5 text-[11px]">
                    <span className="font-mono text-slate-400">
                      {mCount} membre{mCount > 1 ? 's' : ''}
                    </span>
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => handleQuickToggleOrgReveal(org)}
                        className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 font-mono text-[10px] transition ${org.is_revealed
                          ? 'border-emerald-400/40 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20'
                          : 'border-amber-400/40 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25'
                          }`}
                      >
                        {org.is_revealed ? (
                          <>
                            <Eye className="h-3 w-3" />
                            Révélée
                          </>
                        ) : (
                          <>
                            <EyeOff className="h-3 w-3" />
                            Cachée
                          </>
                        )}
                      </button>
                    )}
                  </div>
                </div>
              );
            }

            if (item.kind === 'student') {
              const s = item.data;
              return (
                <button
                  key={`stu-${s.id}`}
                  type="button"
                  onClick={() => navigate(`/ranking?student=${s.id}`)}
                  className="orv-window flex flex-col justify-between rounded-lg p-4 text-left transition hover:border-orv-cyan/75"
                >
                  <div className="flex items-start gap-3">
                    <div className="h-14 w-14 shrink-0 overflow-hidden rounded-md border border-sky-400/35 bg-[#040a1a]">
                      <PortraitImage
                        src={s.avatar_url}
                        alt={s.name}
                        className="h-full w-full object-cover"
                        fallback={
                          <div className="flex h-full w-full items-center justify-center text-sky-400/40">
                            <GraduationCap className="h-6 w-6" />
                          </div>
                        }
                      />
                    </div>
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded border border-sky-400/35 bg-sky-500/10 px-1.5 py-0.5 font-mono text-[9px] uppercase text-sky-200">
                          Élève
                        </span>
                        <RankBadge rank={s.rank} />
                      </div>
                      <h3 className="truncate font-display text-lg font-bold text-white">{s.name}</h3>
                      <p className="truncate text-xs text-slate-400">
                        {s.race || 'Race inconnue'}
                      </p>
                    </div>
                  </div>
                  <div className="mt-3 flex items-center justify-between border-t border-sky-400/15 pt-2.5 text-[11px]">
                    <ClassBadge schoolClass={s.school_class} />
                    <span className="font-mono text-orv-cyan">Ouvrir la fiche →</span>
                  </div>
                </button>
              );
            }

            if (item.kind === 'power') {
              const p = item.data;
              return (
                <button
                  key={`pow-${p.rank}`}
                  type="button"
                  onClick={() => navigate(`/stele?power=${p.rank}`)}
                  className="orv-window orv-window-gold flex flex-col justify-between rounded-lg p-4 text-left transition hover:border-amber-400/80"
                >
                  <div className="flex items-start gap-3">
                    <div className="h-14 w-14 shrink-0 overflow-hidden rounded-md border border-amber-400/40 bg-[#040a1a]">
                      <PortraitImage
                        src={
                          p.is_revealed ? p.custom_image_url || p.illustration_path : p.silhouette_path
                        }
                        alt={p.title}
                        className="h-full w-full object-cover"
                      />
                    </div>
                    <div className="min-w-0 flex-1 space-y-1">
                      <span className="inline-flex items-center gap-1 rounded border border-amber-400/45 bg-amber-500/15 px-1.5 py-0.5 font-mono text-[9px] uppercase text-amber-200">
                        <Crown className="h-2.5 w-2.5" />
                        Top 10 · #{p.rank}
                      </span>
                      <h3 className="truncate font-stele text-base font-bold uppercase text-white">
                        {p.title}
                      </h3>
                      <p className="truncate text-xs text-amber-200/80">
                        {p.is_revealed ? p.name : 'Identité voilée'}
                      </p>
                    </div>
                  </div>
                  <div className="mt-3 flex items-center justify-between border-t border-amber-400/15 pt-2.5 text-[11px]">
                    <span className="font-mono text-slate-400">
                      {p.is_revealed ? 'Révélée' : 'Cachée'}
                    </span>
                    <span className="font-mono text-amber-300">Voir sur la Stèle →</span>
                  </div>
                </button>
              );
            }

            const npc = item.data;
            return (
              <div
                key={`npc-${npc.id}`}
                className={`orv-window flex flex-col justify-between rounded-lg p-4 transition hover:border-orv-cyan/70 ${!npc.is_revealed ? 'border-amber-400/35 bg-amber-500/5' : ''
                  }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    setSelectedNpc(npc);
                    setNpcModalOpen(true);
                  }}
                  className="flex items-start gap-3 text-left"
                >
                  <div className="h-14 w-14 shrink-0 overflow-hidden rounded-md border border-sky-400/30 bg-[#040a1a]">
                    <PortraitImage
                      src={npc.avatar_url}
                      alt={npc.name}
                      className="h-full w-full object-cover"
                      iconClassName="h-6 w-6"
                    />
                  </div>

                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-1">
                      <div className="flex flex-wrap items-center gap-1">
                        <span className="rounded border border-emerald-400/35 bg-emerald-500/10 px-1.5 py-0.5 font-mono text-[9px] uppercase text-emerald-200">
                          PNJ
                        </span>
                        {isAdmin && !npc.is_revealed && formatTargetedLabel(npc.revealed_to_user_ids) && (
                          <span className="rounded border border-orv-cyan/45 bg-orv-cyan/15 px-1.5 py-0.5 font-mono text-[9px] text-cyan-200">
                            Ciblé : {formatTargetedLabel(npc.revealed_to_user_ids)}
                          </span>
                        )}
                      </div>
                      {npc.status !== 'Vivant' && (
                        <span className="rounded border border-rose-500/40 bg-rose-500/15 px-1.5 py-0.5 font-mono text-[10px] text-rose-300">
                          {npc.status}
                        </span>
                      )}
                    </div>
                    <h3 className="truncate font-display text-lg font-bold text-white">
                      {npc.name}
                    </h3>
                    <div className="truncate font-mono text-[11px] text-sky-300">
                      {npc.category}
                    </div>
                    <p className="truncate text-xs text-slate-400">
                      {npc.role_title || npc.affiliation || 'Rôle inconnu'}
                    </p>
                  </div>
                </button>

                <div className="mt-3 flex items-center justify-between border-t border-sky-400/15 pt-2.5 text-[11px]">
                  <span className="font-mono text-slate-400">{npc.race || 'Race inconnue'}</span>

                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => handleQuickToggleNpcReveal(npc)}
                      className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 font-mono text-[10px] transition ${npc.is_revealed
                        ? 'border-emerald-400/40 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20'
                        : 'border-amber-400/40 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25'
                        }`}
                    >
                      {npc.is_revealed ? (
                        <>
                          <Eye className="h-3 w-3" />
                          Révélé
                        </>
                      ) : (
                        <>
                          <EyeOff className="h-3 w-3" />
                          Caché
                        </>
                      )}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <NpcModal
        open={npcModalOpen}
        npc={selectedNpc}
        categories={npcCategories}
        relations={relations}
        entities={entities}
        organizations={organizations}
        orgMembers={orgMembers}
        onClose={() => setNpcModalOpen(false)}
        onSaved={(saved) => {
          setSelectedNpc(saved);
          loadData();
        }}
        onDeleted={() => {
          setSelectedNpc(null);
          loadData();
        }}
        onRelationsRefresh={() => loadData()}
      />

      <OrganizationModal
        open={orgModalOpen}
        organization={selectedOrg}
        members={orgMembers}
        relations={relations}
        entities={entities}
        onClose={() => setOrgModalOpen(false)}
        onSaved={(saved) => {
          setSelectedOrg(saved);
          loadData();
        }}
        onDeleted={() => {
          setSelectedOrg(null);
          loadData();
        }}
        onRefresh={() => loadData()}
      />
    </div>
  );
}
