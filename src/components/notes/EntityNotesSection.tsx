import React, { useCallback, useEffect, useState } from 'react';
import {
  Check,
  Edit3,
  Globe,
  Loader2,
  Lock,
  MessageSquarePlus,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import {
  deleteEntityNote,
  fetchEntityNotes,
  saveEntityNote,
  subscribeEntityNotesRealtime,
} from '../../data/dataService';
import type { EntityNote, NoteEntityType } from '../../types/database';

interface EntityNotesSectionProps {
  entityType: NoteEntityType;
  entityId: string;
  legacyNotes?: string | null;
  title?: string;
}

function formatNoteDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString('fr-FR', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export function EntityNotesSection({
  entityType,
  entityId,
  legacyNotes,
  title = 'Notes de campagne',
}: EntityNotesSectionProps) {
  const { isAuthenticated, isAdmin, isViewingAs, effectiveUserId, profile } = useAuth();
  const currentUserId = effectiveUserId;
  const currentUsername = profile?.username || 'Joueur';

  const [notes, setNotes] = useState<EntityNote[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Formulaire nouvelle note
  const [draftContent, setDraftContent] = useState('');
  const [draftPrivate, setDraftPrivate] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Édition inline d'une note existante
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editContent, setEditContent] = useState('');
  const [editPrivate, setEditPrivate] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadNotes = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await fetchEntityNotes(
        entityType,
        entityId,
        isAdmin,
        currentUserId,
        isAuthenticated,
      );
      setNotes(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur de chargement des notes.');
    } finally {
      setLoading(false);
    }
  }, [entityType, entityId, isAdmin, currentUserId, isAuthenticated]);

  useEffect(() => {
    loadNotes();
  }, [loadNotes]);

  useEffect(() => {
    return subscribeEntityNotesRealtime(entityType, entityId, () => {
      loadNotes();
    });
  }, [entityType, entityId, loadNotes]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draftContent.trim() || !currentUserId) return;
    setSubmitting(true);
    setError(null);
    try {
      await saveEntityNote(
        {
          entity_type: entityType,
          entity_id: entityId,
          content: draftContent.trim(),
          is_private: draftPrivate,
        },
        currentUserId,
        currentUsername,
      );
      setDraftContent('');
      setDraftPrivate(false);
      await loadNotes();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible d’ajouter la note.');
    } finally {
      setSubmitting(false);
    }
  };

  const startEdit = (note: EntityNote) => {
    setEditingId(note.id);
    setEditContent(note.content);
    setEditPrivate(note.is_private);
    setError(null);
  };

  const handleSaveEdit = async (note: EntityNote) => {
    if (!editContent.trim() || !currentUserId) return;
    setBusyId(note.id);
    setError(null);
    try {
      await saveEntityNote(
        {
          id: note.id,
          entity_type: note.entity_type,
          entity_id: note.entity_id,
          content: editContent.trim(),
          is_private: editPrivate,
        },
        note.author_id,
        note.author_name || currentUsername,
      );
      setEditingId(null);
      await loadNotes();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible de modifier la note.');
    } finally {
      setBusyId(null);
    }
  };

  const handleTogglePrivacy = async (note: EntityNote) => {
    setBusyId(note.id);
    setError(null);
    try {
      await saveEntityNote(
        {
          id: note.id,
          entity_type: note.entity_type,
          entity_id: note.entity_id,
          content: note.content,
          is_private: !note.is_private,
        },
        note.author_id,
        note.author_name || currentUsername,
      );
      await loadNotes();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible de changer la visibilité.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (noteId: string) => {
    if (!window.confirm('Supprimer cette note ?')) return;
    setBusyId(noteId);
    setError(null);
    try {
      await deleteEntityNote(noteId);
      await loadNotes();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible de supprimer la note.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4 rounded-lg border border-sky-400/20 bg-[#040a1a]/65 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 font-display text-sm font-bold uppercase tracking-wider text-sky-300">
          <MessageSquarePlus className="h-4 w-4 text-orv-cyan" />
          {title} ({notes.length})
        </h3>
        <span className="font-mono text-[10px] text-slate-400">
          Partagées par défaut · Option Privée disponible
        </span>
      </div>

      {/* Note historique conservée sans perte */}
      {legacyNotes && legacyNotes.trim() && (
        <div className="rounded-md border border-sky-400/15 bg-slate-950/60 p-3">
          <div className="mb-1 flex items-center gap-1.5 font-mono text-[10px] uppercase text-sky-300/80">
            <Globe className="h-3 w-3" />
            Archive partagée (note précédente)
          </div>
          <p className="whitespace-pre-line text-sm leading-relaxed text-slate-200">{legacyNotes}</p>
        </div>
      )}

      {error && (
        <div className="rounded border border-rose-500/40 bg-rose-500/10 p-2.5 text-xs text-rose-200">
          {error}
        </div>
      )}

      {/* Liste des notes */}
      {loading ? (
        <div className="flex items-center gap-2 py-3 font-mono text-xs text-slate-400">
          <Loader2 className="h-3.5 w-3.5 animate-spin text-orv-cyan" />
          Chargement des notes...
        </div>
      ) : !isAuthenticated ? (
        <p className="text-xs italic text-slate-500">
          Connectez-vous (Illisio, Kayn, Lios ou MJ) pour consulter et ajouter des notes.
        </p>
      ) : notes.length === 0 ? (
        <p className="text-xs italic text-slate-500">
          Aucune note pour le moment. Soyez le premier à en ajouter une ci-dessous !
        </p>
      ) : (
        <div className="space-y-2.5">
          {notes.map((note) => {
            const canManage =
              !isViewingAs &&
              (isAdmin || (currentUserId !== null && note.author_id === currentUserId));
            const isEditing = editingId === note.id;

            return (
              <div
                key={note.id}
                className={`rounded-md border p-3 transition ${
                  note.is_private
                    ? 'border-violet-400/40 bg-violet-500/5'
                    : 'border-sky-400/20 bg-slate-950/65'
                }`}
              >
                <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-display text-xs font-bold text-white">
                      {note.author_name || 'Joueur'}
                    </span>
                    {note.is_private ? (
                      <span className="inline-flex items-center gap-1 rounded border border-violet-400/50 bg-violet-500/20 px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase text-violet-200">
                        <Lock className="h-2.5 w-2.5" />
                        Privée
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded border border-sky-400/30 bg-sky-500/10 px-1.5 py-0.5 font-mono text-[10px] uppercase text-sky-200">
                        <Globe className="h-2.5 w-2.5" />
                        Partagée
                      </span>
                    )}
                    <span className="font-mono text-[10px] text-slate-500">
                      {formatNoteDate(note.updated_at || note.created_at)}
                    </span>
                  </div>

                  {canManage && !isEditing && (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={busyId === note.id}
                        onClick={() => handleTogglePrivacy(note)}
                        className="rounded border border-slate-700 px-2 py-1 font-mono text-[10px] text-slate-300 transition hover:border-orv-cyan hover:text-white"
                        title={
                          note.is_private
                            ? 'Rendre cette note partagée'
                            : 'Rendre cette note privée'
                        }
                      >
                        {note.is_private ? (
                          <Globe className="h-3 w-3" />
                        ) : (
                          <Lock className="h-3 w-3" />
                        )}
                      </button>
                      <button
                        type="button"
                        disabled={busyId === note.id}
                        onClick={() => startEdit(note)}
                        className="rounded border border-slate-700 p-1 text-slate-300 transition hover:border-orv-cyan hover:text-white"
                        title="Modifier"
                      >
                        <Edit3 className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        disabled={busyId === note.id}
                        onClick={() => handleDelete(note.id)}
                        className="rounded border border-rose-500/35 p-1 text-rose-300 transition hover:bg-rose-500/15"
                        title="Supprimer"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  )}
                </div>

                {isEditing ? (
                  <div className="space-y-2.5">
                    <textarea
                      rows={3}
                      value={editContent}
                      onChange={(e) => setEditContent(e.target.value)}
                      className="orv-input text-sm"
                    />
                    <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-200">
                      <input
                        type="checkbox"
                        checked={editPrivate}
                        onChange={(e) => setEditPrivate(e.target.checked)}
                        className="h-4 w-4 accent-violet-400"
                      />
                      Garder cette note privée (ne pas partager avec les autres joueurs)
                    </label>
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="orv-btn-ghost min-h-[36px] px-2.5 py-1 text-xs"
                      >
                        <X className="h-3.5 w-3.5" />
                        Annuler
                      </button>
                      <button
                        type="button"
                        disabled={busyId === note.id || !editContent.trim()}
                        onClick={() => handleSaveEdit(note)}
                        className="orv-btn-primary min-h-[36px] px-3 py-1 text-xs"
                      >
                        {busyId === note.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Check className="h-3.5 w-3.5" />
                        )}
                        Sauvegarder
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="whitespace-pre-line text-sm leading-relaxed text-slate-200">
                    {note.content}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Formulaire ajout rapide */}
      {isAuthenticated && isViewingAs && (
        <p className="border-t border-sky-400/15 pt-3 font-mono text-[11px] text-amber-200/80">
          Lecture seule en mode aperçu MJ — l’ajout et la modification de notes sont désactivés.
        </p>
      )}
      {isAuthenticated && !isViewingAs && (
        <form onSubmit={handleAdd} className="space-y-2.5 border-t border-sky-400/15 pt-3">
          <textarea
            rows={2}
            value={draftContent}
            onChange={(e) => setDraftContent(e.target.value)}
            placeholder="Ajouter une observation, rumeur ou indice..."
            className="orv-input text-sm"
          />

          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-200">
                <input
                  type="checkbox"
                  checked={draftPrivate}
                  onChange={(e) => setDraftPrivate(e.target.checked)}
                  className="h-4 w-4 shrink-0 accent-violet-400"
                />
                <span>Garder cette note privée (ne pas partager avec les autres joueurs)</span>
              </label>
              <div
                className={`flex items-center gap-1.5 pl-6 font-mono text-[11px] ${
                  draftPrivate ? 'text-violet-300' : 'text-sky-300/90'
                }`}
              >
                {draftPrivate ? (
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

            <button
              type="submit"
              disabled={submitting || !draftContent.trim()}
              className="orv-btn-primary min-h-[42px] shrink-0 justify-center px-4 py-1.5 text-xs"
            >
              {submitting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Send className="h-3.5 w-3.5" />
              )}
              Ajouter la note
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
