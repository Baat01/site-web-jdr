import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, Plus, X } from 'lucide-react';
import { KNOWN_RACES } from '../../lib/knownRaces';

interface RaceComboboxProps {
  value: string;
  onChange: (next: string) => void;
  placeholder?: string;
}

function norm(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

/**
 * Combobox hybride ORV :
 * - permet de choisir une race officielle du JDR (filtrée en direct),
 * - ou de saisir librement n'importe quel texte personnalisé.
 */
export function RaceCombobox({
  value,
  onChange,
  placeholder = 'Laisser vide si inconnue, ou choisir / saisir une race...',
}: RaceComboboxProps) {
  const [open, setOpen] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  const filtered = useMemo(() => {
    const q = norm(value);
    if (!q) return [...KNOWN_RACES];
    return KNOWN_RACES.filter((r) => norm(r).includes(q));
  }, [value]);

  const exactMatch = useMemo(
    () => KNOWN_RACES.some((r) => norm(r) === norm(value)),
    [value],
  );

  return (
    <div ref={wrapperRef} className="relative">
      <div className="relative">
        <input
          type="text"
          value={value}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            onChange(e.target.value);
            setOpen(true);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') setOpen(false);
          }}
          placeholder={placeholder}
          className="orv-input min-h-[44px] pr-16"
          autoComplete="off"
        />
        <div className="absolute right-1.5 top-1/2 flex -translate-y-1/2 items-center gap-0.5">
          {value && (
            <button
              type="button"
              onClick={() => onChange('')}
              aria-label="Effacer la race"
              className="flex h-8 w-8 items-center justify-center rounded text-slate-400 transition hover:bg-slate-800 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-label="Afficher la liste des races"
            className="flex h-8 w-8 items-center justify-center rounded text-sky-400/80 transition hover:bg-slate-800 hover:text-orv-cyan"
          >
            <ChevronDown className={`h-4 w-4 transition ${open ? 'rotate-180' : ''}`} />
          </button>
        </div>
      </div>

      {open && (
        <div className="absolute left-0 right-0 top-[calc(100%+4px)] z-40 max-h-60 overflow-y-auto rounded-lg border border-orv-cyan/40 bg-[#050b1c]/98 p-1 shadow-[0_12px_32px_rgba(0,0,0,0.65)] backdrop-blur-md">
          {filtered.map((raceName) => {
            const active = norm(raceName) === norm(value);
            return (
              <button
                key={raceName}
                type="button"
                onClick={() => {
                  onChange(raceName);
                  setOpen(false);
                }}
                className={`flex min-h-[40px] w-full items-center rounded-md px-3 py-1.5 text-left text-sm transition ${
                  active
                    ? 'bg-orv-cyan/20 font-semibold text-cyan-100'
                    : 'text-slate-200 hover:bg-sky-500/15 hover:text-white'
                }`}
              >
                {raceName}
              </button>
            );
          })}

          {value.trim() && !exactMatch && (
            <button
              type="button"
              onClick={() => {
                onChange(value.trim());
                setOpen(false);
              }}
              className="mt-1 flex min-h-[40px] w-full items-center gap-2 rounded-md border-t border-sky-400/15 px-3 py-1.5 text-left text-xs text-sky-300 transition hover:bg-sky-500/15"
            >
              <Plus className="h-3.5 w-3.5 shrink-0" />
              <span>Utiliser « {value.trim()} » (texte libre)</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
