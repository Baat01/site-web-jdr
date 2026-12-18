import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Crown, Eye, EyeOff, Loader2, Radio, Sparkles } from 'lucide-react';
import { OrvWindow } from '../components/orv/OrvWindow';
import { buildGraphEntityRefs } from '../components/relations/EntityRelationsSection';
import { PowerModal } from '../components/stele/PowerModal';
import { useAuth } from '../contexts/AuthContext';
import {
  fetchCodexEntries,
  fetchEntityRelations,
  fetchNpcs,
  fetchOrganizationMembers,
  fetchOrganizations,
  fetchStudents,
  fetchTop10Powers,
  subscribeTop10Realtime,
  toggleTop10Reveal,
} from '../data/dataService';
import { resolveAssetUrl } from '../lib/supabase';
import type {
  CodexEntry,
  EntityRelation,
  Npc,
  Organization,
  OrganizationMember,
  Student,
  Top10Power,
} from '../types/database';

export function StelePage() {
  const { isAdmin, role, user, profile, isPreviewMode } = useAuth();
  const currentUserId = profile?.id ?? user?.id ?? null;
  const [searchParams, setSearchParams] = useSearchParams();

  const [powers, setPowers] = useState<Top10Power[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [npcs, setNpcs] = useState<Npc[]>([]);
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [orgMembers, setOrgMembers] = useState<OrganizationMember[]>([]);
  const [codex, setCodex] = useState<CodexEntry[]>([]);
  const [relations, setRelations] = useState<EntityRelation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [hoveredRank, setHoveredRank] = useState<number | null>(null);
  const [selectedPower, setSelectedPower] = useState<Top10Power | null>(null);
  const [togglingRank, setTogglingRank] = useState<number | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [list, codexList, stuList, npcList, orgList, memberList, relList] =
        await Promise.all([
          fetchTop10Powers(),
          fetchCodexEntries(role, currentUserId),
          fetchStudents(),
          fetchNpcs(isAdmin, currentUserId),
          fetchOrganizations(isAdmin, currentUserId),
          fetchOrganizationMembers(isAdmin, currentUserId),
          fetchEntityRelations(isAdmin, currentUserId),
        ]);
      setPowers(list);
      setCodex(codexList);
      setStudents(stuList);
      setNpcs(npcList);
      setOrganizations(orgList);
      setOrgMembers(memberList);
      setRelations(relList);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur de chargement de la Stèle.');
    } finally {
      setLoading(false);
    }
  }, [role, isAdmin, currentUserId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    const rankParam = searchParams.get('power');
    if (!rankParam || powers.length === 0) return;
    const rank = parseInt(rankParam, 10);
    const found = powers.find((p) => p.rank === rank);
    if (found) {
      setSelectedPower(found);
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, setSearchParams, powers]);

  useEffect(() => {
    const unsubscribe = subscribeTop10Realtime((updated) => {
      setPowers((prev) => prev.map((p) => (p.rank === updated.rank ? updated : p)));
      setSelectedPower((prev) => (prev && prev.rank === updated.rank ? updated : prev));
    });
    return unsubscribe;
  }, []);

  const entities = useMemo(
    () => buildGraphEntityRefs(students, npcs, powers, organizations),
    [students, npcs, powers, organizations],
  );

  const handleQuickToggle = async (power: Top10Power) => {
    if (!isAdmin) return;
    setTogglingRank(power.rank);
    try {
      const updated = await toggleTop10Reveal(power.rank, !power.is_revealed, user?.id);
      setPowers((prev) => prev.map((p) => (p.rank === updated.rank ? updated : p)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible de modifier le statut.');
    } finally {
      setTogglingRank(null);
    }
  };

  const activePreview =
    hoveredRank !== null ? powers.find((p) => p.rank === hoveredRank) ?? null : null;

  const steleBaseUrl = resolveAssetUrl('images/top10/stele-base.webp');
  const revealedCount = powers.filter((p) => p.is_revealed).length;

  return (
    <div className="space-y-6">
      <OrvWindow
        title="Stèle des 10 Grandes Puissances"
        subtitle={`${revealedCount} / 10 révélées`}
        variant="gold"
        headerRight={
          <span className="inline-flex items-center gap-1.5 rounded border border-emerald-400/35 bg-emerald-500/10 px-2.5 py-1 font-mono text-[11px] text-emerald-300">
            <Radio className="h-3 w-3 animate-pulse" />
            {isPreviewMode ? 'Simulation temps réel' : 'Sync Supabase Realtime'}
          </span>
        }
      >
        <p className="text-sm text-slate-300">
          Survolez une plaque gravée sur la Stèle ou sélectionnez un rang pour observer sa
          silhouette ou son portrait révélé. Cliquez pour ouvrir les archives complètes de la
          puissance.
        </p>
      </OrvWindow>

      {error && (
        <OrvWindow title="Erreur Système" variant="crimson">
          <p className="text-sm text-rose-200">{error}</p>
        </OrvWindow>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-16 text-amber-300">
          <Loader2 className="mr-2 h-5 w-5 animate-spin" />
          Invocation de la Stèle Continentale...
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[440px_1fr] lg:items-start">
          <OrvWindow
            title="Monolithe Sacré"
            subtitle={
              activePreview
                ? `#${activePreview.rank} ${activePreview.title}`
                : 'Survolez un rang'
            }
            variant={activePreview?.is_revealed ? 'gold' : 'cyan'}
            bodyClassName="p-3 sm:p-4"
          >
            <div
              className="relative mx-auto aspect-[2/3] w-full max-w-[400px] overflow-hidden rounded-lg border border-sky-400/35 bg-[#040a1a] shadow-[0_0_30px_rgba(0,210,255,0.16)]"
              onMouseLeave={() => setHoveredRank(null)}
            >
              <img
                src={steleBaseUrl}
                alt="Stèle des 10 Grandes Puissances"
                className="h-full w-full object-cover"
              />

              {activePreview && (
                <img
                  key={`${activePreview.rank}-${activePreview.is_revealed}`}
                  src={resolveAssetUrl(
                    activePreview.is_revealed
                      ? activePreview.custom_image_url || activePreview.illustration_path
                      : activePreview.silhouette_path,
                  )}
                  alt={activePreview.title}
                  className="pointer-events-none absolute inset-0 h-full w-full object-cover transition-opacity duration-300"
                />
              )}

              <div className="absolute inset-x-[9%] bottom-[14.5%] top-[5%] grid grid-rows-10">
                {powers.map((power) => {
                  const isActive = hoveredRank === power.rank;
                  return (
                    <button
                      key={power.rank}
                      type="button"
                      onMouseEnter={() => setHoveredRank(power.rank)}
                      onFocus={() => setHoveredRank(power.rank)}
                      onClick={() => setSelectedPower(power)}
                      title={`#${power.rank} ${power.title}`}
                      className={`group relative flex items-center justify-end pr-2 transition ${
                        isActive
                          ? 'bg-orv-cyan/15 ring-1 ring-inset ring-orv-cyan/70'
                          : 'hover:bg-white/5'
                      }`}
                    >
                      <span
                        className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase opacity-0 transition group-hover:opacity-100 ${
                          power.is_revealed
                            ? 'bg-amber-500/85 text-slate-950'
                            : 'bg-sky-950/90 text-cyan-200 ring-1 ring-orv-cyan/50'
                        }`}
                      >
                        {power.is_revealed ? power.name : 'Voilée'}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center justify-between bg-gradient-to-t from-[#030712] via-[#030712]/80 to-transparent px-3 py-2.5">
                {activePreview ? (
                  <div className="flex items-center gap-2.5">
                    <img
                      src={resolveAssetUrl(activePreview.logo_path)}
                      alt=""
                      className={`h-8 w-8 object-contain ${
                        activePreview.is_revealed ? 'orv-logo-glow-gold' : 'orv-logo-glow'
                      }`}
                    />
                    <div>
                      <div className="font-stele text-xs font-bold uppercase tracking-wider text-white">
                        #{activePreview.rank} · {activePreview.title}
                      </div>
                      <div className="font-mono text-[11px] text-sky-300">
                        {activePreview.is_revealed ? activePreview.name : 'Silhouette détectée'}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center gap-2 font-mono text-[11px] text-slate-300">
                    <Sparkles className="h-3.5 w-3.5 text-orv-cyan" />
                    Touchez ou survolez un rang pour inspecter
                  </div>
                )}
              </div>
            </div>
          </OrvWindow>

          <div className="space-y-3">
            {powers.map((power) => {
              const isHighlighted = hoveredRank === power.rank;
              return (
                <div
                  key={power.rank}
                  onMouseEnter={() => setHoveredRank(power.rank)}
                  className={`orv-window flex flex-wrap items-center justify-between gap-3 rounded-lg p-3.5 transition duration-200 ${
                    power.is_revealed ? 'orv-window-gold' : ''
                  } ${
                    isHighlighted
                      ? 'border-orv-cyan/80 bg-sky-500/10'
                      : 'hover:border-sky-400/55'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setSelectedPower(power)}
                    className="flex min-w-0 flex-1 items-center gap-3.5 text-left"
                  >
                    <div
                      className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-md border font-stele text-lg font-bold ${
                        power.is_revealed
                          ? 'border-amber-400/70 bg-amber-500/15 text-amber-200 shadow-[0_0_12px_rgba(251,191,36,0.25)]'
                          : 'border-sky-400/35 bg-[#040a1a] text-orv-cyan'
                      }`}
                    >
                      {power.rank}
                    </div>

                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-md border border-sky-400/20 bg-[#040a1a]/90 p-1.5">
                      <img
                        src={resolveAssetUrl(power.logo_path)}
                        alt={`Logo ${power.title}`}
                        className={`h-full w-full object-contain ${
                          power.is_revealed ? 'orv-logo-glow-gold' : 'orv-logo-glow'
                        }`}
                      />
                    </div>

                    <div className="hidden h-12 w-10 shrink-0 overflow-hidden rounded border border-sky-400/25 bg-black sm:block">
                      <img
                        src={resolveAssetUrl(
                          power.is_revealed
                            ? power.custom_image_url || power.illustration_path
                            : power.silhouette_path,
                        )}
                        alt=""
                        className="h-full w-full object-cover"
                      />
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-stele text-base font-bold uppercase tracking-wider text-white sm:text-lg">
                          {power.title}
                        </h3>
                        {power.is_revealed ? (
                          <span className="inline-flex items-center gap-1 rounded border border-amber-400/50 bg-amber-500/15 px-2 py-0.5 font-display text-xs font-bold text-amber-200">
                            <Crown className="h-3 w-3" />
                            {power.name}
                          </span>
                        ) : (
                          <span className="rounded border border-slate-600/60 bg-slate-800/70 px-2 py-0.5 font-mono text-[10px] uppercase text-slate-400">
                            Cachée
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 line-clamp-1 text-xs text-slate-400">
                        {power.is_revealed && power.epithet
                          ? `${power.epithet} · ${power.race || ''}`
                          : power.public_lore}
                      </p>
                    </div>
                  </button>

                  {isAdmin && (
                    <button
                      type="button"
                      disabled={togglingRank === power.rank}
                      onClick={() => handleQuickToggle(power)}
                      className={`shrink-0 rounded-md border px-3 py-1.5 font-display text-xs font-semibold tracking-wider transition ${
                        power.is_revealed
                          ? 'border-amber-400/60 bg-amber-500/20 text-amber-100 hover:bg-amber-500/30'
                          : 'border-orv-cyan/60 bg-orv-cyan/15 text-cyan-100 hover:bg-orv-cyan/25'
                      }`}
                    >
                      {togglingRank === power.rank ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : power.is_revealed ? (
                        <span className="flex items-center gap-1.5">
                          <EyeOff className="h-3.5 w-3.5" />
                          Cacher
                        </span>
                      ) : (
                        <span className="flex items-center gap-1.5">
                          <Eye className="h-3.5 w-3.5" />
                          Révéler
                        </span>
                      )}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      <PowerModal
        open={selectedPower !== null}
        power={selectedPower}
        linkedCodex={
          selectedPower ? codex.filter((c) => c.power_rank === selectedPower.rank) : []
        }
        relations={relations}
        entities={entities}
        organizations={organizations}
        orgMembers={orgMembers}
        onClose={() => setSelectedPower(null)}
        onUpdated={(updated) => {
          setPowers((prev) => prev.map((p) => (p.rank === updated.rank ? updated : p)));
          setSelectedPower(updated);
        }}
        onRelationsRefresh={() => loadData()}
      />
    </div>
  );
}
