import { useEffect, useState } from 'react';
import { resolveAssetUrl } from '../../lib/supabase';

interface BookCoverProps {
  title: string;
  subtitle?: string | null;
  povCharacter?: string | null;
  authorName?: string | null;
  coverUrl?: string | null;
  accentColor?: string;
  className?: string;
  size?: 'sm' | 'md' | 'lg';
}

export function BookCover({
  title,
  subtitle,
  povCharacter,
  authorName,
  coverUrl,
  accentColor = '#38bdf8',
  className = '',
  size = 'md',
}: BookCoverProps) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [coverUrl]);

  const showImage = Boolean(coverUrl && !imgFailed);

  const titleClasses =
    size === 'sm'
      ? 'text-xs leading-snug line-clamp-3'
      : size === 'lg'
        ? 'text-2xl sm:text-3xl leading-tight'
        : 'text-lg sm:text-xl leading-tight line-clamp-3';

  return (
    <div
      className={`relative aspect-[2/3] overflow-hidden rounded-lg border shadow-[0_14px_34px_rgba(0,0,0,0.5)] select-none ${className}`}
      style={{
        borderColor: `${accentColor}66`,
        background: `linear-gradient(165deg, #0b1630 0%, #050b1a 55%, #02050d 100%)`,
      }}
    >
      {showImage ? (
        <img
          src={resolveAssetUrl(coverUrl)}
          alt={title}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="h-full w-full object-cover transition duration-300"
        />
      ) : (
        <div className="relative flex h-full w-full flex-col justify-between p-4 sm:p-5">
          {/* Effet reliure / tranche */}
          <div
            className="pointer-events-none absolute inset-y-0 left-0 w-2.5 opacity-60"
            style={{
              background: `linear-gradient(90deg, rgba(0,0,0,0.55) 0%, ${accentColor}33 65%, transparent 100%)`,
            }}
          />
          {/* Halo radial subtil */}
          <div
            className="pointer-events-none absolute -right-8 -top-8 h-36 w-36 rounded-full blur-2xl opacity-25"
            style={{ backgroundColor: accentColor }}
          />
          {/* Cadre ornemental intérieur */}
          <div
            className="pointer-events-none absolute inset-2.5 rounded border opacity-35"
            style={{ borderColor: accentColor }}
          />

          <div className="relative z-10 flex flex-col items-center gap-1 pt-2 text-center">
            <span
              className="text-xs tracking-[0.35em] opacity-80"
              style={{ color: accentColor }}
            >
              ✦
            </span>
            {povCharacter && size !== 'sm' && (
              <span
                className="mt-1 rounded-full border px-2 py-0.5 font-mono text-[9px] uppercase tracking-[0.18em]"
                style={{
                  borderColor: `${accentColor}66`,
                  color: accentColor,
                  backgroundColor: `${accentColor}14`,
                }}
              >
                POV {povCharacter}
              </span>
            )}
          </div>

          <div className="relative z-10 flex flex-col items-center gap-2 px-1 text-center">
            <h3
              className={`font-stele font-bold tracking-wide text-slate-50 drop-shadow ${titleClasses}`}
            >
              {title}
            </h3>
            {subtitle && size !== 'sm' && (
              <p className="line-clamp-2 font-newsreader text-[11px] italic text-slate-300/85 sm:text-xs">
                {subtitle}
              </p>
            )}
          </div>

          <div className="relative z-10 flex flex-col items-center gap-1 pb-1.5 text-center">
            <div
              className="h-px w-10 opacity-50"
              style={{ backgroundColor: accentColor }}
            />
            {size !== 'sm' && (
              <span className="truncate max-w-full font-mono text-[9px] uppercase tracking-[0.2em] text-slate-400">
                {authorName || 'Chronique JDR'}
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
