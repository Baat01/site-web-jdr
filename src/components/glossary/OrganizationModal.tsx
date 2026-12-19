import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Building2,
  Edit3,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Plus,
  Save,
  Share2,
  ShieldAlert,
  Trash2,
  Users,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import {
  deleteOrganization,
  deleteOrganizationMember,
  fetchOrganizationGmNotes,
  publishOrganizationMemberToPlayers,
  saveOrganization,
  saveOrganizationGmNotes,
  saveOrganizationMember,
  toggleOrganizationReveal,
  updateOrganizationRevealedTo,
} from '../../data/dataService';
import type {
  EntityRelation,
  GraphEntityRef,
  Organization,
  OrganizationGmNotes,
  OrganizationMember,
  RelationVisibility,
} from '../../types/database';
import { ImagePicker } from '../orv/ImagePicker';
import { OrvModal } from '../orv/OrvModal';
import { PortraitImage } from '../orv/PortraitImage';
import { EntityNotesSection } from '../notes/EntityNotesSection';
import { EntityRelationsSection } from '../relations/EntityRelationsSection';
import { TargetedVisibilityPicker } from './TargetedVisibilityPicker';

interface OrganizationModalProps {
  open: boolean;
  organization: Organization | null;
  members: OrganizationMember[];
  relations: EntityRelation[];
  entities: GraphEntityRef[];
  onClose: () => void;
  onSaved: (saved: Organization) => void;
  onDeleted: (id: string) => void;
  onRefresh: () => void;
}

const ORG_TYPES = [
  'Académie',
  'Guilde',
  'Faction',
  'Famille noble',
  'Gouvernement',
  'Institution',
  'Secte martiale',
  'Culte',
  'Organisation secrète',
];

export function OrganizationModal({
  open,
  organization,
  members,
  relations,
  entities,
  onClose,
  onSaved,
  onDeleted,
  onRefresh,
}: OrganizationModalProps) {
  const { isAuthenticated, isAdmin, isPreviewMode, isViewingAs, effectiveUserId } = useAuth();
  const navigate = useNavigate();
  const isNew = organization === null;
  const [editing, setEditing] = useState(isNew);
  const [saving, setSaving] = useState(false);
  const [toggling, setToggling] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Formulaire public
  const [name, setName] = useState('');
  const [orgType, setOrgType] = useState('Faction');
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const [publicSummary, setPublicSummary] = useState('');
  const [playerNotes, setPlayerNotes] = useState('');
  const [tagsStr, setTagsStr] = useState('');
  const [isRevealed, setIsRevealed] = useState(true);
  const [revealedToUserIds, setRevealedToUserIds] = useState<string[]>([]);

  // Notes MJ
  const [gmNotes, setGmNotes] = useState<OrganizationGmNotes | null>(null);
  const [loadingGm, setLoadingGm] = useState(false);
  const [gmDraft, setGmDraft] = useState({ gm_summary: '', secret_notes: '' });

  // Ajout membre
  const [addingMember, setAddingMember] = useState(false);
  const [newMemberKey, setNewMemberKey] = useState('');
  const [newMemberRole, setNewMemberRole] = useState('');
  const [newMemberVis, setNewMemberVis] = useState<RelationVisibility>('public');

  const entityMap = useMemo(() => new Map(entities.map((e) => [e.key, e])), [entities]);
  const memberChoices = useMemo(
    () => entities.filter((e) => e.type !== 'organization').sort((a, b) => a.name.localeCompare(b.name)),
    [entities],
  );

  const orgMembers = useMemo(() => {
    if (!organization) return [];
    return members
      .filter((m) => m.organization_id === organization.id)
      .map((m) => ({
        member: m,
        entity: entityMap.get(`${m.entity_type}:${m.entity_id}`),
      }))
      .filter((x) => x.entity !== undefined);
  }, [members, organization, entityMap]);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setEditing(organization === null);
    setAddingMember(false);

    if (organization) {
      setName(organization.name);
      setOrgType(organization.org_type || 'Faction');
      setLogoUrl(organization.logo_url);
      setPublicSummary(organization.public_summary || '');
      setPlayerNotes(organization.player_notes || '');
      setTagsStr((organization.tags || []).join(', '));
      setIsRevealed(organization.is_revealed);
      setRevealedToUserIds(organization.revealed_to_user_ids ?? []);
    } else {
      setName('');
      setOrgType('Faction');
      setLogoUrl(null);
      setPublicSummary('');
      setPlayerNotes('');
      setTagsStr('');
      setIsRevealed(true);
      setRevealedToUserIds([]);
    }

    if (organization && isAdmin && !isPreviewMode) {
      setLoadingGm(true);
      fetchOrganizationGmNotes(organization.id)
        .then((notes) => {
          setGmNotes(notes);
          setGmDraft({
            gm_summary: notes?.gm_summary || '',
            secret_notes: notes?.secret_notes || '',
          });
        })
        .finally(() => setLoadingGm(false));
    } else {
      setGmNotes(null);
    }
  }, [open, organization, isAdmin, isPreviewMode]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError("Le nom de l'organisation est obligatoire.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const saved = await saveOrganization(
        {
          id: organization?.id,
          name: name.trim(),
          org_type: orgType.trim() || 'Faction',
          logo_url: logoUrl,
          public_summary: publicSummary.trim() || null,
          player_notes: playerNotes.trim() || null,
          tags: tagsStr
            .split(',')
            .map((t) => t.trim())
            .filter(Boolean),
          is_revealed: isAdmin ? isRevealed : true,
          revealed_to_user_ids: isAdmin ? revealedToUserIds : [],
        },
        effectiveUserId ?? undefined,
        isAdmin,
      );

      if (isAdmin && !isPreviewMode) {
        await saveOrganizationGmNotes({
          organization_id: saved.id,
          gm_summary: gmDraft.gm_summary.trim() || null,
          secret_notes: gmDraft.secret_notes.trim() || null,
          source_section: gmNotes?.source_section ?? 'Ajout manuel MJ',
        });
      }

      setEditing(false);
      onSaved(saved);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de la sauvegarde.');
    } finally {
      setSaving(false);
    }
  };

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!organization || !newMemberKey) return;
    const [eType, ...rest] = newMemberKey.split(':');
    await saveOrganizationMember(
      {
        organization_id: organization.id,
        entity_type: eType as 'student' | 'npc' | 'power',
        entity_id: rest.join(':'),
        role_in_org: newMemberRole.trim() || null,
        visibility: isAdmin ? newMemberVis : 'public',
      },
      effectiveUserId ?? undefined,
      isAdmin,
    );
    setNewMemberKey('');
    setNewMemberRole('');
    setAddingMember(false);
    onRefresh();
  };

  const jumpTo = (ref: GraphEntityRef) => {
    onClose();
    if (ref.type === 'student') navigate(`/ranking?student=${ref.id}`);
    else if (ref.type === 'npc') navigate(`/glossary?npc=${ref.id}`);
    else navigate(`/stele?power=${ref.id}`);
  };

  return (
    <OrvModal
      open={open}
      onClose={onClose}
      title={isNew ? 'Nouvelle Organisation' : organization.name}
      subtitle={isNew ? 'Faction, guilde ou famille' : organization.org_type}
      variant={organization && !organization.is_revealed ? 'gold' : 'cyan'}
      maxWidthClass="max-w-4xl"
    >
      {editing ? (
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-display text-xs font-semibold uppercase tracking-wider text-sky-300">
                Nom *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="orv-input"
              />
            </div>
            <div>
              <label className="mb-1 block font-display text-xs font-semibold uppercase tracking-wider text-sky-300">
                Type
              </label>
              <input
                type="text"
                list="org-type-list"
                value={orgType}
                onChange={(e) => setOrgType(e.target.value)}
                className="orv-input"
              />
              <datalist id="org-type-list">
                {ORG_TYPES.map((t) => (
                  <option key={t} value={t} />
                ))}
              </datalist>
            </div>
          </div>

          <div>
            <label className="mb-1 block font-display text-xs font-semibold uppercase tracking-wider text-sky-300">
              Tags (séparés par des virgules)
            </label>
            <input
              type="text"
              value={tagsStr}
              onChange={(e) => setTagsStr(e.target.value)}
              className="orv-input"
            />
          </div>

          {isAdmin && (
            <TargetedVisibilityPicker
              isRevealed={isRevealed}
              revealedToUserIds={revealedToUserIds}
              onChange={(nextRev, nextIds) => {
                setIsRevealed(nextRev);
                setRevealedToUserIds(nextIds);
              }}
            />
          )}

          <ImagePicker
            value={logoUrl}
            onChange={setLogoUrl}
            folder="codex"
            label="Emblème / Logo de l'organisation"
          />

          <div>
            <label className="mb-1 block font-display text-xs font-semibold uppercase tracking-wider text-sky-300">
              Description publique
            </label>
            <textarea
              rows={3}
              value={publicSummary}
              onChange={(e) => setPublicSummary(e.target.value)}
              className="orv-input"
            />
          </div>

          <div>
            <label className="mb-1 block font-display text-xs font-semibold uppercase tracking-wider text-sky-300">
              Notes des joueurs
            </label>
            <textarea
              rows={3}
              value={playerNotes}
              onChange={(e) => setPlayerNotes(e.target.value)}
              className="orv-input"
            />
          </div>

          {isAdmin && !isPreviewMode && (
            <div className="space-y-3 rounded-lg border border-amber-400/35 bg-amber-500/5 p-4">
              <div className="flex items-center gap-2 font-display text-xs font-bold uppercase tracking-wider text-amber-300">
                <Lock className="h-3.5 w-3.5" />
                Secrets MJ (organization_gm_notes)
              </div>
              <input
                type="text"
                value={gmDraft.gm_summary}
                onChange={(e) => setGmDraft((d) => ({ ...d, gm_summary: e.target.value }))}
                placeholder="Résumé MJ..."
                className="orv-input text-xs"
              />
              <textarea
                rows={3}
                value={gmDraft.secret_notes}
                onChange={(e) => setGmDraft((d) => ({ ...d, secret_notes: e.target.value }))}
                placeholder="Objectifs réels, infiltrations, secrets..."
                className="orv-input text-xs"
              />
            </div>
          )}

          {error && (
            <div className="rounded border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">
              {error}
            </div>
          )}

          <div className="flex justify-end gap-3 border-t border-sky-400/20 pt-4">
            <button
              type="button"
              onClick={() => (isNew ? onClose() : setEditing(false))}
              className="orv-btn-ghost"
            >
              Annuler
            </button>
            <button type="submit" disabled={saving} className="orv-btn-primary">
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              Enregistrer
            </button>
          </div>
        </form>
      ) : (
        <div className="space-y-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
            <div className="flex h-28 w-28 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-violet-400/40 bg-[#0d0a1f]">
              <PortraitImage
                src={organization?.logo_url}
                alt={organization?.name || 'Organisation'}
                className="h-full w-full object-cover"
                fallback={<Building2 className="h-10 w-10 text-violet-300/60" />}
              />
            </div>

            <div className="min-w-0 flex-1 space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded border border-violet-400/40 bg-violet-500/10 px-2.5 py-0.5 font-display text-xs font-semibold text-violet-200">
                  {organization?.org_type}
                </span>
                {isAdmin && organization && (
                  <span
                    className={`rounded border px-2 py-0.5 font-mono text-[10px] uppercase ${organization.is_revealed
                      ? 'border-emerald-400/40 bg-emerald-500/10 text-emerald-300'
                      : (organization.revealed_to_user_ids?.length ?? 0) > 0
                        ? 'border-orv-cyan/45 bg-orv-cyan/15 text-cyan-200'
                        : 'border-amber-400/40 bg-amber-500/15 text-amber-200'
                      }`}
                  >
                    {organization.is_revealed
                      ? 'Révélée'
                      : (organization.revealed_to_user_ids?.length ?? 0) > 0
                        ? `Ciblée (${organization.revealed_to_user_ids!.length} joueur${organization.revealed_to_user_ids!.length > 1 ? 's' : ''})`
                        : 'Cachée (MJ)'}
                  </span>
                )}
              </div>

              {organization?.public_summary && (
                <p className="text-sm leading-relaxed text-slate-200">
                  {organization.public_summary}
                </p>
              )}

              {isAdmin && organization && (
                <TargetedVisibilityPicker
                  compact
                  disabled={toggling}
                  isRevealed={organization.is_revealed}
                  revealedToUserIds={organization.revealed_to_user_ids ?? []}
                  onChange={async (nextRev, nextIds) => {
                    setToggling(true);
                    setError(null);
                    try {
                      let updated = organization;
                      if (nextRev !== organization.is_revealed) {
                        updated = await toggleOrganizationReveal(organization.id, nextRev, effectiveUserId ?? undefined);
                      }
                      const curIds = updated.revealed_to_user_ids ?? [];
                      if (
                        nextIds.length !== curIds.length ||
                        nextIds.some((id) => !curIds.includes(id))
                      ) {
                        updated = await updateOrganizationRevealedTo(
                          organization.id,
                          nextIds,
                          effectiveUserId ?? undefined,
                        );
                      }
                      onSaved(updated);
                    } catch (err) {
                      setError(
                        err instanceof Error ? err.message : 'Impossible de mettre à jour la visibilité.',
                      );
                    } finally {
                      setToggling(false);
                    }
                  }}
                />
              )}

              {organization?.tags && organization.tags.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {organization.tags.map((t) => (
                    <span
                      key={t}
                      className="rounded border border-violet-400/25 bg-violet-500/10 px-2 py-0.5 font-mono text-[11px] text-violet-200"
                    >
                      #{t}
                    </span>
                  ))}
                </div>
              )}

              <div className="flex flex-wrap gap-2">
                {isAuthenticated && !isViewingAs && (
                  <button
                    type="button"
                    onClick={() => setEditing(true)}
                    className="orv-btn-primary px-3 py-1.5 text-xs"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    Modifier / Notes
                  </button>
                )}
                {isAdmin && organization && (
                  <>
                    <button
                      type="button"
                      disabled={toggling}
                      onClick={async () => {
                        setToggling(true);
                        try {
                          const up = await toggleOrganizationReveal(
                            organization.id,
                            !organization.is_revealed,
                            effectiveUserId ?? undefined,
                          );
                          onSaved(up);
                        } finally {
                          setToggling(false);
                        }
                      }}
                      className="orv-btn-ghost px-3 py-1.5 text-xs"
                    >
                      {organization.is_revealed ? (
                        <>
                          <EyeOff className="h-3.5 w-3.5" />
                          Cacher
                        </>
                      ) : (
                        <>
                          <Eye className="h-3.5 w-3.5 text-amber-300" />
                          Révéler aux joueurs
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      disabled={deleting}
                      onClick={async () => {
                        if (!window.confirm(`Supprimer « ${organization.name} » ?`)) return;
                        setDeleting(true);
                        try {
                          await deleteOrganization(organization.id);
                          onDeleted(organization.id);
                          onClose();
                        } finally {
                          setDeleting(false);
                        }
                      }}
                      className="orv-btn-danger px-3 py-1.5 text-xs"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Supprimer
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>

          {organization && (
            <EntityNotesSection
              entityType="organization"
              entityId={organization.id}
              legacyNotes={organization.player_notes}
              title="Notes des joueurs"
            />
          )}

          {/* Membres */}
          <div className="rounded-lg border border-violet-400/25 bg-[#0a0819]/75 p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 font-display text-sm font-bold uppercase tracking-wider text-violet-300">
                <Users className="h-4 w-4" />
                Membres ({orgMembers.length})
              </h3>
              {isAuthenticated && (
                <button
                  type="button"
                  onClick={() => setAddingMember((v) => !v)}
                  className="orv-btn-ghost px-2.5 py-1 text-xs"
                >
                  <Plus className="h-3.5 w-3.5 text-violet-300" />
                  Ajouter un membre
                </button>
              )}
            </div>

            {addingMember && (
              <form
                onSubmit={handleAddMember}
                className="mb-3 grid gap-2 rounded border border-violet-400/25 bg-black/30 p-3 sm:grid-cols-4"
              >
                <select
                  required
                  value={newMemberKey}
                  onChange={(e) => setNewMemberKey(e.target.value)}
                  className="orv-input text-xs sm:col-span-2"
                >
                  <option value="">Choisir un personnage...</option>
                  {memberChoices.map((c) => (
                    <option key={c.key} value={c.key}>
                      [{c.type === 'student' ? 'Élève' : c.type === 'power' ? 'Top 10' : 'PNJ'}]{' '}
                      {c.name}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={newMemberRole}
                  onChange={(e) => setNewMemberRole(e.target.value)}
                  placeholder="Rôle (ex: Chef)"
                  className="orv-input text-xs"
                />
                <div className="flex items-center gap-1.5">
                  {isAdmin && (
                    <select
                      value={newMemberVis}
                      onChange={(e) => setNewMemberVis(e.target.value as RelationVisibility)}
                      className="orv-input text-xs"
                    >
                      <option value="public">Public</option>
                      <option value="gm_only">MJ</option>
                    </select>
                  )}
                  <button type="submit" className="orv-btn-primary shrink-0 px-3 py-1.5 text-xs">
                    OK
                  </button>
                </div>
              </form>
            )}

            {orgMembers.length === 0 ? (
              <p className="text-xs italic text-slate-500">Aucun membre référencé.</p>
            ) : (
              <div className="grid max-h-72 gap-2 overflow-y-auto sm:grid-cols-2">
                {orgMembers.map(({ member, entity }) => {
                  if (!entity) return null;
                  return (
                    <div
                      key={member.id}
                      className="flex items-center justify-between gap-2 rounded border border-violet-400/20 bg-slate-950/70 px-3 py-2 text-xs"
                    >
                      <button
                        type="button"
                        onClick={() => jumpTo(entity)}
                        className="min-w-0 flex-1 text-left"
                      >
                        <div className="flex items-center gap-1.5 font-display font-bold text-white hover:text-orv-cyan">
                          <span className="truncate">{entity.name}</span>
                          <ArrowRight className="h-3 w-3 shrink-0 text-violet-300" />
                        </div>
                        <div className="truncate font-mono text-[10px] text-slate-400">
                          {member.role_in_org || entity.subtitle || entity.type}
                        </div>
                      </button>

                      <div className="flex items-center gap-1">
                        {member.visibility === 'gm_only' && (
                          <span className="rounded bg-amber-500/20 px-1.5 py-0.5 font-mono text-[9px] text-amber-300">
                            MJ
                          </span>
                        )}
                        {isAdmin && member.visibility === 'gm_only' && (
                          <button
                            type="button"
                            onClick={() =>
                              publishOrganizationMemberToPlayers(member, effectiveUserId ?? undefined).then(onRefresh)
                            }
                            className="rounded border border-orv-cyan/40 p-1 text-cyan-200 hover:bg-orv-cyan/20"
                            title="Révéler ce membre aux joueurs"
                          >
                            <Share2 className="h-3 w-3" />
                          </button>
                        )}
                        {(isAdmin || (member.visibility === 'public' && isAuthenticated && !isViewingAs)) && (
                          <button
                            type="button"
                            onClick={() => deleteOrganizationMember(member.id).then(onRefresh)}
                            className="rounded border border-rose-500/30 p-1 text-rose-300 hover:bg-rose-500/15"
                            title="Retirer"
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
          </div>

          {organization && (
            <EntityRelationsSection
              entityType="organization"
              entityId={organization.id}
              relations={relations}
              entities={entities}
              onRefresh={onRefresh}
              onNavigateDone={onClose}
            />
          )}

          {isAdmin && (
            <div className="rounded-lg border border-amber-400/40 bg-amber-500/5 p-4">
              <div className="mb-2 flex items-center gap-2 font-display text-sm font-bold uppercase tracking-wider text-amber-300">
                <ShieldAlert className="h-4 w-4" />
                Secrets MJ (organization_gm_notes)
              </div>
              {isPreviewMode ? (
                <p className="text-xs text-amber-200/80">
                  Les secrets d'organisation ne sont jamais inclus dans le Mode Aperçu Local.
                </p>
              ) : loadingGm ? (
                <div className="flex items-center gap-2 text-xs text-amber-200">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Chargement...
                </div>
              ) : gmNotes ? (
                <div className="space-y-1.5 text-xs text-slate-200">
                  {gmNotes.gm_summary && <p>{gmNotes.gm_summary}</p>}
                  {gmNotes.secret_notes && (
                    <p className="whitespace-pre-line text-amber-100/90">{gmNotes.secret_notes}</p>
                  )}
                </div>
              ) : (
                <p className="text-xs italic text-slate-400">Aucune note secrète MJ.</p>
              )}
            </div>
          )}
        </div>
      )}
    </OrvModal>
  );
}
