import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { slugify } from './parse-markdown';

export const PUBLIC_PORTRAITS_DIR = path.resolve('public/images/portraits');

export function normalizeCharacterName(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/['’\-_]/g, ' ')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function stripParentheticals(input: string): string {
  let prev = input;
  let curr = input.replace(/\([^()]*\)/g, ' ');
  while (curr !== prev) {
    prev = curr;
    curr = curr.replace(/\([^()]*\)/g, ' ');
  }
  return curr.replace(/\s+/g, ' ').trim();
}

// Groupes d'alias orthographiques publics (entre le Google Sheet et Notion)
const PUBLIC_ALIAS_GROUPS: string[][] = [
  // Élèves
  ['admond traphine', 'admon traphine', 'admond', 'admon'],
  ['folmed nalrifk', 'folmed grovziri', 'folmed'],
  ['adahorn', 'adahorn elathana'],
  ['chun ciaoy', 'chun juay'],
  ['isana', 'isariel'],
  ['reinhold leukos', 'reinhold'],
  ['mahiru iruma', 'mahiru hiruma'],
  ['linlin', 'lilin'],
  ['raelyn', 'rachelle'],
  ['tobi', 'tobi otogiri', 'toshin'],
  ['kim nak oh', 'kim nak ho'],
  ['illisio leukos', 'illisio', 'illusio'],
  // PNJ & Staff
  ['okada', 'okada rentaro', 'okabe'],
  ['akumaru', 'akuramu'],
  ['dravosk', 'xavier dravosk'],
  ['zeltiel', 'zeltiel (patriarche (499 ans))'],
  ['myrrant', 'myrant pegnory'],
  ['kaelen pegnory', 'kaelen', 'kratos'],
  ['seren', 'fern'],
  ['helene', 'elena'],
  ['shosuke', 'soichiro'],
  ['steinbeck', 'linebeck'],
  ['zealdinim', 'zealdinium'],
  ['varedhel', 'vajeon'],
  ['cassie selmore', 'cassiopee (cassie) selmore', 'cassiopee selmore'],
  ['julius', 'julius ragnar'],
  ['evelyn', 'evelyn ragnar'],
  ['audrey', 'audrey hall'],
  ['regis', 'regis k landegre'],
  ['alger', 'alger wilson'],
  ['fuchi sunao', 'sunao fuchi'],
  // Top 10 (noms publics uniquement)
  ['bellenephia', 'belkhor'],
  ['astrelya', 'astrely', 'astraelys', 'elarwen'],
  ['guitael', 'guitaël'],
];

// Alias réservés au MJ (JAMAIS utilisés dans previewData.ts)
export const GM_ONLY_ALIASES: Record<string, string[]> = {
  'mr penguin': ['bellenephia', 'belkhor'],
  minoru: ['john smith'],
};

const ALIAS_LOOKUP = new Map<string, string[]>();
for (const group of PUBLIC_ALIAS_GROUPS) {
  const normGroup = group.map(normalizeCharacterName);
  for (const key of normGroup) {
    ALIAS_LOOKUP.set(
      key,
      normGroup.filter((g) => g !== key),
    );
  }
}

export function getPublicAliases(normalizedName: string): string[] {
  return ALIAS_LOOKUP.get(normalizedName) ?? [];
}

// Domaines connus pour bloquer fréquemment le hotlinking (403)
export const HOTLINK_SUSPECT_HOSTS = new Set([
  'www.nautiljon.com',
  'cdn.anisearch.fr',
  'i.namu.wiki',
  'gbaike-image.cdn.bcebos.com',
  'scontent-cdg4-1.xx.fbcdn.net',
  'preview.redd.it',
  'external-preview.redd.it',
]);

export interface SheetPortraitEntry {
  displayName: string;
  normalizedName: string;
  colB: string;
  imgSrc: string | null;
  sourceType: 'url' | 'original' | 'missing';
  localFilePath: string | null;
  remoteUrl: string | null;
}

export function findSheetHtml(): { htmlPath: string; baseDir: string } {
  const candidates = [
    path.resolve('data-import/sheet-images/JDR Fantaisie/data (ne pas aller là bas).html'),
    path.resolve('data-import/sheet-images/JDR Fantaisie/data.html'),
    path.resolve('data-import/sheet-images/data.html'),
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return { htmlPath: c, baseDir: path.dirname(c) };
  }
  const root = path.resolve('data-import/sheet-images');
  if (fs.existsSync(root)) {
    const walk = (dir: string): string | null => {
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const p = path.join(dir, e.name);
        if (e.isDirectory()) {
          const hit = walk(p);
          if (hit) return hit;
        } else if (/^data.*\.html$/i.test(e.name)) {
          return p;
        }
      }
      return null;
    };
    const found = walk(root);
    if (found) return { htmlPath: found, baseDir: path.dirname(found) };
  }
  throw new Error(
    'Export HTML du Google Sheet (data*.html) introuvable dans data-import/sheet-images/.',
  );
}

function decodeHtml(str: string): string {
  return str
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&nbsp;/g, ' ')
    .trim();
}

export function parseSheetEntries(htmlPath?: string, baseDir?: string): SheetPortraitEntry[] {
  const target = htmlPath && baseDir ? { htmlPath, baseDir } : findSheetHtml();
  const html = fs.readFileSync(target.htmlPath, 'utf8');
  const rows = html.match(/<tr[\s\S]*?<\/tr>/gi) || [];
  const entries: SheetPortraitEntry[] = [];
  const seen = new Set<string>();

  for (const row of rows) {
    const cells = row.match(/<td[\s\S]*?<\/td>/gi) || [];
    if (cells.length === 0) continue;

    const colA = decodeHtml(cells[0] || '');
    const colB = decodeHtml(cells[1] || '');
    const colD = cells[3] || '';
    const imgMatch = colD.match(/src="([^"]+)"/i);
    const imgSrc = imgMatch ? decodeHtml(imgMatch[1]) : null;

    if (!colA || colA.toLowerCase() === 'personnage') continue;
    // Ignorer la carte du monde ou lieux évidents
    if (/^(carte du monde|arène|domaine leukos)$/i.test(colA)) continue;

    const normalizedName = normalizeCharacterName(colA);
    if (!normalizedName || seen.has(normalizedName)) continue;
    seen.add(normalizedName);

    const isRemoteColB = /^https?:\/\//i.test(colB);
    const isLocalImg = Boolean(imgSrc && !/^https?:\/\//i.test(imgSrc));
    const localFilePath = isLocalImg ? path.join(target.baseDir, imgSrc!) : null;
    const localExists = Boolean(localFilePath && fs.existsSync(localFilePath));

    let sourceType: 'url' | 'original' | 'missing' = 'missing';
    let remoteUrl: string | null = null;

    if (localExists && !isRemoteColB) {
      sourceType = 'original';
    } else if (isRemoteColB) {
      sourceType = 'url';
      remoteUrl = colB;
    } else if (localExists) {
      sourceType = 'original';
    } else if (imgSrc && /^https?:\/\//i.test(imgSrc)) {
      sourceType = 'url';
      remoteUrl = imgSrc;
    }

    entries.push({
      displayName: colA,
      normalizedName,
      colB,
      imgSrc,
      sourceType,
      localFilePath: localExists ? localFilePath : null,
      remoteUrl,
    });
  }

  return entries;
}

export async function optimizeBufferToWebp(buf: Buffer): Promise<Buffer> {
  return sharp(buf)
    .resize({ width: 512, height: 512, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 80, effort: 4 })
    .toBuffer();
}

export async function downloadRemoteImage(url: string): Promise<Buffer | null> {
  try {
    const parsedUrl = new URL(url);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
        Accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
        Referer: `${parsedUrl.origin}/`,
      },
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.startsWith('image/')) return null;
    const arr = await res.arrayBuffer();
    if (arr.byteLength < 256 || arr.byteLength > 8 * 1024 * 1024) return null;
    return Buffer.from(arr);
  } catch {
    return null;
  }
}

export async function ensureLocalPortraitsWebp(
  entries: SheetPortraitEntry[],
  options: { force?: boolean; cacheBlocked?: boolean; cacheAllRemote?: boolean } = {},
): Promise<{
  urlByNorm: Map<string, string>;
  convertedLocal: number;
  skippedLocal: number;
  cachedRemote: number;
  externalFallback: number;
  totalBytesLocal: number;
}> {
  fs.mkdirSync(PUBLIC_PORTRAITS_DIR, { recursive: true });
  const urlByNorm = new Map<string, string>();
  let convertedLocal = 0;
  let skippedLocal = 0;
  let cachedRemote = 0;
  let externalFallback = 0;
  let totalBytesLocal = 0;

  for (const entry of entries) {
    if (entry.sourceType === 'missing') continue;
    const slug = slugify(entry.displayName);
    if (!slug) continue;
    const localWebpPath = path.join(PUBLIC_PORTRAITS_DIR, `${slug}.webp`);
    const relativeWebPath = `images/portraits/${slug}.webp`;

    let resolvedUrl: string | null = null;

    if (entry.sourceType === 'original' && entry.localFilePath) {
      if (fs.existsSync(localWebpPath) && !options.force) {
        skippedLocal++;
        totalBytesLocal += fs.statSync(localWebpPath).size;
        resolvedUrl = relativeWebPath;
      } else {
        const raw = fs.readFileSync(entry.localFilePath);
        const webp = await optimizeBufferToWebp(raw);
        fs.writeFileSync(localWebpPath, webp);
        convertedLocal++;
        totalBytesLocal += webp.byteLength;
        resolvedUrl = relativeWebPath;
      }
    } else if (entry.remoteUrl) {
      let host = '';
      try {
        host = new URL(entry.remoteUrl).hostname;
      } catch {
        host = '';
      }
      const shouldCache =
        options.cacheAllRemote || (options.cacheBlocked && HOTLINK_SUSPECT_HOSTS.has(host));

      if (fs.existsSync(localWebpPath) && !options.force) {
        totalBytesLocal += fs.statSync(localWebpPath).size;
        resolvedUrl = relativeWebPath;
        skippedLocal++;
      } else if (shouldCache) {
        const buf = await downloadRemoteImage(entry.remoteUrl);
        if (buf) {
          try {
            const webp = await optimizeBufferToWebp(buf);
            fs.writeFileSync(localWebpPath, webp);
            cachedRemote++;
            totalBytesLocal += webp.byteLength;
            resolvedUrl = relativeWebPath;
          } catch {
            resolvedUrl = entry.remoteUrl;
            externalFallback++;
          }
        } else {
          resolvedUrl = entry.remoteUrl;
          externalFallback++;
        }
      } else {
        resolvedUrl = entry.remoteUrl;
        externalFallback++;
      }
    }

    if (resolvedUrl) {
      urlByNorm.set(entry.normalizedName, resolvedUrl);
      const stripped = normalizeCharacterName(stripParentheticals(entry.displayName));
      if (stripped && !urlByNorm.has(stripped)) {
        urlByNorm.set(stripped, resolvedUrl);
      }
      for (const alias of getPublicAliases(entry.normalizedName)) {
        if (!urlByNorm.has(alias)) urlByNorm.set(alias, resolvedUrl);
      }
    }
  }

  return {
    urlByNorm,
    convertedLocal,
    skippedLocal,
    cachedRemote,
    externalFallback,
    totalBytesLocal,
  };
}

/**
 * Construit un dictionnaire synchrone (depuis les fichiers WebP locaux déjà générés + URLs distantes du Sheet)
 * utilisable par generate-preview.ts et seed-supabase.ts sans re-télécharger le web.
 */
export function buildPortraitMapFromLocalAndSheet(
  entries: SheetPortraitEntry[],
  options: { includeGmAliases?: boolean } = {},
): Map<string, string> {
  const urlByNorm = new Map<string, string>();
  const firstNameIndex = new Map<string, string[]>();

  const register = (key: string, url: string) => {
    if (!key) return;
    if (!urlByNorm.has(key)) urlByNorm.set(key, url);
    const firstWord = key.split(' ')[0];
    if (firstWord && firstWord.length >= 3) {
      const list = firstNameIndex.get(firstWord) ?? [];
      if (!list.includes(url)) list.push(url);
      firstNameIndex.set(firstWord, list);
    }
  };

  for (const entry of entries) {
    if (entry.sourceType === 'missing') continue;
    const slug = slugify(entry.displayName);
    const localWebpPath = path.join(PUBLIC_PORTRAITS_DIR, `${slug}.webp`);
    const resolvedUrl = fs.existsSync(localWebpPath)
      ? `images/portraits/${slug}.webp`
      : entry.remoteUrl;
    if (!resolvedUrl) continue;

    register(entry.normalizedName, resolvedUrl);
    const stripped = normalizeCharacterName(stripParentheticals(entry.displayName));
    if (stripped) register(stripped, resolvedUrl);
    for (const alias of getPublicAliases(entry.normalizedName)) {
      register(alias, resolvedUrl);
    }
    if (options.includeGmAliases) {
      for (const alias of GM_ONLY_ALIASES[entry.normalizedName] ?? []) {
        register(normalizeCharacterName(alias), resolvedUrl);
      }
    }
  }

  // Enregistrer le prénom uniquement s'il désigne une seule image de façon non ambiguë
  for (const [firstName, urls] of firstNameIndex.entries()) {
    if (urls.length === 1 && !urlByNorm.has(firstName)) {
      urlByNorm.set(firstName, urls[0]);
    }
  }

  return urlByNorm;
}

export function resolvePortraitForName(
  name: string,
  portraitMap: Map<string, string>,
  options: { includeGmAliases?: boolean } = {},
): string | null {
  const norm = normalizeCharacterName(name);
  if (!norm) return null;

  if (portraitMap.has(norm)) return portraitMap.get(norm)!;

  const stripped = normalizeCharacterName(stripParentheticals(name));
  if (stripped && portraitMap.has(stripped)) return portraitMap.get(stripped)!;

  for (const alias of getPublicAliases(norm)) {
    if (portraitMap.has(alias)) return portraitMap.get(alias)!;
  }

  if (stripped) {
    for (const alias of getPublicAliases(stripped)) {
      if (portraitMap.has(alias)) return portraitMap.get(alias)!;
    }
  }

  if (options.includeGmAliases) {
    for (const alias of GM_ONLY_ALIASES[norm] ?? []) {
      const aNorm = normalizeCharacterName(alias);
      if (portraitMap.has(aNorm)) return portraitMap.get(aNorm)!;
    }
  }

  const firstWord = (stripped || norm).split(' ')[0];
  if (firstWord && firstWord.length >= 4 && portraitMap.has(firstWord)) {
    return portraitMap.get(firstWord)!;
  }

  return null;
}
