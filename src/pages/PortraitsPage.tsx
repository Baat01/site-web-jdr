import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import {
  Crown,
  ExternalLink,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Loader2,
  Maximize2,
  Search,
  Shield,
  Sparkles,
  User,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { OrvWindow } from '../components/orv/OrvWindow';
import { PortraitImage } from '../components/orv/PortraitImage';
import { useAuth } from '../contexts/AuthContext';
import {
  fetchNpcs,
  fetchPortraitRegistry,
  fetchStudents,
  fetchTop10Powers,
  lookupCharacterPortrait,
} from '../data/dataService';
import { resolveAssetUrl } from '../lib/supabase';
import type { Npc, PortraitRegistryEntry, Student, Top10Power } from '../types/database';

type PortraitSourceKind = 'student' | 'npc' | 'power' | 'registry' | 'exact_lookup';

interface PortraitCandidate {
  key: string;
  normalizedName: string;
  displayName: string;
  imageUrl: string | null;
  kind: PortraitSourceKind;
  subtitle: string;
  sheetTo?: string;
  isHidden?: boolean;
  isSilhouette?: boolean;
}

function normalizeQuery(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/['’\-_]/g, ' ')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

const KIND_LABELS: Record<PortraitSourceKind, { label: string; className: string }> = {
  student: {
    label: 'Élève',
    className: 'border-sky-400/40 bg-sky-500/15 text-sky-200',
  },
  npc: {
    label: 'PNJ',
    className: 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200',
  },
  power: {
    label: 'Top 10',
    className: 'border-amber-400/45 bg-amber-500/15 text-amber-200',
  },
  registry: {
    label: 'Registre MJ',
    className: 'border-violet-400/45 bg-violet-500/15 text-violet-200',
  },
  exact_lookup: {
    label: 'Archive',
    className: 'border-orv-cyan/45 bg-orv-cyan/15 text-cyan-100',
  },
};

const ZOOM_LEVELS = [1, 1.5, 2] as const;

export function PortraitsPage() {
  const { isAuthenticated, isAdmin, isPreviewMode, effectiveUserId } = useAuth();
  const currentUserId = effectiveUserId;
  const inputRef = useRef<HTMLInputElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const [students, setStudents] = useState<Student[]>([]);
  const [npcs, setNpcs] = useState<Npc[]>([]);
  const [powers, setPowers] = useState<Top10Power[]>([]);
  const [registry, setRegistry] = useState<PortraitRegistryEntry[]>([]);
  const [loading, setLoading] = useState(true);

  const [query, setQuery] = useState('');
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [highlightedIdx, setHighlightedIdx] = useState(-1);
  const [dropdownRect, setDropdownRect] = useState<{
    top: number;
    left: number;
    width: number;
  } | null>(null);
  const [searchingExact, setSearchingExact] = useState(false);
  const [selected, setSelected] = useState<PortraitCandidate | null>(null);
  const [notFoundQuery, setNotFoundQuery] = useState<string | null>(null);
  const [imageFailed, setImageFailed] = useState(false);

  // Lightbox plein écran
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [zoomIdx, setZoomIdx] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);

    const tasks: [
      Promise<Student[]>,
      Promise<Npc[]>,
      Promise<Top10Power[]>,
      Promise<PortraitRegistryEntry[]>,
    ] = [
        fetchStudents(),
        fetchNpcs(isAdmin, currentUserId),
        fetchTop10Powers(),
        isAdmin ? fetchPortraitRegistry().catch(() => []) : Promise.resolve([]),
      ];

    Promise.all(tasks)
      .then(([stuList, npcList, top10List, regList]) => {
        if (!active) return;
        setStudents(stuList);
        setNpcs(npcList);
        setPowers(top10List);
        setRegistry(regList);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [isAdmin, currentUserId]);

  // Liste des candidats autorisés à l'autocomplétion selon le rôle (anti-spoiler strict)
  const candidates = useMemo<PortraitCandidate[]>(() => {
    const list: PortraitCandidate[] = [];
    const seen = new Set<string>();

    const push = (item: PortraitCandidate) => {
      const k = item.normalizedName;
      if (!k || seen.has(k)) return;
      seen.add(k);
      list.push(item);
    };

    // 1. Élèves publics
    for (const s of students) {
      push({
        key: `student:${s.id}`,
        normalizedName: normalizeQuery(s.name),
        displayName: s.name,
        imageUrl: s.avatar_url,
        kind: 'student',
        subtitle: `${s.school_class || 'Académie'}${s.rank !== null ? ` · #${s.rank}` : ' · Rang inconnu'}`,
        sheetTo: `/ranking?student=${encodeURIComponent(s.id)}`,
      });
    }

    // 2. Top 10 (joueurs : uniquement le titre + silhouette tant que non révélé ; MJ : nom + illustration)
    for (const p of powers) {
      const showIdentity = isAdmin || p.is_revealed;
      const img = showIdentity
        ? p.custom_image_url || p.illustration_path
        : p.silhouette_path;
      const label = showIdentity ? p.name : p.title;
      push({
        key: `power:${p.rank}`,
        normalizedName: normalizeQuery(label),
        displayName: label,
        imageUrl: img,
        kind: 'power',
        subtitle: showIdentity
          ? `Top 10 #${p.rank} · ${p.title}${!p.is_revealed ? ' (non révélée)' : ''}`
          : `Top 10 #${p.rank} · Identité voilée (Silhouette)`,
        sheetTo: `/stele?power=${p.rank}`,
        isHidden: !p.is_revealed,
        isSilhouette: !showIdentity,
      });
    }

    // 3. PNJ (fetchNpcs(isAdmin) ne renvoie déjà que les révélés/joueurs pour non-ADMIN)
    for (const n of npcs) {
      push({
        key: `npc:${n.id}`,
        normalizedName: normalizeQuery(n.name),
        displayName: n.name,
        imageUrl: n.avatar_url,
        kind: 'npc',
        subtitle: `${n.category}${n.role_title ? ` · ${n.role_title}` : ''}`,
        sheetTo: `/glossary?npc=${encodeURIComponent(n.id)}`,
        isHidden: !n.is_revealed,
      });
    }

    // 4. Registre complet strictement réservé au MJ (ADMIN)
    if (isAdmin) {
      for (const r of registry) {
        push({
          key: `registry:${r.normalized_name}`,
          normalizedName: r.normalized_name,
          displayName: r.display_name,
          imageUrl: r.image_url,
          kind: 'registry',
          subtitle: 'Registre d’images MJ',
          isHidden: true,
        });
      }
    }

    return list.sort((a, b) => a.displayName.localeCompare(b.displayName, 'fr'));
  }, [students, npcs, powers, registry, isAdmin]);

  const suggestions = useMemo(() => {
    const q = normalizeQuery(query);
    if (!q) return candidates.slice(0, isAdmin ? 14 : 10);
    return candidates
      .filter(
        (c) =>
          c.normalizedName.includes(q) ||
          normalizeQuery(c.subtitle).includes(q),
      )
      .slice(0, 12);
  }, [candidates, query, isAdmin]);

  const syncDropdownRect = useCallback(() => {
    const el = inputRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    setDropdownRect({
      top: rect.bottom + 6,
      left: rect.left,
      width: rect.width,
    });
  }, []);

  useEffect(() => {
    if (!dropdownOpen) return;
    syncDropdownRect();
    const handleReposition = () => syncDropdownRect();
    window.addEventListener('scroll', handleReposition, true);
    window.addEventListener('resize', handleReposition);
    return () => {
      window.removeEventListener('scroll', handleReposition, true);
      window.removeEventListener('resize', handleReposition);
    };
  }, [dropdownOpen, syncDropdownRect]);

  useEffect(() => {
    setHighlightedIdx(-1);
  }, [query, dropdownOpen]);

  // Fermer la liste déroulante au clic extérieur
  useEffect(() => {
    const onPointerDown = (e: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(e.target as Node) &&
        inputRef.current &&
        !inputRef.current.contains(e.target as Node)
      ) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, []);

  // Touche Échap pour fermer la lightbox
  useEffect(() => {
    if (!lightboxOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLightboxOpen(false);
        setZoomIdx(0);
      }
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [lightboxOpen]);

  useEffect(() => {
    setImageFailed(false);
  }, [selected?.imageUrl]);

  const selectCandidate = (item: PortraitCandidate) => {
    setSelected(item);
    setQuery(item.displayName);
    setNotFoundQuery(null);
    setDropdownOpen(false);
    setZoomIdx(0);
  };

  const handleSubmitSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const raw = query.trim();
    if (!raw) return;
    const qNorm = normalizeQuery(raw);
    setDropdownOpen(false);
    setNotFoundQuery(null);

    // 1. Correspondance exacte dans les candidats déjà visibles
    const exactLocal = candidates.find((c) => c.normalizedName === qNorm);
    if (exactLocal) {
      selectCandidate(exactLocal);
      return;
    }

    // 2. Appel RPC anti-spoiler lookup_character_portrait(nom) sur correspondance exacte
    // (réservé aux utilisateurs connectés : un visiteur ne peut consulter que les personnages publics visibles)
    if (!isAuthenticated) {
      setSelected(null);
      setNotFoundQuery(raw);
      return;
    }

    setSearchingExact(true);
    try {
      const foundUrl = await lookupCharacterPortrait(raw);
      if (foundUrl) {
        setSelected({
          key: `exact:${qNorm}`,
          normalizedName: qNorm,
          displayName: raw,
          imageUrl: foundUrl,
          kind: 'exact_lookup',
          subtitle: isAdmin ? 'Trouvé dans le registre d’images' : 'Portrait trouvé dans les archives',
        });
        setZoomIdx(0);
      } else {
        setSelected(null);
        setNotFoundQuery(raw);
      }
    } catch {
      setSelected(null);
      setNotFoundQuery(raw);
    } finally {
      setSearchingExact(false);
    }
  };

  const clearSearch = () => {
    setQuery('');
    setSelected(null);
    setNotFoundQuery(null);
    setZoomIdx(0);
    inputRef.current?.focus();
  };

  const zoom = ZOOM_LEVELS[zoomIdx];
  const cycleZoom = () => setZoomIdx((i) => (i + 1) % ZOOM_LEVELS.length);

  return (
    <div className="space-y-6">
      <OrvWindow
        title="Visionneuse de Portraits"
        subtitle={
          isAdmin
            ? 'Accès complet MJ · Registre & entités cachées inclus'
            : 'Recherche sécurisée · Suggestions limitées au glossaire visible'
        }
      >
        <div className="space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <p className="max-w-2xl text-sm text-slate-300">
              {isAdmin ? (
                <>
                  Recherchez n’importe quel personnage du site (élèves, PNJ révélés ou cachés, Top 10
                  et registre d’images complet) pour afficher son portrait en grand et l’ouvrir en
                  plein écran.
                </>
              ) : (
                <>
                  Sélectionnez un personnage visible dans les suggestions ou saisissez son{' '}
                  <strong className="text-cyan-200">nom complet exact</strong> et validez pour
                  vérifier si son portrait existe dans les archives.
                </>
              )}
            </p>
            <div
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-mono text-[11px] ${isAdmin
                ? 'border-amber-400/50 bg-amber-500/10 text-amber-200'
                : 'border-sky-400/35 bg-sky-500/10 text-sky-200'
                }`}
            >
              {isAdmin ? (
                <>
                  <Shield className="h-3.5 w-3.5 text-amber-300" />
                  Mode MJ · {candidates.length} entrées
                </>
              ) : (
                <>
                  <Eye className="h-3.5 w-3.5 text-orv-cyan" />
                  Mode Joueur · {candidates.length} visibles
                </>
              )}
            </div>
          </div>

          {!isAdmin && isPreviewMode && (
            <div className="flex items-start gap-2 rounded-md border border-sky-400/20 bg-[#040a1a]/60 px-3 py-2 text-xs text-slate-400">
              <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-orv-cyan" />
              <span>
                En Mode Aperçu Local, aucun secret MJ ni nom caché n’est exposé. La recherche
                exacte ne consulte que l’index public de portraits.
              </span>
            </div>
          )}

          {/* Barre de recherche avec autocomplete */}
          <form onSubmit={handleSubmitSearch} className="relative flex flex-col gap-2.5 sm:flex-row">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-sky-400/70" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onFocus={() => {
                  syncDropdownRect();
                  setDropdownOpen(true);
                }}
                onChange={(e) => {
                  setQuery(e.target.value);
                  syncDropdownRect();
                  setDropdownOpen(true);
                  setNotFoundQuery(null);
                }}
                onKeyDown={(e) => {
                  if (!dropdownOpen && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
                    syncDropdownRect();
                    setDropdownOpen(true);
                    return;
                  }
                  if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    if (suggestions.length > 0) {
                      setHighlightedIdx((prev) => (prev + 1) % suggestions.length);
                    }
                  } else if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    if (suggestions.length > 0) {
                      setHighlightedIdx((prev) =>
                        prev <= 0 ? suggestions.length - 1 : prev - 1,
                      );
                    }
                  } else if (e.key === 'Enter' && dropdownOpen && highlightedIdx >= 0 && suggestions[highlightedIdx]) {
                    e.preventDefault();
                    selectCandidate(suggestions[highlightedIdx]);
                  } else if (e.key === 'Escape') {
                    setDropdownOpen(false);
                  }
                }}
                placeholder={
                  isAdmin
                    ? 'Taper le nom d’un élève, PNJ, Top 10 ou registre MJ...'
                    : 'Nom d’un personnage visible ou nom complet exact...'
                }
                aria-label="Rechercher un portrait de personnage"
                className="orv-input min-h-[44px] pl-10 pr-10"
                autoComplete="off"
              />
              {query && (
                <button
                  type="button"
                  onClick={clearSearch}
                  aria-label="Effacer la recherche"
                  className="absolute right-1.5 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-md text-slate-400 transition hover:bg-slate-800 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              )}

              {/* Menu déroulant autocomplete rendu en portail pour éviter tout problème de z-index / overflow */}
              {dropdownOpen &&
                !loading &&
                suggestions.length > 0 &&
                dropdownRect &&
                typeof document !== 'undefined' &&
                createPortal(
                  <div
                    ref={dropdownRef}
                    role="listbox"
                    style={{
                      position: 'fixed',
                      top: `${dropdownRect.top}px`,
                      left: `${dropdownRect.left}px`,
                      width: `${dropdownRect.width}px`,
                      zIndex: 9999,
                    }}
                    className="max-h-72 overflow-y-auto rounded-lg border border-orv-cyan/40 bg-[#050b1c]/98 p-1.5 shadow-[0_16px_44px_rgba(0,0,0,0.8)] backdrop-blur-md"
                  >
                    <div className="px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider text-slate-500">
                      {query.trim() ? 'Suggestions correspondantes' : 'Suggestions rapides'} ({suggestions.length})
                    </div>
                    {suggestions.map((item, idx) => {
                      const badge = KIND_LABELS[item.kind];
                      const active = idx === highlightedIdx;
                      return (
                        <button
                          key={item.key}
                          type="button"
                          role="option"
                          aria-selected={active}
                          onMouseEnter={() => setHighlightedIdx(idx)}
                          onMouseDown={(e) => {
                            e.preventDefault();
                            selectCandidate(item);
                          }}
                          className={`flex min-h-[48px] w-full items-center gap-3 rounded-md px-2.5 py-1.5 text-left transition ${
                            active ? 'bg-orv-cyan/20' : 'hover:bg-sky-500/15'
                          }`}
                        >
                          <div className="h-9 w-9 shrink-0 overflow-hidden rounded border border-sky-400/25 bg-slate-900/90">
                            <PortraitImage
                              src={item.imageUrl}
                              alt={item.displayName}
                              className={`h-full w-full object-cover object-top ${item.isSilhouette ? 'opacity-80 brightness-75' : ''}`}
                              iconClassName="h-4 w-4"
                            />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <span className="truncate font-display text-sm font-semibold text-white">
                                {item.displayName}
                              </span>
                              {item.isHidden && isAdmin && (
                                <EyeOff className="h-3.5 w-3.5 shrink-0 text-amber-300/80" />
                              )}
                            </div>
                            <div className="truncate font-mono text-[11px] text-slate-400">
                              {item.subtitle}
                            </div>
                          </div>
                          <span
                            className={`shrink-0 rounded border px-1.5 py-0.5 font-mono text-[10px] uppercase ${badge.className}`}
                          >
                            {badge.label}
                          </span>
                        </button>
                      );
                    })}
                  </div>,
                  document.body,
                )}
            </div>

            <button
              type="submit"
              disabled={searchingExact || !query.trim()}
              className="orv-btn-primary min-h-[44px] shrink-0 justify-center px-5"
            >
              {searchingExact ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Search className="h-4 w-4" />
              )}
              Rechercher
            </button>
          </form>
        </div>
      </OrvWindow>

      {/* Zone d'affichage du portrait */}
      <OrvWindow
        title={selected ? selected.displayName : 'Cadre d’Affichage'}
        subtitle={
          selected
            ? selected.subtitle
            : loading
              ? 'Chargement de la base...'
              : 'En attente de sélection'
        }
      >
        {loading ? (
          <div className="flex min-h-[300px] items-center justify-center gap-2 font-mono text-sm text-sky-300">
            <Loader2 className="h-5 w-5 animate-spin text-orv-cyan" />
            Chargement des archives visuelles...
          </div>
        ) : notFoundQuery ? (
          <div className="flex min-h-[280px] flex-col items-center justify-center gap-3 rounded-lg border border-sky-400/15 bg-[#040a1a]/60 px-4 py-10 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-full border border-slate-700 bg-slate-900/80 text-slate-500">
              <ImageIcon className="h-6 w-6" />
            </div>
            <div className="font-display text-lg font-bold text-slate-200">
              Aucun portrait trouvé pour ce nom
            </div>
            <p className="max-w-md text-xs text-slate-400">
              Vérifiez l’orthographe exacte de <strong className="text-slate-200">« {notFoundQuery} »</strong>{' '}
              ou sélectionnez un personnage depuis les suggestions.
            </p>
          </div>
        ) : !selected ? (
          <div className="flex min-h-[280px] flex-col items-center justify-center gap-3 rounded-lg border border-dashed border-sky-400/25 bg-[#040a1a]/50 px-4 py-10 text-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-full border border-orv-cyan/30 bg-orv-cyan/10 text-orv-cyan shadow-[0_0_24px_rgba(0,210,255,0.16)]">
              <ImageIcon className="h-7 w-7" />
            </div>
            <div className="font-display text-lg font-bold uppercase tracking-wider text-cyan-100">
              Sélectionnez un personnage
            </div>
            <p className="max-w-md text-xs text-slate-400">
              Tapez un nom ci-dessus pour inspecter son portrait en haute lisibilité et l’agrandir en
              plein écran.
            </p>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-5">
            {/* Métadonnées légères */}
            <div className="flex w-full flex-wrap items-center justify-between gap-2 border-b border-sky-400/15 pb-3">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 font-mono text-[11px] uppercase ${KIND_LABELS[selected.kind].className}`}
                >
                  {selected.kind === 'power' && <Crown className="h-3 w-3" />}
                  {KIND_LABELS[selected.kind].label}
                </span>
                {selected.isSilhouette && (
                  <span className="rounded border border-slate-600/60 bg-slate-800/70 px-2 py-0.5 font-mono text-[11px] text-slate-300">
                    Puissance non révélée (silhouette)
                  </span>
                )}
                {selected.isHidden && isAdmin && selected.kind !== 'power' && (
                  <span className="inline-flex items-center gap-1 rounded border border-amber-400/45 bg-amber-500/10 px-2 py-0.5 font-mono text-[11px] text-amber-200">
                    <EyeOff className="h-3 w-3" />
                    Non révélé aux joueurs
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {selected.imageUrl && !imageFailed && (
                  <button
                    type="button"
                    onClick={() => {
                      setZoomIdx(0);
                      setLightboxOpen(true);
                    }}
                    className="orv-btn-ghost min-h-[40px] px-3 py-1.5 text-xs"
                  >
                    <Maximize2 className="h-3.5 w-3.5 text-orv-cyan" />
                    Plein écran
                  </button>
                )}
                {selected.sheetTo && (
                  <Link
                    to={selected.sheetTo}
                    className="orv-btn-primary min-h-[40px] px-3 py-1.5 text-xs"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Ouvrir la fiche
                  </Link>
                )}
              </div>
            </div>

            {/* Cadre image centré */}
            {selected.imageUrl && !imageFailed ? (
              <button
                type="button"
                onClick={() => {
                  setZoomIdx(0);
                  setLightboxOpen(true);
                }}
                aria-label={`Ouvrir le portrait de ${selected.displayName} en plein écran`}
                className="group relative flex w-full max-w-2xl items-center justify-center overflow-hidden rounded-xl border border-orv-cyan/35 bg-[#030816]/90 p-3 shadow-[0_0_40px_rgba(0,210,255,0.12)] transition hover:border-orv-cyan/80 hover:shadow-[0_0_48px_rgba(0,210,255,0.24)] sm:p-5"
              >
                <img
                  src={resolveAssetUrl(selected.imageUrl)}
                  alt={selected.displayName}
                  referrerPolicy="no-referrer"
                  onError={() => setImageFailed(true)}
                  className="max-h-[65vh] w-auto max-w-full rounded-lg object-contain transition duration-300 group-hover:scale-[1.015]"
                />
                <span className="pointer-events-none absolute bottom-3 right-3 inline-flex items-center gap-1.5 rounded-md border border-orv-cyan/50 bg-[#040a1a]/85 px-2.5 py-1.5 font-mono text-[11px] text-cyan-100 opacity-90 backdrop-blur-sm transition group-hover:opacity-100">
                  <Maximize2 className="h-3.5 w-3.5 text-orv-cyan" />
                  Agrandir
                </span>
              </button>
            ) : (
              <div className="flex min-h-[260px] w-full max-w-md flex-col items-center justify-center gap-3 rounded-xl border border-slate-700/70 bg-[#040a1a]/75 p-8 text-center">
                <User className="h-14 w-14 text-slate-600" />
                <p className="text-sm text-slate-300">
                  {imageFailed
                    ? 'Impossible de charger cette image distante (hébergeur bloqué ou lien invalide).'
                    : 'Aucun portrait n’est encore associé à ce personnage.'}
                </p>
              </div>
            )}
          </div>
        )}
      </OrvWindow>

      {/* Lightbox Plein Écran */}
      {lightboxOpen && selected?.imageUrl && !imageFailed && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Portrait plein écran : ${selected.displayName}`}
          className="fixed inset-0 z-50 flex flex-col bg-[#02050d]/95 backdrop-blur-md"
          onClick={() => {
            setLightboxOpen(false);
            setZoomIdx(0);
          }}
        >
          {/* Barre supérieure fixe */}
          <div
            className="flex shrink-0 items-center justify-between gap-3 border-b border-sky-400/20 bg-[#040814]/90 px-3 py-2.5 sm:px-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="min-w-0">
              <div className="truncate font-display text-sm font-bold uppercase tracking-wider text-cyan-100 sm:text-base">
                {selected.displayName}
              </div>
              <div className="truncate font-mono text-[11px] text-slate-400">
                {selected.subtitle} · Zoom {Math.round(zoom * 100)}%
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={cycleZoom}
                aria-label="Changer le niveau de zoom"
                className="flex min-h-[44px] items-center gap-1.5 rounded-md border border-sky-400/35 bg-slate-900/80 px-3 font-mono text-xs text-cyan-100 transition hover:border-orv-cyan hover:bg-sky-500/20"
              >
                {zoom === 1 ? <ZoomIn className="h-4 w-4" /> : <ZoomOut className="h-4 w-4" />}
                <span>{Math.round(zoom * 100)}%</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setLightboxOpen(false);
                  setZoomIdx(0);
                }}
                aria-label="Fermer le plein écran"
                className="flex h-[44px] w-[44px] items-center justify-center rounded-md border border-rose-400/45 bg-rose-500/15 text-rose-100 transition hover:border-rose-300 hover:bg-rose-500/30"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>

          {/* Conteneur zoomable & scrollable tactilement */}
          <div className="flex flex-1 items-center justify-center overflow-auto p-3 sm:p-6">
            <img
              src={resolveAssetUrl(selected.imageUrl)}
              alt={selected.displayName}
              referrerPolicy="no-referrer"
              onClick={(e) => {
                e.stopPropagation();
                cycleZoom();
              }}
              style={
                zoom === 1
                  ? undefined
                  : {
                    width: `${zoom * 100}%`,
                    maxWidth: 'none',
                    maxHeight: 'none',
                  }
              }
              className={`rounded-lg object-contain transition-all duration-200 ${zoom === 1
                ? 'max-h-[calc(100dvh-5.5rem)] max-w-full cursor-zoom-in'
                : 'h-auto cursor-zoom-out'
                }`}
            />
          </div>
        </div>
      )}
    </div>
  );
}
