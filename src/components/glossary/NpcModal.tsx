import React, { useEffect, useState } from 'react';
import {
  Edit3,
  Eye,
  EyeOff,
  ImagePlus,
  Loader2,
  Lock,
  Save,
  ShieldAlert,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import {
  deleteNpc,
  fetchNpcGmNotes,
  lookupCharacterPortrait,
  resetNpcRace,
  revealNpcRace,
  saveNpc,
  saveNpcGmNotes,
  toggleNpcReveal,
  updateNpcRevealedTo,
} from '../../data/dataService';
import type {
  EntityRelation,
  GraphEntityRef,
  Npc,
  NpcGmNotes,
  NpcStatus,
  Organization,
  OrganizationMember,
} from '../../types/database';
import { ImagePicker } from '../orv/ImagePicker';
import { EntityNotesSection } from '../notes/EntityNotesSection';
import { OrvModal } from '../orv/OrvModal';
import { RaceCombobox } from '../orv/RaceCombobox';
import { PortraitImage } from '../orv/PortraitImage';
import {
  EntityOrganizationsBadges,
  EntityRelationsSection,
} from '../relations/EntityRelationsSection';
import { TargetedVisibilityPicker } from './TargetedVisibilityPicker';

interface NpcModalProps {
  open: boolean;
  npc: Npc | null;
  categories: string[];
  relations: EntityRelation[];
  entities: GraphEntityRef[];
  organizations?: Organization[];
  orgMembers?: OrganizationMember[];
  onClose: () => void;
  onSaved: (saved: Npc) => void;
  onDeleted: (id: string) => void;
  onRelationsRefresh: () => void;
}

const STATUSES: NpcStatus[] = ['Vivant', 'Disparu', 'Décédé', 'Inconnu'];

const STATUS_STYLE: Record<NpcStatus, string> = {
  Vivant: 'border-emerald-400/40 bg-emerald-500/10 text-emerald-300',
  Disparu: 'border-amber-400/40 bg-amber-500/10 text-amber-300',
  Décédé: 'border-rose-500/50 bg-rose-500/15 text-rose-300',
  Inconnu: 'border-slate-500/40 bg-slate-700/25 text-slate-300',
};

export function NpcModal({
  open,
  npc,
  categories,
  relations,
  entities,
  organizations = [],
  orgMembers = [],
  onClose,
  onSaved,
  onDeleted,
  onRelationsRefresh,
}: NpcModalProps) {
  const { isAuthenticated, isAdmin, isPreviewMode, isViewingAs, effectiveUserId } = useAuth();
  const isNew = npc === null;
  const [editing, setEditing] = useState(isNew);
  const [saving, setSaving] = useState(false);
  const [toggling, setToggling] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Champs publics
  const [name, setName] = useState('');
  const [category, setCategory] = useState('Autre');
  const [roleTitle, setRoleTitle] = useState('');
  const [affiliation, setAffiliation] = useState('');
  const [race, setRace] = useState('');
  const [raceConfirmed, setRaceConfirmed] = useState(false);
  const [status, setStatus] = useState<NpcStatus>('Vivant');
  const [publicSummary, setPublicSummary] = useState('');
  const [playerNotes, setPlayerNotes] = useState('');
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [autoPortraitMatched, setAutoPortraitMatched] = useState(false);
  const [isRevealed, setIsRevealed] = useState(true);
  const [revealedToUserIds, setRevealedToUserIds] = useState<string[]>([]);

  // Notes MJ
  const [gmNotes, setGmNotes] = useState<NpcGmNotes | null>(null);
  const [loadingGm, setLoadingGm] = useState(false);
  const [gmDraft, setGmDraft] = useState({
    gm_summary: '',
    gm_deity: '',
    gm_race: '',
    inspiration_ref: '',
    gm_backstory: '',
    secret_notes: '',
  });

  useEffect(() => {
    if (!open) return;
    setError(null);
    setAutoPortraitMatched(false);
    setEditing(npc === null);

    if (npc) {
      setName(npc.name);
      setCategory(npc.category || 'Autre');
      setRoleTitle(npc.role_title || '');
      setAffiliation(npc.affiliation || '');
      setRace(npc.race || '');
      setRaceConfirmed(Boolean(npc.race_confirmed));
      setStatus(npc.status || 'Vivant');
      setPublicSummary(npc.public_summary || '');
      setPlayerNotes(npc.player_notes || '');
      setAvatarUrl(npc.avatar_url);
      setIsRevealed(npc.is_revealed);
      setRevealedToUserIds(npc.revealed_to_user_ids ?? []);
    } else {
      setName('');
      setCategory(categories[0] || 'Autre');
      setRoleTitle('');
      setAffiliation('');
      setRace('');
      setRaceConfirmed(false);
      setStatus('Vivant');
      setPublicSummary('');
      setPlayerNotes('');
      setAvatarUrl(null);
      setIsRevealed(true);
      setRevealedToUserIds([]);
    }

    if (npc && isAdmin && !isPreviewMode) {
      setLoadingGm(true);
      fetchNpcGmNotes(npc.id)
        .then((notes) => {
          setGmNotes(notes);
          setGmDraft({
            gm_summary: notes?.gm_summary || '',
            gm_deity: notes?.gm_deity || '',
            gm_race: notes?.gm_race || '',
            inspiration_ref: notes?.inspiration_ref || '',
            gm_backstory: notes?.gm_backstory || '',
            secret_notes: notes?.secret_notes || '',
          });
        })
        .finally(() => setLoadingGm(false));
    } else {
      setGmNotes(null);
    }
  }, [open, npc, categories, isAdmin, isPreviewMode]);

  // Auto-résolution du portrait depuis le registre sécurisé (lookup RPC anti-spoiler)
  useEffect(() => {
    if (!open || !editing || avatarUrl) return;
    const trimmed = name.trim();
    if (trimmed.length < 2) return;

    let cancelled = false;
    const timer = window.setTimeout(() => {
      lookupCharacterPortrait(trimmed)
        .then((foundUrl) => {
          if (cancelled || !foundUrl) return;
          setAvatarUrl((prev) => prev || foundUrl);
          setAutoPortraitMatched(true);
        })
        .catch(() => {});
    }, 450);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [open, editing, name, avatarUrl]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Le nom du PNJ est obligatoire.');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const saved = await saveNpc(
        {
          id: npc?.id,
          name: name.trim(),
          category: category.trim() || 'Autre',
          role_title: roleTitle.trim() || null,
          affiliation: affiliation.trim() || null,
          race: race.trim() || null,
          race_confirmed: isAdmin ? raceConfirmed : false,
          status,
          avatar_url: avatarUrl,
          public_summary: publicSummary.trim() || null,
          player_notes: playerNotes.trim() || null,
          is_revealed: isAdmin ? isRevealed : true,
          revealed_to_user_ids: isAdmin ? revealedToUserIds : [],
        },
        effectiveUserId ?? undefined,
        isAdmin,
      );

      if (isAdmin && !isPreviewMode) {
        await saveNpcGmNotes({
          npc_id: saved.id,
          gm_summary: gmDraft.gm_summary.trim() || null,
          gm_backstory: gmDraft.gm_backstory.trim() || null,
          gm_personality: gmNotes?.gm_personality ?? null,
          gm_abilities: gmNotes?.gm_abilities ?? null,
          gm_stats: gmNotes?.gm_stats ?? {},
          gm_deity: gmDraft.gm_deity.trim() || null,
          gm_race: gmDraft.gm_race.trim() || null,
          inspiration_ref: gmDraft.inspiration_ref.trim() || null,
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

  const handleToggleReveal = async () => {
    if (!npc || !isAdmin) return;
    setToggling(true);
    try {
      const updated = await toggleNpcReveal(npc.id, !npc.is_revealed, effectiveUserId ?? undefined);
      onSaved(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible de changer la visibilité.');
    } finally {
      setToggling(false);
    }
  };

  const handleDelete = async () => {
    if (!npc || !isAdmin) return;
    if (!window.confirm(`Supprimer définitivement le PNJ ${npc.name} ?`)) return;
    setDeleting(true);
    try {
      await deleteNpc(npc.id);
      onDeleted(npc.id);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de la suppression.');
    } finally {
      setDeleting(false);
    }
  };

  const categoryChoices = [...new Set([...categories, 'Autre', "Pays de l'Ouest", 'Noblesse de Krirjas', 'Shining Diamond (Staff)', 'Arène de Krirjas', 'Guildes', 'Rebelles'])];

  return (
    <OrvModal
      open={open}
      onClose={onClose}
      title={isNew ? 'Nouveau PNJ' : npc.name}
      subtitle={
        isNew
          ? 'Glossaire des Personnages'
          : `${npc.category}${npc.affiliation ? ` · ${npc.affiliation}` : ''}`
      }
      variant={npc && !npc.is_revealed ? 'gold' : 'cyan'}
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
                Catégorie / Groupe
              </label>
              <input
                type="text"
                list="npc-category-list"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="orv-input"
              />
              <datalist id="npc-category-list">
                {categoryChoices.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </div>

            <div>
              <label className="mb-1 block font-display text-xs font-semibold uppercase tracking-wider text-sky-300">
                Rôle / Titre
              </label>
              <input
                type="text"
                value={roleTitle}
                onChange={(e) => setRoleTitle(e.target.value)}
                placeholder="Ex: Marchand, Professeur..."
                className="orv-input"
              />
            </div>

            <div>
              <label className="mb-1 block font-display text-xs font-semibold uppercase tracking-wider text-sky-300">
                Affiliation publique
              </label>
              <input
                type="text"
                value={affiliation}
                onChange={(e) => setAffiliation(e.target.value)}
                className="orv-input"
              />
            </div>

            <div>
              <label className="mb-1 block font-display text-xs font-semibold uppercase tracking-wider text-sky-300">
                Race {isAdmin ? '(publique / couverture)' : '(supposée si saisie)'}
              </label>
              <RaceCombobox value={race} onChange={setRace} />
              {isAdmin && (
                <label className="mt-1.5 flex cursor-pointer items-center gap-2 text-[11px] text-amber-200/90">
                  <input
                    type="checkbox"
                    checked={raceConfirmed}
                    onChange={(e) => setRaceConfirmed(e.target.checked)}
                    className="h-3.5 w-3.5 accent-emerald-400"
                  />
                  Confirmer cette race comme officielle côté joueurs
                </label>
              )}
            </div>

            <div>
              <label className="mb-1 block font-display text-xs font-semibold uppercase tracking-wider text-sky-300">
                Statut
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as NpcStatus)}
                className="orv-input"
              >
                {STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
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
            value={avatarUrl}
            onChange={(url) => {
              setAvatarUrl(url);
              setAutoPortraitMatched(false);
            }}
            folder="students"
            label="Portrait du PNJ"
          />
          {autoPortraitMatched && avatarUrl && (
            <p className="-mt-2 flex items-center gap-1.5 font-mono text-[11px] text-emerald-300">
              <Sparkles className="h-3.5 w-3.5" />
              Portrait auto-détecté depuis le registre officiel.
            </p>
          )}

          <div>
            <label className="mb-1 block font-display text-xs font-semibold uppercase tracking-wider text-sky-300">
              Présentation publique
            </label>
            <textarea
              rows={2}
              value={publicSummary}
              onChange={(e) => setPublicSummary(e.target.value)}
              placeholder="Ce que tout le monde sait de ce personnage..."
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
              placeholder="Rencontres, indices, services rendus..."
              className="orv-input"
            />
          </div>

          {isAdmin && !isPreviewMode && (
            <div className="space-y-3 rounded-lg border border-amber-400/35 bg-amber-500/5 p-4">
              <div className="flex items-center gap-2 font-display text-xs font-bold uppercase tracking-wider text-amber-300">
                <Lock className="h-3.5 w-3.5" />
                Dossier Confidentiel MJ (RLS ADMIN uniquement)
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs text-amber-200/80">Divinité MJ</label>
                  <input
                    type="text"
                    value={gmDraft.gm_deity}
                    onChange={(e) => setGmDraft((d) => ({ ...d, gm_deity: e.target.value }))}
                    className="orv-input text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-amber-200/80">Vraie race secrète MJ</label>
                  <input
                    type="text"
                    value={gmDraft.gm_race}
                    onChange={(e) => setGmDraft((d) => ({ ...d, gm_race: e.target.value }))}
                    placeholder="Ex: Zingai, Vampire..."
                    className="orv-input text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-amber-200/80">Inspiration</label>
                  <input
                    type="text"
                    value={gmDraft.inspiration_ref}
                    onChange={(e) =>
                      setGmDraft((d) => ({ ...d, inspiration_ref: e.target.value }))
                    }
                    className="orv-input text-xs"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs text-amber-200/80">Résumé MJ</label>
                <input
                  type="text"
                  value={gmDraft.gm_summary}
                  onChange={(e) => setGmDraft((d) => ({ ...d, gm_summary: e.target.value }))}
                  className="orv-input text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-amber-200/80">Lore / Backstory MJ</label>
                <textarea
                  rows={4}
                  value={gmDraft.gm_backstory}
                  onChange={(e) => setGmDraft((d) => ({ ...d, gm_backstory: e.target.value }))}
                  className="orv-input text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-amber-200/80">Secrets & Affiliations cachées</label>
                <textarea
                  rows={3}
                  value={gmDraft.secret_notes}
                  onChange={(e) => setGmDraft((d) => ({ ...d, secret_notes: e.target.value }))}
                  className="orv-input text-xs"
                />
              </div>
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
              onClick={() => {
                if (isNew) onClose();
                else setEditing(false);
              }}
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
          <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
            <div className="flex shrink-0 flex-col items-center gap-2">
              <div className="h-32 w-32 overflow-hidden rounded-lg border border-orv-cyan/40 bg-[#040a1a]">
                <PortraitImage
                  src={npc?.avatar_url}
                  alt={npc?.name || 'PNJ'}
                  className="h-full w-full object-cover"
                  initialsClassName="font-display text-3xl font-bold tracking-wider"
                />
              </div>
              {npc && !npc.avatar_url && (
                <>
                  <span className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
                    Aucun portrait
                  </span>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => setEditing(true)}
                      className="orv-btn-ghost min-h-[36px] px-2.5 py-1 text-[11px]"
                    >
                      <ImagePlus className="h-3.5 w-3.5 text-orv-cyan" />
                      Ajouter un portrait
                    </button>
                  )}
                </>
              )}
            </div>

            <div className="min-w-0 flex-1 space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded border border-sky-400/35 bg-sky-500/10 px-2.5 py-0.5 font-display text-xs font-semibold text-sky-200">
                  {npc?.category}
                </span>
                {npc && (
                  <span
                    className={`rounded border px-2 py-0.5 font-mono text-[11px] font-semibold uppercase ${STATUS_STYLE[npc.status]}`}
                  >
                    {npc.status}
                  </span>
                )}
                {isAdmin && npc && (
                  <span
                    className={`rounded border px-2 py-0.5 font-mono text-[10px] uppercase ${
                      npc.is_revealed
                        ? 'border-emerald-400/40 bg-emerald-500/10 text-emerald-300'
                        : (npc.revealed_to_user_ids?.length ?? 0) > 0
                          ? 'border-orv-cyan/45 bg-orv-cyan/15 text-cyan-200'
                          : 'border-amber-400/40 bg-amber-500/15 text-amber-200'
                    }`}
                  >
                    {npc.is_revealed
                      ? 'Révélé aux joueurs'
                      : (npc.revealed_to_user_ids?.length ?? 0) > 0
                        ? `Ciblé (${npc.revealed_to_user_ids!.length} joueur${npc.revealed_to_user_ids!.length > 1 ? 's' : ''})`
                        : 'Caché (MJ)'}
                  </span>
                )}
              </div>

              <div className="grid gap-2 text-sm sm:grid-cols-3">
                <div className="rounded border border-sky-400/15 bg-[#040a1a]/70 px-3 py-2">
                  <div className="font-mono text-[10px] uppercase text-slate-400">Rôle</div>
                  <div className="font-medium text-slate-100">{npc?.role_title || 'Inconnu'}</div>
                </div>
                <div className="rounded border border-sky-400/15 bg-[#040a1a]/70 px-3 py-2">
                  <div className="font-mono text-[10px] uppercase text-slate-400">Affiliation</div>
                  <div className="font-medium text-slate-100">{npc?.affiliation || 'Inconnue'}</div>
                </div>
                <div className="rounded border border-sky-400/15 bg-[#040a1a]/70 px-3 py-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[10px] uppercase text-slate-400">Race</span>
                    {npc?.race && (
                      <span
                        className={`rounded border px-1.5 py-0.5 font-mono text-[9px] uppercase ${
                          npc.race_confirmed
                            ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200'
                            : 'border-violet-400/45 bg-violet-500/15 text-violet-200'
                        }`}
                      >
                        {npc.race_confirmed ? 'Officielle' : 'Supposée'}
                      </span>
                    )}
                  </div>
                  <div className="mt-0.5 font-medium text-slate-100">{npc?.race || 'Inconnue'}</div>
                </div>
              </div>

              {npc && (
                <EntityOrganizationsBadges
                  entityType="npc"
                  entityId={npc.id}
                  organizations={organizations}
                  members={orgMembers}
                  onNavigateDone={onClose}
                />
              )}

              {npc?.public_summary && (
                <p className="text-sm leading-relaxed text-slate-200">{npc.public_summary}</p>
              )}

              {isAdmin && npc && (
                <TargetedVisibilityPicker
                  compact
                  disabled={toggling}
                  isRevealed={npc.is_revealed}
                  revealedToUserIds={npc.revealed_to_user_ids ?? []}
                  onChange={async (nextRev, nextIds) => {
                    setToggling(true);
                    setError(null);
                    try {
                      let updated = npc;
                      if (nextRev !== npc.is_revealed) {
                        updated = await toggleNpcReveal(npc.id, nextRev, effectiveUserId ?? undefined);
                      }
                      const curIds = updated.revealed_to_user_ids ?? [];
                      if (
                        nextIds.length !== curIds.length ||
                        nextIds.some((id) => !curIds.includes(id))
                      ) {
                        updated = await updateNpcRevealedTo(npc.id, nextIds, effectiveUserId ?? undefined);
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

              <div className="flex flex-wrap gap-2 pt-1">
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
                {isAdmin && npc && (
                  <>
                    <button
                      type="button"
                      disabled={toggling}
                      onClick={handleToggleReveal}
                      className="orv-btn-ghost px-3 py-1.5 text-xs"
                    >
                      {npc.is_revealed ? (
                        <>
                          <EyeOff className="h-3.5 w-3.5" />
                          Cacher aux joueurs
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
                      onClick={handleDelete}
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

          {npc && (
            <EntityNotesSection
              entityType="npc"
              entityId={npc.id}
              legacyNotes={npc.player_notes}
              title="Notes des joueurs"
            />
          )}

          {npc && (
            <EntityRelationsSection
              entityType="npc"
              entityId={npc.id}
              relations={relations}
              entities={entities}
              onRefresh={onRelationsRefresh}
              onNavigateDone={onClose}
            />
          )}

          {isAdmin && (
            <div className="rounded-lg border border-amber-400/40 bg-amber-500/5 p-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-display text-sm font-bold uppercase tracking-wider text-amber-300">
                  <ShieldAlert className="h-4 w-4" />
                  Archives Secrètes MJ (npc_gm_notes)
                </div>
                {npc && (
                  <div className="flex flex-wrap gap-2">
                    {!isPreviewMode && gmNotes?.gm_race && (
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            const updated = await revealNpcRace(
                              npc.id,
                              gmNotes.gm_race ?? null,
                              effectiveUserId ?? undefined,
                            );
                            onSaved(updated);
                          } catch (err) {
                            setError(err instanceof Error ? err.message : 'Erreur révélation race.');
                          }
                        }}
                        className="inline-flex items-center gap-1.5 rounded border border-cyan-400/50 bg-cyan-500/15 px-2.5 py-1 font-display text-xs font-semibold text-cyan-100 transition hover:bg-cyan-500/25"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        Révéler la race aux joueurs
                      </button>
                    )}
                    {npc.race && (
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            const updated = await resetNpcRace(npc.id, effectiveUserId ?? undefined);
                            onSaved(updated);
                          } catch (err) {
                            setError(err instanceof Error ? err.message : 'Erreur masquage race.');
                          }
                        }}
                        className="inline-flex items-center gap-1.5 rounded border border-slate-500/40 bg-slate-800/70 px-2.5 py-1 font-display text-xs font-semibold text-slate-300 transition hover:border-rose-400/50 hover:text-rose-200"
                      >
                        Masquer race (Inconnue)
                      </button>
                    )}
                  </div>
                )}
              </div>

              {isPreviewMode ? (
                <p className="text-xs text-amber-200/80">
                  En <strong>Mode Aperçu Local</strong>, les notes secrètes des PNJ ne sont jamais
                  embarquées côté client. Connectez Supabase pour consulter <code>npc_gm_notes</code>.
                </p>
              ) : loadingGm ? (
                <div className="flex items-center gap-2 text-xs text-amber-200">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Chargement des secrets MJ...
                </div>
              ) : gmNotes ? (
                <div className="space-y-2.5 text-xs text-slate-200">
                  <div className="rounded border border-amber-400/25 bg-black/30 p-2.5">
                    <span className="font-mono uppercase text-amber-300">Vraie race MJ : </span>
                    <strong className="text-white">{gmNotes.gm_race || 'Non renseignée'}</strong>
                  </div>
                  {gmNotes.source_section && (
                    <div>
                      <span className="font-mono uppercase text-amber-300">Source : </span>
                      <span>{gmNotes.source_section}</span>
                    </div>
                  )}
                  {gmNotes.inspiration_ref && (
                    <div>
                      <span className="font-mono uppercase text-amber-300">Inspiration : </span>
                      <strong>{gmNotes.inspiration_ref}</strong>
                    </div>
                  )}
                  {gmNotes.gm_deity && (
                    <div>
                      <span className="font-mono uppercase text-amber-300">Divinité : </span>
                      <span>{gmNotes.gm_deity}</span>
                    </div>
                  )}
                  {gmNotes.gm_summary && (
                    <div>
                      <span className="font-mono uppercase text-amber-300">Résumé MJ : </span>
                      <span>{gmNotes.gm_summary}</span>
                    </div>
                  )}
                  {gmNotes.gm_backstory && (
                    <div>
                      <div className="mb-1 font-mono uppercase text-amber-300">Notes Notion</div>
                      <p className="max-h-72 overflow-y-auto whitespace-pre-line rounded border border-amber-400/20 bg-black/30 p-3 leading-relaxed text-slate-300">
                        {gmNotes.gm_backstory}
                      </p>
                    </div>
                  )}
                  {gmNotes.secret_notes && (
                    <div>
                      <div className="mb-1 font-mono uppercase text-amber-300">
                        Affiliations & Secrets croisés
                      </div>
                      <p className="whitespace-pre-line leading-relaxed text-amber-100/90">
                        {gmNotes.secret_notes}
                      </p>
                    </div>
                  )}
                </div>
              ) : (
                <p className="text-xs italic text-slate-400">Aucune archive MJ enregistrée.</p>
              )}
            </div>
          )}
        </div>
      )}
    </OrvModal>
  );
}
