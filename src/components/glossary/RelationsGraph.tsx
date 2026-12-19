import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Crosshair,
  Eye,
  List,
  Lock,
  Maximize2,
  Network,
  Plus,
  Search,
  Share2,
  Trash2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { deleteEntityRelation, publishRelationToPlayers } from '../../data/dataService';
import { resolveAssetUrl } from '../../lib/supabase';
import type {
  EntityRelation,
  EntityType,
  GraphEntityRef,
  RelationType,
} from '../../types/database';
import { OrvWindow } from '../orv/OrvWindow';
import { RELATION_COLORS, RELATION_TYPES, RelationModal } from '../relations/RelationModal';

interface RelationsGraphProps {
  entities: GraphEntityRef[];
  relations: EntityRelation[];
  initialFocusKey?: string | null;
  onRefresh: () => void;
}

interface SimNode {
  key: string;
  ref: GraphEntityRef;
  x: number;
  y: number;
  vx: number;
  vy: number;
}

const NODE_COLORS: Record<EntityType, { stroke: string; fill: string; badge: string }> = {
  student: { stroke: '#00d2ff', fill: '#08203e', badge: 'Élève' },
  npc: { stroke: '#34d399', fill: '#062622', badge: 'PNJ' },
  power: { stroke: '#fbbf24', fill: '#2c1e06', badge: 'Top 10' },
  organization: { stroke: '#a78bfa', fill: '#1e1338', badge: 'Organisation' },
};

function initials(name: string): string {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || '')
    .join('');
}

export function RelationsGraph({
  entities,
  relations,
  initialFocusKey = null,
  onRefresh,
}: RelationsGraphProps) {
  const { isAuthenticated, isAdmin, isViewingAs, effectiveUserId } = useAuth();
  const currentUserId = effectiveUserId;
  const navigate = useNavigate();

  // Bascule MJ : Réseau Joueurs (public) vs Réseau MJ complet (inclut gm_only)
  const [networkMode, setNetworkMode] = useState<'public' | 'gm_all'>(
    isAdmin ? 'gm_all' : 'public',
  );
  const [typeFilter, setTypeFilter] = useState<'ALL' | RelationType>('ALL');
  const [entityTypeFilter, setEntityTypeFilter] = useState<'ALL' | EntityType>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [onlyConnected, setOnlyConnected] = useState(true);
  const [focusMode, setFocusMode] = useState(Boolean(initialFocusKey));
  const [selectedKey, setSelectedKey] = useState<string | null>(initialFocusKey);

  // Mode affichage : Graphe interactif (par défaut desktop) ou Liste tactile (idéal mobile)
  const [viewMode, setViewMode] = useState<'graph' | 'list'>(() =>
    typeof window !== 'undefined' && window.innerWidth < 640 ? 'list' : 'graph',
  );

  // Pan & Zoom SVG
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [draggingNodeKey, setDraggingNodeKey] = useState<string | null>(null);
  const [isPanning, setIsPanning] = useState(false);
  const panStartRef = useRef<{ x: number; y: number; panX: number; panY: number } | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  // Modale ajout relation
  const [addModalOpen, setAddModalOpen] = useState(false);

  const entityMap = useMemo(() => new Map(entities.map((e) => [e.key, e])), [entities]);

  // Filtrage des relations selon mode MJ + type
  const visibleRelations = useMemo(() => {
    return relations.filter((r) => {
      if (networkMode === 'public') {
        if (r.visibility === 'gm_only') return false;
        if (r.visibility === 'private' && !isAdmin && r.created_by !== currentUserId) return false;
      }
      if (typeFilter !== 'ALL' && r.relation_type !== typeFilter) return false;
      const srcExists = entityMap.has(`${r.source_type}:${r.source_id}`);
      const tgtExists = entityMap.has(`${r.target_type}:${r.target_id}`);
      return srcExists && tgtExists;
    });
  }, [relations, networkMode, typeFilter, entityMap, isAdmin, currentUserId]);

  // Calcul des nœuds à afficher
  const visibleEntities = useMemo(() => {
    const connectedKeys = new Set<string>();
    visibleRelations.forEach((r) => {
      connectedKeys.add(`${r.source_type}:${r.source_id}`);
      connectedKeys.add(`${r.target_type}:${r.target_id}`);
    });

    let focusNeighborKeys: Set<string> | null = null;
    if (focusMode && selectedKey) {
      focusNeighborKeys = new Set([selectedKey]);
      visibleRelations.forEach((r) => {
        const sKey = `${r.source_type}:${r.source_id}`;
        const tKey = `${r.target_type}:${r.target_id}`;
        if (sKey === selectedKey) focusNeighborKeys!.add(tKey);
        if (tKey === selectedKey) focusNeighborKeys!.add(sKey);
      });
    }

    const q = searchQuery.trim().toLowerCase();

    return entities.filter((e) => {
      if (focusNeighborKeys && !focusNeighborKeys.has(e.key)) return false;
      if (entityTypeFilter !== 'ALL' && e.type !== entityTypeFilter) return false;
      if (onlyConnected && !focusNeighborKeys && !connectedKeys.has(e.key) && e.key !== selectedKey) {
        return false;
      }
      if (q) {
        const match =
          e.name.toLowerCase().includes(q) ||
          (e.subtitle || '').toLowerCase().includes(q) ||
          e.group.toLowerCase().includes(q);
        if (!match && e.key !== selectedKey) return false;
      }
      return true;
    });
  }, [
    entities,
    visibleRelations,
    focusMode,
    selectedKey,
    entityTypeFilter,
    onlyConnected,
    searchQuery,
  ]);

  const visibleKeySet = useMemo(() => new Set(visibleEntities.map((e) => e.key)), [visibleEntities]);

  const activeEdges = useMemo(() => {
    return visibleRelations.filter(
      (r) =>
        visibleKeySet.has(`${r.source_type}:${r.source_id}`) &&
        visibleKeySet.has(`${r.target_type}:${r.target_id}`),
    );
  }, [visibleRelations, visibleKeySet]);

  // Layout force-directed léger et déterministe
  const [nodes, setNodes] = useState<SimNode[]>([]);

  useEffect(() => {
    const width = 900;
    const height = 560;
    const cx = width / 2;
    const cy = height / 2;
    const count = visibleEntities.length;

    const simNodes: SimNode[] = visibleEntities.map((ref, idx) => {
      const angle = (idx / Math.max(1, count)) * Math.PI * 2;
      const radius = ref.key === selectedKey ? 10 : 120 + (idx % 3) * 55;
      return {
        key: ref.key,
        ref,
        x: cx + Math.cos(angle) * radius,
        y: cy + Math.sin(angle) * radius,
        vx: 0,
        vy: 0,
      };
    });

    const nodeByKey = new Map(simNodes.map((n) => [n.key, n]));

    // 140 itérations de relaxation rapide
    const iterations = Math.min(150, Math.max(70, count * 3));
    for (let step = 0; step < iterations; step++) {
      // Répulsion
      for (let i = 0; i < simNodes.length; i++) {
        for (let j = i + 1; j < simNodes.length; j++) {
          const a = simNodes[i];
          const b = simNodes[j];
          let dx = a.x - b.x;
          let dy = a.y - b.y;
          const distSq = dx * dx + dy * dy || 1;
          const dist = Math.sqrt(distSq);
          const force = 3200 / distSq;
          dx = (dx / dist) * force;
          dy = (dy / dist) * force;
          a.vx += dx;
          a.vy += dy;
          b.vx -= dx;
          b.vy -= dy;
        }
      }

      // Attraction le long des arêtes
      for (const edge of activeEdges) {
        const a = nodeByKey.get(`${edge.source_type}:${edge.source_id}`);
        const b = nodeByKey.get(`${edge.target_type}:${edge.target_id}`);
        if (!a || !b) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.sqrt(dx * dx + dy * dy) || 1;
        const desired = 145;
        const pull = (dist - desired) * 0.04;
        const fx = (dx / dist) * pull;
        const fy = (dy / dist) * pull;
        a.vx += fx;
        a.vy += fy;
        b.vx -= fx;
        b.vy -= fy;
      }

      // Gravité centrale
      for (const n of simNodes) {
        n.vx += (cx - n.x) * 0.012;
        n.vy += (cy - n.y) * 0.012;
        n.x += n.vx * 0.6;
        n.y += n.vy * 0.6;
        n.vx *= 0.72;
        n.vy *= 0.72;
      }
    }

    setNodes(simNodes);
  }, [visibleEntities, activeEdges, selectedKey]);

  const nodePosMap = useMemo(() => new Map(nodes.map((n) => [n.key, n])), [nodes]);

  // Dragging d'un nœud ou pan du canvas
  const getSvgCoords = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return { x: 0, y: 0 };
    const rect = svg.getBoundingClientRect();
    const viewX = ((clientX - rect.left) / rect.width) * 900;
    const viewY = ((clientY - rect.top) / rect.height) * 560;
    return {
      x: (viewX - 450 - pan.x) / zoom + 450,
      y: (viewY - 280 - pan.y) / zoom + 280,
    };
  };

  const handleSvgPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.target === svgRef.current) {
      e.currentTarget.setPointerCapture?.(e.pointerId);
      setIsPanning(true);
      panStartRef.current = { x: e.clientX, y: e.clientY, panX: pan.x, panY: pan.y };
    }
  };

  const handleSvgPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (draggingNodeKey) {
      const pt = getSvgCoords(e.clientX, e.clientY);
      setNodes((prev) =>
        prev.map((n) => (n.key === draggingNodeKey ? { ...n, x: pt.x, y: pt.y } : n)),
      );
      return;
    }
    if (isPanning && panStartRef.current) {
      const dx = e.clientX - panStartRef.current.x;
      const dy = e.clientY - panStartRef.current.y;
      setPan({ x: panStartRef.current.panX + dx, y: panStartRef.current.panY + dy });
    }
  };

  const stopDragging = () => {
    setDraggingNodeKey(null);
    setIsPanning(false);
    panStartRef.current = null;
  };

  const selectedEntity = selectedKey ? entityMap.get(selectedKey) ?? null : null;
  const selectedRelations = useMemo(() => {
    if (!selectedKey) return [];
    return activeEdges.filter(
      (r) =>
        `${r.source_type}:${r.source_id}` === selectedKey ||
        `${r.target_type}:${r.target_id}` === selectedKey,
    );
  }, [activeEdges, selectedKey]);

  const openEntitySheet = (ref: GraphEntityRef) => {
    if (ref.type === 'student') navigate(`/ranking?student=${ref.id}`);
    else if (ref.type === 'npc') navigate(`/glossary?npc=${ref.id}`);
    else if (ref.type === 'organization') navigate(`/glossary?org=${ref.id}`);
    else navigate(`/stele?power=${ref.id}`);
  };

  const handlePublish = async (rel: EntityRelation) => {
    await publishRelationToPlayers(rel, currentUserId ?? undefined);
    onRefresh();
  };

  const handleDelete = async (rel: EntityRelation) => {
    if (!window.confirm('Supprimer cette relation ?')) return;
    await deleteEntityRelation(rel.id);
    onRefresh();
  };

  return (
    <div className="space-y-4">
      {/* Barre d'outils & filtres */}
      <OrvWindow
        title="Carte des Relations"
        subtitle={`${nodes.length} personnages · ${activeEdges.length} liens`}
        headerRight={
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex rounded-md border border-sky-400/30 bg-slate-950 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setViewMode('graph')}
                className={`flex min-h-[36px] items-center gap-1 rounded px-2.5 py-1 font-display transition sm:min-h-0 ${
                  viewMode === 'graph'
                    ? 'bg-orv-cyan/20 text-cyan-100'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Network className="h-3.5 w-3.5" />
                Graphe
              </button>
              <button
                type="button"
                onClick={() => setViewMode('list')}
                className={`flex min-h-[36px] items-center gap-1 rounded px-2.5 py-1 font-display transition sm:min-h-0 ${
                  viewMode === 'list'
                    ? 'bg-orv-cyan/20 text-cyan-100'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <List className="h-3.5 w-3.5" />
                Liste
              </button>
            </div>
            {isAdmin && (
              <div className="flex rounded-md border border-amber-400/35 bg-slate-950 p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setNetworkMode('public')}
                  className={`flex items-center gap-1 rounded px-2.5 py-1 font-display transition ${
                    networkMode === 'public'
                      ? 'bg-orv-cyan/20 text-cyan-100'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Eye className="h-3.5 w-3.5" />
                  Réseau Joueurs
                </button>
                <button
                  type="button"
                  onClick={() => setNetworkMode('gm_all')}
                  className={`flex items-center gap-1 rounded px-2.5 py-1 font-display transition ${
                    networkMode === 'gm_all'
                      ? 'bg-amber-500/25 text-amber-200'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Lock className="h-3.5 w-3.5" />
                  Réseau MJ complet
                </button>
              </div>
            )}
            {isAuthenticated && !isViewingAs && (
              <button
                type="button"
                onClick={() => setAddModalOpen(true)}
                className="orv-btn-primary px-3 py-1.5 text-xs"
              >
                <Plus className="h-3.5 w-3.5" />
                Nouvelle relation
              </button>
            )}
          </div>
        }
      >
        <div className="grid gap-3 md:grid-cols-4">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-sky-400/70" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Chercher un nœud..."
              className="orv-input pl-9 text-xs"
            />
          </div>

          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as 'ALL' | RelationType)}
            className="orv-input text-xs"
          >
            <option value="ALL">Tous les types de liens</option>
            {RELATION_TYPES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>

          <select
            value={entityTypeFilter}
            onChange={(e) => setEntityTypeFilter(e.target.value as 'ALL' | EntityType)}
            className="orv-input text-xs"
          >
            <option value="ALL">Élèves + PNJ + Top 10 + Orgs</option>
            <option value="student">Élèves uniquement</option>
            <option value="npc">PNJ uniquement</option>
            <option value="power">Top 10 uniquement</option>
            <option value="organization">Organisations uniquement</option>
          </select>

          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-300">
            <label className="flex cursor-pointer items-center gap-1.5">
              <input
                type="checkbox"
                checked={onlyConnected}
                onChange={(e) => setOnlyConnected(e.target.checked)}
                className="accent-cyan-400"
              />
              Uniquement reliés
            </label>
            {selectedKey && (
              <label className="flex cursor-pointer items-center gap-1.5 text-orv-cyan">
                <input
                  type="checkbox"
                  checked={focusMode}
                  onChange={(e) => setFocusMode(e.target.checked)}
                  className="accent-cyan-400"
                />
                Focus voisinage
              </label>
            )}
          </div>
        </div>

        {/* Légende couleurs */}
        <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-sky-400/15 pt-2.5 text-[11px] text-slate-400">
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full border border-orv-cyan bg-[#08203e]" />
            Élève
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full border border-emerald-400 bg-[#062622]" />
            PNJ
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full border border-amber-400 bg-[#2c1e06]" />
            Top 10
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full border border-violet-400 bg-[#1e1338]" />
            Organisation
          </span>
          <span className="text-slate-600">|</span>
          {(['Allié', 'Famille', 'Rival', 'Ennemi', 'Amour', 'Mentor'] as RelationType[]).map(
            (rt) => (
              <span key={rt} className="flex items-center gap-1">
                <span
                  className="inline-block h-0.5 w-3"
                  style={{ backgroundColor: RELATION_COLORS[rt] }}
                />
                {rt}
              </span>
            ),
          )}
          {isAdmin && (
            <span className="flex items-center gap-1 text-amber-300">
              <span className="inline-block w-4 border-t border-dashed border-amber-300" />
              Secret MJ
            </span>
          )}
        </div>
      </OrvWindow>

      {/* Zone Graphe / Liste + Panneau latéral inspecteur */}
      {viewMode === 'list' ? (
        <OrvWindow
          title="Liste des Relations"
          subtitle={`${activeEdges.length} liens affichés`}
        >
          {activeEdges.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-400">
              Aucune relation ne correspond aux filtres actuels.
            </p>
          ) : (
            <div className="space-y-2.5">
              {activeEdges.map((edge) => {
                const src = entityMap.get(`${edge.source_type}:${edge.source_id}`);
                const tgt = entityMap.get(`${edge.target_type}:${edge.target_id}`);
                if (!src || !tgt) return null;
                const color = RELATION_COLORS[edge.relation_type] || '#38bdf8';
                return (
                  <div
                    key={edge.id}
                    className="flex flex-col gap-2 rounded-lg border border-sky-400/20 bg-[#040a1a]/75 p-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5 text-sm">
                        <button
                          type="button"
                          onClick={() => openEntitySheet(src)}
                          className="font-display font-bold text-white hover:text-orv-cyan"
                        >
                          {src.name}
                        </button>
                        <span
                          className="rounded border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase"
                          style={{ borderColor: color, color }}
                        >
                          {edge.is_bidirectional ? '↔' : '→'} {edge.relation_type}
                        </span>
                        <button
                          type="button"
                          onClick={() => openEntitySheet(tgt)}
                          className="font-display font-bold text-white hover:text-orv-cyan"
                        >
                          {tgt.name}
                        </button>
                        {edge.visibility === 'private' && (
                          <span className="rounded border border-violet-400/45 bg-violet-500/15 px-1.5 py-0.5 font-mono text-[10px] text-violet-200">
                            Privée
                          </span>
                        )}
                        {edge.visibility === 'gm_only' && (
                          <span className="rounded border border-amber-400/45 bg-amber-500/15 px-1.5 py-0.5 font-mono text-[10px] text-amber-200">
                            MJ
                          </span>
                        )}
                      </div>
                      {(edge.label || edge.description) && (
                        <p className="text-xs text-slate-300">
                          {edge.label}
                          {edge.label && edge.description ? ' — ' : ''}
                          {edge.description}
                        </p>
                      )}
                    </div>
                    {isAdmin && (
                      <div className="flex shrink-0 items-center gap-2">
                        {edge.visibility === 'private' && (
                          <span className="rounded border border-violet-400/45 bg-violet-500/15 px-1.5 py-0.5 font-mono text-[10px] text-violet-200">
                            Privée
                          </span>
                        )}
                        {edge.visibility === 'gm_only' && (
                          <button
                            type="button"
                            onClick={() => handlePublish(edge)}
                            className="orv-btn-ghost min-h-[38px] px-2.5 py-1 text-xs"
                          >
                            <Share2 className="h-3.5 w-3.5" />
                            Publier
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleDelete(edge)}
                          className="orv-btn-danger min-h-[38px] px-2.5 py-1 text-xs"
                          aria-label="Supprimer la relation"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </OrvWindow>
      ) : (
      <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
        <div className="orv-window relative overflow-hidden rounded-lg bg-[#030713]">
          {/* Contrôles zoom */}
          <div className="absolute right-3 top-3 z-10 flex flex-col gap-1.5">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(2.4, +(z + 0.2).toFixed(2)))}
              className="rounded border border-sky-400/30 bg-[#040a1a]/90 p-1.5 text-sky-200 hover:border-orv-cyan"
              title="Zoomer"
            >
              <ZoomIn className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.45, +(z - 0.2).toFixed(2)))}
              className="rounded border border-sky-400/30 bg-[#040a1a]/90 p-1.5 text-sky-200 hover:border-orv-cyan"
              title="Dézoomer"
            >
              <ZoomOut className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                setZoom(1);
                setPan({ x: 0, y: 0 });
              }}
              className="rounded border border-sky-400/30 bg-[#040a1a]/90 p-1.5 text-sky-200 hover:border-orv-cyan"
              title="Recentrer la vue"
            >
              <Maximize2 className="h-4 w-4" />
            </button>
          </div>

          {nodes.length === 0 ? (
            <div className="flex h-[480px] flex-col items-center justify-center gap-3 p-6 text-center text-sm text-slate-400">
              <p>Aucun personnage ou lien affiché avec les filtres actuels.</p>
              {onlyConnected && (
                <button
                  type="button"
                  onClick={() => setOnlyConnected(false)}
                  className="orv-btn-ghost text-xs"
                >
                  Afficher aussi les personnages sans lien
                </button>
              )}
            </div>
          ) : (
            <svg
              ref={svgRef}
              viewBox="0 0 900 560"
              className="h-[400px] w-full touch-none cursor-grab select-none active:cursor-grabbing sm:h-[520px]"
              onPointerDown={handleSvgPointerDown}
              onPointerMove={handleSvgPointerMove}
              onPointerUp={stopDragging}
              onPointerCancel={stopDragging}
              onPointerLeave={stopDragging}
              onWheel={(e) => {
                e.preventDefault();
                const delta = e.deltaY > 0 ? -0.1 : 0.1;
                setZoom((z) => Math.min(2.4, Math.max(0.45, +(z + delta).toFixed(2))));
              }}
            >
              <defs>
                <marker
                  id="orv-arrow"
                  viewBox="0 0 10 10"
                  refX="22"
                  refY="5"
                  markerWidth="6"
                  markerHeight="6"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 1 L 10 5 L 0 9 z" fill="#38bdf8" fillOpacity="0.7" />
                </marker>
              </defs>

              <g transform={`translate(${450 + pan.x}, ${280 + pan.y}) scale(${zoom}) translate(-450, -280)`}>
                {/* Liens */}
                {activeEdges.map((edge) => {
                  const s = nodePosMap.get(`${edge.source_type}:${edge.source_id}`);
                  const t = nodePosMap.get(`${edge.target_type}:${edge.target_id}`);
                  if (!s || !t) return null;

                  const color = RELATION_COLORS[edge.relation_type] || '#38bdf8';
                  const isHighlighted =
                    !selectedKey || s.key === selectedKey || t.key === selectedKey;
                  const midX = (s.x + t.x) / 2;
                  const midY = (s.y + t.y) / 2 - 14;

                  return (
                    <g key={edge.id} opacity={isHighlighted ? 0.92 : 0.2}>
                      <path
                        d={`M ${s.x} ${s.y} Q ${midX} ${midY} ${t.x} ${t.y}`}
                        fill="none"
                        stroke={color}
                        strokeWidth={isHighlighted ? 2.1 : 1.2}
                        strokeDasharray={edge.visibility === 'gm_only' ? '5 4' : undefined}
                        markerEnd={edge.is_bidirectional ? undefined : 'url(#orv-arrow)'}
                      />
                      {isHighlighted && (
                        <text
                          x={midX}
                          y={midY}
                          textAnchor="middle"
                          className="pointer-events-none fill-slate-200 font-mono text-[9px]"
                        >
                          {edge.label || edge.relation_type}
                        </text>
                      )}
                    </g>
                  );
                })}

                {/* Nœuds */}
                {nodes.map((node) => {
                  const style = NODE_COLORS[node.ref.type];
                  const isSelected = selectedKey === node.key;
                  const radius = node.ref.type === 'power' ? 23 : 19;

                  return (
                    <g
                      key={node.key}
                      transform={`translate(${node.x}, ${node.y})`}
                      className="cursor-pointer"
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        setDraggingNodeKey(node.key);
                      }}
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedKey(node.key);
                      }}
                    >
                      {isSelected && (
                        <circle
                          r={radius + 6}
                          fill="none"
                          stroke="#00d2ff"
                          strokeWidth="1.5"
                          strokeDasharray="3 3"
                        />
                      )}

                      <clipPath id={`clip-${node.key.replace(/[^a-zA-Z0-9_-]/g, '_')}`}>
                        <circle r={radius - 1} />
                      </clipPath>

                      <circle
                        r={radius}
                        fill={style.fill}
                        stroke={style.stroke}
                        strokeWidth={isSelected ? 2.8 : 1.8}
                      />

                      <text
                        textAnchor="middle"
                        dy="0.35em"
                        className="pointer-events-none fill-cyan-100/90 font-display text-[11px] font-bold"
                      >
                        {initials(node.ref.name)}
                      </text>

                      {node.ref.avatarUrl && (
                        <image
                          href={resolveAssetUrl(node.ref.avatarUrl)}
                          x={-(radius - 1)}
                          y={-(radius - 1)}
                          width={(radius - 1) * 2}
                          height={(radius - 1) * 2}
                          preserveAspectRatio="xMidYMid slice"
                          clipPath={`url(#clip-${node.key.replace(/[^a-zA-Z0-9_-]/g, '_')})`}
                          onError={(e) => {
                            (e.currentTarget as SVGImageElement).style.display = 'none';
                          }}
                        />
                      )}

                      <text
                        y={radius + 13}
                        textAnchor="middle"
                        className="pointer-events-none fill-slate-100 font-display text-[11px] font-semibold"
                        style={{ textShadow: '0 1px 4px #000' }}
                      >
                        {node.ref.name}
                      </text>
                    </g>
                  );
                })}
              </g>
            </svg>
          )}
        </div>

        {/* Inspecteur latéral du nœud sélectionné */}
        <OrvWindow
          title={selectedEntity ? selectedEntity.name : 'Inspecteur'}
          subtitle={
            selectedEntity ? NODE_COLORS[selectedEntity.type].badge : 'Sélectionnez un nœud'
          }
          className="h-fit"
        >
          {!selectedEntity ? (
            <div className="space-y-2 text-xs text-slate-400">
              <p>
                Cliquez sur un personnage dans le graphe pour isoler ses relations, consulter sa
                fiche ou ajouter un nouveau lien.
              </p>
              <p className="font-mono text-[11px] text-slate-500">
                Astuce : faites glisser les nœuds pour réorganiser la constellation.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {selectedEntity.subtitle && (
                <div className="text-xs text-sky-300">{selectedEntity.subtitle}</div>
              )}

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => openEntitySheet(selectedEntity)}
                  className="orv-btn-primary px-3 py-1.5 text-xs"
                >
                  Ouvrir la fiche
                </button>
                <button
                  type="button"
                  onClick={() => setFocusMode((v) => !v)}
                  className="orv-btn-ghost px-2.5 py-1.5 text-xs"
                >
                  <Crosshair className="h-3.5 w-3.5 text-orv-cyan" />
                  {focusMode ? 'Vue globale' : 'Mode focus'}
                </button>
              </div>

              <div className="border-t border-sky-400/20 pt-3">
                <div className="mb-2 font-mono text-[11px] uppercase text-slate-400">
                  Liens directs ({selectedRelations.length})
                </div>
                <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
                  {selectedRelations.map((r) => {
                    const sKey = `${r.source_type}:${r.source_id}`;
                    const otherKey =
                      sKey === selectedEntity.key ? `${r.target_type}:${r.target_id}` : sKey;
                    const other = entityMap.get(otherKey);
                    if (!other) return null;
                    const color = RELATION_COLORS[r.relation_type] || '#38bdf8';

                    return (
                      <div
                        key={r.id}
                        className="rounded border border-sky-400/15 bg-[#040a1a]/80 p-2 text-xs"
                      >
                        <div className="flex items-center justify-between gap-1">
                          <button
                            type="button"
                            onClick={() => setSelectedKey(other.key)}
                            className="font-display font-bold text-white hover:text-orv-cyan"
                          >
                            {other.name}
                          </button>
                          <span
                            className="rounded px-1.5 py-0.5 font-mono text-[10px]"
                            style={{ color, backgroundColor: `${color}1f` }}
                          >
                            {r.relation_type}
                          </span>
                        </div>
                        {r.label && <p className="mt-1 text-[11px] text-slate-300">{r.label}</p>}

                        <div className="mt-1.5 flex items-center justify-between gap-2">
                          {r.visibility === 'gm_only' ? (
                            <span className="font-mono text-[10px] text-amber-300">MJ uniquement</span>
                          ) : (
                            <span className="font-mono text-[10px] text-emerald-400">Public</span>
                          )}

                          <div className="flex items-center gap-1">
                            {isAdmin && r.visibility === 'gm_only' && (
                              <button
                                type="button"
                                onClick={() => handlePublish(r)}
                                className="rounded border border-orv-cyan/40 px-1.5 py-0.5 font-mono text-[10px] text-cyan-200 hover:bg-orv-cyan/20"
                                title="Publier aux joueurs"
                              >
                                <Share2 className="h-3 w-3" />
                              </button>
                            )}
                            {(isAdmin ||
                              (!isViewingAs &&
                                r.visibility !== 'gm_only' &&
                                isAuthenticated &&
                                currentUserId !== null &&
                                currentUserId === r.created_by)) && (
                              <button
                                type="button"
                                onClick={() => handleDelete(r)}
                                className="rounded border border-rose-500/30 p-1 text-rose-300 hover:bg-rose-500/15"
                                title="Supprimer"
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </OrvWindow>
      </div>
      )}

      <RelationModal
        open={addModalOpen}
        entities={entities}
        initialSourceKey={selectedKey || undefined}
        onClose={() => setAddModalOpen(false)}
        onSaved={() => onRefresh()}
      />
    </div>
  );
}
