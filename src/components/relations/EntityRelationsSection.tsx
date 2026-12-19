import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Building2, ArrowRight, Eye, Lock, Network, Plus, Share2, Trash2 } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { deleteEntityRelation, publishRelationToPlayers } from '../../data/dataService';
import type {
  EntityRelation,
  EntityType,
  GraphEntityRef,
  Npc,
  Organization,
  OrganizationMember,
  Student,
  Top10Power,
} from '../../types/database';
import { RELATION_COLORS, RelationModal } from './RelationModal';

export function buildGraphEntityRefs(
  students: Student[],
  npcs: Npc[],
  powers: Top10Power[],
  organizations: Organization[] = [],
): GraphEntityRef[] {
  const refs: GraphEntityRef[] = [];

  for (const s of students) {
    refs.push({
      key: `student:${s.id}`,
      type: 'student',
      id: s.id,
      name: s.name,
      subtitle: `${s.rank !== null ? `#${s.rank} · ` : ''}${s.school_class || 'Élève'}`,
      avatarUrl: s.avatar_url,
      group: s.school_class || 'Élèves',
    });
  }

  for (const n of npcs) {
    refs.push({
      key: `npc:${n.id}`,
      type: 'npc',
      id: n.id,
      name: n.name,
      subtitle: n.role_title || n.category,
      avatarUrl: n.avatar_url,
      group: n.category,
    });
  }

  for (const p of powers) {
    refs.push({
      key: `power:${p.rank}`,
      type: 'power',
      id: String(p.rank),
      name: p.is_revealed ? `${p.name} (${p.title})` : `#${p.rank} ${p.title}`,
      subtitle: `Top 10 · Rang #${p.rank}`,
      avatarUrl: p.is_revealed ? p.custom_image_url || p.illustration_path : p.silhouette_path,
      group: 'Top 10',
    });
  }

  for (const o of organizations) {
    refs.push({
      key: `organization:${o.id}`,
      type: 'organization',
      id: o.id,
      name: o.name,
      subtitle: o.org_type,
      avatarUrl: o.logo_url,
      group: o.org_type,
    });
  }

  return refs;
}

export function EntityOrganizationsBadges({
  entityType,
  entityId,
  organizations,
  members,
  onNavigateDone,
}: {
  entityType: 'student' | 'npc' | 'power';
  entityId: string;
  organizations: Organization[];
  members: OrganizationMember[];
  onNavigateDone?: () => void;
}) {
  const navigate = useNavigate();
  const orgMap = useMemo(() => new Map(organizations.map((o) => [o.id, o])), [organizations]);

  const linked = useMemo(() => {
    return members
      .filter((m) => m.entity_type === entityType && m.entity_id === entityId)
      .map((m) => ({ member: m, org: orgMap.get(m.organization_id) }))
      .filter((item): item is { member: OrganizationMember; org: Organization } => Boolean(item.org));
  }, [members, entityType, entityId, orgMap]);

  if (linked.length === 0) return null;

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="font-mono text-[10px] uppercase text-slate-400">Organisations :</span>
      {linked.map(({ member, org }) => (
        <button
          key={member.id}
          type="button"
          onClick={() => {
            if (onNavigateDone) onNavigateDone();
            navigate(`/glossary?org=${org.id}`);
          }}
          className="inline-flex items-center gap-1 rounded border border-violet-400/40 bg-violet-500/10 px-2 py-0.5 font-display text-xs font-semibold text-violet-200 transition hover:bg-violet-500/20"
        >
          <Building2 className="h-3 w-3 text-violet-300" />
          {org.name}
          {member.role_in_org && (
            <span className="font-mono text-[10px] text-violet-300/80">· {member.role_in_org}</span>
          )}
          {member.visibility === 'gm_only' && (
            <span className="rounded bg-amber-500/20 px-1 font-mono text-[9px] text-amber-300">
              MJ
            </span>
          )}
        </button>
      ))}
    </div>
  );
}

interface EntityRelationsSectionProps {
  entityType: EntityType;
  entityId: string;
  relations: EntityRelation[];
  entities: GraphEntityRef[];
  onRefresh: () => void;
  onNavigateDone?: () => void;
}

export function EntityRelationsSection({
  entityType,
  entityId,
  relations,
  entities,
  onRefresh,
  onNavigateDone,
}: EntityRelationsSectionProps) {
  const { isAuthenticated, isAdmin, isViewingAs, effectiveUserId } = useAuth();
  const currentUserId = effectiveUserId;
  const navigate = useNavigate();
  const [modalOpen, setModalOpen] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const entityMap = useMemo(() => new Map(entities.map((e) => [e.key, e])), [entities]);
  const selfKey = `${entityType}:${entityId}`;

  const relatedLinks = useMemo(() => {
    return relations
      .filter((r) => {
        const srcKey = `${r.source_type}:${r.source_id}`;
        const tgtKey = `${r.target_type}:${r.target_id}`;
        if (srcKey === selfKey) return true;
        if (tgtKey === selfKey && r.is_bidirectional) return true;
        // Pour un ADMIN ou vue complète, montrer aussi les liens entrants unidirectionnels
        return tgtKey === selfKey;
      })
      .map((r) => {
        const srcKey = `${r.source_type}:${r.source_id}`;
        const otherKey =
          srcKey === selfKey ? `${r.target_type}:${r.target_id}` : srcKey;
        const other = entityMap.get(otherKey);
        return { relation: r, other, otherKey, isOutgoing: srcKey === selfKey };
      })
      .filter((item) => item.other !== undefined);
  }, [relations, selfKey, entityMap]);

  const jumpToEntity = (ref: GraphEntityRef) => {
    if (onNavigateDone) onNavigateDone();
    if (ref.type === 'student') navigate(`/ranking?student=${ref.id}`);
    else if (ref.type === 'npc') navigate(`/glossary?npc=${ref.id}`);
    else if (ref.type === 'organization') navigate(`/glossary?org=${ref.id}`);
    else navigate(`/stele?power=${ref.id}`);
  };

  const handlePublish = async (rel: EntityRelation) => {
    setBusyId(rel.id);
    try {
      await publishRelationToPlayers(rel, currentUserId ?? undefined);
      onRefresh();
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (rel: EntityRelation) => {
    if (!window.confirm('Supprimer cette relation ?')) return;
    setBusyId(rel.id);
    try {
      await deleteEntityRelation(rel.id);
      onRefresh();
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="rounded-lg border border-sky-400/20 bg-[#040a1a]/65 p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 font-display text-sm font-bold uppercase tracking-wider text-sky-300">
          <Network className="h-4 w-4 text-orv-cyan" />
          Relations connues ({relatedLinks.length})
        </h3>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              if (onNavigateDone) onNavigateDone();
              navigate(`/glossary?tab=graph&focus=${encodeURIComponent(selfKey)}`);
            }}
            className="font-mono text-xs text-orv-cyan hover:underline"
          >
            Voir sur le Graphe →
          </button>
          {isAuthenticated && !isViewingAs && (
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="orv-btn-ghost px-2.5 py-1 text-xs"
            >
              <Plus className="h-3.5 w-3.5 text-orv-cyan" />
              Ajouter
            </button>
          )}
        </div>
      </div>

      {relatedLinks.length === 0 ? (
        <p className="text-xs italic text-slate-500">
          Aucune relation recensée pour ce personnage.
        </p>
      ) : (
        <div className="space-y-2">
          {relatedLinks.map(({ relation, other, isOutgoing }) => {
            if (!other) return null;
            const color = RELATION_COLORS[relation.relation_type] || '#38bdf8';
            const canDelete =
              !isViewingAs &&
              (isAdmin ||
                (relation.visibility !== 'gm_only' &&
                  isAuthenticated &&
                  currentUserId !== null &&
                  relation.created_by === currentUserId));

            return (
              <div
                key={relation.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-sky-400/15 bg-slate-950/65 px-3 py-2"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className="rounded border px-2 py-0.5 font-display text-[11px] font-bold uppercase tracking-wider"
                      style={{
                        borderColor: `${color}80`,
                        backgroundColor: `${color}1a`,
                        color,
                      }}
                    >
                      {relation.relation_type}
                    </span>
                    <button
                      type="button"
                      onClick={() => jumpToEntity(other)}
                      className="inline-flex items-center gap-1 font-display text-sm font-bold text-white transition hover:text-orv-cyan"
                    >
                      {!relation.is_bidirectional && !isOutgoing && (
                        <span className="font-mono text-[10px] text-slate-400">←</span>
                      )}
                      {other.name}
                      <ArrowRight className="h-3.5 w-3.5 text-sky-400" />
                    </button>
                    {other.subtitle && (
                      <span className="font-mono text-[10px] text-slate-400">
                        ({other.subtitle})
                      </span>
                    )}
                    {relation.visibility === 'private' && (
                      <span className="inline-flex items-center gap-1 rounded border border-violet-400/45 bg-violet-500/15 px-1.5 py-0.5 font-mono text-[10px] text-violet-200">
                        <Lock className="h-2.5 w-2.5" />
                        Privée
                      </span>
                    )}
                    {relation.visibility === 'gm_only' && (
                      <span className="inline-flex items-center gap-1 rounded border border-amber-400/40 bg-amber-500/10 px-1.5 py-0.5 font-mono text-[10px] text-amber-300">
                        <Lock className="h-2.5 w-2.5" />
                        MJ
                      </span>
                    )}
                  </div>
                  {(relation.label || relation.description) && (
                    <p className="text-xs text-slate-300">
                      {relation.label && <strong className="text-sky-200">{relation.label}</strong>}
                      {relation.label && relation.description && ' — '}
                      {relation.description}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  {isAdmin && relation.visibility === 'gm_only' && (
                    <button
                      type="button"
                      disabled={busyId === relation.id}
                      onClick={() => handlePublish(relation)}
                      className="inline-flex items-center gap-1 rounded border border-orv-cyan/40 bg-orv-cyan/10 px-2 py-1 font-mono text-[10px] text-cyan-200 transition hover:bg-orv-cyan/25"
                      title="Publier une copie visible aux joueurs"
                    >
                      <Share2 className="h-3 w-3" />
                      Publier
                    </button>
                  )}
                  {relation.visibility === 'public' && (
                    <span className="hidden text-[10px] text-emerald-400/70 sm:inline" title="Visible aux joueurs">
                      <Eye className="h-3.5 w-3.5" />
                    </span>
                  )}
                  {canDelete && (
                    <button
                      type="button"
                      disabled={busyId === relation.id}
                      onClick={() => handleDelete(relation)}
                      className="rounded border border-rose-500/30 p-1 text-rose-300 transition hover:bg-rose-500/15"
                      title="Supprimer ce lien"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <RelationModal
        open={modalOpen}
        entities={entities}
        initialSourceKey={selfKey}
        onClose={() => setModalOpen(false)}
        onSaved={() => onRefresh()}
      />
    </div>
  );
}
