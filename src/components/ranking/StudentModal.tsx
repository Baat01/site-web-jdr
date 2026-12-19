import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BookOpen,
  CheckCircle2,
  Edit3,
  Eye,
  Loader2,
  Lock,
  Plus,
  RotateCcw,
  Save,
  ShieldAlert,
  Sparkles,
  Trash2,
  User,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import {
  deleteStudent,
  fetchStudentGmNotes,
  lookupCharacterPortrait,
  resetStudentDeity,
  resetStudentRace,
  revealStudentDeity,
  revealStudentRace,
  saveStudent,
  saveStudentGmNotes,
  setStudentPublicRank,
  type UpsertStudentInput,
} from '../../data/dataService';
import type {
  CodexEntry,
  EntityRelation,
  GraphEntityRef,
  Organization,
  OrganizationMember,
  Student,
  StudentGmNotes,
  StudentStats,
} from '../../types/database';
import { ClassBadge, RankBadge, ThreatBadge } from '../orv/Badges';
import { EntityNotesSection } from '../notes/EntityNotesSection';
import { ImagePicker } from '../orv/ImagePicker';
import { OrvModal } from '../orv/OrvModal';
import { RaceCombobox } from '../orv/RaceCombobox';
import { PortraitImage } from '../orv/PortraitImage';
import {
  EntityOrganizationsBadges,
  EntityRelationsSection,
} from '../relations/EntityRelationsSection';

interface StudentModalProps {
  open: boolean;
  student: Student | null;
  initialRank?: number | null;
  isTie?: boolean;
  linkedCodex: CodexEntry[];
  relations: EntityRelation[];
  entities: GraphEntityRef[];
  organizations?: Organization[];
  orgMembers?: OrganizationMember[];
  onClose: () => void;
  onSaved: (saved: Student) => void;
  onDeleted: (deletedId: string) => void;
  onCreateCodexForStudent: (student: Student) => void;
  onRelationsRefresh: () => void;
}

const CLASSES = [
  'Classe A',
  'Classe K',
  'Classe J',
  'Classe M',
  'Classe T',
  'Classe S',
  'Classe I',
  'Classe P',
];

function StatBar({ label, value, max = 100 }: { label: string; value: number; max?: number }) {
  const pct = Math.min(100, Math.max(0, Math.round((value / max) * 100)));
  return (
    <div className="space-y-1">
      <div className="flex justify-between font-mono text-[11px] text-slate-300">
        <span className="uppercase">{label}</span>
        <span className="text-amber-300">{value}</span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-slate-800">
        <div
          className="h-full rounded-full bg-gradient-to-r from-amber-500 to-amber-300"
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

export function StudentModal({
  open,
  student,
  initialRank = null,
  isTie = false,
  linkedCodex,
  relations,
  entities,
  organizations = [],
  orgMembers = [],
  onClose,
  onSaved,
  onDeleted,
  onCreateCodexForStudent,
  onRelationsRefresh,
}: StudentModalProps) {
  const { isAuthenticated, isAdmin, canEditBingoBook, isPreviewMode, isViewingAs, effectiveUserId } = useAuth();
  const isNew = student === null;
  const [editing, setEditing] = useState(isNew);
  const [saving, setSaving] = useState(false);
  const [deityBusy, setDeityBusy] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Formulaire public
  const [name, setName] = useState('');
  const [rankStr, setRankStr] = useState('');
  const [scoreStr, setScoreStr] = useState('');
  const [schoolClass, setSchoolClass] = useState('Classe A');
  const [race, setRace] = useState('');
  const [raceConfirmed, setRaceConfirmed] = useState(false);
  const [deity, setDeity] = useState('');
  const [deityTier, setDeityTier] = useState<'' | 'Majeur' | 'Mineur' | 'Aucun'>('');
  const [deityConfirmed, setDeityConfirmed] = useState(false);
  const [roleTitle, setRoleTitle] = useState('');
  const [playerNotes, setPlayerNotes] = useState('');
  const [tagsStr, setTagsStr] = useState('');
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [autoPortraitMatched, setAutoPortraitMatched] = useState(false);

  // Notes secrètes MJ
  const [gmNotes, setGmNotes] = useState<StudentGmNotes | null>(null);
  const [loadingGm, setLoadingGm] = useState(false);
  const [gmDraft, setGmDraft] = useState({
    inspiration_ref: '',
    gm_deity: '',
    gm_deity_tier: '' as '' | 'Majeur' | 'Mineur' | 'Aucun',
    gm_race: '',
    gm_backstory: '',
    gm_personality: '',
    gm_abilities: '',
    secret_notes: '',
  });

  useEffect(() => {
    if (!open) return;
    setError(null);
    setAutoPortraitMatched(false);
    setEditing(student === null);

    if (student) {
      setName(student.name);
      setRankStr(student.rank !== null ? String(student.rank) : '');
      setScoreStr(student.initial_score !== null ? String(student.initial_score) : '');
      setSchoolClass(student.school_class || 'Classe A');
      setRace(student.race || '');
      setRaceConfirmed(Boolean(student.race_confirmed));
      setDeity(student.deity || '');
      setDeityTier(student.deity_tier || '');
      setDeityConfirmed(Boolean(student.deity_confirmed));
      setRoleTitle(student.role_title || '');
      setPlayerNotes(student.player_notes || '');
      setTagsStr((student.tags || []).join(', '));
      setAvatarUrl(student.avatar_url);
    } else {
      setName('');
      setRankStr(initialRank !== null ? String(initialRank) : '');
      setScoreStr('');
      setSchoolClass('Classe A');
      setRace('');
      setRaceConfirmed(false);
      setDeity('');
      setDeityTier('');
      setDeityConfirmed(false);
      setRoleTitle('');
      setPlayerNotes('');
      setTagsStr('');
      setAvatarUrl(null);
    }

    if (student && isAdmin && !isPreviewMode) {
      setLoadingGm(true);
      fetchStudentGmNotes(student.id)
        .then((notes) => {
          setGmNotes(notes);
          setGmDraft({
            inspiration_ref: notes?.inspiration_ref || '',
            gm_deity: notes?.gm_deity || '',
            gm_deity_tier: notes?.gm_deity_tier || '',
            gm_race: notes?.gm_race || '',
            gm_backstory: notes?.gm_backstory || '',
            gm_personality: notes?.gm_personality || '',
            gm_abilities: notes?.gm_abilities || '',
            secret_notes: notes?.secret_notes || '',
          });
        })
        .finally(() => setLoadingGm(false));
    } else {
      setGmNotes(null);
    }
  }, [open, student, initialRank, isAdmin, isPreviewMode]);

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
      setError("Le nom de l'élève est obligatoire.");
      return;
    }
    setError(null);
    setSaving(true);
    try {
      const parsedRank = rankStr.trim() ? parseInt(rankStr.trim(), 10) : null;
      const parsedScore = scoreStr.trim() ? parseInt(scoreStr.trim(), 10) : null;
      const tags = tagsStr
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);

      const payload: UpsertStudentInput = {
        id: student?.id,
        name: name.trim(),
        rank: Number.isNaN(parsedRank as number) ? null : parsedRank,
        initial_score: Number.isNaN(parsedScore as number) ? null : parsedScore,
        school_class: schoolClass.trim() || null,
        race: race.trim() || null,
        race_confirmed: isAdmin ? raceConfirmed : false,
        deity: deity.trim() || null,
        deity_tier: deityTier || null,
        deity_confirmed: isAdmin ? deityConfirmed : false,
        role_title: roleTitle.trim() || null,
        summary: student?.summary ?? null,
        player_notes: playerNotes.trim() || null,
        tags,
        avatar_url: avatarUrl,
      };

      const saved = await saveStudent(payload, effectiveUserId ?? undefined, isAdmin);

      if (isAdmin && !isPreviewMode) {
        await saveStudentGmNotes({
          student_id: saved.id,
          inspiration_ref: gmDraft.inspiration_ref.trim() || null,
          gm_deity: gmDraft.gm_deity.trim() || null,
          gm_deity_tier: gmDraft.gm_deity_tier || null,
          gm_race: gmDraft.gm_race.trim() || null,
          gm_stats: gmNotes?.gm_stats ?? {},
          gm_backstory: gmDraft.gm_backstory.trim() || null,
          gm_personality: gmDraft.gm_personality.trim() || null,
          gm_abilities: gmDraft.gm_abilities.trim() || null,
          secret_notes: gmDraft.secret_notes.trim() || null,
        });
      }

      setEditing(false);
      onSaved(saved);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible de sauvegarder la fiche.');
    } finally {
      setSaving(false);
    }
  };

  const handleRevealOfficialDeity = async () => {
    if (!student || !isAdmin || !gmNotes) return;
    setDeityBusy(true);
    setError(null);
    try {
      const updated = await revealStudentDeity(
        student.id,
        gmNotes.gm_deity,
        gmNotes.gm_deity_tier,
        effectiveUserId ?? undefined,
      );
      onSaved(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible de confirmer la divinité.');
    } finally {
      setDeityBusy(false);
    }
  };

  const handleResetDeity = async () => {
    if (!student || !isAdmin) return;
    setDeityBusy(true);
    setError(null);
    try {
      const updated = await resetStudentDeity(student.id, effectiveUserId ?? undefined);
      onSaved(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible de réinitialiser la divinité.');
    } finally {
      setDeityBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!student || !isAdmin) return;
    if (!window.confirm(`Supprimer définitivement la fiche de ${student.name} ?`)) return;
    setDeleting(true);
    try {
      await deleteStudent(student.id);
      onDeleted(student.id);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de la suppression.');
    } finally {
      setDeleting(false);
    }
  };

  const gmStats: StudentStats = gmNotes?.gm_stats ?? {};
  const statEntries = Object.entries(gmStats).filter(
    ([, val]) => typeof val === 'number' && !Number.isNaN(val),
  );

  const hasPublicDeity = Boolean(student?.deity) || student?.deity_tier === 'Aucun';

  return (
    <OrvModal
      open={open}
      onClose={onClose}
      title={isNew ? 'Nouvel Élève' : student.name}
      subtitle={
        isNew
          ? 'Académie Shining Diamond'
          : `${student.school_class || 'Classe inconnue'} · Rang ${student.rank !== null ? `#${student.rank}` : 'Non classé'}`
      }
      maxWidthClass="max-w-4xl"
    >
      {editing ? (
        <form onSubmit={handleSave} className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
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

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block font-display text-xs font-semibold uppercase tracking-wider text-sky-300">
                  Rang
                </label>
                <input
                  type="number"
                  min={0}
                  value={rankStr}
                  onChange={(e) => setRankStr(e.target.value)}
                  placeholder="Ex: 12"
                  className="orv-input"
                />
              </div>
              <div>
                <label className="mb-1 block font-display text-xs font-semibold uppercase tracking-wider text-sky-300">
                  Score initial
                </label>
                <input
                  type="number"
                  value={scoreStr}
                  onChange={(e) => setScoreStr(e.target.value)}
                  placeholder="Ex: 135"
                  className="orv-input"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block font-display text-xs font-semibold uppercase tracking-wider text-sky-300">
                Classe
              </label>
              <select
                value={schoolClass}
                onChange={(e) => setSchoolClass(e.target.value)}
                className="orv-input"
              >
                {CLASSES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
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
                Divinité / Patron (saisie joueur)
              </label>
              <input
                type="text"
                value={deity}
                onChange={(e) => setDeity(e.target.value)}
                placeholder="Laisser vide si inconnue..."
                className="orv-input"
              />
            </div>

            <div>
              <label className="mb-1 block font-display text-xs font-semibold uppercase tracking-wider text-sky-300">
                Rang divin supposé
              </label>
              <select
                value={deityTier}
                onChange={(e) =>
                  setDeityTier(e.target.value as '' | 'Majeur' | 'Mineur' | 'Aucun')
                }
                className="orv-input"
              >
                <option value="">Inconnu</option>
                <option value="Majeur">Majeur</option>
                <option value="Mineur">Mineur</option>
                <option value="Aucun">Aucun (sans dieu)</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block font-display text-xs font-semibold uppercase tracking-wider text-sky-300">
                Titre / Rôle public
              </label>
              <input
                type="text"
                value={roleTitle}
                onChange={(e) => setRoleTitle(e.target.value)}
                placeholder="Ex: Duelliste, Membre du conseil..."
                className="orv-input"
              />
            </div>

            <div>
              <label className="mb-1 block font-display text-xs font-semibold uppercase tracking-wider text-sky-300">
                Tags (séparés par des virgules)
              </label>
              <input
                type="text"
                value={tagsStr}
                onChange={(e) => setTagsStr(e.target.value)}
                placeholder="Épéiste, Famille royale..."
                className="orv-input"
              />
            </div>
          </div>

          {isAdmin && (
            <label className="flex cursor-pointer items-center gap-2 rounded border border-amber-400/30 bg-amber-500/5 px-3 py-2 text-xs text-amber-200">
              <input
                type="checkbox"
                checked={deityConfirmed}
                onChange={(e) => setDeityConfirmed(e.target.checked)}
                className="accent-amber-400"
              />
              Marquer la divinité affichée comme officiellement confirmée par le MJ
            </label>
          )}

          <ImagePicker
            value={avatarUrl}
            onChange={(url) => {
              setAvatarUrl(url);
              setAutoPortraitMatched(false);
            }}
            folder="students"
            label="Portrait de l'élève"
          />
          {autoPortraitMatched && avatarUrl && (
            <p className="-mt-3 flex items-center gap-1.5 font-mono text-[11px] text-emerald-300">
              <Sparkles className="h-3.5 w-3.5" />
              Portrait auto-détecté depuis le registre officiel.
            </p>
          )}

          <div>
            <label className="mb-1 block font-display text-xs font-semibold uppercase tracking-wider text-sky-300">
              Notes collaboratives des joueurs (public)
            </label>
            <textarea
              rows={4}
              value={playerNotes}
              onChange={(e) => setPlayerNotes(e.target.value)}
              placeholder="Informations découvertes en jeu, style de combat observé, relations..."
              className="orv-input"
            />
          </div>

          {isAdmin && !isPreviewMode && (
            <div className="space-y-3 rounded-lg border border-amber-400/35 bg-amber-500/5 p-4">
              <div className="flex items-center gap-2 font-display text-xs font-bold uppercase tracking-wider text-amber-300">
                <Lock className="h-3.5 w-3.5" />
                Dossier Confidentiel MJ (RLS ADMIN uniquement)
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs text-amber-200/80">Vraie divinité MJ</label>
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
                    placeholder="Ex: Mi-Gobelin / Mi-Aasimar"
                    className="orv-input text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-amber-200/80">Rang divin MJ</label>
                  <select
                    value={gmDraft.gm_deity_tier}
                    onChange={(e) =>
                      setGmDraft((d) => ({
                        ...d,
                        gm_deity_tier: e.target.value as '' | 'Majeur' | 'Mineur' | 'Aucun',
                      }))
                    }
                    className="orv-input text-xs"
                  >
                    <option value="">Non précisé</option>
                    <option value="Majeur">Majeur</option>
                    <option value="Mineur">Mineur</option>
                    <option value="Aucun">Aucun</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs text-amber-200/80">Inspiration / Réf</label>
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
                <label className="mb-1 block text-xs text-amber-200/80">Notes secrètes</label>
                <input
                  type="text"
                  value={gmDraft.secret_notes}
                  onChange={(e) => setGmDraft((d) => ({ ...d, secret_notes: e.target.value }))}
                  className="orv-input text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-amber-200/80">Backstory MJ</label>
                <textarea
                  rows={3}
                  value={gmDraft.gm_backstory}
                  onChange={(e) => setGmDraft((d) => ({ ...d, gm_backstory: e.target.value }))}
                  className="orv-input text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-amber-200/80">Personnalité MJ</label>
                <textarea
                  rows={2}
                  value={gmDraft.gm_personality}
                  onChange={(e) => setGmDraft((d) => ({ ...d, gm_personality: e.target.value }))}
                  className="orv-input text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-amber-200/80">Compétences & Attaques MJ</label>
                <textarea
                  rows={3}
                  value={gmDraft.gm_abilities}
                  onChange={(e) => setGmDraft((d) => ({ ...d, gm_abilities: e.target.value }))}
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

          <div className="flex flex-wrap items-center justify-end gap-3 border-t border-sky-400/20 pt-4">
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
          {/* En-tête fiche */}
          <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
            <div className="relative h-36 w-36 shrink-0 overflow-hidden rounded-lg border border-orv-cyan/40 bg-[#040a1a] shadow-[0_0_20px_rgba(0,210,255,0.12)]">
              <PortraitImage
                src={student?.avatar_url}
                alt={student?.name || 'Élève'}
                className="h-full w-full object-cover"
                fallback={
                  <div className="flex h-full w-full flex-col items-center justify-center gap-1 text-slate-500">
                    <User className="h-10 w-10 text-sky-400/40" />
                    <span className="font-mono text-[10px] uppercase">Sans portrait</span>
                  </div>
                }
              />
            </div>

            <div className="min-w-0 flex-1 space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <RankBadge rank={student?.rank ?? null} isTie={isTie} />
                <ClassBadge schoolClass={student?.school_class ?? null} />
                {student?.initial_score !== null && student?.initial_score !== undefined && (
                  <span className="rounded border border-sky-400/20 bg-slate-900/70 px-2 py-0.5 font-mono text-xs text-slate-300">
                    Indice initial : {student.initial_score}
                  </span>
                )}
              </div>

              <div className="grid gap-2 text-sm sm:grid-cols-2">
                <div className="rounded border border-sky-400/15 bg-[#040a1a]/70 px-3 py-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[10px] uppercase text-slate-400">Race</span>
                    {student?.race && (
                      <span
                        className={`rounded border px-1.5 py-0.5 font-mono text-[9px] uppercase ${
                          student.race_confirmed
                            ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200'
                            : 'border-violet-400/45 bg-violet-500/15 text-violet-200'
                        }`}
                      >
                        {student.race_confirmed ? 'Officielle' : 'Supposée'}
                      </span>
                    )}
                  </div>
                  <div className="mt-0.5 font-medium text-slate-100">
                    {student?.race || 'Inconnue'}
                  </div>
                </div>
                <div className="rounded border border-sky-400/15 bg-[#040a1a]/70 px-3 py-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[10px] uppercase text-slate-400">Divinité</span>
                    {hasPublicDeity && (
                      <span
                        className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-mono text-[9px] uppercase ${
                          student?.deity_confirmed
                            ? 'border border-emerald-400/40 bg-emerald-500/15 text-emerald-300'
                            : 'border border-amber-400/40 bg-amber-500/10 text-amber-200'
                        }`}
                      >
                        {student?.deity_confirmed ? (
                          <>
                            <CheckCircle2 className="h-2.5 w-2.5" />
                            Confirmée MJ
                          </>
                        ) : (
                          'Supposée / Joueur'
                        )}
                      </span>
                    )}
                  </div>
                  <div className="mt-0.5 font-medium text-slate-100">
                    {student?.deity ? (
                      <>
                        {student.deity}
                        {student.deity_tier && (
                          <span className="ml-1.5 rounded bg-sky-500/15 px-1.5 py-0.5 font-mono text-[10px] text-sky-300">
                            {student.deity_tier}
                          </span>
                        )}
                      </>
                    ) : student?.deity_tier === 'Aucun' ? (
                      <span className="text-slate-300">Aucune divinité</span>
                    ) : (
                      <span className="italic text-slate-400">Inconnue</span>
                    )}
                  </div>
                </div>
              </div>

              {student?.role_title && (
                <div className="text-xs text-sky-200">
                  <span className="font-mono uppercase text-slate-400">Rôle : </span>
                  {student.role_title}
                </div>
              )}

              {student && (
                <EntityOrganizationsBadges
                  entityType="student"
                  entityId={student.id}
                  organizations={organizations}
                  members={orgMembers}
                  onNavigateDone={onClose}
                />
              )}

              {student?.tags && student.tags.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {student.tags.map((tag) => (
                    <span
                      key={tag}
                      className="rounded border border-sky-400/25 bg-sky-500/10 px-2 py-0.5 font-mono text-[11px] text-sky-200"
                    >
                      #{tag}
                    </span>
                  ))}
                </div>
              )}

              <div className="flex flex-wrap gap-2 pt-1">
                {isAuthenticated && !isViewingAs && (
                  <button
                    type="button"
                    onClick={() => setEditing(true)}
                    className="orv-btn-primary px-3 py-1.5 text-xs"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    Modifier / Divinité / Notes
                  </button>
                )}
                {canEditBingoBook && student && (
                  <button
                    type="button"
                    onClick={() => onCreateCodexForStudent(student)}
                    className="orv-btn-ghost px-3 py-1.5 text-xs"
                  >
                    <Plus className="h-3.5 w-3.5 text-orv-cyan" />
                    Note Bingo Book
                  </button>
                )}
                {isAdmin && student && (
                  <button
                    type="button"
                    disabled={deleting}
                    onClick={handleDelete}
                    className="orv-btn-danger px-3 py-1.5 text-xs"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Supprimer
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Notes de campagne (partagées par défaut + option privée) */}
          {student ? (
            <EntityNotesSection
              entityType="student"
              entityId={student.id}
              legacyNotes={student.player_notes}
              title="Notes de campagne"
            />
          ) : null}

          {/* Relations unifiées */}
          {student && (
            <EntityRelationsSection
              entityType="student"
              entityId={student.id}
              relations={relations}
              entities={entities}
              onRefresh={onRelationsRefresh}
              onNavigateDone={onClose}
            />
          )}

          {/* Notes du Bingo Book liées */}
          <div className="rounded-lg border border-sky-400/20 bg-[#040a1a]/65 p-4">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 font-display text-sm font-bold uppercase tracking-wider text-sky-300">
                <BookOpen className="h-4 w-4 text-orv-cyan" />
                Fiches Bingo Book liées ({linkedCodex.length})
              </h3>
              <Link
                to={`/codex?student=${student?.id}`}
                onClick={onClose}
                className="font-mono text-xs text-orv-cyan hover:underline"
              >
                Voir dans le Codex →
              </Link>
            </div>
            {linkedCodex.length === 0 ? (
              <p className="text-xs italic text-slate-500">
                Aucun renseignement relié à cet élève dans le Bingo Book.
              </p>
            ) : (
              <div className="space-y-2.5">
                {linkedCodex.map((entry) => (
                  <div
                    key={entry.id}
                    className="rounded-md border border-sky-400/20 bg-slate-950/60 p-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-display text-sm font-semibold text-white">
                        {entry.title}
                      </span>
                      <div className="flex items-center gap-2">
                        <ThreatBadge level={entry.threat_level} />
                        <span className="rounded border border-slate-700 px-1.5 py-0.5 font-mono text-[10px] text-slate-400">
                          {entry.visibility === 'private' ? 'Privée' : 'Partagée'}
                        </span>
                      </div>
                    </div>
                    <p className="mt-1.5 whitespace-pre-line text-xs leading-relaxed text-slate-300">
                      {entry.content}
                    </p>
                    <div className="mt-2 font-mono text-[10px] text-slate-500">
                      Par {entry.author_name || 'Anonyme'}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Section strictement MJ (ADMIN) */}
          {isAdmin && (
            <div className="rounded-lg border border-amber-400/40 bg-amber-500/5 p-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-display text-sm font-bold uppercase tracking-wider text-amber-300">
                  <ShieldAlert className="h-4 w-4" />
                  Archives Secrètes MJ (Masquées aux joueurs)
                </div>

                {student && (
                  <div className="flex flex-wrap gap-2">
                    {(() => {
                      const secretRank = isPreviewMode
                        ? student.slug === 'isana'
                          ? 0
                          : null
                        : (gmNotes?.gm_rank ?? null);
                      if (secretRank === null) return null;
                      const isRevealed = student.rank === secretRank;
                      return (
                        <button
                          type="button"
                          disabled={deityBusy}
                          onClick={async () => {
                            setDeityBusy(true);
                            setError(null);
                            try {
                              const updated = await setStudentPublicRank(
                                student.id,
                                isRevealed ? null : secretRank,
                                effectiveUserId ?? undefined,
                              );
                              onSaved(updated);
                            } catch (err) {
                              setError(
                                err instanceof Error
                                  ? err.message
                                  : 'Impossible de modifier le rang public.',
                              );
                            } finally {
                              setDeityBusy(false);
                            }
                          }}
                          className={`inline-flex items-center gap-1.5 rounded border px-2.5 py-1 font-display text-xs font-semibold transition ${
                            isRevealed
                              ? 'border-slate-500/60 bg-slate-800/70 text-slate-200 hover:bg-slate-700'
                              : 'border-rose-400/70 bg-rose-500/20 text-rose-100 shadow-[0_0_12px_rgba(244,63,94,0.3)] hover:bg-rose-500/30'
                          }`}
                        >
                          <Sparkles className="h-3.5 w-3.5" />
                          {isRevealed
                            ? 'Masquer le rang (Inconnu)'
                            : `Révéler le rang #${secretRank}`}
                        </button>
                      );
                    })()}
                    {!isPreviewMode && gmNotes?.gm_race && (
                      <button
                        type="button"
                        disabled={deityBusy}
                        onClick={async () => {
                          setDeityBusy(true);
                          setError(null);
                          try {
                            const updated = await revealStudentRace(
                              student.id,
                              gmNotes.gm_race ?? null,
                              effectiveUserId ?? undefined,
                            );
                            onSaved(updated);
                          } catch (err) {
                            setError(err instanceof Error ? err.message : 'Erreur révélation race.');
                          } finally {
                            setDeityBusy(false);
                          }
                        }}
                        className="inline-flex items-center gap-1.5 rounded border border-cyan-400/50 bg-cyan-500/15 px-2.5 py-1 font-display text-xs font-semibold text-cyan-100 transition hover:bg-cyan-500/25"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        Révéler la race aux joueurs
                      </button>
                    )}
                    {student.race && (
                      <button
                        type="button"
                        disabled={deityBusy}
                        onClick={async () => {
                          setDeityBusy(true);
                          setError(null);
                          try {
                            const updated = await resetStudentRace(student.id, effectiveUserId ?? undefined);
                            onSaved(updated);
                          } catch (err) {
                            setError(err instanceof Error ? err.message : 'Erreur masquage race.');
                          } finally {
                            setDeityBusy(false);
                          }
                        }}
                        className="inline-flex items-center gap-1.5 rounded border border-slate-500/40 bg-slate-800/70 px-2.5 py-1 font-display text-xs font-semibold text-slate-300 transition hover:border-rose-400/50 hover:text-rose-200"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Masquer race (Inconnue)
                      </button>
                    )}
                    {!isPreviewMode && gmNotes && (gmNotes.gm_deity || gmNotes.gm_deity_tier) && (
                      <button
                        type="button"
                        disabled={deityBusy}
                        onClick={handleRevealOfficialDeity}
                        className="inline-flex items-center gap-1.5 rounded border border-emerald-400/50 bg-emerald-500/15 px-2.5 py-1 font-display text-xs font-semibold text-emerald-200 transition hover:bg-emerald-500/25"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        Révéler / Confirmer divinité officielle
                      </button>
                    )}
                    {hasPublicDeity && (
                      <button
                        type="button"
                        disabled={deityBusy}
                        onClick={handleResetDeity}
                        className="inline-flex items-center gap-1.5 rounded border border-slate-500/40 bg-slate-800/70 px-2.5 py-1 font-display text-xs font-semibold text-slate-300 transition hover:border-rose-400/50 hover:text-rose-200"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Réinitialiser à Inconnue
                      </button>
                    )}
                  </div>
                )}
              </div>

              {isPreviewMode ? (
                <p className="text-xs text-amber-200/80">
                  En <strong>Mode Aperçu Local</strong>, les vraies divinités, statistiques,
                  backstories et inspirations MJ ne sont jamais incluses dans le code public pour
                  éviter toute fuite. Branchez Supabase pour consulter <code>student_gm_notes</code>{' '}
                  protégé par RLS.
                </p>
              ) : loadingGm ? (
                <div className="flex items-center gap-2 text-xs text-amber-200">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Chargement des archives MJ...
                </div>
              ) : !gmNotes ? (
                <p className="text-xs italic text-amber-200/70">
                  Aucune note MJ enregistrée pour cet élève.
                </p>
              ) : (
                <div className="space-y-4 text-xs text-slate-200">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="rounded border border-amber-400/25 bg-black/30 p-2.5">
                      <span className="font-mono uppercase text-amber-300">Vraie race MJ : </span>
                      <strong className="text-white">{gmNotes.gm_race || 'Non renseignée'}</strong>
                    </div>
                    <div className="rounded border border-amber-400/25 bg-black/30 p-2.5">
                      <span className="font-mono uppercase text-amber-300">Divinité officielle : </span>
                      <strong className="text-white">
                        {gmNotes.gm_deity
                          ? `${gmNotes.gm_deity}${gmNotes.gm_deity_tier ? ` (${gmNotes.gm_deity_tier})` : ''}`
                          : gmNotes.gm_deity_tier === 'Aucun'
                            ? 'Aucune divinité'
                            : 'Non renseignée'}
                      </strong>
                    </div>
                    {gmNotes.inspiration_ref && (
                      <div className="rounded border border-amber-400/25 bg-black/30 p-2.5">
                        <span className="font-mono uppercase text-amber-300">Inspiration : </span>
                        <strong className="text-white">{gmNotes.inspiration_ref}</strong>
                      </div>
                    )}
                  </div>

                  {statEntries.length > 0 && (
                    <div className="grid gap-3 rounded-md border border-amber-400/20 bg-black/30 p-3 sm:grid-cols-2 lg:grid-cols-3">
                      {statEntries.map(([k, v]) => (
                        <StatBar key={k} label={k} value={v!} max={k === 'hp' ? 200 : 100} />
                      ))}
                    </div>
                  )}

                  {gmNotes.gm_backstory && (
                    <div>
                      <div className="mb-1 font-mono uppercase text-amber-300">Backstory MJ</div>
                      <p className="whitespace-pre-line leading-relaxed text-slate-300">
                        {gmNotes.gm_backstory}
                      </p>
                    </div>
                  )}

                  {gmNotes.gm_personality && (
                    <div>
                      <div className="mb-1 font-mono uppercase text-amber-300">Personnalité MJ</div>
                      <p className="whitespace-pre-line leading-relaxed text-slate-300">
                        {gmNotes.gm_personality}
                      </p>
                    </div>
                  )}

                  {gmNotes.gm_abilities && (
                    <div>
                      <div className="mb-1 font-mono uppercase text-amber-300">
                        Compétences & Attaques MJ
                      </div>
                      <p className="whitespace-pre-line leading-relaxed text-slate-300">
                        {gmNotes.gm_abilities}
                      </p>
                    </div>
                  )}

                  {gmNotes.secret_notes && (
                    <div>
                      <div className="mb-1 font-mono uppercase text-amber-300">Notes diverses</div>
                      <p className="whitespace-pre-line leading-relaxed text-slate-300">
                        {gmNotes.secret_notes}
                      </p>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </OrvModal>
  );
}
