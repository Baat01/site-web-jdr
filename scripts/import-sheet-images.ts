import path from 'node:path';
import dotenv from 'dotenv';
import { createClient } from '@supabase/supabase-js';
import fs from 'node:fs';
import { findMarkdownPath, parseNpcs, parseStudents, parseTop10, slugify } from './parse-markdown';
import {
  buildPortraitMapFromLocalAndSheet,
  downloadRemoteImage,
  ensureLocalPortraitsWebp,
  findSheetHtml,
  getPublicAliases,
  GM_ONLY_ALIASES,
  HOTLINK_SUSPECT_HOSTS,
  normalizeCharacterName,
  optimizeBufferToWebp,
  parseSheetEntries,
  PUBLIC_PORTRAITS_DIR,
  resolvePortraitForName,
} from './portrait-utils';

dotenv.config({ path: path.resolve('.env.local') });
dotenv.config({ path: path.resolve('.env') });

const isDryRun = process.argv.includes('--dry-run');
const isLocalOnly = process.argv.includes('--local-only');
const cacheBlocked = process.argv.includes('--cache-blocked');
const cacheAllRemote = process.argv.includes('--cache-all');
const force = process.argv.includes('--force');

async function main() {
  const { htmlPath, baseDir } = findSheetHtml();
  const entries = parseSheetEntries(htmlPath, baseDir);

  const countOriginal = entries.filter((e) => e.sourceType === 'original').length;
  const countUrl = entries.filter((e) => e.sourceType === 'url').length;
  const countMissing = entries.filter((e) => e.sourceType === 'missing').length;

  console.log(`Source Google Sheet HTML : ${htmlPath}`);
  console.log(
    `Entrées trouvées : ${entries.length} (locales/original: ${countOriginal}, URLs web: ${countUrl}, sans image: ${countMissing})`,
  );

  if (!isDryRun) {
    const localStats = await ensureLocalPortraitsWebp(entries, {
      force,
      cacheBlocked,
      cacheAllRemote,
    });
    console.log('\n=== GÉNÉRATION WEBP LOCALE (public/images/portraits/) ===');
    console.log({
      convertedLocal: localStats.convertedLocal,
      skippedLocal: localStats.skippedLocal,
      cachedRemote: localStats.cachedRemote,
      externalFallback: localStats.externalFallback,
      totalMB: Number((localStats.totalBytesLocal / (1024 * 1024)).toFixed(2)),
    });
  }

  const portraitMap = buildPortraitMapFromLocalAndSheet(entries, { includeGmAliases: true });

  const mdPath = findMarkdownPath();
  const students = parseStudents(mdPath);
  const top10 = parseTop10(mdPath);
  const npcs = parseNpcs(mdPath, students, top10);

  const matchedStudents = students.filter((s) => resolvePortraitForName(s.name, portraitMap));
  const unmatchedStudents = students.filter((s) => !resolvePortraitForName(s.name, portraitMap));
  const matchedNpcs = npcs.filter((n) => resolvePortraitForName(n.name, portraitMap));
  const unmatchedNpcs = npcs.filter((n) => !resolvePortraitForName(n.name, portraitMap));

  console.log('\n=== RÉSULTATS DU MATCHING ===');
  console.log(`Élèves associés : ${matchedStudents.length} / ${students.length}`);
  console.log(
    'Élèves sans portrait :',
    unmatchedStudents.length ? unmatchedStudents.map((s) => s.name) : 'Aucun !',
  );
  console.log(`PNJ associés : ${matchedNpcs.length} / ${npcs.length}`);
  console.log(
    `PNJ sans portrait (${unmatchedNpcs.length}) :`,
    unmatchedNpcs.map((n) => n.name).join(', '),
  );

  const missingNames = entries.filter((e) => e.sourceType === 'missing').map((e) => e.displayName);
  if (missingNames.length > 0) {
    console.log('Lignes sans image dans le Sheet :', missingNames);
  }

  if (isDryRun || isLocalOnly) {
    console.log(
      `\nMode ${isDryRun ? '--dry-run' : '--local-only'} terminé : aucun upload ni écriture Supabase effectué.`,
    );
    return;
  }

  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceRoleKey) {
    console.error(
      'Erreur : SUPABASE_URL (ou VITE_SUPABASE_URL) et SUPABASE_SERVICE_ROLE_KEY sont requis pour uploader sur Supabase.',
    );
    process.exit(1);
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  let uploadedLocal = 0;
  let uploadedRemote = 0;
  let fallbackUrl = 0;
  let failed = 0;

  const registryRows: {
    normalized_name: string;
    display_name: string;
    image_url: string;
    source_type: 'url' | 'original';
  }[] = [];

  for (const entry of entries) {
    if (entry.sourceType === 'missing') continue;
    const slug = slugify(entry.displayName) || `portrait-${Date.now()}`;
    const objectPath = `portraits/${slug}.webp`;
    const localWebpPath = path.join(PUBLIC_PORTRAITS_DIR, `${slug}.webp`);
    let finalUrl: string | null = null;
    const finalSourceType: 'url' | 'original' = entry.sourceType;

    try {
      if (fs.existsSync(localWebpPath)) {
        const webpBuf = fs.readFileSync(localWebpPath);
        const { error: upErr } = await supabase.storage
          .from('jdr-media')
          .upload(objectPath, webpBuf, {
            contentType: 'image/webp',
            cacheControl: '86400',
            upsert: true,
          });
        if (upErr) throw upErr;
        finalUrl = supabase.storage.from('jdr-media').getPublicUrl(objectPath).data.publicUrl;
        if (entry.sourceType === 'original') uploadedLocal++;
        else uploadedRemote++;
      } else if (entry.remoteUrl) {
        let host = '';
        try {
          host = new URL(entry.remoteUrl).hostname;
        } catch {
          host = '';
        }
        if (cacheBlocked || cacheAllRemote || HOTLINK_SUSPECT_HOSTS.has(host)) {
          const downloaded = await downloadRemoteImage(entry.remoteUrl);
          if (downloaded) {
            const webpBuf = await optimizeBufferToWebp(downloaded);
            const { error: upErr } = await supabase.storage
              .from('jdr-media')
              .upload(objectPath, webpBuf, {
                contentType: 'image/webp',
                cacheControl: '86400',
                upsert: true,
              });
            if (!upErr) {
              finalUrl = supabase.storage.from('jdr-media').getPublicUrl(objectPath).data.publicUrl;
              uploadedRemote++;
            }
          }
        }
        if (!finalUrl) {
          finalUrl = entry.remoteUrl;
          fallbackUrl++;
        }
      }
    } catch (err) {
      if (entry.remoteUrl) {
        finalUrl = entry.remoteUrl;
        fallbackUrl++;
      } else {
        failed++;
        console.warn(`[WARN] ${entry.displayName} :`, err instanceof Error ? err.message : err);
      }
    }

    if (finalUrl) {
      registryRows.push({
        normalized_name: entry.normalizedName,
        display_name: entry.displayName,
        image_url: finalUrl,
        source_type: finalSourceType,
      });

      const aliases = [
        ...getPublicAliases(entry.normalizedName),
        ...(GM_ONLY_ALIASES[entry.normalizedName] || []),
      ];
      for (const alias of aliases) {
        registryRows.push({
          normalized_name: normalizeCharacterName(alias),
          display_name: alias,
          image_url: finalUrl,
          source_type: finalSourceType,
        });
      }
    }
  }

  const deduped = [...new Map(registryRows.map((r) => [r.normalized_name, r])).values()];
  const { error: regErr } = await supabase
    .from('character_image_registry')
    .upsert(deduped, { onConflict: 'normalized_name' });
  if (regErr) throw regErr;

  console.log('\n=== RÉSUMÉ UPLOAD SUPABASE ===');
  console.log({
    uploadedLocal,
    uploadedRemote,
    fallbackUrl,
    failed,
    registryEntries: deduped.length,
  });

  const urlByNorm = new Map(deduped.map((r) => [r.normalized_name, r.image_url]));

  const { data: dbStudents } = await supabase
    .from('students')
    .select('id, name, avatar_url')
    .is('avatar_url', null);

  let updatedStudents = 0;
  for (const stu of dbStudents ?? []) {
    const img = resolvePortraitForName(stu.name as string, urlByNorm, { includeGmAliases: true });
    if (img) {
      const { error } = await supabase
        .from('students')
        .update({ avatar_url: img })
        .eq('id', stu.id as string);
      if (!error) updatedStudents++;
    }
  }

  const { data: dbNpcs } = await supabase
    .from('npcs')
    .select('id, name, avatar_url')
    .is('avatar_url', null);

  let updatedNpcs = 0;
  for (const npc of dbNpcs ?? []) {
    const img = resolvePortraitForName(npc.name as string, urlByNorm, { includeGmAliases: true });
    if (img) {
      const { error } = await supabase
        .from('npcs')
        .update({ avatar_url: img })
        .eq('id', npc.id as string);
      if (!error) updatedNpcs++;
    }
  }

  const { data: dbTp } = await supabase
    .from('tournament_participants')
    .select('id, display_name, avatar_url')
    .is('avatar_url', null);

  let updatedTp = 0;
  for (const tp of dbTp ?? []) {
    const img = resolvePortraitForName(tp.display_name as string, urlByNorm, {
      includeGmAliases: true,
    });
    if (img) {
      const { error } = await supabase
        .from('tournament_participants')
        .update({ avatar_url: img })
        .eq('id', tp.id as string);
      if (!error) updatedTp++;
    }
  }

  console.log(
    `[OK] Portraits auto-associés : ${updatedStudents} élèves, ${updatedNpcs} PNJ, ${updatedTp} participants tournois.`,
  );
}

main().catch((err) => {
  console.error('Échec import-sheet-images :', err);
  process.exit(1);
});
