import React, { useEffect, useMemo, useState } from 'react';
import { Globe, Loader2, Lock, Save, Users } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { saveEntityRelation } from '../../data/dataService';
import type {
  EntityRelation,
  EntityType,
  GraphEntityRef,
  RelationType,
  RelationVisibility,
} from '../../types/database';
import { OrvModal } from '../orv/OrvModal';

export const RELATION_TYPES: RelationType[] = [
  'Allié',
  'Rival',
  'Ennemi',
  'Famille',
  'Maître / Élève',
  'Amour',
  'Mentor',
  'Collègue',
  'Suspect',
  'Membre',
  'Chef',
  'Autre',
];

export const RELATION_COLORS: Record<RelationType, string> = {
  Allié: '#38bdf8',
  Rival: '#fb923c',
  Ennemi: '#f43f5e',
  Famille: '#fbbf24',
  'Maître / Élève': '#a78bfa',
  Amour: '#f472b6',
  Mentor: '#34d399',
  Collègue: '#94a3b8',
  Suspect: '#e879f9',
  Membre: '#818cf8',
  Chef: '#f59e0b',
  Autre: '#64748b',
};

interface RelationModalProps {
  open: boolean;
  entities: GraphEntityRef[];
  initialSourceKey?: string;
  editingRelation?: EntityRelation | null;
  onClose: () => void;
  onSaved: (saved: EntityRelation) => void;
}

export function RelationModal({
  open,
  entities,
  initialSourceKey,
  editingRelation = null,
  onClose,
  onSaved,
}: RelationModalProps) {
  const { isAdmin, effectiveUserId } = useAuth();
  const [sourceKey, setSourceKey] = useState('');
  const [targetKey, setTargetKey] = useState('');
  const [relationType, setRelationType] = useState<RelationType>('Allié');
  const [label, setLabel] = useState('');
  const [description, setDescription] = useState('');
  const [isBidirectional, setIsBidirectional] = useState(true);
  const [visibility, setVisibility] = useState<RelationVisibility>('public');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const sortedEntities = useMemo(() => {
    const order: Record<EntityType, number> = {
      student: 0,
      npc: 1,
      power: 2,
      organization: 3,
    };
    return [...entities].sort((a, b) => {
      if (order[a.type] !== order[b.type]) return order[a.type] - order[b.type];
      return a.name.localeCompare(b.name);
    });
  }, [entities]);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (editingRelation) {
      setSourceKey(`${editingRelation.source_type}:${editingRelation.source_id}`);
      setTargetKey(`${editingRelation.target_type}:${editingRelation.target_id}`);
      setRelationType(editingRelation.relation_type);
      setLabel(editingRelation.label || '');
      setDescription(editingRelation.description || '');
      setIsBidirectional(editingRelation.is_bidirectional);
      setVisibility(editingRelation.visibility);
    } else {
      const defSource = initialSourceKey || sortedEntities[0]?.key || '';
      const defTarget =
        sortedEntities.find((e) => e.key !== defSource)?.key || defSource;
      setSourceKey(defSource);
      setTargetKey(defTarget);
      setRelationType('Allié');
      setLabel('');
      setDescription('');
      setIsBidirectional(true);
      setVisibility('public');
    }
  }, [open, editingRelation, initialSourceKey, sortedEntities]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sourceKey || !targetKey) {
      setError('Veuillez sélectionner deux personnages.');
      return;
    }
    if (sourceKey === targetKey) {
      setError('Un personnage ne peut pas être relié à lui-même.');
      return;
    }

    const [sourceType, ...sourceRest] = sourceKey.split(':');
    const [targetType, ...targetRest] = targetKey.split(':');
    const sourceId = sourceRest.join(':');
    const targetId = targetRest.join(':');

    setSaving(true);
    setError(null);
    try {
      const saved = await saveEntityRelation(
        {
          id: editingRelation?.id,
          source_type: sourceType as EntityType,
          source_id: sourceId,
          target_type: targetType as EntityType,
          target_id: targetId,
          relation_type: relationType,
          label: label.trim() || null,
          description: description.trim() || null,
          is_bidirectional: isBidirectional,
          visibility: isAdmin ? visibility : visibility === 'private' ? 'private' : 'public',
        },
        effectiveUserId ?? undefined,
        isAdmin,
      );
      onSaved(saved);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de la sauvegarde.');
    } finally {
      setSaving(false);
    }
  };

  const renderGroup = (type: EntityType, groupLabel: string) => {
    const items = sortedEntities.filter((e) => e.type === type);
    if (items.length === 0) return null;
    return (
      <optgroup label={groupLabel}>
        {items.map((item) => (
          <option key={item.key} value={item.key}>
            {item.name} {item.subtitle ? `(${item.subtitle})` : ''}
          </option>
        ))}
      </optgroup>
    );
  };

  return (
    <OrvModal
      open={open}
      onClose={onClose}
      title={editingRelation ? 'Modifier la relation' : 'Nouvelle Relation'}
      subtitle="Constellation des liens"
      maxWidthClass="max-w-xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block font-display text-xs font-semibold uppercase tracking-wider text-sky-300">
              Personnage Source
            </label>
            <select
              value={sourceKey}
              onChange={(e) => setSourceKey(e.target.value)}
              className="orv-input text-xs"
            >
              {renderGroup('student', 'Élèves (Shining Diamond)')}
              {renderGroup('npc', 'PNJ (Glossaire)')}
              {renderGroup('power', 'Top 10 Puissances')}
              {renderGroup('organization', 'Organisations & Factions')}
            </select>
          </div>

          <div>
            <label className="mb-1 block font-display text-xs font-semibold uppercase tracking-wider text-sky-300">
              Personnage Cible
            </label>
            <select
              value={targetKey}
              onChange={(e) => setTargetKey(e.target.value)}
              className="orv-input text-xs"
            >
              {renderGroup('student', 'Élèves (Shining Diamond)')}
              {renderGroup('npc', 'PNJ (Glossaire)')}
              {renderGroup('power', 'Top 10 Puissances')}
              {renderGroup('organization', 'Organisations & Factions')}
            </select>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block font-display text-xs font-semibold uppercase tracking-wider text-sky-300">
              Type de lien
            </label>
            <select
              value={relationType}
              onChange={(e) => setRelationType(e.target.value as RelationType)}
              className="orv-input"
            >
              {RELATION_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block font-display text-xs font-semibold uppercase tracking-wider text-sky-300">
              Intitulé court
            </label>
            <input
              type="text"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="Ex: Jumeaux, Ancien mentor..."
              className="orv-input"
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block font-display text-xs font-semibold uppercase tracking-wider text-sky-300">
            Description / Détails
          </label>
          <textarea
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Contexte, historique de cette relation..."
            className="orv-input"
          />
        </div>

        <div className="space-y-3 rounded-lg border border-sky-400/20 bg-[#040a1a]/70 p-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-200">
              <input
                type="checkbox"
                checked={isBidirectional}
                onChange={(e) => setIsBidirectional(e.target.checked)}
                className="h-4 w-4 accent-cyan-400"
              />
              Lien bidirectionnel (réciproque)
            </label>

            {isAdmin && (
              <div className="flex flex-wrap rounded-md border border-sky-400/25 bg-slate-950 p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setVisibility('public')}
                  className={`flex items-center gap-1 rounded px-2.5 py-1 transition ${
                    visibility === 'public'
                      ? 'bg-orv-cyan/20 text-cyan-100'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Users className="h-3.5 w-3.5" />
                  Joueurs
                </button>
                <button
                  type="button"
                  onClick={() => setVisibility('private')}
                  className={`flex items-center gap-1 rounded px-2.5 py-1 transition ${
                    visibility === 'private'
                      ? 'bg-violet-500/25 text-violet-200'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Lock className="h-3.5 w-3.5" />
                  Privée
                </button>
                <button
                  type="button"
                  onClick={() => setVisibility('gm_only')}
                  className={`flex items-center gap-1 rounded px-2.5 py-1 transition ${
                    visibility === 'gm_only'
                      ? 'bg-amber-500/25 text-amber-200'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Lock className="h-3.5 w-3.5" />
                  MJ uniquement
                </button>
              </div>
            )}
          </div>

          {!isAdmin && (
            <div className="space-y-1 border-t border-sky-400/15 pt-2.5">
              <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-200">
                <input
                  type="checkbox"
                  checked={visibility === 'private'}
                  onChange={(e) => setVisibility(e.target.checked ? 'private' : 'public')}
                  className="h-4 w-4 shrink-0 accent-violet-400"
                />
                <span>Garder cette relation privée (uniquement pour moi)</span>
              </label>
              <div
                className={`flex items-center gap-1.5 pl-6 font-mono text-[11px] ${
                  visibility === 'private' ? 'text-violet-300' : 'text-sky-300/90'
                }`}
              >
                {visibility === 'private' ? (
                  <>
                    <Lock className="h-3 w-3 shrink-0" />
                    <span>Privée — visible uniquement par vous</span>
                  </>
                ) : (
                  <>
                    <Globe className="h-3 w-3 shrink-0" />
                    <span>Partagée avec tous les joueurs</span>
                  </>
                )}
              </div>
            </div>
          )}
        </div>

        {error && (
          <div className="rounded border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">
            {error}
          </div>
        )}

        <div className="flex justify-end gap-3 border-t border-sky-400/20 pt-4">
          <button type="button" onClick={onClose} className="orv-btn-ghost">
            Annuler
          </button>
          <button type="submit" disabled={saving} className="orv-btn-primary">
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            Enregistrer le lien
          </button>
        </div>
      </form>
    </OrvModal>
  );
}
