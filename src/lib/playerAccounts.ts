export type PlayerAccountKey = 'illisio' | 'kayn' | 'lios';

export interface PlayerAccountConfig {
  key: PlayerAccountKey;
  username: string;
  email: string;
  canEditBingoBook: boolean;
  subtitle: string;
}

export const DEFAULT_PLAYER_AUTH_KEY = 'ORV-ShiningDiamond-Player-Access-v1';

export const PLAYER_ACCOUNTS: PlayerAccountConfig[] = [
  {
    key: 'illisio',
    username: 'Illisio',
    email: 'illisio@players.jdr.local',
    canEditBingoBook: true,
    subtitle: 'Classe A · #5 · Bingo Book',
  },
  {
    key: 'kayn',
    username: 'Kayn',
    email: 'kayn@players.jdr.local',
    canEditBingoBook: false,
    subtitle: 'Classe A · #40',
  },
  {
    key: 'lios',
    username: 'Lios',
    email: 'lios@players.jdr.local',
    canEditBingoBook: false,
    subtitle: 'Classe A · #105',
  },
];

function normalizePlayerInput(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function resolvePlayerAccount(input: string): PlayerAccountConfig | null {
  const norm = normalizePlayerInput(input);
  if (!norm) return null;
  return (
    PLAYER_ACCOUNTS.find((a) => a.key === norm || normalizePlayerInput(a.username) === norm) ?? null
  );
}

/**
 * Mot de passe technique interne réservé EXCLUSIVEMENT aux 3 comptes joueurs (rôle USER).
 * Le compte MJ (ADMIN) utilise toujours un vrai mot de passe secret classique.
 */
export function getPlayerTechnicalPassword(): string {
  const viteEnv =
    typeof import.meta !== 'undefined' && import.meta.env
      ? (import.meta.env as Record<string, string | undefined>).VITE_PLAYER_AUTH_KEY
      : undefined;
  return (viteEnv && viteEnv.trim()) || DEFAULT_PLAYER_AUTH_KEY;
}
