import React, { useEffect, useState } from 'react';
import { Loader2, Lock, Save, Users } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { saveCodexEntry } from '../../data/dataService';
import type {
  CodexCategory,
  CodexEntry,
  CodexVisibility,
  Npc,
  Student,
  ThreatLevel,
  Top10Power,
} from '../../types/database';
import { ImagePicker } from '../orv/ImagePicker';
import { OrvModal } from '../orv/OrvModal';

interface CodexModalProps {
  open: boolean;
  entry: CodexEntry | null;
  students: Student[];
  powers: Top10Power[];
  npcs?: Npc[];
  bingoBookId?: string | null;
  defaultStudentId?: string | null;
  defaultPowerRank?: number | null;
  onClose: () => void;
  onSaved: () => void;
}

const CATEGORIES: { value: CodexCategory; label: string }[] = [
  { value: 'bingo_book', label: 'Bingo Book (Élève)' },
  { value: 'rumeur', label: 'Rumeur' },
  { value: 'lore', label: 'Lore / Archive' },
  { value: 'faction', label: 'Faction / Guilde' },
  { value: 'lieu', label: 'Lieu' },
  { value: 'autre', label: 'Autre' },
];

const THREATS: ThreatLevel[] = ['Inconnu', 'Faible', 'Modéré', 'Élevé', 'Critique', 'Calamité'];

export function CodexModal({
  open,
  entry,
  students,
  powers,
  npcs = [],
  bingoBookId = null,
  defaultStudentId = null,
  defaultPowerRank = null,
  onClose,
  onSaved,
}: CodexModalProps) {
  const { effectiveUserId, profile } = useAuth();
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<CodexCategory>('bingo_book');
  const [content, setContent] = useState('');
  const [threatLevel, setThreatLevel] = useState<ThreatLevel>('Inconnu');
  const [tagsStr, setTagsStr] = useState('');
  const [visibility, setVisibility] = useState<CodexVisibility>('shared');
  const [studentId, setStudentId] = useState<string>('');
  const [npcId, setNpcId] = useState<string>('');
  const [powerRank, setPowerRank] = useState<string>('');
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (entry) {
      setTitle(entry.title);
      setCategory(entry.category);
      setContent(entry.content);
      setThreatLevel(entry.threat_level || 'Inconnu');
      setTagsStr((entry.tags || []).join(', '));
      setVisibility(entry.visibility);
      setStudentId(entry.student_id || '');
      setNpcId(entry.npc_id || '');
      setPowerRank(entry.power_rank !== null ? String(entry.power_rank) : '');
      setImageUrl(entry.image_url);
    } else {
      setTitle('');
      setCategory(defaultStudentId ? 'bingo_book' : 'rumeur');
      setContent('');
      setThreatLevel('Modéré');
      setTagsStr('');
      setVisibility('shared');
      setStudentId(defaultStudentId || '');
      setNpcId('');
      setPowerRank(defaultPowerRank !== null ? String(defaultPowerRank) : '');
      setImageUrl(null);
    }
  }, [open, entry, defaultStudentId, defaultPowerRank]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !content.trim()) {
      setError('Le titre et le contenu sont obligatoires.');
      return;
    }

    setError(null);
    setSaving(true);
    try {
      const tags = tagsStr
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);

      await saveCodexEntry(
        {
          id: entry?.id,
          bingo_book_id: entry?.bingo_book_id ?? bingoBookId,
          title: title.trim(),
          category,
          content: content.trim(),
          threat_level: threatLevel,
          tags,
          visibility,
          student_id: studentId || null,
          npc_id: npcId || null,
          power_rank: powerRank ? parseInt(powerRank, 10) : null,
          image_url: imageUrl,
        },
        effectiveUserId || 'preview-illisio',
        profile?.username,
      );

      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de la sauvegarde.');
    } finally {
      setSaving(false);
    }
  };

  const sortedStudents = [...students].sort((a, b) => {
    if (a.rank === null && b.rank === null) return a.name.localeCompare(b.name);
    if (a.rank === null) return 1;
    if (b.rank === null) return -1;
    return a.rank - b.rank;
  });

  return (
    <OrvModal
      open={open}
      onClose={onClose}
      title={entry ? 'Modifier la note Codex' : 'Nouvelle entrée Codex / Bingo Book'}
      subtitle="Renseignements & rumeurs"
      maxWidthClass="max-w-2xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="mb-1 block font-display text-xs font-semibold uppercase tracking-wider text-sky-300">
            Titre *
          </label>
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Ex: Capacité observée lors du duel d'entrée..."
            className="orv-input"
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <label className="mb-1 block font-display text-xs font-semibold uppercase tracking-wider text-sky-300">
              Catégorie
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as CodexCategory)}
              className="orv-input"
            >
              {CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block font-display text-xs font-semibold uppercase tracking-wider text-sky-300">
              Niveau de menace
            </label>
            <select
              value={threatLevel}
              onChange={(e) => setThreatLevel(e.target.value as ThreatLevel)}
              className="orv-input"
            >
              {THREATS.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block font-display text-xs font-semibold uppercase tracking-wider text-sky-300">
              Visibilité
            </label>
            <div className="grid grid-cols-2 gap-1 rounded-md border border-sky-400/25 bg-[#040a1a] p-1">
              <button
                type="button"
                onClick={() => setVisibility('shared')}
                className={`flex items-center justify-center gap-1 rounded py-1.5 text-xs font-medium transition ${
                  visibility === 'shared'
                    ? 'bg-orv-cyan/20 text-cyan-100'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Users className="h-3.5 w-3.5" />
                Groupe
              </button>
              <button
                type="button"
                onClick={() => setVisibility('private')}
                className={`flex items-center justify-center gap-1 rounded py-1.5 text-xs font-medium transition ${
                  visibility === 'private'
                    ? 'bg-amber-500/20 text-amber-200'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Lock className="h-3.5 w-3.5" />
                Privée
              </button>
            </div>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <label className="mb-1 block font-display text-xs font-semibold uppercase tracking-wider text-sky-300">
              Relier à un élève
            </label>
            <select
              value={studentId}
              onChange={(e) => setStudentId(e.target.value)}
              className="orv-input text-xs"
            >
              <option value="">— Aucun —</option>
              {sortedStudents.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.rank !== null ? `#${s.rank}` : '[N/C]'} {s.name} ({s.school_class || '?'})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block font-display text-xs font-semibold uppercase tracking-wider text-sky-300">
              Relier à un PNJ
            </label>
            <select
              value={npcId}
              onChange={(e) => setNpcId(e.target.value)}
              className="orv-input text-xs"
            >
              <option value="">— Aucun —</option>
              {[...npcs]
                .sort((a, b) => a.name.localeCompare(b.name))
                .map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.name} ({n.category})
                  </option>
                ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block font-display text-xs font-semibold uppercase tracking-wider text-sky-300">
              Relier au Top 10
            </label>
            <select
              value={powerRank}
              onChange={(e) => setPowerRank(e.target.value)}
              className="orv-input text-xs"
            >
              <option value="">— Aucune —</option>
              {powers.map((p) => (
                <option key={p.rank} value={p.rank}>
                  #{p.rank} — {p.title}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className="mb-1 block font-display text-xs font-semibold uppercase tracking-wider text-sky-300">
            Contenu / Rumeurs / Observations *
          </label>
          <textarea
            rows={5}
            required
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="Consignez vos observations, alliances suspectées, faiblesses..."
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
            placeholder="Tournoi, Magie de feu, Suspect..."
            className="orv-input"
          />
        </div>

        <ImagePicker
          value={imageUrl}
          onChange={setImageUrl}
          folder="codex"
          label="Pièce jointe / Illustration"
        />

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
            Enregistrer la note
          </button>
        </div>
      </form>
    </OrvModal>
  );
}
