import path from 'node:path';
import dotenv from 'dotenv';
import { createClient } from '@supabase/supabase-js';
import { DEFAULT_PLAYER_AUTH_KEY, PLAYER_ACCOUNTS } from '../src/lib/playerAccounts';
import { findMarkdownPath, parseStudents } from './parse-markdown';

dotenv.config({ path: path.resolve('.env.local') });
dotenv.config({ path: path.resolve('.env') });

const isDryRun = process.argv.includes('--dry-run');

export const ILLISIO_BINGO_BOOK_META = {
  title: "Bingo Book d'Illisio",
  description:
    "Hors mes compagnons de base que vous connaissez.\nPour le moment c'est ce que j'ai. Des questions ?",
  is_shared: false,
};

export interface IllisioEntryDef {
  title: string;
  studentMatchSlugs: string[];
  studentDisplayHint: string;
  threat_level: 'Inconnu' | 'Faible' | 'Modéré' | 'Élevé' | 'Critique' | 'Calamité';
  tags: string[];
  content: string;
}

export const ILLISIO_BINGO_ENTRIES: IllisioEntryDef[] = [
  {
    title: 'Admond',
    studentMatchSlugs: ['admond-traphine', 'admon-traphine'],
    studentDisplayHint: 'Admond Traphine',
    threat_level: 'Élevé',
    tags: ['Classe A', 'Feu', 'Potentiel élevé'],
    content:
      "Potentiel apôtre du dieu du feu ou un dieu en lien au feu. Une bonne compréhension de ce qui se passe autour et magique. Son problème c'est qu'il n'utilise qu'une technique mais il va surement essayer de devenir plus fort après l'attaque et si mes théories sont bonnes il à un fort potentiel.",
  },
  {
    title: 'Stath',
    studentMatchSlugs: ['stath'],
    studentDisplayHint: 'Stath',
    threat_level: 'Élevé',
    tags: ['Duo avec Etsuko', 'Classe A', 'Armes'],
    content:
      "Stath et Etsuko : Je les mets ensemble parce que les deux ont un bon potentiel de combat et un bon niveau avec leurs armes mais je n'ai pas assez de données sur eux. Et Stath a l'air d'avoir de la fierté donc surement une possibilité de progression.",
  },
  {
    title: 'Etsuko',
    studentMatchSlugs: ['etsuko'],
    studentDisplayHint: 'Etsuko',
    threat_level: 'Élevé',
    tags: ['Duo avec Stath', 'Classe A', 'Armes'],
    content:
      "Stath et Etsuko : Je les mets ensemble parce que les deux ont un bon potentiel de combat et un bon niveau avec leurs armes mais je n'ai pas assez de données sur eux. Et Stath a l'air d'avoir de la fierté donc surement une possibilité de progression.",
  },
  {
    title: 'Isana',
    studentMatchSlugs: ['isana', 'isariel'],
    studentDisplayHint: 'Isana',
    threat_level: 'Critique',
    tags: ['Classe K', 'Sang', 'Suspect vampire'],
    content:
      "Je suis sûr à 95% que c'est un apôtre d'un dieu lié au sang. Il n'est pas humain mais je ne sais pas vraiment ce qu'il est, peut-être un vampire. Je l'ai vu faire une sorte de cocon de sang et s'occuper seul d'une bonne partie du groupe pendant le combat interclasse.",
  },
  {
    title: 'Midori',
    studentMatchSlugs: ['midori'],
    studentDisplayHint: 'Midori',
    threat_level: 'Critique',
    tags: ['Classe K', 'Glace'],
    content:
      "Dieu de la glace. Plus forte que Stath. Elle a fait une attaque qui s'est annulé avec la plus grosse attaque de Gojelion. Son seul problème est son manque d'ambition mais si son ambition arrive alors je pense qu'elle pourra devenir très puissante.",
  },
  {
    title: 'Yugo',
    studentMatchSlugs: ['yugo'],
    studentDisplayHint: 'Yugo',
    threat_level: 'Élevé',
    tags: ['Classe J', 'Apôtre'],
    content:
      "Je ne pense pas avoir grand chose à dire, vous le connaissez surement mieux que moi mais comme c'est un apôtre il a forcément un grand potentiel.",
  },
  {
    title: 'Gojelion',
    studentMatchSlugs: ['gojelion'],
    studentDisplayHint: 'Gojelion',
    threat_level: 'Critique',
    tags: ['Classe J', 'Mathématiques', 'Top 1'],
    content:
      "Dieu des mathématiques. Il peut créer une barrière autour de lui qui permet de créer une distance infinie entre les attaques et lui, dans le pire des cas c'est une réduction de vitesse et donc de dégâts. Sa plus grosse attaque a l'air d'être une fusion d'énergie qui repousse et d'énergie qui attire. Je suppose que la combinaison des deux créer une énergie spécifique qu'il peut manipuler. Et il est fou donc il va surement devenir plus puissant, surtout après qu'on l'ait battu.",
  },
  {
    title: 'Yuron',
    studentMatchSlugs: ['yuron'],
    studentDisplayHint: 'Yuron',
    threat_level: 'Élevé',
    tags: ['Classe T', 'Lumière / Dimensions'],
    content:
      "Je n'ai pas d'informations précises mais ça à l'air d'avoir un lien avec la lumière, la perception ou les dimensions. Peu importe ce que c'est ça avait l'air très fort, je vais faire plus de recherches sur lui.",
  },
  {
    title: 'Tobi',
    studentMatchSlugs: ['tobi'],
    studentDisplayHint: 'Tobi',
    threat_level: 'Élevé',
    tags: ['Classe P', 'Force brute'],
    content:
      "Son dieu lui permet d'améliorer sa puissance et de modifier son corps. C'est peut-être l'élève qui a le plus de force brute. Il est très fort et il a quelque chose à protéger, une enfant avec lui, donc il veut devenir plus puissant pour la protéger.",
  },
];

function normName(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

async function main() {
  const technicalPassword =
    (process.env.VITE_PLAYER_AUTH_KEY && process.env.VITE_PLAYER_AUTH_KEY.trim()) ||
    DEFAULT_PLAYER_AUTH_KEY;

  console.log('=== SEED JOUEURS (Illisio, Kayn, Lios) & BINGO BOOK D’ILLISIO ===');
  console.log(`Mode : ${isDryRun ? 'DRY-RUN (aucune écriture)' : 'LIVE SUPABASE'}`);
  console.log(
    `Clé technique joueurs : ${process.env.VITE_PLAYER_AUTH_KEY ? 'VITE_PLAYER_AUTH_KEY (.env)' : 'valeur par défaut documentée'}`,
  );

  console.log('\n--- 1. Comptes joueurs prévus (connexion sans mot de passe côté UI) ---');
  for (const acc of PLAYER_ACCOUNTS) {
    console.log(
      `  - ${acc.username} <${acc.email}> | role=USER | can_edit_bingo_book=${acc.canEditBingoBook}`,
    );
  }

  if (isDryRun) {
    const parsedStudents = parseStudents(findMarkdownPath());
    console.log("\n--- 2. Résolution des 9 élèves du Bingo Book d'Illisio (dry-run) ---");
    let missing = 0;
    for (const [idx, entry] of ILLISIO_BINGO_ENTRIES.entries()) {
      const hit =
        parsedStudents.find((s) => entry.studentMatchSlugs.includes(s.slug)) ??
        parsedStudents.find((s) => normName(s.name) === normName(entry.studentDisplayHint));
      if (!hit) {
        console.error(`  [ERREUR] #${idx + 1} ${entry.title} (${entry.studentDisplayHint}) : INTROUVABLE !`);
        missing++;
      } else {
        console.log(
          `  [OK] #${idx + 1} ${entry.title} -> ${hit.name} (slug=${hit.slug}, rang=${hit.rank ?? 'N/C'}, ${hit.school_class})`,
        );
      }
    }
    if (missing > 0) {
      throw new Error(`${missing} élève(s) introuvable(s) pour le Bingo Book d'Illisio.`);
    }
    console.log(`\nBingo Book : "${ILLISIO_BINGO_BOOK_META.title}" (is_shared=${ILLISIO_BINGO_BOOK_META.is_shared}, owner=Illisio)`);
    console.log('Note anti-spoiler : students.deity et les données existantes NE SONT PAS modifiés.');
    console.log('Mode --dry-run terminé : aucune écriture Supabase effectuée.');
    return;
  }

  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceRoleKey) {
    console.error(
      'Erreur : SUPABASE_URL (ou VITE_SUPABASE_URL) et SUPABASE_SERVICE_ROLE_KEY sont requis.',
    );
    process.exit(1);
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // 1. Créer / mettre à jour les 3 comptes joueurs Supabase Auth
  const { data: listed, error: listErr } = await supabase.auth.admin.listUsers({
    page: 1,
    perPage: 1000,
  });
  if (listErr) throw listErr;
  const existingUsers = listed?.users ?? [];
  const userIdsByKey = new Map<string, string>();

  for (const acc of PLAYER_ACCOUNTS) {
    const existing = existingUsers.find((u) => u.email?.toLowerCase() === acc.email.toLowerCase());
    let userId: string;

    if (existing) {
      const { error: updErr } = await supabase.auth.admin.updateUserById(existing.id, {
        password: technicalPassword,
        email_confirm: true,
        user_metadata: { ...(existing.user_metadata ?? {}), username: acc.username },
      });
      if (updErr) throw updErr;
      userId = existing.id;
      console.log(`[UPDATE] Compte Auth ${acc.username} (${acc.email}) mis à jour.`);
    } else {
      const { data: created, error: createErr } = await supabase.auth.admin.createUser({
        email: acc.email,
        password: technicalPassword,
        email_confirm: true,
        user_metadata: { username: acc.username },
      });
      if (createErr || !created.user) throw createErr || new Error(`Échec création ${acc.username}`);
      userId = created.user.id;
      console.log(`[CREATE] Compte Auth ${acc.username} (${acc.email}) créé (confirmé).`);
    }

    // Ne jamais écraser un compte ADMIN si jamais il partageait un ID
    const { data: curProfile } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', userId)
      .maybeSingle();
    if (curProfile?.role === 'ADMIN') {
      throw new Error(`Sécurité : le profil ${userId} est déjà ADMIN, abandon.`);
    }

    const { error: profErr } = await supabase.from('profiles').upsert(
      {
        id: userId,
        username: acc.username,
        role: 'USER',
        can_edit_bingo_book: acc.canEditBingoBook,
      },
      { onConflict: 'id' },
    );
    if (profErr) throw profErr;

    userIdsByKey.set(acc.key, userId);
  }

  const illisioId = userIdsByKey.get('illisio');
  if (!illisioId) throw new Error('ID du compte Illisio introuvable.');

  // 2. Créer (ou réutiliser sans écraser) le Bingo Book privé d'Illisio
  const { data: existingBooks, error: bookFetchErr } = await supabase
    .from('bingo_books')
    .select('id, title, is_shared')
    .eq('owner_id', illisioId);
  if (bookFetchErr) throw bookFetchErr;

  let illisioBookId = existingBooks?.[0]?.id ?? null;
  if (!illisioBookId) {
    const { data: createdBook, error: bookCreateErr } = await supabase
      .from('bingo_books')
      .insert({
        owner_id: illisioId,
        title: ILLISIO_BINGO_BOOK_META.title,
        description: ILLISIO_BINGO_BOOK_META.description,
        is_shared: ILLISIO_BINGO_BOOK_META.is_shared,
      })
      .select('id')
      .single();
    if (bookCreateErr || !createdBook) throw bookCreateErr || new Error('Échec création Bingo Book.');
    illisioBookId = createdBook.id;
    console.log(`[CREATE] Bingo Book privé créé pour Illisio (id=${illisioBookId}, is_shared=false).`);
  } else {
    console.log(`[SKIP] Bingo Book d'Illisio déjà présent (id=${illisioBookId}) — non écrasé.`);
  }

  // 3. Résoudre les 9 élèves dans public.students & insérer les entrées manquantes
  const { data: dbStudents, error: stuErr } = await supabase
    .from('students')
    .select('id, slug, name, rank, school_class');
  if (stuErr) throw stuErr;
  const studentsList = dbStudents ?? [];

  const { data: existingEntries, error: entryFetchErr } = await supabase
    .from('codex_entries')
    .select('id, title, student_id')
    .eq('bingo_book_id', illisioBookId);
  if (entryFetchErr) throw entryFetchErr;
  const curEntries = existingEntries ?? [];

  let insertedCount = 0;
  let skippedCount = 0;

  console.log("\n--- Résolution & insertion des 9 fiches du Bingo Book d'Illisio ---");
  for (const entry of ILLISIO_BINGO_ENTRIES) {
    const stu =
      studentsList.find((s) => entry.studentMatchSlugs.includes(s.slug)) ??
      studentsList.find((s) => normName(s.name) === normName(entry.studentDisplayHint));
    if (!stu) {
      throw new Error(`Élève introuvable en base pour "${entry.title}" (${entry.studentDisplayHint}).`);
    }

    const alreadyExists = curEntries.some(
      (e) => e.student_id === stu.id || normName(e.title) === normName(entry.title),
    );
    if (alreadyExists) {
      console.log(`  [SKIP] ${entry.title} -> ${stu.name} (id=${stu.id}) déjà présent.`);
      skippedCount++;
      continue;
    }

    const { error: insErr } = await supabase.from('codex_entries').insert({
      bingo_book_id: illisioBookId,
      title: entry.title,
      category: 'bingo_book',
      content: entry.content,
      threat_level: entry.threat_level,
      tags: entry.tags,
      // visibility='shared' à l'intérieur d'un Bingo Book privé (is_shared=false) :
      // invisible aux autres joueurs tant qu'Illisio ne partage pas son carnet !
      visibility: 'shared',
      student_id: stu.id,
      npc_id: null,
      power_rank: null,
      image_url: null,
      author_id: illisioId,
    });
    if (insErr) throw insErr;

    console.log(`  [CREATE] ${entry.title} -> ${stu.name} (id=${stu.id}, rang=${stu.rank ?? 'N/C'}).`);
    insertedCount++;
  }

  console.log(
    `\nTerminé : 3 comptes joueurs prêts, Bingo Book d'Illisio = +${insertedCount} entrées créées (${skippedCount} déjà présentes, 0 écrasement).`,
  );
}

main().catch((err) => {
  console.error('Échec seed-players :', err);
  process.exit(1);
});
