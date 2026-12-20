import JSZip from 'jszip';
import { resolveAssetUrl } from '../lib/supabase';
import type { ChronicleBook, ChronicleChapter } from '../types/database';

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderInlineMarkdown(text: string): string {
  let out = escapeXml(text);

  // Code inline
  out = out.replace(/`([^`]+)`/g, '<code>$1</code>');

  // Liens [texte](url)
  out = out.replace(
    /\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g,
    '<a href="$2">$1</a>',
  );

  // Gras + italique
  out = out.replace(/\*\*\*([^*]+)\*\*\*/g, '<strong><em>$1</em></strong>');
  out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  out = out.replace(/__([^_]+)__/g, '<strong>$1</strong>');
  out = out.replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>');
  out = out.replace(/(^|[^_])_([^_\n]+)_/g, '$1<em>$2</em>');

  return out;
}

/**
 * Convertit un chapitre Markdown en fragment XHTML strictement valide (XML-safe pour EPUB 3).
 */
function markdownToXhtml(markdown: string): string {
  const lines = markdown
    .replace(/^\uFEFF/, '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n');

  const out: string[] = [];
  let paragraphBuf: string[] = [];
  let quoteBuf: string[] = [];
  let listType: 'ul' | 'ol' | null = null;
  let listItems: string[] = [];

  const flushParagraph = () => {
    if (paragraphBuf.length === 0) return;
    const joined = paragraphBuf.map((l) => renderInlineMarkdown(l.trim())).join('<br />\n');
    out.push(`<p>${joined}</p>`);
    paragraphBuf = [];
  };

  const flushQuote = () => {
    if (quoteBuf.length === 0) return;
    const inner = quoteBuf
      .map((l) => l.trim())
      .filter(Boolean)
      .map((l) => `<p>${renderInlineMarkdown(l)}</p>`)
      .join('\n');
    out.push(`<blockquote>\n${inner}\n</blockquote>`);
    quoteBuf = [];
  };

  const flushList = () => {
    if (!listType || listItems.length === 0) return;
    const items = listItems.map((it) => `<li>${renderInlineMarkdown(it)}</li>`).join('\n');
    out.push(`<${listType}>\n${items}\n</${listType}>`);
    listType = null;
    listItems = [];
  };

  const flushAll = () => {
    flushParagraph();
    flushQuote();
    flushList();
  };

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();

    if (!trimmed) {
      flushAll();
      continue;
    }

    // Séparateur de scène (***, ---, * * *)
    if (/^(?:\*\s*){3,}$|^(?:-\s*){3,}$|^(?:_\s*){3,}$/.test(trimmed)) {
      flushAll();
      out.push('<div class="scene-break">✦ &#160; ✦ &#160; ✦</div>');
      continue;
    }

    // Titres Markdown
    const headingMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (headingMatch) {
      flushAll();
      const level = Math.min(4, Math.max(2, headingMatch[1].length));
      out.push(`<h${level}>${renderInlineMarkdown(headingMatch[2].trim())}</h${level}>`);
      continue;
    }

    // Citations
    const quoteMatch = trimmed.match(/^>\s?(.*)$/);
    if (quoteMatch) {
      flushParagraph();
      flushList();
      quoteBuf.push(quoteMatch[1]);
      continue;
    }

    // Liste non ordonnée
    const ulMatch = trimmed.match(/^[-*+]\s+(.+)$/);
    if (ulMatch) {
      flushParagraph();
      flushQuote();
      if (listType !== 'ul') {
        flushList();
        listType = 'ul';
      }
      listItems.push(ulMatch[1]);
      continue;
    }

    // Liste ordonnée
    const olMatch = trimmed.match(/^\d+\.\s+(.+)$/);
    if (olMatch) {
      flushParagraph();
      flushQuote();
      if (listType !== 'ol') {
        flushList();
        listType = 'ol';
      }
      listItems.push(olMatch[1]);
      continue;
    }

    flushQuote();
    flushList();
    paragraphBuf.push(rawLine);
  }

  flushAll();
  return out.join('\n');
}

function buildTypographicCoverSvg(book: ChronicleBook): string {
  const accent = /^#[0-9a-f]{3,8}$/i.test(book.accent_color) ? book.accent_color : '#38bdf8';
  const title = escapeXml(book.title);
  const subtitle = book.subtitle ? escapeXml(book.subtitle) : '';
  const pov = book.pov_character ? escapeXml(`POV ${book.pov_character}`) : '';
  const author = escapeXml(book.author_name || 'Chronique JDR');

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 1200" width="800" height="1200">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#0b1630"/>
      <stop offset="55%" stop-color="#050b1a"/>
      <stop offset="100%" stop-color="#02050d"/>
    </linearGradient>
  </defs>
  <rect width="800" height="1200" fill="url(#bg)"/>
  <rect x="44" y="44" width="712" height="1112" rx="12" fill="none" stroke="${accent}" stroke-opacity="0.45" stroke-width="3"/>
  <text x="400" y="180" text-anchor="middle" fill="${accent}" font-family="Georgia, serif" font-size="38">✦</text>
  <text x="400" y="245" text-anchor="middle" fill="${accent}" font-family="sans-serif" font-size="22" letter-spacing="4">${pov}</text>
  <text x="400" y="575" text-anchor="middle" fill="#f8fafc" font-family="Georgia, serif" font-weight="bold" font-size="52">${title}</text>
  <text x="400" y="645" text-anchor="middle" fill="#cbd5e1" font-family="Georgia, serif" font-style="italic" font-size="26">${subtitle}</text>
  <line x1="300" y1="980" x2="500" y2="980" stroke="${accent}" stroke-opacity="0.6" stroke-width="2"/>
  <text x="400" y="1040" text-anchor="middle" fill="#94a3b8" font-family="sans-serif" font-size="22" letter-spacing="3">${author}</text>
</svg>`;
}

const EPUB_CSS = `body {
  font-family: Georgia, "EB Garamond", serif;
  line-height: 1.65;
  margin: 1.2em;
  color: #1f1d1a;
}
h1.chapter-title {
  text-align: center;
  font-size: 1.75em;
  margin: 0.4em 0 1.2em;
  line-height: 1.25;
}
.chapter-kicker {
  text-align: center;
  font-size: 0.78em;
  letter-spacing: 0.25em;
  text-transform: uppercase;
  color: #6b655d;
  margin-top: 1.4em;
}
p {
  margin: 0 0 0.85em;
  text-align: justify;
  hyphens: auto;
}
h2, h3, h4 {
  margin: 1.5em 0 0.6em;
  break-after: avoid;
}
blockquote {
  margin: 1.3em 1.2em;
  padding: 0.5em 0.9em;
  border-left: 3px solid #64748b;
  font-style: italic;
}
.scene-break {
  text-align: center;
  margin: 1.8em 0;
  color: #64748b;
  letter-spacing: 0.35em;
}
.cover-page {
  text-align: center;
  margin: 0;
  padding: 0;
}
.cover-page img {
  max-width: 100%;
  max-height: 98vh;
}
.title-block {
  text-align: center;
  margin-top: 20%;
}
.title-block h1 {
  font-size: 2.1em;
  margin-bottom: 0.4em;
}
.title-block .subtitle {
  font-style: italic;
  color: #57534e;
  margin-bottom: 1.2em;
}
.title-block .meta {
  font-size: 0.85em;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: #64748b;
}
.synopsis {
  margin: 2.5em auto 0;
  max-width: 34em;
  font-style: italic;
  text-align: justify;
}
`;

function wrapXhtml(title: string, bodyContent: string, bodyClass = ''): string {
  const cls = bodyClass ? ` class="${bodyClass}"` : '';
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="fr" lang="fr">
<head>
  <meta charset="UTF-8" />
  <title>${escapeXml(title)}</title>
  <link rel="stylesheet" type="text/css" href="styles.css" />
</head>
<body${cls}>
${bodyContent}
</body>
</html>`;
}

async function tryFetchCover(
  coverUrl: string,
): Promise<{ data: Uint8Array; ext: string; mime: string } | null> {
  try {
    const resolved = resolveAssetUrl(coverUrl);
    if (!resolved) return null;
    const res = await fetch(resolved);
    if (!res.ok) return null;
    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    let ext = 'jpg';
    let mime = 'image/jpeg';
    if (contentType.includes('png')) {
      ext = 'png';
      mime = 'image/png';
    } else if (contentType.includes('webp')) {
      ext = 'webp';
      mime = 'image/webp';
    } else if (contentType.includes('gif')) {
      ext = 'gif';
      mime = 'image/gif';
    } else if (contentType.includes('svg')) {
      ext = 'svg';
      mime = 'image/svg+xml';
    }
    const buf = await res.arrayBuffer();
    if (buf.byteLength === 0) return null;
    return { data: new Uint8Array(buf), ext, mime };
  } catch {
    // Fallback propre si CORS ou réseau bloque l'image
    return null;
  }
}

/**
 * Génère un fichier EPUB 3 valide directement côté client.
 */
export async function buildChronicleEpubBlob(
  book: ChronicleBook,
  chapters: ChronicleChapter[],
): Promise<Blob> {
  const published = [...chapters]
    .filter((c) => c.is_published)
    .sort((a, b) => a.chapter_number - b.chapter_number);

  const zip = new JSZip();

  // 1. mimetype DOIT être le premier fichier, non compressé
  zip.file('mimetype', 'application/epub+zip', { compression: 'STORE' });

  // 2. META-INF/container.xml
  zip.file(
    'META-INF/container.xml',
    `<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles>
    <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml" />
  </rootfiles>
</container>`,
  );

  // 3. CSS littéraire
  zip.file('OEBPS/styles.css', EPUB_CSS);

  // 4. Couverture (image téléchargée ou SVG typographique de fallback)
  let coverFilename = 'cover.svg';
  let coverMime = 'image/svg+xml';
  if (book.cover_url && typeof fetch === 'function') {
    const fetched = await tryFetchCover(book.cover_url);
    if (fetched) {
      coverFilename = `cover.${fetched.ext}`;
      coverMime = fetched.mime;
      zip.file(`OEBPS/${coverFilename}`, fetched.data);
    } else {
      zip.file(`OEBPS/${coverFilename}`, buildTypographicCoverSvg(book));
    }
  } else {
    zip.file(`OEBPS/${coverFilename}`, buildTypographicCoverSvg(book));
  }

  // 5. Page de garde
  const titlePageBody = `<div class="cover-page"><img src="${coverFilename}" alt="${escapeXml(book.title)}" /></div>
<div class="title-block">
  ${book.pov_character ? `<div class="meta">POV &#183; ${escapeXml(book.pov_character)}</div>` : ''}
  <h1>${escapeXml(book.title)}</h1>
  ${book.subtitle ? `<div class="subtitle">${escapeXml(book.subtitle)}</div>` : ''}
  ${book.author_name ? `<div class="meta">${escapeXml(book.author_name)}</div>` : ''}
</div>
${book.synopsis ? `<p class="synopsis">${escapeXml(book.synopsis)}</p>` : ''}`;
  zip.file('OEBPS/titlepage.xhtml', wrapXhtml(book.title, titlePageBody));

  // 6. Chapitres XHTML
  const chapterMeta: { id: string; href: string; label: string; number: number }[] = [];
  for (const ch of published) {
    const padded = String(ch.chapter_number).padStart(3, '0');
    const id = `ch-${padded}`;
    const href = `chapter-${padded}.xhtml`;
    const body = `<div class="chapter-kicker">Chapitre ${ch.chapter_number}</div>
<h1 class="chapter-title">${escapeXml(ch.title)}</h1>
<div class="scene-break">✦</div>
${markdownToXhtml(ch.content_md)}`;
    zip.file(`OEBPS/${href}`, wrapXhtml(`Chapitre ${ch.chapter_number} — ${ch.title}`, body));
    chapterMeta.push({
      id,
      href,
      label: `Chapitre ${ch.chapter_number} — ${ch.title}`,
      number: ch.chapter_number,
    });
  }

  // 7. Table des matières EPUB 3 (nav.xhtml)
  const navItems = chapterMeta
    .map((m) => `        <li><a href="${m.href}">${escapeXml(m.label)}</a></li>`)
    .join('\n');
  zip.file(
    'OEBPS/nav.xhtml',
    wrapXhtml(
      'Sommaire',
      `<nav epub:type="toc" id="toc">
  <h1 class="chapter-title">Sommaire</h1>
  <ol>
    <li><a href="titlepage.xhtml">${escapeXml(book.title)}</a></li>
${navItems}
  </ol>
</nav>`,
    ),
  );

  // 8. Fallback EPUB 2 (toc.ncx)
  const uid = `urn:uuid:${book.id || book.slug}`;
  const ncxNavPoints = [
    `    <navPoint id="np-title" playOrder="1">
      <navLabel><text>${escapeXml(book.title)}</text></navLabel>
      <content src="titlepage.xhtml" />
    </navPoint>`,
    ...chapterMeta.map(
      (m, idx) => `    <navPoint id="np-${m.id}" playOrder="${idx + 2}">
      <navLabel><text>${escapeXml(m.label)}</text></navLabel>
      <content src="${m.href}" />
    </navPoint>`,
    ),
  ].join('\n');
  zip.file(
    'OEBPS/toc.ncx',
    `<?xml version="1.0" encoding="UTF-8"?>
<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1">
  <head>
    <meta name="dtb:uid" content="${escapeXml(uid)}" />
  </head>
  <docTitle><text>${escapeXml(book.title)}</text></docTitle>
  <navMap>
${ncxNavPoints}
  </navMap>
</ncx>`,
  );

  // 9. Package document (content.opf)
  const modified = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
  const manifestItems = [
    '    <item id="styles" href="styles.css" media-type="text/css" />',
    `    <item id="cover-image" href="${coverFilename}" media-type="${coverMime}" properties="cover-image" />`,
    '    <item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav" />',
    '    <item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml" />',
    '    <item id="titlepage" href="titlepage.xhtml" media-type="application/xhtml+xml" />',
    ...chapterMeta.map(
      (m) => `    <item id="${m.id}" href="${m.href}" media-type="application/xhtml+xml" />`,
    ),
  ].join('\n');

  const spineItems = [
    '    <itemref idref="titlepage" />',
    '    <itemref idref="nav" />',
    ...chapterMeta.map((m) => `    <itemref idref="${m.id}" />`),
  ].join('\n');

  zip.file(
    'OEBPS/content.opf',
    `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="bookid" xml:lang="fr">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:identifier id="bookid">${escapeXml(uid)}</dc:identifier>
    <dc:title>${escapeXml(book.title)}</dc:title>
    <dc:language>fr</dc:language>
    <dc:creator>${escapeXml(book.author_name || 'Chronique JDR')}</dc:creator>
    ${book.synopsis ? `<dc:description>${escapeXml(book.synopsis)}</dc:description>` : ''}
    <meta property="dcterms:modified">${modified}</meta>
    <meta name="cover" content="cover-image" />
  </metadata>
  <manifest>
${manifestItems}
  </manifest>
  <spine toc="ncx">
${spineItems}
  </spine>
</package>`,
  );

  return zip.generateAsync({
    type: 'blob',
    mimeType: 'application/epub+zip',
  });
}

export async function downloadChronicleEpub(
  book: ChronicleBook,
  chapters: ChronicleChapter[],
): Promise<void> {
  const blob = await buildChronicleEpubBlob(book, chapters);
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${book.slug || 'chronique'}.epub`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}
