import React, { useState } from 'react';
import { BookOpen, Eye, Loader2, Shield, Sparkles, User, UserPlus } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { PLAYER_ACCOUNTS, type PlayerAccountConfig } from '../../lib/playerAccounts';
import { OrvModal } from '../orv/OrvModal';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
}

export function AuthModal({ open, onClose }: AuthModalProps) {
  const { signInAsPlayer, signIn, signUp } = useAuth();
  const [tab, setTab] = useState<'player' | 'gm'>('player');
  const [characterInput, setCharacterInput] = useState('');
  const [showGmCreate, setShowGmCreate] = useState(false);

  // Formulaire MJ classique
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [username, setUsername] = useState('');

  const [loading, setLoading] = useState(false);
  const [busyPlayerKey, setBusyPlayerKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const handlePlayerLogin = async (targetName: string, keyTag?: string) => {
    setError(null);
    setInfo(null);
    setLoading(true);
    setBusyPlayerKey(keyTag ?? 'input');
    try {
      await signInAsPlayer(targetName);
      setCharacterInput('');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur de connexion joueur.');
    } finally {
      setLoading(false);
      setBusyPlayerKey(null);
    }
  };

  const handlePlayerFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!characterInput.trim()) {
      setError('Entrez le nom de votre personnage (Illisio, Kayn ou Lios).');
      return;
    }
    await handlePlayerLogin(characterInput.trim(), 'input');
  };

  const handleGmSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setLoading(true);
    try {
      if (showGmCreate) {
        const res = await signUp(email.trim(), password, username);
        if (res.needsConfirmation) {
          setInfo(
            'Compte créé ! Vérifiez votre boîte mail pour confirmer votre inscription avant de vous connecter.',
          );
        } else {
          onClose();
        }
      } else {
        await signIn(email.trim(), password);
        onClose();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur d'authentification.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <OrvModal
      open={open}
      onClose={onClose}
      title={tab === 'player' ? 'Accès Joueur' : 'Accès Maître du Jeu'}
      subtitle={
        tab === 'player'
          ? 'Connexion rapide par personnage (sans mot de passe)'
          : 'Authentification sécurisée MJ (e-mail + mot de passe)'
      }
      variant={tab === 'gm' ? 'gold' : 'cyan'}
      maxWidthClass="max-w-md"
    >
      {/* Onglets Joueur / Accès MJ */}
      <div className="mb-5 grid grid-cols-2 gap-2 rounded-lg border border-sky-400/20 bg-[#040a1a] p-1">
        <button
          type="button"
          onClick={() => {
            setTab('player');
            setError(null);
            setInfo(null);
          }}
          className={`flex min-h-[44px] items-center justify-center gap-2 rounded-md py-2 font-display text-sm font-semibold tracking-wider transition ${
            tab === 'player'
              ? 'bg-orv-cyan/20 text-cyan-100 shadow-[0_0_12px_rgba(0,210,255,0.2)]'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <User className="h-4 w-4" />
          Joueur
        </button>
        <button
          type="button"
          onClick={() => {
            setTab('gm');
            setError(null);
            setInfo(null);
          }}
          className={`flex min-h-[44px] items-center justify-center gap-2 rounded-md py-2 font-display text-sm font-semibold tracking-wider transition ${
            tab === 'gm'
              ? 'bg-amber-500/20 text-amber-100 shadow-[0_0_12px_rgba(251,191,36,0.2)]'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <Shield className="h-4 w-4" />
          Accès MJ
        </button>
      </div>

      {tab === 'player' ? (
        <div className="space-y-4">
          {/* Boutons rapides des 3 personnages */}
          <div className="space-y-2">
            <div className="font-mono text-[11px] uppercase tracking-wider text-sky-300/90">
              Sélection rapide
            </div>
            <div className="grid gap-2.5">
              {PLAYER_ACCOUNTS.map((acc: PlayerAccountConfig) => {
                const isBusy = busyPlayerKey === acc.key;
                return (
                  <button
                    key={acc.key}
                    type="button"
                    disabled={loading}
                    onClick={() => handlePlayerLogin(acc.username, acc.key)}
                    className="group flex min-h-[54px] w-full items-center justify-between gap-3 rounded-lg border border-sky-400/30 bg-[#050e24]/90 px-4 py-2.5 text-left transition hover:border-orv-cyan hover:bg-orv-cyan/15 hover:shadow-[0_0_16px_rgba(0,210,255,0.2)] disabled:opacity-60"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-orv-cyan/40 bg-orv-cyan/10 font-display text-sm font-bold text-orv-cyan">
                        {acc.username.charAt(0)}
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-display text-base font-bold text-white">
                            {acc.username}
                          </span>
                          {acc.canEditBingoBook && (
                            <span className="inline-flex items-center gap-1 rounded border border-emerald-400/45 bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[10px] uppercase text-emerald-200">
                              <BookOpen className="h-2.5 w-2.5" />
                              Bingo Book
                            </span>
                          )}
                        </div>
                        <div className="truncate font-mono text-[11px] text-slate-400">
                          {acc.subtitle}
                        </div>
                      </div>
                    </div>
                    {isBusy ? (
                      <Loader2 className="h-4 w-4 shrink-0 animate-spin text-orv-cyan" />
                    ) : (
                      <Sparkles className="h-4 w-4 shrink-0 text-sky-400/70 transition group-hover:text-orv-cyan" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="relative flex items-center py-1">
            <div className="flex-1 border-t border-sky-400/15" />
            <span className="px-3 font-mono text-[10px] uppercase text-slate-500">ou saisir le nom</span>
            <div className="flex-1 border-t border-sky-400/15" />
          </div>

          {/* Saisie libre du nom du personnage */}
          <form onSubmit={handlePlayerFormSubmit} className="space-y-3">
            <div>
              <label className="mb-1.5 block font-display text-xs font-semibold uppercase tracking-wider text-sky-300">
                Nom du personnage
              </label>
              <input
                type="text"
                value={characterInput}
                onChange={(e) => setCharacterInput(e.target.value)}
                placeholder="Illisio, Kayn ou Lios"
                className="orv-input min-h-[44px]"
                autoComplete="off"
              />
            </div>

            {error && (
              <div className="rounded-md border border-rose-500/50 bg-rose-500/10 p-3 text-xs text-rose-200">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading || !characterInput.trim()}
              className="orv-btn-primary min-h-[44px] w-full py-2.5"
            >
              {busyPlayerKey === 'input' ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Connexion...
                </>
              ) : (
                <>
                  <Eye className="h-4 w-4" />
                  Entrer dans les Archives
                </>
              )}
            </button>
          </form>
        </div>
      ) : (
        <form onSubmit={handleGmSubmit} className="space-y-4">
          <div className="rounded-md border border-amber-400/25 bg-amber-500/5 px-3 py-2 text-[11px] text-amber-200/90">
            Espace réservé au Maître du Jeu. Les droits ADMIN exigent un vrai mot de passe secret.
          </div>

          {showGmCreate && (
            <div>
              <label className="mb-1.5 block font-display text-xs font-semibold uppercase tracking-wider text-amber-300">
                Nom du compte
              </label>
              <input
                type="text"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Ex: MJ / Invité"
                className="orv-input min-h-[44px]"
              />
            </div>
          )}

          <div>
            <label className="mb-1.5 block font-display text-xs font-semibold uppercase tracking-wider text-amber-300">
              Adresse e-mail
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="mj@exemple.com"
              className="orv-input min-h-[44px]"
            />
          </div>

          <div>
            <label className="mb-1.5 block font-display text-xs font-semibold uppercase tracking-wider text-amber-300">
              Mot de passe
            </label>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Mot de passe secret"
              className="orv-input min-h-[44px]"
            />
          </div>

          {error && (
            <div className="rounded-md border border-rose-500/50 bg-rose-500/10 p-3 text-xs text-rose-200">
              {error}
            </div>
          )}

          {info && (
            <div className="rounded-md border border-emerald-400/50 bg-emerald-500/10 p-3 text-xs text-emerald-200">
              {info}
            </div>
          )}

          <button type="submit" disabled={loading} className="orv-btn-primary min-h-[44px] w-full py-2.5">
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Vérification...
              </>
            ) : showGmCreate ? (
              <>
                <UserPlus className="h-4 w-4" />
                Créer le compte
              </>
            ) : (
              <>
                <Shield className="h-4 w-4" />
                Connexion MJ
              </>
            )}
          </button>

          <div className="text-center">
            <button
              type="button"
              onClick={() => {
                setShowGmCreate((v) => !v);
                setError(null);
                setInfo(null);
              }}
              className="font-mono text-[11px] text-slate-400 underline-offset-2 hover:text-amber-200 hover:underline"
            >
              {showGmCreate ? '← Retour à la connexion MJ' : 'Créer un autre compte e-mail'}
            </button>
          </div>
        </form>
      )}
    </OrvModal>
  );
}
