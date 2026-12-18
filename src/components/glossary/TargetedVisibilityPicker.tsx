import { useEffect, useState } from 'react';
import { Eye, EyeOff, Users } from 'lucide-react';
import { fetchAllProfiles } from '../../data/dataService';
import type { Profile } from '../../types/database';

interface TargetedVisibilityPickerProps {
  isRevealed: boolean;
  revealedToUserIds: string[];
  disabled?: boolean;
  onChange: (nextIsRevealed: boolean, nextUserIds: string[]) => void;
  compact?: boolean;
}

export function TargetedVisibilityPicker({
  isRevealed,
  revealedToUserIds,
  disabled = false,
  onChange,
  compact = false,
}: TargetedVisibilityPickerProps) {
  const [players, setPlayers] = useState<Profile[]>([]);

  useEffect(() => {
    let active = true;
    fetchAllProfiles()
      .then((list) => {
        if (!active) return;
        setPlayers(list.filter((p) => p.role !== 'ADMIN'));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const togglePlayer = (playerId: string) => {
    const exists = revealedToUserIds.includes(playerId);
    const next = exists
      ? revealedToUserIds.filter((id) => id !== playerId)
      : [...revealedToUserIds, playerId];
    onChange(false, next);
  };

  const statusLabel = isRevealed
    ? 'Visible par tous les joueurs'
    : revealedToUserIds.length > 0
      ? `Ciblé (${revealedToUserIds.length} joueur${revealedToUserIds.length > 1 ? 's' : ''})`
      : 'Caché (MJ uniquement)';

  return (
    <div
      className={`rounded-lg border border-amber-400/30 bg-amber-500/5 ${
        compact ? 'p-2.5' : 'p-3'
      } space-y-2`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 font-display text-[11px] font-bold uppercase tracking-wider text-amber-200">
          <Users className="h-3.5 w-3.5 text-amber-300" />
          Visibilité joueurs (MJ)
        </span>
        <span className="font-mono text-[10px] text-amber-100/80">{statusLabel}</span>
      </div>

      <div className="flex flex-wrap gap-1.5">
        <button
          type="button"
          disabled={disabled}
          onClick={() => onChange(true, revealedToUserIds)}
          className={`inline-flex min-h-[34px] items-center gap-1 rounded border px-2.5 py-1 font-mono text-[11px] transition disabled:opacity-50 ${
            isRevealed
              ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-100'
              : 'border-slate-500/40 bg-slate-900/60 text-slate-300 hover:border-emerald-400/50 hover:text-emerald-200'
          }`}
        >
          <Eye className="h-3 w-3" />
          Tous
        </button>

        <button
          type="button"
          disabled={disabled}
          onClick={() => onChange(false, [])}
          className={`inline-flex min-h-[34px] items-center gap-1 rounded border px-2.5 py-1 font-mono text-[11px] transition disabled:opacity-50 ${
            !isRevealed && revealedToUserIds.length === 0
              ? 'border-rose-400/60 bg-rose-500/20 text-rose-100'
              : 'border-slate-500/40 bg-slate-900/60 text-slate-300 hover:border-rose-400/50 hover:text-rose-200'
          }`}
        >
          <EyeOff className="h-3 w-3" />
          MJ seul
        </button>

        {players.map((p) => {
          const selected = !isRevealed && revealedToUserIds.includes(p.id);
          const label = p.username || p.id.slice(0, 8);
          return (
            <button
              key={p.id}
              type="button"
              disabled={disabled}
              onClick={() => togglePlayer(p.id)}
              title={
                selected
                  ? `Retirer la visibilité pour ${label}`
                  : `Révéler uniquement à ${label}`
              }
              className={`inline-flex min-h-[34px] items-center gap-1 rounded border px-2.5 py-1 font-mono text-[11px] transition disabled:opacity-50 ${
                selected
                  ? 'border-orv-cyan/70 bg-orv-cyan/20 text-cyan-100 shadow-[0_0_8px_rgba(0,210,255,0.2)]'
                  : 'border-sky-400/25 bg-slate-900/60 text-slate-300 hover:border-orv-cyan/50 hover:text-cyan-200'
              }`}
            >
              {label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
