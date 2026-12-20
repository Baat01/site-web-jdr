import fs from 'node:fs';
import path from 'node:path';
import {
  buildTournamentsSeedData,
  findMarkdownPath,
  parseStudents,
  parseTop10,
} from './parse-markdown';
import {
  buildPortraitMapFromLocalAndSheet,
  parseSheetEntries,
  resolvePortraitForName,
} from './portrait-utils';

// Mots-clés et secrets MJ STRICTEMENT interdits PARTOUT dans previewData.ts (public ET privé joueur)
const STRICT_GM_SECRET_PATTERNS = [
  /Ran Bellenephia/i,
  /Asmodeus/i,
  /Sessh[oō]maru/i,
  /Yhwach/i,
  /Ywach/i,
  /Zeno Zoldyck/i,
  /faire tomber l[’']académie/i,
  /boucle temporelle/i,
  /secrètement un tyran/i,
  /ligne temporelle/i,
  /Dieu des mathématiques/i,
  /Dieu du feu/i,
  /Déesse de la beauté/i,
  /Dieu des âmes/i,
  /Dieu des marionnettes/i,
  /entropie calculée/i,
  /Shadow Garden/i,
  /Gabriel Leukos/i,
  /Souffle Divin/i,
  /\bYuriko\b/i,
  /\bNoé\b/i,
  /\bMinoru\b/i,
  /\bDuskaran\b/i,
  /\bNiacula\b/i,
  /\bAzael\b/i,
  /\bSeren\b/i,
  /\bThorsfin\b/i,
  /usurp/i,
  /Rang réel\s*:\s*#?0/i,
  /chute de Capjeras/i,
  /sauva jadis le directeur/i,
  /chaînes visibles/i,
  /bibliothèque vivante/i,
  /Illisio Leukos/i,
  /Mi-Gobelin/i,
  /Mi-Aasimar/i,
  /Cassiop[eé]e/i,
  /disparu de chez elle/i,
  /traque.{0,15}sans rel[aâ]che/i,
  /premier ministre|1er ministre/i,
  /afficher ma bague/i,
];

// Motifs réservés aux joueurs ciblés (interdits dans les données publiques visibilité=tous)
const PUBLIC_ONLY_FORBIDDEN_PATTERNS = [
  /Mr\. Penguin/i,
  /Tarot Club/i,
  /Je prenais sa place/i,
  /Rael Leukos/i,
  /Kim Nak-Oh/i,
];

function makeMatch(
  id: string,
  tournamentId: string,
  roundNumber: number,
  matchNumber: number,
  opts: {
    round_label?: string | null;
    participant_a_id?: string | null;
    participant_b_id?: string | null;
    winner_id?: string | null;
    score_a?: number | null;
    score_b?: number | null;
    status?: 'pending' | 'completed' | 'forfeit' | 'double_forfeit';
    forfeit_side?: 'a' | 'b' | 'both' | null;
    match_note?: string | null;
  } = {},
) {
  return {
    id,
    tournament_id: tournamentId,
    round_number: roundNumber,
    match_number: matchNumber,
    round_label: opts.round_label ?? null,
    participant_a_id: opts.participant_a_id ?? null,
    participant_b_id: opts.participant_b_id ?? null,
    winner_id: opts.winner_id ?? null,
    score_a: opts.score_a ?? null,
    score_b: opts.score_b ?? null,
    status: opts.status ?? (opts.winner_id ? 'completed' : 'pending'),
    forfeit_side: opts.forfeit_side ?? null,
    match_note: opts.match_note ?? null,
    updated_at: '2026-01-01T00:00:00.000Z',
  };
}

function main() {
  const mdPath = findMarkdownPath();
  const students = parseStudents(mdPath);
  const top10 = parseTop10(mdPath);
  const tournamentsSeed = buildTournamentsSeedData(students);

  // Résolution des portraits (zéro alias secret MJ !)
  const sheetEntries = parseSheetEntries();
  const portraitMap = buildPortraitMapFromLocalAndSheet(sheetEntries, { includeGmAliases: false });
  const getPortrait = (name: string) =>
    resolvePortraitForName(name, portraitMap, { includeGmAliases: false });

  const publicStudentSummaryMap: Record<string, string> = {
    'admond-traphine':
      'Tête de la Classe A (#2), réputé pour sa redoutable magie de feu démontrée lors du tournoi interne. Absent lors de sa demi-finale contre Reinhold (Classe A vs K), il a été la cible principale de l’assaut nocturne de la Classe J sur les dortoirs.',
    stath:
      'Quatrième prince du royaume de Krirjas et frère jumeau de Midori. Vainqueur du Tournoi de la Classe A face à Kath ; croisé également en ville et au Banquet d’Ostraelys.',
    kath: 'Élève de la Classe A ayant surpris toute la promotion en se hissant jusqu’en finale du Tournoi de la Classe A face au prince Stath (2e place).',
    alexander:
      'Camarade de la Classe A (ex-æquo #61 avec Strix) et petit frère adoptif de Lios. D’un tempérament spontané et loyal, il n’a gardé aucun souvenir de son passage à l’Éveil.',
    strix: 'Élève de la Classe A (ex-æquo #61 avec Alexander), qualifié dans le Top 8 de la Classe A.',
    sharalei:
      'Élève de la Classe A, fille adoptive de la professeure Herma Kursk et sœur de Taelith (Classe K). Elle a donné l’alerte dans les dortoirs en arrivant blessée au début de l’assaut de la Classe J.',
    'shioh-aon':
      'Camarade de la Classe A connu pour ne pas posséder de divinité. Retrouvé par le groupe dans le quartier des artisans de la capitale lors de leur première sortie libre.',
    midori:
      'Princesse du royaume de Krirjas et sœur jumelle aînée de Stath, membre du Top 4 de la Classe K (#6). Aperçue au tournoi Classe A vs K et au Banquet d’Ostraelys.',
    reinhold:
      'Membre majeur de la Classe K (#11), issu de la branche extérieure de la famille Leukos. A déclaré forfait lors de sa demi-finale du tournoi Classe A vs K contre Admond (absent).',
    taelith:
      'Élève de la Classe K (#14) et sœur de Sharalei. Rencontrée en ville lors du week-end précédant le clash Classe A vs Classe K.',
    yuuki:
      'Élève de la Classe K (#39) et fils des cuisiniers de l’académie (Shosuke et Tamera). S’est excusé auprès du groupe pour l’attitude de certains camarades de sa classe.',
    raelyn: 'Élève de la Classe K (#100) ayant remplacé Isana au pied levé lors du tournoi Classe A vs Classe K.',
    isana:
      'Tête d’affiche de la Classe K qui serait apparemment tout en haut de la promo. Absent pour cause de maladie lors du tournoi Classe A vs Classe K, il a été aperçu au Banquet d’Ostraelys.',
    gojelion:
      '1er au classement (#1, Classe J), jeune homme aux cheveux blancs et lunettes noires. A neutralisé un groupe entier d’élèves sans effort et mené le trio avancé lors de l’assaut de la Classe J.',
    yugo: 'Élève de la Classe J (#92) impliqué dans l’assaut des dortoirs de la Classe A contre Admond, paraissant alors sous influence et en lutte contre lui-même.',
    caelis:
      'Membre du trio avancé de la Classe J ayant affronté le groupe dans la forêt lors de l’assaut des dortoirs, utilisant des pièges d’ombre.',
    nohara:
      'Membre du trio avancé de la Classe J ayant affronté le groupe dans la forêt lors de l’assaut des dortoirs, capable de relier deux adversaires entre eux par résonance.',
    etsuko:
      'Camarade de la Classe A (#101), combattante maniant les armes avec précision, qualifiée dans la classe des protagonistes.',
    kayn: 'Élève de la Classe A (#40) et vainqueur du tournoi Classe A vs Classe K à l’issue d’une finale interrompue. A participé à la défense lors de l’assaut de la Classe J et à la sécurité du Banquet d’Ostraelys.',
    lios: 'Élève de la Classe A (#105) et grand frère adoptif d’Alexander. A déjoué tous les pronostics en décrochant la 3e place au Tournoi de la Classe A et a participé à la défense contre la Classe J et au Banquet d’Ostraelys.',
    illisio: 'Élève arrivé en cours d’année de la Classe A.',
  };

  const publicStudents = students.map((s, idx) => ({
    id: `preview-student-${idx + 1}`,
    slug: s.slug,
    name: s.name,
    rank: s.rank,
    initial_score: s.initial_score,
    school_class: s.school_class,
    race: s.race,
    race_confirmed: s.race_confirmed,
    deity: null,
    deity_tier: null,
    deity_confirmed: false,
    role_title: s.role_title,
    summary: publicStudentSummaryMap[s.slug] ?? null,
    player_notes: null,
    backstory: null,
    personality: null,
    abilities: null,
    stats: {},
    tags: s.tags,
    avatar_url: getPortrait(s.name),
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-01-01T00:00:00.000Z',
  }));

  const studentIdBySlug = new Map(publicStudents.map((s) => [s.slug, s.id]));
  const studentBySlug = new Map(publicStudents.map((s) => [s.slug, s]));
  const findStudentId = (slug: string) =>
    studentIdBySlug.get(slug) ?? publicStudents[0]?.id ?? 'preview-student-1';

  const publicTop10 = top10.map((p) => ({
    rank: p.rank,
    slug: p.slug,
    title: p.title,
    name: p.name,
    epithet: p.epithet,
    race: p.race,
    affiliation: p.affiliation,
    public_lore: p.public_lore,
    revealed_lore: p.revealed_lore,
    logo_path: p.logo_path,
    silhouette_path: p.silhouette_path,
    illustration_path: p.illustration_path,
    custom_image_url: null,
    is_revealed: p.rank === 1,
    updated_at: '2026-01-01T00:00:00.000Z',
  }));

  const mkNpc = (
    id: string,
    slug: string,
    name: string,
    category: string,
    role_title: string | null,
    affiliation: string | null,
    public_summary: string,
    is_revealed: boolean,
    revealed_to_user_ids: string[] = [],
  ) => ({
    id,
    slug,
    name,
    category,
    role_title,
    affiliation,
    race: null,
    race_confirmed: false,
    status: 'Vivant' as const,
    avatar_url: getPortrait(name),
    public_summary,
    player_notes: null,
    is_revealed,
    revealed_to_user_ids,
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-01-01T00:00:00.000Z',
  });

  const previewNpcs = [
    // Publics (visibles par tous)
    mkNpc('preview-npc-1', 'xavier-dravosk', 'Xavier Dravosk', 'Shining Diamond (Staff)', 'Directeur de l’Académie', 'Académie Shining Diamond', 'Fondateur et directeur de l’Académie Shining Diamond depuis environ 80 ans. Figure respectée qui supervise notamment les grands tournois et la sécurité de l’établissement.', true),
    mkNpc('preview-npc-2', 'bisec', 'Bisec', 'Shining Diamond (Staff)', 'Professeur Responsable', 'Académie Shining Diamond', 'Professeur responsable de la Classe A. Il encadre la classe, a annoncé le tournoi Classe A vs K et a indiqué aux élèves l’ouverture de la Guilde des Aventuriers et les entretiens de la Police Internationale.', true),
    mkNpc('preview-npc-3', 'herma-kursk', 'Herma Kursk', 'Shining Diamond (Staff)', 'Professeure de duel magique', 'Académie Shining Diamond', 'Professeure référente de duel magique à Shining Diamond, réputée exigeante lors des entraînements pratiques.', true),
    mkNpc('preview-npc-4', 'shosuke', 'Shosuke', 'Shining Diamond (Staff)', 'Chef cuisinier', 'Académie Shining Diamond', 'Chef cuisinier de la cantine de Shining Diamond, époux de Tamera et père de Yuuki (Classe K).', true),
    mkNpc('preview-npc-5', 'hamish', 'Hamish', 'Shining Diamond (Staff)', 'Bibliothécaire', 'Académie Shining Diamond', 'Bibliothécaire de l’Académie Shining Diamond.', true),
    mkNpc('preview-npc-7', 'okada', 'Okada', 'Shining Diamond (Staff)', 'Professeur de métaphysique', 'Académie Shining Diamond', 'Professeur référent de métaphysique à Shining Diamond. Présent dès l’Éveil et aux débats sur la hiérarchie des dieux, il s’est montré attentif à la progression des élèves de la Classe A.', true),
    mkNpc('preview-npc-8', 'helene', 'Hélène', 'Shining Diamond (Staff)', 'Professeure de combat', 'Académie Shining Diamond', 'Nouvelle professeure de combat au corps-à-corps recrutée cette année à Shining Diamond. Elle a recommandé Lios à l’académie lors de son arrivée.', true),
    mkNpc('preview-npc-9', 'heatcliff', 'Heatcliff', 'Shining Diamond (Staff)', 'Professeur principal', 'Académie Shining Diamond', 'Professeur principal à Shining Diamond.', true),
    mkNpc('preview-npc-10', 'tamera', 'Tamera', 'Shining Diamond (Staff)', 'Cuisinière', 'Académie Shining Diamond', 'Cuisinière de l’Académie Shining Diamond, épouse de Shosuke et mère de Yuuki.', true),
    mkNpc('preview-npc-11', 'shigeru-lysmeran', 'Shigeru Lysmeran', 'Shining Diamond (Staff)', 'Professeur', 'Académie Shining Diamond', 'Professeur impliqué derrière l’assaut nocturne de la Classe J contre la Classe A, agissant pour le compte d’une mystérieuse organisation nommée KuroHoshi.', true),
    mkNpc('preview-npc-12', 'cassie-selmore', 'Cassie Selmore', 'Police Internationale', 'Agente', 'Police Internationale', 'Agente de la Police Internationale intervenue lors de la crise de l’assaut de la Classe J, puis revenue à Shining Diamond pour mener des entretiens d’enquête auprès des élèves et professeurs.', true),
    mkNpc('preview-npc-13', 'krir-15th', 'Krir 15th', 'Noblesse de Krirjas', 'Roi de Krirjas', 'Famille Royale de Krirjas', 'Roi actuel de Krirjas, père de Stath et Midori. Il a ouvert le Banquet des Raretés d’Ostraelys par un discours solennel devant les délégations étrangères.', true),
    mkNpc('preview-npc-14', 'pedro', 'Pedro', "Banquet d'Ostraelys", 'Maître des enchères', null, 'Maître des enchères au masque et à la canne à pommeau d’argent lors du Banquet des Raretés d’Ostraelys.', true),
    mkNpc('preview-npc-15', 'dracul-labutte-elkaera', 'Dracul Labutte Elkaera', 'Rebelles', 'Combattant masqué', 'Armée Révolutionnaire de Krirjas', 'Combattant masqué de l’Armée Révolutionnaire ayant participé à l’attaque du Banquet d’Ostraelys.', true),
    mkNpc('preview-npc-16', 'lya', 'Lya', "Banquet d'Ostraelys", 'Invitée au Banquet des Raretés', null, 'Invitée présente au Banquet des Raretés d’Ostraelys.', true),
    mkNpc('preview-npc-17', 'seridan', 'Seridan', "Pays de l'Ouest", 'Représentant de Tilvokh', 'Tilvokh', 'Représentant de Tilvokh au Banquet des Raretés d’Ostraelys.', true),
    mkNpc('preview-npc-18', 'cleodia', 'Cleodia', "Pays de l'Ouest", 'Représentante d’Hermarnos', 'Hermarnos', 'Représentante d’Hermarnos au Banquet des Raretés d’Ostraelys.', true),
    // Ciblés : Illisio uniquement
    mkNpc('preview-npc-6', 'yuna', 'Yuna', 'Arène de Krirjas', 'Réceptionniste', 'Arène de Krirjas', 'Réceptionniste du Colisée de Krirjas.', false, ['preview-illisio']),
    mkNpc('preview-npc-19', 'darius-jolt', 'Darius Jolt', 'Arène de Krirjas', 'Commentateur officiel', 'Arène de Krirjas', 'Commentateur officiel du Colisée de Krirjas croisé lors des combats en arène.', false, ['preview-illisio']),
    mkNpc('preview-npc-20', 'rael-leukos', 'Rael Leukos', 'Noblesse de Krirjas', 'Héritier Leukos', 'Famille Ducale Leukos', 'Héritier de la Famille Ducale Leukos.', false, ['preview-illisio']),
    mkNpc('preview-npc-21', 'john-smith', 'John Smith', 'Noblesse de Krirjas', 'Majordome', 'Famille Ducale Leukos', 'Majordome du domaine ducal Leukos.', false, ['preview-illisio']),
    mkNpc('preview-npc-22', 'steinbeck', 'Steinbeck', 'Guildes', 'Dirigeant', 'Guilde des Marchands', 'Dirigeant de la Guilde des Marchands.', false, ['preview-illisio']),
    mkNpc('preview-npc-23', 'hemel', 'Hemel', 'Autre', 'Bienfaiteur', null, 'Vieil homme qui aidait l’orphelinat de Yuna.', false, ['preview-illisio']),
    mkNpc('preview-npc-24', 'mr-penguin', 'Mr. Penguin', 'Police Internationale', 'Enquêteur', 'Police Internationale', 'Membre de la cellule d’enquête Certa (Police Internationale).', false, ['preview-illisio']),
    // Ciblés : Kayn uniquement
    mkNpc('preview-npc-25', 'kim-nak-oh', 'Kim Nak-Oh', 'Police Internationale', 'Agent', 'Police Internationale', 'Agent de la Police Internationale.', false, ['preview-kayn']),
    mkNpc('preview-npc-26', 'umeko', 'Umeko', 'Guildes', 'Réceptionniste', 'Guilde des Aventuriers', 'Contact rencontré lors de l’inscription à la Guilde des Aventuriers.', false, ['preview-kayn']),
    // Ciblés : Lios uniquement
    mkNpc('preview-npc-27', 'sarah', 'Sarah', 'Autre', 'Dieu du temps', null, 'Dieu du temps que je connais depuis l’Éveil.', false, ['preview-lios']),
    // Ciblés : Duo Illisio + Kayn
    mkNpc('preview-npc-28', 'emma', 'Emma', 'Police Internationale', 'Agente', 'Police Internationale', 'Agente de la Police Internationale rencontrée à Shining Diamond lors des entretiens menés par la cellule de Cassie.', false, ['preview-illisio', 'preview-kayn']),
  ];

  const mkOrg = (
    id: string,
    slug: string,
    name: string,
    org_type: string,
    public_summary: string,
    tags: string[],
    is_revealed: boolean,
    revealed_to_user_ids: string[] = [],
  ) => ({
    id,
    slug,
    name,
    org_type,
    logo_url: null,
    public_summary,
    player_notes: null,
    tags,
    is_revealed,
    revealed_to_user_ids,
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-01-01T00:00:00.000Z',
  });

  const previewOrganizations = [
    mkOrg('preview-org-1', 'academie-shining-diamond', 'Académie Shining Diamond', 'Académie', 'Plus grande académie de magie et d’arts martiaux du royaume de Krirjas, fondée par Xavier Dravosk.', ['Krirjas', 'Éducation', 'Magie'], true),
    mkOrg('preview-org-2', 'arene-de-krirjas', 'Arène de Krirjas', 'Institution', 'Grand colisée de la capitale accueillant des combats officiels classés par ligues (Iron, Bronze, Silver, Gold).', ['Krirjas', 'Combat'], true),
    mkOrg('preview-org-3', 'guilde-des-aventuriers', 'Guilde des Aventuriers', 'Guilde', 'Guilde continentale de missions et d’exploration dont l’ouverture à la capitale a été annoncée par Bisec.', ['Guilde', 'Krirjas'], true),
    mkOrg('preview-org-4', 'guilde-des-marchands', 'Guilde des Marchands', 'Guilde', 'Principale guilde commerciale de la capitale de Krirjas.', ['Guilde', 'Commerce'], true),
    mkOrg('preview-org-5', 'police-internationale', 'Police Internationale', 'Institution', 'Organisme d’enquête et d’intervention international venu enquêter à Shining Diamond après l’assaut de la Classe J et le Banquet d’Ostraelys.', ['Enquête', 'International'], true),
    mkOrg('preview-org-6', 'famille-royale-de-krirjas', 'Famille Royale de Krirjas', 'Famille noble', 'Maison souveraine du royaume de Krirjas dirigée par le roi Krir 15th (princes Thorkell, Dante, Stath et princesse Midori).', ['Krirjas', 'Royauté'], true),
    mkOrg('preview-org-7', 'famille-ducale-pegnory', 'Famille Ducale Pegnory', 'Famille noble', 'L’une des 4 grandes familles ducales du royaume de Krirjas (Aasimars).', ['Krirjas', 'Duché'], true),
    mkOrg('preview-org-8', 'famille-ducale-leukos', 'Famille Ducale Leukos', 'Famille noble', 'L’une des 4 grandes familles ducales du royaume de Krirjas (Elfes).', ['Krirjas', 'Duché'], true),
    mkOrg('preview-org-9', 'armee-revolutionnaire-de-krirjas', 'Armée Révolutionnaire de Krirjas', 'Faction', 'Faction armée responsable de l’attaque terroriste contre le Banquet d’Ostraelys.', ['Rebelles', 'Krirjas'], true),
    mkOrg('preview-org-10', 'kurohoshi', 'KuroHoshi', 'Organisation secrète', 'Mystérieuse organisation clandestine mentionnée lors de l’assaut de la Classe J (liée à Shigeru).', ['Clandestin'], true),
    // Ciblées
    mkOrg('preview-org-11', 'unknown', 'Unknown', 'Organisation secrète', 'Organisation secrète.', ['Secret'], false, ['preview-kayn']),
    mkOrg('preview-org-12', 'tarot-club', 'Tarot Club', 'Organisation secrète', 'Cercle secret structuré autour des Arcanes du Tarot.', ['Arcanes'], false, ['preview-lios']),
  ];

  const previewOrgMembers = [
    {
      id: 'preview-om-1',
      organization_id: 'preview-org-1',
      entity_type: 'npc',
      entity_id: 'preview-npc-1',
      role_in_org: 'Directeur',
      visibility: 'public',
      created_at: '2026-01-01T00:00:00.000Z',
    },
    {
      id: 'preview-om-2',
      organization_id: 'preview-org-1',
      entity_type: 'npc',
      entity_id: 'preview-npc-2',
      role_in_org: 'Professeur Responsable',
      visibility: 'public',
      created_at: '2026-01-01T00:00:00.000Z',
    },
    {
      id: 'preview-om-3',
      organization_id: 'preview-org-1',
      entity_type: 'student',
      entity_id: findStudentId('gojelion'),
      role_in_org: 'Classe J · #1',
      visibility: 'public',
      created_at: '2026-01-01T00:00:00.000Z',
    },
    {
      id: 'preview-om-4',
      organization_id: 'preview-org-2',
      entity_type: 'npc',
      entity_id: 'preview-npc-6',
      role_in_org: 'Réceptionniste',
      visibility: 'public',
      created_at: '2026-01-01T00:00:00.000Z',
    },
  ];

  const previewRelations = [
    {
      id: 'preview-rel-1',
      relation_key: 'demo-xavier-han',
      source_type: 'npc',
      source_id: 'preview-npc-1',
      target_type: 'power',
      target_id: '3',
      relation_type: 'Allié',
      label: 'Ancien sauveur',
      description: 'Le Fist God a sauvé la vie du directeur il y a 40 ans.',
      is_bidirectional: true,
      visibility: 'public',
      created_by: 'preview-admin',
      created_at: '2026-01-01T00:00:00.000Z',
      updated_at: '2026-01-01T00:00:00.000Z',
    },
    {
      id: 'preview-rel-2',
      relation_key: 'demo-alex-strix',
      source_type: 'student',
      source_id: findStudentId('alexander'),
      target_type: 'student',
      target_id: findStudentId('strix'),
      relation_type: 'Rival',
      label: 'Ex-æquo au rang #61',
      description: 'Tous deux classés #61 lors de l’évaluation initiale.',
      is_bidirectional: true,
      visibility: 'public',
      created_by: 'preview-kayn',
      created_at: '2026-01-01T00:00:00.000Z',
      updated_at: '2026-01-01T00:00:00.000Z',
    },
    {
      id: 'preview-rel-3',
      relation_key: 'demo-admon-stath',
      source_type: 'student',
      source_id: findStudentId('admond-traphine'),
      target_type: 'student',
      target_id: findStudentId('stath'),
      relation_type: 'Rival',
      label: 'Tête de la Classe A',
      description: 'Compétition pour les premiers rangs de la Classe A.',
      is_bidirectional: true,
      visibility: 'public',
      created_by: 'preview-kayn',
      created_at: '2026-01-01T00:00:00.000Z',
      updated_at: '2026-01-01T00:00:00.000Z',
    },
    {
      id: 'preview-rel-4',
      relation_key: 'demo-herma-sharalei',
      source_type: 'student',
      source_id: findStudentId('sharalei'),
      target_type: 'npc',
      target_id: 'preview-npc-3',
      relation_type: 'Famille',
      label: 'Fille adoptive',
      description: 'Sharalei est la fille adoptive de la professeure Herma Kursk.',
      is_bidirectional: false,
      visibility: 'public',
      created_by: 'preview-admin',
      created_at: '2026-01-01T00:00:00.000Z',
      updated_at: '2026-01-01T00:00:00.000Z',
    },
    {
      id: 'preview-rel-5',
      relation_key: 'demo-xavier-org',
      source_type: 'npc',
      source_id: 'preview-npc-1',
      target_type: 'organization',
      target_id: 'preview-org-1',
      relation_type: 'Chef',
      label: 'Fondateur & Directeur',
      description: null,
      is_bidirectional: false,
      visibility: 'public',
      created_by: 'preview-admin',
      created_at: '2026-01-01T00:00:00.000Z',
      updated_at: '2026-01-01T00:00:00.000Z',
    },
    {
      id: 'preview-rel-6',
      relation_key: 'pk-v7:pub:lios-alexander',
      source_type: 'student',
      source_id: findStudentId('lios'),
      target_type: 'student',
      target_id: findStudentId('alexander'),
      relation_type: 'Famille',
      label: 'Frères adoptifs',
      description: null,
      is_bidirectional: true,
      visibility: 'public',
      created_by: 'preview-admin',
      created_at: '2026-01-01T00:00:00.000Z',
      updated_at: '2026-01-01T00:00:00.000Z',
    },
    {
      id: 'preview-rel-7',
      relation_key: 'pk-v7:pub:stath-midori',
      source_type: 'student',
      source_id: findStudentId('stath'),
      target_type: 'student',
      target_id: findStudentId('midori'),
      relation_type: 'Famille',
      label: 'Frère et sœur jumeaux royaux',
      description: null,
      is_bidirectional: true,
      visibility: 'public',
      created_by: 'preview-admin',
      created_at: '2026-01-01T00:00:00.000Z',
      updated_at: '2026-01-01T00:00:00.000Z',
    },
    {
      id: 'preview-rel-8',
      relation_key: 'pk-v7:pub:sharalei-taelith',
      source_type: 'student',
      source_id: findStudentId('sharalei'),
      target_type: 'student',
      target_id: findStudentId('taelith'),
      relation_type: 'Famille',
      label: 'Sœurs',
      description: null,
      is_bidirectional: true,
      visibility: 'public',
      created_by: 'preview-admin',
      created_at: '2026-01-01T00:00:00.000Z',
      updated_at: '2026-01-01T00:00:00.000Z',
    },
    // Privées isolées par joueur
    {
      id: 'preview-rel-9',
      relation_key: 'pk-v7:illisio:illisio-rael',
      source_type: 'student',
      source_id: findStudentId('illisio'),
      target_type: 'npc',
      target_id: 'preview-npc-20',
      relation_type: 'Famille',
      label: 'Frère aîné',
      description: 'Je prenais sa place à Shining Diamond.',
      is_bidirectional: true,
      visibility: 'private',
      created_by: 'preview-illisio',
      created_at: '2026-01-01T00:00:00.000Z',
      updated_at: '2026-01-01T00:00:00.000Z',
    },
    {
      id: 'preview-rel-10',
      relation_key: 'pk-v7:kayn:kim-kayn',
      source_type: 'npc',
      source_id: 'preview-npc-25',
      target_type: 'student',
      target_id: findStudentId('kayn'),
      relation_type: 'Ennemi',
      label: 'Affrontement au poste',
      description: 'Brûlé au visage lors de l’évasion de Kayn.',
      is_bidirectional: false,
      visibility: 'private',
      created_by: 'preview-kayn',
      created_at: '2026-01-01T00:00:00.000Z',
      updated_at: '2026-01-01T00:00:00.000Z',
    },
    {
      id: 'preview-rel-11',
      relation_key: 'pk-v7:lios:okada-lios',
      source_type: 'npc',
      source_id: 'preview-npc-7',
      target_type: 'student',
      target_id: findStudentId('lios'),
      relation_type: 'Mentor',
      label: 'Professeur particulier',
      description: 'Entraînement temporel pendant le mois libre.',
      is_bidirectional: false,
      visibility: 'private',
      created_by: 'preview-lios',
      created_at: '2026-01-01T00:00:00.000Z',
      updated_at: '2026-01-01T00:00:00.000Z',
    },
  ];

  // === Tournois (sans gm_secret_notes, avec visibilité MJ vs joueurs) ===
  const previewTournaments = tournamentsSeed.map((t, idx) => ({
    id: `preview-tournament-${idx + 1}`,
    slug: t.slug,
    title: t.title,
    subtitle: t.subtitle,
    status: t.status,
    description: t.description,
    banner_url: null,
    challonge_url: t.challonge_url,
    official_note: t.official_note,
    is_interactive: t.is_interactive,
    is_visible_to_players: t.status === 'completed' || t.status === 'ongoing',
    current_stage_index: 0,
    display_order: t.display_order,
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-01-01T00:00:00.000Z',
  }));

  const findTid = (slug: string) => previewTournaments.find((t) => t.slug === slug)!.id;
  const classATid = findTid('tournoi-classe-a');
  const classAvsKTid = findTid('tournoi-classe-a-vs-k');
  const interclasseTid = findTid('tournoi-interclasse');
  const intercontTid = findTid('tournoi-intercontinental');

  const interclasseSeed = tournamentsSeed.find((t) => t.slug === 'tournoi-interclasse')!;

  const previewTournamentStages = interclasseSeed.stages.map((st, idx) => ({
    id: `preview-stage-${idx + 1}`,
    tournament_id: interclasseTid,
    stage_order: st.stage_order,
    slug: st.slug,
    title: st.title,
    stage_type: st.stage_type,
    description: st.description,
    rules_markdown: st.rules_markdown,
    image_url: null,
    target_eliminations: st.target_eliminations,
    target_repicks: st.target_repicks,
    is_visible_to_players: true,
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-01-01T00:00:00.000Z',
  }));

  const makeParticipant = (
    id: string,
    tournamentId: string,
    displayName: string,
    opts: {
      studentSlug?: string;
      schoolClass?: string | null;
      rank?: number | null;
      seed?: number | null;
      noPortrait?: boolean;
      smashInfo?: string | null;
    } = {},
  ) => {
    const stu = opts.studentSlug ? studentBySlug.get(opts.studentSlug) : undefined;
    return {
      id,
      tournament_id: tournamentId,
      student_id: stu?.id ?? null,
      npc_id: null,
      display_name: opts.studentSlug ? (stu?.name ?? displayName) : displayName,
      school_class: opts.schoolClass ?? stu?.school_class ?? null,
      rank: opts.studentSlug ? (stu?.rank ?? opts.rank ?? null) : (opts.rank ?? null),
      avatar_url: opts.noPortrait ? null : (stu?.avatar_url ?? getPortrait(displayName)),
      eliminated_at_stage_order: null,
      repeched_at_stage_order: null,
      entered_at_stage_order: 0,
      is_lcq_wildcard: false,
      seed: opts.seed ?? null,
      drafted_by_slot: null,
      smash_info: null,
      created_at: '2026-01-01T00:00:00.000Z',
      updated_at: '2026-01-01T00:00:00.000Z',
    };
  };

  // Participants Interclasse (32 qualifiés avec portraits)
  const previewTournamentParticipants = interclasseSeed.participants.map((p, idx) =>
    makeParticipant(`preview-tp-${idx + 1}`, interclasseTid, p.display_name, {
      studentSlug: p.student_slug ?? undefined,
      schoolClass: p.school_class,
      rank: p.rank,
      smashInfo: p.smash_info,
    }),
  );

  // Participants & Arbres natifs officiels — Tournoi de la Classe A & Classe A vs K
  const classASeed = tournamentsSeed.find((t) => t.slug === 'tournoi-classe-a')!;
  const classAvsKSeed = tournamentsSeed.find((t) => t.slug === 'tournoi-classe-a-vs-k')!;

  const buildSeededBracketData = (
    seedObj: typeof classASeed,
    tournamentId: string,
    idPrefix: string,
  ) => {
    const partBySeed = new Map<number, ReturnType<typeof makeParticipant>>();
    const parts = seedObj.participants.map((p, idx) => {
      const part = makeParticipant(`${idPrefix}-p-${p.seed ?? idx + 1}`, tournamentId, p.display_name, {
        studentSlug: p.student_slug ?? undefined,
        schoolClass: p.school_class,
        rank: p.rank,
        seed: p.seed ?? null,
        noPortrait: p.no_portrait,
        smashInfo: p.smash_info,
      });
      if (/^rael\s+leukos$/i.test(part.display_name)) {
        if (part.student_id !== null || part.npc_id !== null || part.avatar_url !== null) {
          throw new Error(`ALERTE ANTI-SPOILER : Rael Leukos dans ${seedObj.slug} ne doit avoir aucun lien ni portrait !`);
        }
      } else if (!part.student_id || !part.avatar_url) {
        throw new Error(`Participant non résolu dans ${seedObj.slug} : ${part.display_name} (student_id=${part.student_id}, avatar=${part.avatar_url})`);
      }
      if (typeof p.seed === 'number') partBySeed.set(p.seed, part);
      return part;
    });

    const matches = (seedObj.matches ?? []).map((m) =>
      makeMatch(`${idPrefix}-m-${m.round_number}-${m.match_number}`, tournamentId, m.round_number, m.match_number, {
        round_label: m.round_label,
        participant_a_id: m.participant_a_seed !== null ? (partBySeed.get(m.participant_a_seed)?.id ?? null) : null,
        participant_b_id: m.participant_b_seed !== null ? (partBySeed.get(m.participant_b_seed)?.id ?? null) : null,
        winner_id: m.winner_seed !== null ? (partBySeed.get(m.winner_seed)?.id ?? null) : null,
        score_a: m.score_a,
        score_b: m.score_b,
        status: m.status,
        forfeit_side: m.forfeit_side,
        match_note: m.match_note,
      }),
    );

    return { parts, matches };
  };

  const classABuilt = buildSeededBracketData(classASeed, classATid, 'preview-ca');
  const classAvsKBuilt = buildSeededBracketData(classAvsKSeed, classAvsKTid, 'preview-avsk');
  previewTournamentParticipants.push(...classABuilt.parts, ...classAvsKBuilt.parts);

  // 15 fiches Smash validées (Illisio, Kayn, Lios volontairement absents)
  const previewTournamentSmashLoadouts = (interclasseSeed.smashLoadouts ?? []).map((sl, idx) => {
    const matchedPart = previewTournamentParticipants.find(
      (p) =>
        p.tournament_id === interclasseTid &&
        p.display_name.toLowerCase() === sl.character_name.toLowerCase(),
    );
    const matchedStu = sl.student_slug ? studentBySlug.get(sl.student_slug) : undefined;
    return {
      id: `preview-smash-${idx + 1}`,
      tournament_id: interclasseTid,
      participant_id: matchedPart?.id ?? null,
      student_id: matchedStu?.id ?? null,
      character_name: sl.character_name,
      main_characters: sl.main_characters,
      side_characters: sl.side_characters,
      created_at: '2026-01-01T00:00:00.000Z',
      updated_at: '2026-01-01T00:00:00.000Z',
    };
  });

  const previewTournamentSlots = interclasseSeed.draftSlots.map((sl) => ({
    id: `preview-slot-${sl.slot_number}`,
    tournament_id: interclasseTid,
    slot_number: sl.slot_number,
    slot_name: sl.slot_name,
    slot_color: sl.slot_color,
    assigned_user_id:
      sl.slot_number === 1
        ? 'preview-admin'
        : sl.slot_number === 2
          ? 'preview-illisio'
          : sl.slot_number === 3
            ? 'preview-kayn'
            : 'preview-lios',
    pick_order: sl.pick_order,
    seed_positions: sl.seed_positions,
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-01-01T00:00:00.000Z',
  }));

  const previewTournamentMatches = [
    ...classABuilt.matches,
    ...classAvsKBuilt.matches,

    // Tournoi Intercontinental (template vide masqué par défaut aux joueurs)
    makeMatch('preview-ic-m1-1', intercontTid, 1, 1, { round_label: 'Quarts de Finale' }),
    makeMatch('preview-ic-m1-2', intercontTid, 1, 2, { round_label: 'Quarts de Finale' }),
    makeMatch('preview-ic-m1-3', intercontTid, 1, 3, { round_label: 'Quarts de Finale' }),
    makeMatch('preview-ic-m1-4', intercontTid, 1, 4, { round_label: 'Quarts de Finale' }),
    makeMatch('preview-ic-m2-1', intercontTid, 2, 1, { round_label: 'Demi-Finales' }),
    makeMatch('preview-ic-m2-2', intercontTid, 2, 2, { round_label: 'Demi-Finales' }),
    makeMatch('preview-ic-m3-1', intercontTid, 3, 1, { round_label: 'Finale' }),
  ];

  // Top 16 vide pour le Tournoi Interclasse
  for (let m = 1; m <= 8; m++) {
    previewTournamentMatches.push(makeMatch(`preview-match-1-${m}`, interclasseTid, 1, m));
  }
  for (let m = 1; m <= 4; m++) {
    previewTournamentMatches.push(makeMatch(`preview-match-2-${m}`, interclasseTid, 2, m));
  }
  for (let m = 1; m <= 2; m++) {
    previewTournamentMatches.push(makeMatch(`preview-match-3-${m}`, interclasseTid, 3, m));
  }
  previewTournamentMatches.push(makeMatch('preview-match-4-1', interclasseTid, 4, 1));

  // Exemple de fiche Skill Sheet factice / sanitisée
  const previewCharacterSheets = [
    {
      id: 'preview-sheet-1',
      title: 'Fiche Démo — Modèle Système ORV',
      character_name: 'Incarnation Démo',
      assigned_user_id: 'preview-kayn',
      uploaded_by: 'preview-admin',
      created_at: '2026-01-01T00:00:00.000Z',
      updated_at: '2026-01-01T00:00:00.000Z',
      sheet_data: {
        id: 'demo-sheet-orv',
        sheetTitle: 'FENÊTRE DE COMPÉTENCES',
        characterName: 'Incarnation Démo',
        theme: 'system',
        themeId: 'procedural-system',
        runeAccent: 'cyan',
        layoutDensity: 'comfortable',
        statsPlacement: 'right',
        statsTitle: 'STATISTIQUES :',
        stats: [
          { id: 'st-1', label: 'Physique', value: '40' },
          { id: 'st-2', label: 'Dextérité', value: '50' },
          { id: 'st-3', label: 'Mental', value: '55' },
          { id: 'st-4', label: 'Social', value: '35' },
          { id: 'st-5', label: 'PV', value: '120' },
        ],
        sections: [
          {
            id: 'sec-passives',
            title: 'Passives',
            columnTarget: 'left',
            columnsCount: 2,
            skills: [
              {
                id: 'sk-1',
                name: 'Regard Analytique',
                description:
                  "Permet d'évaluer brièvement l'état physique et la concentration d'une cible visible.\n• Bonus : +5 aux jets de Perception.",
                iconDataUrl: null,
              },
              {
                id: 'sk-2',
                name: 'Sang-froid du Lecteur',
                description:
                  "Réduit les pénalités de panique face à une menace supérieure lors du premier tour.",
                iconDataUrl: null,
              },
            ],
          },
          {
            id: 'sec-actives',
            title: 'Actives',
            columnTarget: 'right',
            columnsCount: 2,
            skills: [
              {
                id: 'sk-3',
                name: 'Pas Éclair',
                description:
                  "Déplacement rapide sur courte distance pour esquiver ou repositionner son personnage.\n• Recharge : 2 tours.",
                iconDataUrl: null,
                isFeatured: true,
              },
              {
                id: 'sk-4',
                name: 'Barrière Runique',
                description:
                  "Déploie un bouclier temporaire absorbant 1d8 dégâts élémentaires.\n• Recharge : 2 tours après rupture.",
                iconDataUrl: null,
              },
              {
                id: 'sk-5',
                name: 'Frappe Précise',
                description:
                  "Une attaque focalisée ignorant une partie de la garde adverse.",
                iconDataUrl: null,
              },
            ],
          },
        ],
      },
    },
  ];

  // Bingo Book privé d'Illisio (is_shared=false — visible uniquement à Illisio & MJ)
  const previewBingoBooks = [
    {
      id: 'preview-book-illisio',
      owner_id: 'preview-illisio',
      owner_name: 'Illisio',
      title: "Bingo Book d'Illisio",
      description:
        "Hors mes compagnons de base que vous connaissez.\nPour le moment c'est ce que j'ai. Des questions ?",
      is_shared: false,
      created_at: '2026-01-01T00:00:00.000Z',
      updated_at: '2026-01-01T00:00:00.000Z',
    },
  ];

  const sampleCodex = [
    {
      id: 'preview-codex-illisio-1',
      bingo_book_id: 'preview-book-illisio',
      title: 'Admond',
      category: 'bingo_book',
      content:
        "Potentiel apôtre du dieu du feu ou un dieu en lien au feu. Une bonne compréhension de ce qui se passe autour et magique. Son problème c'est qu'il n'utilise qu'une technique mais il va surement essayer de devenir plus fort après l'attaque et si mes théories sont bonnes il à un fort potentiel.",
      threat_level: 'Élevé',
      tags: ['Classe A', 'Feu', 'Potentiel élevé'],
      visibility: 'shared',
      student_id: findStudentId('admond-traphine'),
      npc_id: null,
      power_rank: null,
      image_url: null,
      author_id: 'preview-illisio',
      author_name: 'Illisio',
      created_at: '2026-01-02T10:00:00.000Z',
      updated_at: '2026-01-02T10:00:00.000Z',
    },
    {
      id: 'preview-codex-illisio-2',
      bingo_book_id: 'preview-book-illisio',
      title: 'Stath',
      category: 'bingo_book',
      content:
        "Stath et Etsuko : Je les mets ensemble parce que les deux ont un bon potentiel de combat et un bon niveau avec leurs armes mais je n'ai pas assez de données sur eux. Et Stath a l'air d'avoir de la fierté donc surement une possibilité de progression.",
      threat_level: 'Élevé',
      tags: ['Duo avec Etsuko', 'Classe A', 'Armes'],
      visibility: 'shared',
      student_id: findStudentId('stath'),
      npc_id: null,
      power_rank: null,
      image_url: null,
      author_id: 'preview-illisio',
      author_name: 'Illisio',
      created_at: '2026-01-02T10:01:00.000Z',
      updated_at: '2026-01-02T10:01:00.000Z',
    },
    {
      id: 'preview-codex-illisio-3',
      bingo_book_id: 'preview-book-illisio',
      title: 'Etsuko',
      category: 'bingo_book',
      content:
        "Stath et Etsuko : Je les mets ensemble parce que les deux ont un bon potentiel de combat et un bon niveau avec leurs armes mais je n'ai pas assez de données sur eux. Et Stath a l'air d'avoir de la fierté donc surement une possibilité de progression.",
      threat_level: 'Élevé',
      tags: ['Duo avec Stath', 'Classe A', 'Armes'],
      visibility: 'shared',
      student_id: findStudentId('etsuko'),
      npc_id: null,
      power_rank: null,
      image_url: null,
      author_id: 'preview-illisio',
      author_name: 'Illisio',
      created_at: '2026-01-02T10:02:00.000Z',
      updated_at: '2026-01-02T10:02:00.000Z',
    },
    {
      id: 'preview-codex-illisio-4',
      bingo_book_id: 'preview-book-illisio',
      title: 'Isana',
      category: 'bingo_book',
      content:
        "Je suis sûr à 95% que c'est un apôtre d'un dieu lié au sang. Il n'est pas humain mais je ne sais pas vraiment ce qu'il est, peut-être un vampire. Je l'ai vu faire une sorte de cocon de sang et s'occuper seul d'une bonne partie du groupe pendant le combat interclasse.",
      threat_level: 'Critique',
      tags: ['Classe K', 'Sang', 'Suspect vampire'],
      visibility: 'shared',
      student_id: findStudentId('isana'),
      npc_id: null,
      power_rank: null,
      image_url: null,
      author_id: 'preview-illisio',
      author_name: 'Illisio',
      created_at: '2026-01-02T10:03:00.000Z',
      updated_at: '2026-01-02T10:03:00.000Z',
    },
    {
      id: 'preview-codex-illisio-5',
      bingo_book_id: 'preview-book-illisio',
      title: 'Midori',
      category: 'bingo_book',
      content:
        "Dieu de la glace. Plus forte que Stath. Elle a fait une attaque qui s'est annulé avec la plus grosse attaque de Gojelion. Son seul problème est son manque d'ambition mais si son ambition arrive alors je pense qu'elle pourra devenir très puissante.",
      threat_level: 'Critique',
      tags: ['Classe K', 'Glace'],
      visibility: 'shared',
      student_id: findStudentId('midori'),
      npc_id: null,
      power_rank: null,
      image_url: null,
      author_id: 'preview-illisio',
      author_name: 'Illisio',
      created_at: '2026-01-02T10:04:00.000Z',
      updated_at: '2026-01-02T10:04:00.000Z',
    },
    {
      id: 'preview-codex-illisio-6',
      bingo_book_id: 'preview-book-illisio',
      title: 'Yugo',
      category: 'bingo_book',
      content:
        "Je ne pense pas avoir grand chose à dire, vous le connaissez surement mieux que moi mais comme c'est un apôtre il a forcément un grand potentiel.",
      threat_level: 'Élevé',
      tags: ['Classe J', 'Apôtre'],
      visibility: 'shared',
      student_id: findStudentId('yugo'),
      npc_id: null,
      power_rank: null,
      image_url: null,
      author_id: 'preview-illisio',
      author_name: 'Illisio',
      created_at: '2026-01-02T10:05:00.000Z',
      updated_at: '2026-01-02T10:05:00.000Z',
    },
    {
      id: 'preview-codex-illisio-7',
      bingo_book_id: 'preview-book-illisio',
      title: 'Gojelion',
      category: 'bingo_book',
      content:
        "Dieu des mathématiques. Il peut créer une barrière autour de lui qui permet de créer une distance infinie entre les attaques et lui, dans le pire des cas c'est une réduction de vitesse et donc de dégâts. Sa plus grosse attaque a l'air d'être une fusion d'énergie qui repousse et d'énergie qui attire. Je suppose que la combinaison des deux créer une énergie spécifique qu'il peut manipuler. Et il est fou donc il va surement devenir plus puissant, surtout après qu'on l'ait battu.",
      threat_level: 'Critique',
      tags: ['Classe J', 'Mathématiques', 'Top 1'],
      visibility: 'shared',
      student_id: findStudentId('gojelion'),
      npc_id: null,
      power_rank: null,
      image_url: null,
      author_id: 'preview-illisio',
      author_name: 'Illisio',
      created_at: '2026-01-02T10:06:00.000Z',
      updated_at: '2026-01-02T10:06:00.000Z',
    },
    {
      id: 'preview-codex-illisio-8',
      bingo_book_id: 'preview-book-illisio',
      title: 'Yuron',
      category: 'bingo_book',
      content:
        "Je n'ai pas d'informations précises mais ça à l'air d'avoir un lien avec la lumière, la perception ou les dimensions. Peu importe ce que c'est ça avait l'air très fort, je vais faire plus de recherches sur lui.",
      threat_level: 'Élevé',
      tags: ['Classe T', 'Lumière / Dimensions'],
      visibility: 'shared',
      student_id: findStudentId('yuron'),
      npc_id: null,
      power_rank: null,
      image_url: null,
      author_id: 'preview-illisio',
      author_name: 'Illisio',
      created_at: '2026-01-02T10:07:00.000Z',
      updated_at: '2026-01-02T10:07:00.000Z',
    },
    {
      id: 'preview-codex-illisio-9',
      bingo_book_id: 'preview-book-illisio',
      title: 'Tobi',
      category: 'bingo_book',
      content:
        "Son dieu lui permet d'améliorer sa puissance et de modifier son corps. C'est peut-être l'élève qui a le plus de force brute. Il est très fort et il a quelque chose à protéger, une enfant avec lui, donc il veut devenir plus puissant pour la protéger.",
      threat_level: 'Élevé',
      tags: ['Classe P', 'Force brute'],
      visibility: 'shared',
      student_id: findStudentId('tobi'),
      npc_id: null,
      power_rank: null,
      image_url: null,
      author_id: 'preview-illisio',
      author_name: 'Illisio',
      created_at: '2026-01-02T10:08:00.000Z',
      updated_at: '2026-01-02T10:08:00.000Z',
    },
  ];

  // Notes de fiches (1 partagée + notes privées isolées par joueur pour tester Illisio / Kayn / Lios)
  const previewEntityNotes = [
    {
      id: 'preview-enote-1',
      entity_type: 'student',
      entity_id: findStudentId('gojelion'),
      author_id: 'preview-kayn',
      author_name: 'Kayn',
      content: 'Classé #1 de la première année. À surveiller de près pendant le tournoi.',
      is_private: false,
      created_at: '2026-01-05T12:00:00.000Z',
      updated_at: '2026-01-05T12:00:00.000Z',
    },
    {
      id: 'preview-enote-2',
      entity_type: 'npc',
      entity_id: 'preview-npc-20',
      author_id: 'preview-illisio',
      author_name: 'Illisio',
      content:
        'Mon frère aîné au domaine Leukos. Cloué au lit par une grave maladie pendant 1 an et demi suite à un pari lors de son Éveil, il est désormais remis sur pied et devenu apôtre du Dieu de la Justice (Tyr). Je prenais sa place à Shining Diamond.',
      is_private: true,
      created_at: '2026-01-05T13:00:00.000Z',
      updated_at: '2026-01-05T13:00:00.000Z',
    },
    {
      id: 'preview-enote-3',
      entity_type: 'npc',
      entity_id: 'preview-npc-6',
      author_id: 'preview-illisio',
      author_name: 'Illisio',
      content: 'Réceptionniste du Colisée de Krirjas avec qui j’ai partagé un repas et noué un lien fort.',
      is_private: true,
      created_at: '2026-01-05T13:05:00.000Z',
      updated_at: '2026-01-05T13:05:00.000Z',
    },
    {
      id: 'preview-enote-4',
      entity_type: 'npc',
      entity_id: 'preview-npc-25',
      author_id: 'preview-kayn',
      author_name: 'Kayn',
      content:
        'Agent brutal de la Police Internationale qui m’a arrêté et passé à tabac en interrogatoire après mon entretien tendu avec Cassie. En m’évadant, j’ai incendié le poste et gravement brûlé son visage.',
      is_private: true,
      created_at: '2026-01-05T13:10:00.000Z',
      updated_at: '2026-01-05T13:10:00.000Z',
    },
    {
      id: 'preview-enote-5',
      entity_type: 'organization',
      entity_id: 'preview-org-7',
      author_id: 'preview-kayn',
      author_name: 'Kayn',
      content:
        'Domaine familial à la frontière d’Elhorelosea où j’étais domestique avant de recevoir l’invitation à Shining Diamond signée “M”.',
      is_private: true,
      created_at: '2026-01-05T13:12:00.000Z',
      updated_at: '2026-01-05T13:12:00.000Z',
    },
    {
      id: 'preview-enote-6',
      entity_type: 'npc',
      entity_id: 'preview-npc-7',
      author_id: 'preview-lios',
      author_name: 'Lios',
      content:
        'Après notre discussion autour de l’étrange montre disparue à l’Éveil, il a accepté de m’entraîner en particulier pendant le mois libre (avec Kaelen), m’a remis mon sablier à l’Auberge de la Lune Bleue et m’a proposé des missions.',
      is_private: true,
      created_at: '2026-01-05T13:15:00.000Z',
      updated_at: '2026-01-05T13:15:00.000Z',
    },
  ];

  const previewTokens = [
    {
      id: 'preview-token-1',
      code: 'ORV-BINGO-DEMO',
      permission: 'bingo_book',
      label: 'Code démo aperçu local',
      max_uses: 10,
      uses_count: 1,
      expires_at: null,
      created_by: 'preview-admin',
      is_active: true,
      created_at: '2026-01-01T00:00:00.000Z',
      updated_at: '2026-01-01T00:00:00.000Z',
    },
  ];

  const previewProfiles = [
    {
      id: 'preview-admin',
      username: 'Maître du Jeu (Aperçu)',
      avatar_url: null,
      role: 'ADMIN',
      can_edit_bingo_book: true,
    },
    {
      id: 'preview-illisio',
      username: 'Illisio',
      avatar_url: null,
      role: 'USER',
      can_edit_bingo_book: true,
    },
    {
      id: 'preview-kayn',
      username: 'Kayn',
      avatar_url: null,
      role: 'USER',
      can_edit_bingo_book: false,
    },
    {
      id: 'preview-lios',
      username: 'Lios',
      avatar_url: null,
      role: 'USER',
      can_edit_bingo_book: false,
    },
  ];

  const previewPortraitLookup: Record<string, string> = {
    guitael: 'images/top10/illustration/guitael.webp',
    'han junwoo': 'images/top10/illustration/han-junwoo.webp',
  };

  // Livre de démonstration fictif pour tester la liseuse Chroniques en aperçu local (0 spoiler MJ)
  const previewChronicleBooks = [
    {
      id: 'preview-book-demo-1',
      owner_id: 'preview-admin',
      slug: 'carnets-observateur',
      title: "Les Carnets de l'Observateur",
      subtitle: 'Chronique de démonstration — Archives Neutres',
      pov_character: 'Chroniqueur Anonyme',
      author_name: 'Archive Système',
      synopsis:
        "Deux courts fragments de démonstration illustrant la mise en page littéraire, les dialogues français, les passages en italique, les séparateurs de scène et la sauvegarde de lecture locale.",
      cover_url: null,
      accent_color: '#38bdf8',
      visibility: 'public' as const,
      revealed_to_user_ids: [] as string[],
      share_link_enabled: true,
      share_token: 'demo7f4a9c2e8b10',
      allow_epub_export: true,
      created_at: '2026-01-10T10:00:00.000Z',
      updated_at: '2026-01-12T18:30:00.000Z',
    },
  ];

  const ch1Text = `La pluie tambourinait contre les hautes verrières de la bibliothèque suspendue, traçant de lentes rigoles argentées sur le verre épais. Sur la table en chêne sombre, une lampe à huile projetait un halo tiède entre deux piles de parchemins oubliés.

*Il faut toujours noter ce que les autres croient anodin*, se répéta le scribe en trempant sa plume. *Les grands bouleversements naissent rarement sous les projecteurs ; ils germent dans le silence d’un couloir vide.*

— Vous travaillez encore tard, remarqua une voix douce depuis l’arche d’entrée.

Le chroniqueur releva les yeux sans précipitation. Une lanterne au verre bleuté oscillait au bout des doigts de l’archiviste, révélant les rayonnages silencieux qui s’élevaient vers la voûte.

— Les dates ne s’alignent pas, répondit-il. « Trois témoins, trois horaires différents », dit le rapport. Et pourtant, personne n’a pensé à vérifier les horloges de l’aile ouest.

— Peut-être que le temps lui-même préfère les énigmes.

***

À minuit passé, lorsque les pas se furent éteints le long des balcons, il referma le registre de cuir et souffla la flamme. Une odeur de cire chaude et de papier ancien persista dans l’obscurité.

> « Celui qui écrit l’histoire ne doit pas choisir un camp ; il doit seulement veiller à ce que la lampe reste allumée jusqu’au matin. »

Dehors, la brume montait doucement entre les arches de pierre, enveloppant la cour d’un voile pâle.`;

  const ch2Text = `Le lendemain matin, un vent sec chassa les derniers nuages. Depuis la passerelle supérieure, la ville s’éveillait par strates : d’abord les marchés aux épices en contrebas, puis les ateliers de verrerie dont les fourneaux rougissaient déjà l’horizon.

*Trois marches, puis le palier en marbre gris.* Chaque détail revenait avec une netteté singulière, comme si le carnet ouvert sur ses genoux conservait davantage que de simples phrases tracées à l’encre noire.

— Avez-vous retrouvé la page manquante ? demanda le jeune messager en s’arrêtant hors d’haleine.

— Non, mais j’ai trouvé mieux : la trace de celui qui l’a arrachée.

Le garçon haussa les sourcils, perplexe, avant d’esquisser un sourire nerveux.

— Est-ce une bonne nouvelle ou le début des ennuis ?

— Les deux vont généralement de pair, soupira le chroniqueur en glissant le marque-page de soie entre les feuillets.

***

Vers midi, les cloches résonnèrent au loin. Il nota une dernière ligne dans la marge — une simple date entourée d’un trait fin — puis referma le volume, prêt à poursuivre la route vers le prochain chapitre.`;

  const countWords = (t: string) =>
    t
      .replace(/[*_>#-]+/g, ' ')
      .trim()
      .split(/\s+/)
      .filter((w) => /[A-Za-zÀ-ÖØ-öø-ÿ0-9]/.test(w)).length;

  const ch1Words = countWords(ch1Text);
  const ch2Words = countWords(ch2Text);

  const previewChronicleChapters = [
    {
      id: 'preview-ch-demo-1',
      book_id: 'preview-book-demo-1',
      chapter_number: 1,
      title: "L'Encre et la Pluie",
      content_md: ch1Text,
      word_count: ch1Words,
      reading_time_min: Math.max(1, Math.round(ch1Words / 230)),
      is_published: true,
      created_at: '2026-01-10T10:05:00.000Z',
      updated_at: '2026-01-10T10:05:00.000Z',
    },
    {
      id: 'preview-ch-demo-2',
      book_id: 'preview-book-demo-1',
      chapter_number: 2,
      title: 'La Page Manquante',
      content_md: ch2Text,
      word_count: ch2Words,
      reading_time_min: Math.max(1, Math.round(ch2Words / 230)),
      is_published: true,
      created_at: '2026-01-12T18:30:00.000Z',
      updated_at: '2026-01-12T18:30:00.000Z',
    },
  ];

  // 1. Vérification anti-spoiler stricte sur TOUTES les données (publiques + privées joueurs)
  const allPreviewJson = JSON.stringify({
    publicStudents,
    publicTop10,
    previewNpcs,
    previewOrganizations,
    previewOrgMembers,
    previewRelations,
    previewTokens,
    previewProfiles,
    previewTournaments,
    previewTournamentStages,
    previewTournamentParticipants,
    previewTournamentSlots,
    previewTournamentMatches,
    previewTournamentSmashLoadouts,
    previewCharacterSheets,
    previewPortraitLookup,
    previewEntityNotes,
    previewChronicleBooks,
    previewChronicleChapters,
  });

  for (const pattern of STRICT_GM_SECRET_PATTERNS) {
    if (pattern.test(allPreviewJson)) {
      throw new Error(
        `ALERTE SÉCURITÉ ANTI-SPOILER (STRICT) : le motif interdit ${pattern} a été détecté dans previewData.ts !`,
      );
    }
  }

  // 2. Vérification d'isolation stricte sur la tranche PUBLIQUE (visiteurs / tous joueurs)
  // ("Rael Leukos" est autorisé UNIQUEMENT en nom historique dans les deux tournois passés, sans lien ni portrait)
  const publicOnlyJson = JSON.stringify({
    publicStudents,
    publicTop10,
    publicNpcs: previewNpcs.filter((n) => n.is_revealed),
    publicOrganizations: previewOrganizations.filter((o) => o.is_revealed),
    previewOrgMembers,
    publicRelations: previewRelations.filter((r) => r.visibility === 'public'),
    publicNotes: previewEntityNotes.filter((n) => !n.is_private),
    previewTournaments,
    previewTournamentStages,
    previewPortraitLookup,
    previewChronicleBooks,
    previewChronicleChapters,
  });

  for (const pattern of PUBLIC_ONLY_FORBIDDEN_PATTERNS) {
    if (pattern.test(publicOnlyJson)) {
      throw new Error(
        `ALERTE ISOLATION PUBLIQUE : le motif privé ${pattern} a fuité dans les données publiques de previewData.ts !`,
      );
    }
  }

  const serialized = `// Fichier généré automatiquement par "npm run generate:preview"
// GARANTI SANS SPOILERS MJ : aucune vraie divinité élève, aucun secret PNJ/organisation, aucune relation gm_only.
// Le Bingo Book d'Illisio (is_shared=false) n'est visible en aperçu que sous les rôles Illisio et MJ (ADMIN).
import type {
  AccessToken,
  BingoBook,
  CharacterSheetRecord,
  ChronicleBook,
  ChronicleChapter,
  CodexEntry,
  EntityNote,
  EntityRelation,
  Npc,
  Organization,
  OrganizationMember,
  Profile,
  Student,
  Top10Power,
  Tournament,
  TournamentDraftSlot,
  TournamentMatch,
  TournamentParticipant,
  TournamentSmashLoadout,
  TournamentStage,
} from '../types/database';

export const PREVIEW_STUDENTS: Student[] = ${JSON.stringify(publicStudents, null, 2)};

export const PREVIEW_TOP10: Top10Power[] = ${JSON.stringify(publicTop10, null, 2)};

export const PREVIEW_NPCS: Npc[] = ${JSON.stringify(previewNpcs, null, 2)};

export const PREVIEW_ORGANIZATIONS: Organization[] = ${JSON.stringify(previewOrganizations, null, 2)};

export const PREVIEW_ORG_MEMBERS: OrganizationMember[] = ${JSON.stringify(previewOrgMembers, null, 2)};

export const PREVIEW_RELATIONS: EntityRelation[] = ${JSON.stringify(previewRelations, null, 2)};

export const PREVIEW_ENTITY_NOTES: EntityNote[] = ${JSON.stringify(previewEntityNotes, null, 2)};

export const PREVIEW_BINGO_BOOKS: BingoBook[] = ${JSON.stringify(previewBingoBooks, null, 2)};

export const PREVIEW_CODEX: CodexEntry[] = ${JSON.stringify(sampleCodex, null, 2)};

export const PREVIEW_TOKENS: AccessToken[] = ${JSON.stringify(previewTokens, null, 2)};

export const PREVIEW_PROFILES: Profile[] = ${JSON.stringify(previewProfiles, null, 2)};

export const PREVIEW_TOURNAMENTS: Tournament[] = ${JSON.stringify(previewTournaments, null, 2)};

export const PREVIEW_TOURNAMENT_STAGES: TournamentStage[] = ${JSON.stringify(previewTournamentStages, null, 2)};

export const PREVIEW_TOURNAMENT_PARTICIPANTS: TournamentParticipant[] = ${JSON.stringify(previewTournamentParticipants, null, 2)};

export const PREVIEW_TOURNAMENT_SLOTS: TournamentDraftSlot[] = ${JSON.stringify(previewTournamentSlots, null, 2)};

export const PREVIEW_TOURNAMENT_MATCHES: TournamentMatch[] = ${JSON.stringify(previewTournamentMatches, null, 2)};

export const PREVIEW_TOURNAMENT_SMASH_LOADOUTS: TournamentSmashLoadout[] = ${JSON.stringify(previewTournamentSmashLoadouts, null, 2)};

export const PREVIEW_CHARACTER_SHEETS: CharacterSheetRecord[] = ${JSON.stringify(previewCharacterSheets, null, 2)};

export const PREVIEW_CHRONICLE_BOOKS: ChronicleBook[] = ${JSON.stringify(previewChronicleBooks, null, 2)};

export const PREVIEW_CHRONICLE_CHAPTERS: ChronicleChapter[] = ${JSON.stringify(previewChronicleChapters, null, 2)};

export const PREVIEW_PORTRAIT_LOOKUP: Record<string, string> = ${JSON.stringify(previewPortraitLookup, null, 2)};
`;

  const outPath = path.resolve('src/data/previewData.ts');
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, serialized, 'utf8');

  const studentsWithAvatar = publicStudents.filter((s) => Boolean(s.avatar_url)).length;
  const npcsWithAvatar = previewNpcs.filter((n) => Boolean(n.avatar_url)).length;
  const partsWithAvatar = previewTournamentParticipants.filter((p) => Boolean(p.avatar_url)).length;

  console.log(
    `[OK] ${outPath} généré (${publicStudents.length} élèves [${studentsWithAvatar} avec portrait], ${previewNpcs.length} PNJ [${npcsWithAvatar} avec portrait], ${previewOrganizations.length} orgs, ${previewBingoBooks.length} bingo book, ${previewTournaments.length} tournois, ${previewTournamentParticipants.length} participants [${partsWithAvatar} avec portrait], ${previewTournamentMatches.length} matchs, 0 spoiler MJ).`,
  );
}

main();
