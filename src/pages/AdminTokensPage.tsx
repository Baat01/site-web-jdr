import React, { useCallback, useEffect, useState } from 'react';
import {
  Check,
  Copy,
  KeyRound,
  Loader2,
  Plus,
  RefreshCw,
  Shield,
  ShieldAlert,
  Trash2,
  UserCheck,
  Users,
} from 'lucide-react';
import { OrvWindow } from '../components/orv/OrvWindow';
import { useAuth } from '../contexts/AuthContext';
import {
  createAccessToken,
  deleteAccessToken,
  fetchAccessTokens,
  fetchAllProfiles,
  setProfileBingoPermission,
  toggleAccessToken,
} from '../data/dataService';
import type { AccessToken, Profile } from '../types/database';

function randomTokenCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 6; i++) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  return `ORV-BINGO-${suffix}`;
}

export function AdminTokensPage() {
  const { isAdmin, user } = useAuth();
  const [tokens, setTokens] = useState<AccessToken[]>([]);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Formulaire nouveau token
  const [code, setCode] = useState(randomTokenCode);
  const [label, setLabel] = useState('');
  const [maxUses, setMaxUses] = useState('1');
  const [expiryChoice, setExpiryChoice] = useState<'none' | '24h' | '7d' | '30d'>('7d');
  const [creating, setCreating] = useState(false);

  const loadData = useCallback(async () => {
    if (!isAdmin) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [tList, pList] = await Promise.all([fetchAccessTokens(), fetchAllProfiles()]);
      setTokens(tList);
      setProfiles(pList);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors du chargement.');
    } finally {
      setLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  if (!isAdmin) {
    return (
      <OrvWindow title="Accès Refusé" variant="crimson">
        <div className="flex items-center gap-3 text-sm text-rose-200">
          <ShieldAlert className="h-5 w-5 shrink-0" />
          <span>
            Cette console d’administration est strictement réservée au Maître du Jeu (rôle{' '}
            <code>ADMIN</code>).
          </span>
        </div>
      </OrvWindow>
    );
  }

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    setError(null);
    try {
      let expiresAt: string | null = null;
      const now = Date.now();
      if (expiryChoice === '24h') expiresAt = new Date(now + 24 * 3600 * 1000).toISOString();
      if (expiryChoice === '7d') expiresAt = new Date(now + 7 * 24 * 3600 * 1000).toISOString();
      if (expiryChoice === '30d') expiresAt = new Date(now + 30 * 24 * 3600 * 1000).toISOString();

      await createAccessToken({
        code,
        label: label.trim() || null,
        max_uses: Math.max(1, parseInt(maxUses, 10) || 1),
        expires_at: expiresAt,
        created_by: user?.id,
      });

      setCode(randomTokenCode());
      setLabel('');
      loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible de créer le token.');
    } finally {
      setCreating(false);
    }
  };

  const handleCopy = async (token: AccessToken) => {
    await navigator.clipboard.writeText(token.code);
    setCopiedId(token.id);
    setTimeout(() => setCopiedId(null), 1800);
  };

  const handleToggleProfileBingo = async (prof: Profile) => {
    try {
      await setProfileBingoPermission(prof.id, !prof.can_edit_bingo_book);
      loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur de mise à jour.');
    }
  };

  return (
    <div className="space-y-6">
      <OrvWindow
        title="Console MJ // Joueurs & Tokens Bingo Book"
        subtitle="Contrôle des privilèges d’édition"
        variant="gold"
      >
        <p className="text-sm text-slate-300">
          Générez des codes d’accès à partager à un ou plusieurs joueurs pour leur débloquer
          l’édition du <strong>Codex / Bingo Book</strong>, ou ajustez directement leurs
          permissions ci-dessous.
        </p>
      </OrvWindow>

      {error && (
        <OrvWindow title="Erreur Système" variant="crimson">
          <p className="text-sm text-rose-200">{error}</p>
        </OrvWindow>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-14 text-amber-300">
          <Loader2 className="mr-2 h-5 w-5 animate-spin" />
          Chargement des registres MJ...
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          {/* Colonne 1 : Générateur & Liste des Tokens */}
          <div className="space-y-4">
            <OrvWindow title="Générer un Token Bingo Book" variant="gold">
              <form onSubmit={handleCreate} className="space-y-3">
                <div className="flex gap-2">
                  <div className="flex-1">
                    <label className="mb-1 block font-display text-xs font-semibold uppercase text-amber-300">
                      Code d’accès
                    </label>
                    <input
                      type="text"
                      required
                      value={code}
                      onChange={(e) => setCode(e.target.value.toUpperCase())}
                      className="orv-input font-mono uppercase"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => setCode(randomTokenCode())}
                    className="orv-btn-ghost mt-5 px-3"
                    title="Générer un nouveau code aléatoire"
                  >
                    <RefreshCw className="h-4 w-4" />
                  </button>
                </div>

                <div>
                  <label className="mb-1 block font-display text-xs font-semibold uppercase text-amber-300">
                    Libellé (optionnel)
                  </label>
                  <input
                    type="text"
                    value={label}
                    onChange={(e) => setLabel(e.target.value)}
                    placeholder="Ex: Éclaireur Session 4"
                    className="orv-input"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block font-display text-xs font-semibold uppercase text-amber-300">
                      Utilisations max
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={maxUses}
                      onChange={(e) => setMaxUses(e.target.value)}
                      className="orv-input"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-display text-xs font-semibold uppercase text-amber-300">
                      Expiration
                    </label>
                    <select
                      value={expiryChoice}
                      onChange={(e) =>
                        setExpiryChoice(e.target.value as 'none' | '24h' | '7d' | '30d')
                      }
                      className="orv-input"
                    >
                      <option value="24h">24 heures</option>
                      <option value="7d">7 jours</option>
                      <option value="30d">30 jours</option>
                      <option value="none">Aucune expiration</option>
                    </select>
                  </div>
                </div>

                <button type="submit" disabled={creating} className="orv-btn-primary w-full">
                  {creating ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Plus className="h-4 w-4" />
                  )}
                  Créer le token d’accès
                </button>
              </form>
            </OrvWindow>

            <OrvWindow title={`Tokens générés (${tokens.length})`}>
              {tokens.length === 0 ? (
                <p className="text-xs italic text-slate-500">Aucun token créé pour le moment.</p>
              ) : (
                <div className="space-y-2.5">
                  {tokens.map((tok) => {
                    const expired =
                      tok.expires_at !== null && new Date(tok.expires_at) <= new Date();
                    const exhausted = tok.uses_count >= tok.max_uses;

                    return (
                      <div
                        key={tok.id}
                        className="rounded-md border border-sky-400/20 bg-[#040a1a]/80 p-3 text-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <KeyRound className="h-4 w-4 text-amber-300" />
                            <code className="rounded bg-black/50 px-2 py-0.5 font-mono text-sm font-bold text-cyan-200">
                              {tok.code}
                            </code>
                            <button
                              type="button"
                              onClick={() => handleCopy(tok)}
                              className="rounded border border-sky-400/25 p-1 text-sky-300 hover:border-orv-cyan hover:text-white"
                              title="Copier le code"
                            >
                              {copiedId === tok.id ? (
                                <Check className="h-3.5 w-3.5 text-emerald-400" />
                              ) : (
                                <Copy className="h-3.5 w-3.5" />
                              )}
                            </button>
                          </div>

                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                toggleAccessToken(tok.id, !tok.is_active).then(loadData)
                              }
                              className={`rounded border px-2 py-0.5 font-mono text-[10px] ${
                                tok.is_active
                                  ? 'border-emerald-400/40 bg-emerald-500/10 text-emerald-300'
                                  : 'border-rose-500/40 bg-rose-500/10 text-rose-300'
                              }`}
                            >
                              {tok.is_active ? 'Actif' : 'Révoqué'}
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteAccessToken(tok.id).then(loadData)}
                              className="rounded border border-rose-500/30 p-1 text-rose-300 hover:bg-rose-500/15"
                              title="Supprimer"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                        </div>

                        <div className="mt-2 flex flex-wrap items-center gap-3 text-[11px] text-slate-400">
                          {tok.label && <span className="text-slate-200">{tok.label}</span>}
                          <span className="font-mono">
                            Usages : {tok.uses_count} / {tok.max_uses}
                            {exhausted && ' (épuisé)'}
                          </span>
                          <span>
                            {tok.expires_at
                              ? `${expired ? 'Expiré le' : 'Expire le'} ${new Date(tok.expires_at).toLocaleDateString('fr-FR')}`
                              : 'Sans expiration'}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </OrvWindow>
          </div>

          {/* Colonne 2 : Joueurs inscrits */}
          <OrvWindow title={`Joueurs inscrits (${profiles.length})`}>
            <div className="space-y-2.5">
              {profiles.map((prof) => {
                const isMj = prof.role === 'ADMIN';
                return (
                  <div
                    key={prof.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-sky-400/20 bg-[#040a1a]/80 px-3.5 py-2.5"
                  >
                    <div className="flex items-center gap-2.5">
                      {isMj ? (
                        <Shield className="h-4 w-4 text-amber-300" />
                      ) : (
                        <Users className="h-4 w-4 text-sky-300" />
                      )}
                      <div>
                        <div className="font-display text-sm font-bold text-white">
                          {prof.username || 'Sans pseudo'}
                        </div>
                        <div className="font-mono text-[10px] text-slate-400">
                          Rôle : {isMj ? 'ADMIN (MJ)' : 'USER (Joueur)'}
                        </div>
                      </div>
                    </div>

                    {isMj ? (
                      <span className="rounded border border-amber-400/40 bg-amber-500/10 px-2.5 py-1 font-mono text-[11px] text-amber-200">
                        Accès complet MJ
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleToggleProfileBingo(prof)}
                        className={`inline-flex items-center gap-1.5 rounded border px-2.5 py-1 font-display text-xs font-semibold transition ${
                          prof.can_edit_bingo_book
                            ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25'
                            : 'border-slate-600 bg-slate-900 text-slate-300 hover:border-orv-cyan'
                        }`}
                      >
                        <UserCheck className="h-3.5 w-3.5" />
                        {prof.can_edit_bingo_book ? 'Bingo Book : Autorisé' : 'Bingo Book : Lecture seule'}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </OrvWindow>
        </div>
      )}
    </div>
  );
}
