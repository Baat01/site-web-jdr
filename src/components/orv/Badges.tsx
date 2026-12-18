import type { ThreatLevel } from '../../types/database';

export function RankBadge({ rank, isTie }: { rank: number | null; isTie?: boolean }) {
  if (rank === null) {
    return (
      <span className="inline-flex items-center rounded border border-slate-600/60 bg-slate-800/70 px-2 py-0.5 font-mono text-xs text-slate-400">
        N/C
      </span>
    );
  }

  let style = 'border-sky-400/35 bg-sky-500/10 text-sky-200';
  if (rank === 0) {
    style =
      'border-rose-400/90 bg-gradient-to-r from-rose-500/25 via-fuchsia-500/20 to-cyan-500/25 text-white shadow-[0_0_16px_rgba(244,63,94,0.45)]';
  } else if (rank === 1) {
    style =
      'border-amber-400/80 bg-amber-400/20 text-amber-200 shadow-[0_0_12px_rgba(251,191,36,0.35)]';
  } else if (rank === 2) {
    style = 'border-slate-200/70 bg-slate-200/15 text-white';
  } else if (rank === 3) {
    style = 'border-orange-400/70 bg-orange-500/15 text-orange-200';
  } else if (rank <= 10) {
    style =
      'border-orv-cyan/70 bg-orv-cyan/15 text-cyan-100 shadow-[0_0_10px_rgba(0,210,255,0.22)]';
  } else if (rank > 100) {
    style = 'border-violet-400/40 bg-violet-500/10 text-violet-200';
  }

  return (
    <span className="inline-flex items-center gap-1.5">
      <span
        className={`inline-flex items-center rounded border px-2 py-0.5 font-mono text-xs font-semibold ${style}`}
      >
        #{rank}
      </span>
      {isTie && (
        <span
          title="Rang ex-æquo"
          className="rounded border border-amber-400/40 bg-amber-500/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase text-amber-300"
        >
          Ex-æquo
        </span>
      )}
    </span>
  );
}

export function ClassBadge({ schoolClass }: { schoolClass: string | null }) {
  if (!schoolClass) return null;
  return (
    <span className="inline-flex items-center rounded border border-sky-400/30 bg-[#081736] px-2 py-0.5 font-display text-xs font-semibold tracking-wider text-sky-200">
      {schoolClass}
    </span>
  );
}

const THREAT_STYLES: Record<ThreatLevel, string> = {
  Inconnu: 'border-slate-500/40 bg-slate-700/20 text-slate-300',
  Faible: 'border-emerald-400/40 bg-emerald-500/10 text-emerald-300',
  Modéré: 'border-sky-400/40 bg-sky-500/10 text-sky-300',
  Élevé: 'border-amber-400/50 bg-amber-500/15 text-amber-300',
  Critique: 'border-orange-500/60 bg-orange-500/15 text-orange-300',
  Calamité: 'border-rose-500/70 bg-rose-500/20 text-rose-200 shadow-[0_0_10px_rgba(244,63,94,0.28)]',
};

export function ThreatBadge({ level }: { level: ThreatLevel | null }) {
  if (!level) return null;
  return (
    <span
      className={`inline-flex items-center rounded border px-2 py-0.5 font-display text-[11px] font-bold uppercase tracking-wider ${THREAT_STYLES[level]}`}
    >
      Menace · {level}
    </span>
  );
}
