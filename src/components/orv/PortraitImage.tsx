import React, { useEffect, useState } from 'react';
import { User } from 'lucide-react';
import { resolveAssetUrl } from '../../lib/supabase';

interface PortraitImageProps {
  src: string | null | undefined;
  alt: string;
  className?: string;
  fallback?: React.ReactNode;
  fallbackClassName?: string;
  iconClassName?: string;
  initialsClassName?: string;
}

const IGNORED_INITIAL_WORDS = new Set(['de', 'du', 'des', 'von', 'la', 'le', 'les', 'd', 'l']);

function getInitials(name: string): string {
  const words = name
    .replace(/[()[\]]/g, ' ')
    .split(/[\s'’-]+/)
    .map((w) => w.trim())
    .filter((w) => w.length > 0 && !IGNORED_INITIAL_WORDS.has(w.toLowerCase()));
  if (words.length === 0) return '';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}

/**
 * Affichage de portrait résilient :
 * - résout automatiquement les chemins locaux avec BASE_URL (GitHub Pages compatible),
 * - ajoute referrerPolicy="no-referrer" (contourne l'anti-hotlink de nombreux hébergeurs),
 * - bascule proprement sur un avatar ORV à initiales (ou fallback personnalisé) si absent ou en erreur.
 */
export function PortraitImage({
  src,
  alt,
  className = 'h-full w-full object-cover',
  fallback,
  fallbackClassName = 'flex h-full w-full items-center justify-center bg-gradient-to-br from-[#0a1a3a] via-[#071028] to-[#040a1a] text-cyan-200/80',
  iconClassName = 'h-6 w-6',
  initialsClassName = 'font-display text-sm font-bold tracking-wider',
}: PortraitImageProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    if (fallback !== undefined) return <>{fallback}</>;
    const letters = getInitials(alt);
    return (
      <div className={fallbackClassName} title={alt}>
        {letters ? (
          <span className={initialsClassName}>{letters}</span>
        ) : (
          <User className={iconClassName} />
        )}
      </div>
    );
  }

  return (
    <img
      src={resolveAssetUrl(src)}
      alt={alt}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
