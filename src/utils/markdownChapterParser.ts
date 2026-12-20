export interface ParsedMarkdownChapter {
  filename: string;
  chapterNumber: number;
  title: string;
  contentMd: string;
  wordCount: number;
  readingTimeMin: number;
  hadH1: boolean;
}

const FRENCH_NATURAL_COLLATOR = new Intl.Collator('fr', {
  numeric: true,
  sensitivity: 'base',
});

export function naturalCompare(a: string, b: string): number {
  return FRENCH_NATURAL_COLLATOR.compare(a, b);
}

export function naturalSortFiles(files: File[]): File[] {
  return [...files].sort((a, b) => naturalCompare(a.name, b.name));
}

export function computeReadingStats(markdown: string): {
  wordCount: number;
  readingTimeMin: number;
} {
  const cleaned = markdown
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`[^`]*`/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/[*_~>#-]+/g, ' ')
    .trim();

  if (!cleaned) return { wordCount: 0, readingTimeMin: 1 };

  const words = cleaned.split(/\s+/).filter((w) => /[A-Za-zÀ-ÖØ-öø-ÿ0-9]/.test(w));
  const wordCount = words.length;
  const readingTimeMin = Math.max(1, Math.round(wordCount / 230));
  return { wordCount, readingTimeMin };
}

function parseFilenameFallback(
  filename: string,
  fallbackNumber: number,
): { number: number; title: string } {
  const base = filename
    .replace(/\.(md|markdown|txt)$/i, '')
    .replace(/_/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  // "Chapitre 06 - Les Mensonges" ou "Chapitre 6 — Titre"
  const chMatch = base.match(/^chapitre\s*(\d+)(?:\s*[-–—:.]\s*(.+))?$/i);
  if (chMatch) {
    const num = parseInt(chMatch[1], 10);
    const title = chMatch[2]?.trim() || `Chapitre ${num}`;
    return { number: num > 0 ? num : fallbackNumber, title };
  }

  // "02 - Titre" ou "2. Titre"
  const numPrefix = base.match(/^(\d{1,4})(?:\s*[-–—:.]\s*|\s+)(.+)$/);
  if (numPrefix) {
    const num = parseInt(numPrefix[1], 10);
    const title = numPrefix[2]?.trim() || `Chapitre ${num}`;
    return { number: num > 0 ? num : fallbackNumber, title };
  }

  // "02" seul
  if (/^\d{1,4}$/.test(base)) {
    const num = parseInt(base, 10);
    return { number: num > 0 ? num : fallbackNumber, title: `Chapitre ${num}` };
  }

  return {
    number: fallbackNumber,
    title: base || `Chapitre ${fallbackNumber}`,
  };
}

function parseHeadingText(
  heading: string,
  fallbackNumber: number,
): { number: number; title: string } {
  const clean = heading.replace(/[*_`]/g, '').replace(/\s+/g, ' ').trim();

  // Format "# Chapitre 6 — Les Mensonges d'Okada" / "# Chapitre 6 : Titre" / "# Chapitre 6 - Titre"
  const chMatch = clean.match(/^(?:chapitre|ch\.?)\s*(\d+)(?:\s*[-–—:.]\s*(.+))?$/i);
  if (chMatch) {
    const num = parseInt(chMatch[1], 10);
    const rawTitle = chMatch[2]?.trim();
    return {
      number: num > 0 ? num : fallbackNumber,
      title: rawTitle || `Chapitre ${num}`,
    };
  }

  // Format "# 6. Titre" ou "# 6 — Titre"
  const numMatch = clean.match(/^(\d{1,4})\s*[-–—:.]\s*(.+)$/);
  if (numMatch) {
    const num = parseInt(numMatch[1], 10);
    return {
      number: num > 0 ? num : fallbackNumber,
      title: numMatch[2].trim() || `Chapitre ${num}`,
    };
  }

  return {
    number: fallbackNumber,
    title: clean || `Chapitre ${fallbackNumber}`,
  };
}

/**
 * Parse un fichier Markdown de chapitre littéraire français :
 * - normalise BOM UTF-8 & CRLF,
 * - extrait numéro + titre depuis le premier `# H1` (avec fallback sur le nom de fichier),
 * - retire uniquement le `# H1` redondant en tête de corps,
 * - calcule le nombre de mots et le temps de lecture (~230 mots/min).
 */
export function parseMarkdownChapter(
  filename: string,
  rawContent: string,
  fallbackNumber: number,
): ParsedMarkdownChapter {
  const normalized = rawContent.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const lines = normalized.split('\n');

  const fileInfo = parseFilenameFallback(filename, fallbackNumber);

  // Chercher le premier H1 dans les premières lignes non vides (tolère quelques lignes blanches en tête)
  let h1Index = -1;
  let h1Text = '';
  let nonEmptySeen = 0;

  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    if (!trimmed) continue;
    nonEmptySeen++;
    const m = trimmed.match(/^#\s+(.+)$/);
    if (m) {
      h1Index = i;
      h1Text = m[1].trim();
      break;
    }
    if (nonEmptySeen >= 2) break;
  }

  let chapterNumber = fileInfo.number;
  let title = fileInfo.title;
  let body = normalized.trim();
  const hadH1 = h1Index !== -1;

  if (hadH1) {
    const parsedH1 = parseHeadingText(h1Text, fileInfo.number);
    chapterNumber = parsedH1.number;
    title = parsedH1.title;

    const remaining = [...lines.slice(0, h1Index), ...lines.slice(h1Index + 1)];
    body = remaining.join('\n').replace(/^\n+/, '').trim();
  }

  const { wordCount, readingTimeMin } = computeReadingStats(body);

  return {
    filename,
    chapterNumber,
    title,
    contentMd: body,
    wordCount,
    readingTimeMin,
    hadH1,
  };
}

export function slugifyBookTitle(title: string): string {
  return (
    title
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 64) || `chronique-${Date.now()}`
  );
}

export function generateShareToken(length = 16): string {
  const alphabet = 'abcdefghijklmnopqrstuvwxyz0123456789';
  const bytes = new Uint8Array(length);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('');
}
