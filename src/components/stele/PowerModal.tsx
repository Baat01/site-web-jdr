import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  Crown,
  Edit3,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Save,
  ShieldAlert,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import {
  fetchTop10GmSecrets,
  toggleTop10Reveal,
  updateTop10Power,
} from '../../data/dataService';
import { resolveAssetUrl } from '../../lib/supabase';
import type {
  CodexEntry,
  EntityRelation,
  GraphEntityRef,
  Organization,
  OrganizationMember,
  Top10GmSecrets,
  Top10Power,
} from '../../types/database';
import { ThreatBadge } from '../orv/Badges';
import { ImagePicker } from '../orv/ImagePicker';
import { EntityNotesSection } from '../notes/EntityNotesSection';
import { OrvModal } from '../orv/OrvModal';
import {
  EntityOrganizationsBadges,
  EntityRelationsSection,
} from '../relations/EntityRelationsSection';

interface PowerModalProps {
  open: boolean;
  power: Top10Power | null;
  linkedCodex: CodexEntry[];
  relations: EntityRelation[];
  entities: GraphEntityRef[];
  organizations?: Organization[];
  orgMembers?: OrganizationMember[];
  onClose: () => void;
  onUpdated: (updated: Top10Power) => void;
  onRelationsRefresh: () => void;
}

export function PowerModal({
  open,
  power,
  linkedCodex,
  relations,
  entities,
  organizations = [],
  orgMembers = [],
  onClose,
  onUpdated,
  onRelationsRefresh,
}: PowerModalProps) {
  const { isAdmin, isPreviewMode, effectiveUserId } = useAuth();
  const [toggling, setToggling] = useState(false);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [secrets, setSecrets] = useState<Top10GmSecrets | null>(null);
  const [loadingSecrets, setLoadingSecrets] = useState(false);

  const [name, setName] = useState('');
  const [epithet, setEpithet] = useState('');
  const [race, setRace] = useState('');
  const [affiliation, setAffiliation] = useState('');
  const [publicLore, setPublicLore] = useState('');
  const [revealedLore, setRevealedLore] = useState('');
  const [customImageUrl, setCustomImageUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !power) return;
    setEditing(false);
    setError(null);
    setName(power.name);
    setEpithet(power.epithet || '');
    setRace(power.race || '');
    setAffiliation(power.affiliation || '');
    setPublicLore(power.public_lore || '');
    setRevealedLore(power.revealed_lore || '');
    setCustomImageUrl(power.custom_image_url);

    if (isAdmin && !isPreviewMode) {
      setLoadingSecrets(true);
      fetchTop10GmSecrets(power.rank)
        .then((s) => setSecrets(s))
        .finally(() => setLoadingSecrets(false));
    } else {
      setSecrets(null);
    }
  }, [open, power, isAdmin, isPreviewMode]);

  if (!power) return null;

  const visualSrc = power.is_revealed
    ? resolveAssetUrl(power.custom_image_url || power.illustration_path)
    : resolveAssetUrl(power.silhouette_path);

  const handleToggleReveal = async () => {
    if (!isAdmin) return;
    setToggling(true);
    setError(null);
    try {
      const updated = await toggleTop10Reveal(power.rank, !power.is_revealed, effectiveUserId ?? undefined);
      onUpdated(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors du basculement.');
    } finally {
      setToggling(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    setSaving(true);
    setError(null);
    try {
      const updated = await updateTop10Power(
        power.rank,
        {
          name: name.trim() || power.name,
          epithet: epithet.trim() || null,
          race: race.trim() || null,
          affiliation: affiliation.trim() || null,
          public_lore: publicLore.trim() || null,
          revealed_lore: revealedLore.trim() || null,
          custom_image_url: customImageUrl,
        },
        effectiveUserId ?? undefined,
      );
      onUpdated(updated);
      setEditing(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible de sauvegarder.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <OrvModal
      open={open}
      onClose={onClose}
      variant={power.is_revealed ? 'gold' : 'cyan'}
      title={`Rang #${power.rank} — ${power.title}`}
      subtitle={power.is_revealed ? `${power.name} · Révélée` : 'Identité voilée sur la Stèle'}
      maxWidthClass="max-w-4xl"
    >
      {editing ? (
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-display text-xs font-semibold uppercase text-amber-300">
                Nom public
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
              <label className="mb-1 block font-display text-xs font-semibold uppercase text-amber-300">
                Épithète
              </label>
              <input
                type="text"
                value={epithet}
                onChange={(e) => setEpithet(e.target.value)}
                className="orv-input"
              />
            </div>
            <div>
              <label className="mb-1 block font-display text-xs font-semibold uppercase text-amber-300">
                Race
              </label>
              <input
                type="text"
                value={race}
                onChange={(e) => setRace(e.target.value)}
                className="orv-input"
              />
            </div>
            <div>
              <label className="mb-1 block font-display text-xs font-semibold uppercase text-amber-300">
                Affiliation
              </label>
              <input
                type="text"
                value={affiliation}
                onChange={(e) => setAffiliation(e.target.value)}
                className="orv-input"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block font-display text-xs font-semibold uppercase text-amber-300">
              Légende publique (toujours visible)
            </label>
            <textarea
              rows={3}
              value={publicLore}
              onChange={(e) => setPublicLore(e.target.value)}
              className="orv-input"
            />
          </div>

          <div>
            <label className="mb-1 block font-display text-xs font-semibold uppercase text-amber-300">
              Lore débloqué lors de la révélation
            </label>
            <textarea
              rows={3}
              value={revealedLore}
              onChange={(e) => setRevealedLore(e.target.value)}
              className="orv-input"
            />
          </div>

          <ImagePicker
            value={customImageUrl}
            onChange={setCustomImageUrl}
            folder="top10"
            label="Illustration personnalisée (remplace l'image révélée par défaut)"
          />

          {error && (
            <div className="rounded border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">
              {error}
            </div>
          )}

          <div className="flex justify-end gap-3 border-t border-sky-400/20 pt-4">
            <button type="button" onClick={() => setEditing(false)} className="orv-btn-ghost">
              Annuler
            </button>
            <button type="submit" disabled={saving} className="orv-btn-primary">
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              Enregistrer
            </button>
          </div>
        </form>
      ) : (
        <div className="grid gap-6 md:grid-cols-[260px_1fr]">
          <div className="space-y-3">
            <div
              className={`relative overflow-hidden rounded-lg border bg-[#040a1a] ${
                power.is_revealed
                  ? 'border-amber-400/60 shadow-[0_0_26px_rgba(251,191,36,0.22)]'
                  : 'border-sky-400/35 shadow-[0_0_20px_rgba(0,210,255,0.14)]'
              }`}
            >
              <img
                src={visualSrc}
                alt={power.is_revealed ? power.name : `Silhouette ${power.title}`}
                referrerPolicy="no-referrer"
                className="aspect-[2/3] w-full object-cover"
              />
              <div className="absolute inset-x-0 bottom-0 flex items-center justify-between bg-gradient-to-t from-black/90 via-black/60 to-transparent p-3">
                <img
                  src={resolveAssetUrl(power.logo_path)}
                  alt={`Logo ${power.title}`}
                  className={`h-11 w-11 object-contain ${
                    power.is_revealed ? 'orv-logo-glow-gold' : 'orv-logo-glow'
                  }`}
                />
                <span
                  className={`rounded border px-2 py-0.5 font-mono text-[10px] font-bold uppercase ${
                    power.is_revealed
                      ? 'border-amber-400/60 bg-amber-500/20 text-amber-200'
                      : 'border-sky-400/40 bg-sky-500/15 text-sky-200'
                  }`}
                >
                  {power.is_revealed ? 'Révélée' : 'Cachée'}
                </span>
              </div>
            </div>

            {isAdmin && (
              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  disabled={toggling}
                  onClick={handleToggleReveal}
                  className={power.is_revealed ? 'orv-btn-ghost w-full' : 'orv-btn-primary w-full'}
                >
                  {toggling ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : power.is_revealed ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                  {power.is_revealed ? 'Masquer aux joueurs' : 'Révéler la Puissance'}
                </button>
                <button
                  type="button"
                  onClick={() => setEditing(true)}
                  className="orv-btn-ghost w-full text-xs"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  Modifier le dossier / image
                </button>
              </div>
            )}
          </div>

          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center gap-1.5 rounded border border-amber-400/50 bg-amber-500/15 px-2.5 py-1 font-stele text-xs font-bold uppercase tracking-widest text-amber-200">
                <Crown className="h-3.5 w-3.5" />
                Rang #{power.rank}
              </span>
              <h3 className="font-stele text-2xl font-bold uppercase tracking-wider text-white">
                {power.title}
              </h3>
            </div>

            <div className="rounded-lg border border-sky-400/20 bg-[#040a1a]/70 p-4">
              <div className="font-mono text-[11px] uppercase tracking-wider text-sky-400">
                Légende gravée sur le continent
              </div>
              <p className="mt-2 text-sm leading-relaxed text-slate-200">
                {power.public_lore || 'Aucune légende consignée.'}
              </p>
            </div>

            {power.is_revealed ? (
              <div className="space-y-3 rounded-lg border border-amber-400/40 bg-amber-500/5 p-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div>
                    <div className="font-mono text-[10px] uppercase text-amber-300">Identité</div>
                    <div className="font-display text-2xl font-bold text-white">{power.name}</div>
                  </div>
                  {power.epithet && (
                    <span className="rounded border border-amber-400/35 bg-amber-500/10 px-2.5 py-0.5 font-display text-xs font-semibold text-amber-200">
                      {power.epithet}
                    </span>
                  )}
                </div>

                <div className="grid gap-2 text-xs sm:grid-cols-2">
                  <div className="rounded border border-amber-400/20 bg-black/30 px-3 py-2">
                    <span className="font-mono uppercase text-slate-400">Nature / Race : </span>
                    <span className="font-medium text-slate-100">{power.race || 'Inconnue'}</span>
                  </div>
                  <div className="rounded border border-amber-400/20 bg-black/30 px-3 py-2">
                    <span className="font-mono uppercase text-slate-400">Affiliation : </span>
                    <span className="font-medium text-slate-100">
                      {power.affiliation || 'Aucune'}
                    </span>
                  </div>
                </div>

                {power.revealed_lore && (
                  <p className="text-sm leading-relaxed text-slate-200">{power.revealed_lore}</p>
                )}
              </div>
            ) : (
              <div className="flex items-center gap-3 rounded-lg border border-dashed border-sky-400/30 bg-[#040a1a]/60 p-4 text-xs text-slate-400">
                <Lock className="h-5 w-5 shrink-0 text-orv-cyan" />
                <span>
                  Cette Grande Puissance est actuellement <strong>voilée</strong>. Seule sa
                  silhouette et sa légende continentale sont accessibles tant que le Maître du Jeu
                  ne l’a pas révélée.
                </span>
              </div>
            )}

            <EntityOrganizationsBadges
              entityType="power"
              entityId={String(power.rank)}
              organizations={organizations}
              members={orgMembers}
              onNavigateDone={onClose}
            />

            <EntityNotesSection
              entityType="power"
              entityId={String(power.rank)}
              title="Notes de campagne"
            />

            <EntityRelationsSection
              entityType="power"
              entityId={String(power.rank)}
              relations={relations}
              entities={entities}
              onRefresh={onRelationsRefresh}
              onNavigateDone={onClose}
            />

            {linkedCodex.length > 0 && (
              <div className="rounded-lg border border-sky-400/20 bg-[#040a1a]/65 p-4">
                <div className="mb-2 flex items-center gap-2 font-display text-xs font-bold uppercase tracking-wider text-sky-300">
                  <BookOpen className="h-4 w-4 text-orv-cyan" />
                  Notes du Codex liées ({linkedCodex.length})
                </div>
                <div className="space-y-2">
                  {linkedCodex.map((c) => (
                    <div
                      key={c.id}
                      className="rounded border border-sky-400/15 bg-slate-950/60 p-2.5 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-white">{c.title}</span>
                        <ThreatBadge level={c.threat_level} />
                      </div>
                      <p className="mt-1 text-slate-300">{c.content}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {isAdmin && (
              <div className="rounded-lg border border-rose-400/35 bg-rose-500/5 p-4">
                <div className="mb-2 flex items-center gap-2 font-display text-xs font-bold uppercase tracking-wider text-rose-300">
                  <ShieldAlert className="h-4 w-4" />
                  Secrets MJ (RLS ADMIN uniquement)
                </div>

                {isPreviewMode ? (
                  <p className="text-xs text-rose-200/80">
                    En <strong>Mode Aperçu Local</strong>, les véritables secrets MJ (identités
                    cachées, inspirations, intrigues) sont exclus du bundle public et stockés
                    uniquement dans <code>top10_gm_secrets</code> sur Supabase.
                  </p>
                ) : loadingSecrets ? (
                  <div className="flex items-center gap-2 text-xs text-rose-200">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Chargement des secrets MJ...
                  </div>
                ) : secrets ? (
                  <div className="space-y-2 text-xs text-slate-200">
                    {secrets.true_name && (
                      <div>
                        <span className="font-mono uppercase text-rose-300">Identité secrète : </span>
                        <strong className="text-white">{secrets.true_name}</strong>
                      </div>
                    )}
                    {secrets.inspiration_ref && (
                      <div>
                        <span className="font-mono uppercase text-rose-300">Inspiration : </span>
                        <span>{secrets.inspiration_ref}</span>
                      </div>
                    )}
                    {secrets.secret_notes && (
                      <p className="whitespace-pre-line leading-relaxed text-slate-300">
                        {secrets.secret_notes}
                      </p>
                    )}
                  </div>
                ) : (
                  <p className="text-xs italic text-slate-400">Aucun secret MJ enregistré.</p>
                )}
              </div>
            )}

            {error && (
              <div className="rounded border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">
                {error}
              </div>
            )}
          </div>
        </div>
      )}
    </OrvModal>
  );
}
