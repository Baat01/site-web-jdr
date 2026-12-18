import path from 'node:path';
import dotenv from 'dotenv';
import { createClient } from '@supabase/supabase-js';
import {
  findMarkdownPath,
  parseNpcs,
  parseOrganizations,
  parseStudents,
  parseTop10,
  slugify,
  type ParsedNpc,
  type RelationType,
} from './parse-markdown';
import { VALIDATED_NEW_NPCS, VALIDATED_NEW_ORGS } from './sync-gm-updates';

dotenv.config({ path: path.resolve('.env.local') });
dotenv.config({ path: path.resolve('.env') });

const isDryRun = process.argv.includes('--dry-run');

type PlayerKey = 'Illisio' | 'Kayn' | 'Lios';

function norm(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

// ============================================================================
// 1A. RÉSUMÉS PUBLICS DES ÉLÈVES (students.summary — zéro race/deity modifiée)
// ============================================================================
const PUBLIC_STUDENT_SUMMARIES: { name: string; summary: string }[] = [
  {
    name: 'Admond Traphine',
    summary:
      'Tête de la Classe A (#2), réputé pour sa redoutable magie de feu démontrée lors du tournoi interne. Absent lors de sa demi-finale contre Reinhold (Classe A vs K), il a été la cible principale de l’assaut nocturne de la Classe J sur les dortoirs.',
  },
  {
    name: 'Stath',
    summary:
      'Quatrième prince du royaume de Krirjas et frère jumeau de Midori. Vainqueur du Tournoi de la Classe A face à Kath ; croisé également en ville et au Banquet d’Ostraelys.',
  },
  {
    name: 'Kath',
    summary:
      'Élève de la Classe A ayant surpris toute la promotion en se hissant jusqu’en finale du Tournoi de la Classe A face au prince Stath (2e place).',
  },
  {
    name: 'Alexander',
    summary:
      'Camarade de la Classe A (ex-æquo #61 avec Strix) et petit frère adoptif de Lios. D’un tempérament spontané et loyal, il n’a gardé aucun souvenir de son passage à l’Éveil.',
  },
  {
    name: 'Strix',
    summary:
      'Élève de la Classe A (ex-æquo #61 avec Alexander), qualifié dans le Top 8 de la Classe A.',
  },
  {
    name: 'Sharalei',
    summary:
      'Élève de la Classe A, fille adoptive de la professeure Herma Kursk et sœur de Taelith (Classe K). Elle a donné l’alerte dans les dortoirs en arrivant blessée au début de l’assaut de la Classe J.',
  },
  {
    name: 'Shioh Aon',
    summary:
      'Camarade de la Classe A connu pour ne pas posséder de divinité. Retrouvé par le groupe dans le quartier des artisans de la capitale lors de leur première sortie libre.',
  },
  {
    name: 'Midori',
    summary:
      'Princesse du royaume de Krirjas et sœur jumelle aînée de Stath, membre du Top 4 de la Classe K (#6). Aperçue au tournoi Classe A vs K et au Banquet d’Ostraelys.',
  },
  {
    name: 'Reinhold',
    summary:
      'Membre majeur de la Classe K (#11), issu de la branche extérieure de la famille Leukos. A déclaré forfait lors de sa demi-finale du tournoi Classe A vs K contre Admond (absent).',
  },
  {
    name: 'Taelith',
    summary:
      'Élève de la Classe K (#14) et sœur de Sharalei. Rencontrée en ville lors du week-end précédant le clash Classe A vs Classe K.',
  },
  {
    name: 'Yuuki',
    summary:
      'Élève de la Classe K (#39) et fils des cuisiniers de l’académie (Shosuke et Tamera). S’est excusé auprès du groupe pour l’attitude de certains camarades de sa classe.',
  },
  {
    name: 'Raelyn',
    summary:
      'Élève de la Classe K (#100) ayant remplacé Isana au pied levé lors du tournoi Classe A vs Classe K.',
  },
  {
    name: 'Isana',
    summary:
      'Tête d’affiche de la Classe K qui serait apparemment tout en haut de la promo. Absent pour cause de maladie lors du tournoi Classe A vs Classe K, il a été aperçu au Banquet d’Ostraelys.',
  },
  {
    name: 'Gojelion',
    summary:
      '1er au classement (#1, Classe J), jeune homme aux cheveux blancs et lunettes noires. A neutralisé un groupe entier d’élèves sans effort et mené le trio avancé lors de l’assaut de la Classe J.',
  },
  {
    name: 'Yugo',
    summary:
      'Élève de la Classe J (#92) impliqué dans l’assaut des dortoirs de la Classe A contre Admond, paraissant alors sous influence et en lutte contre lui-même.',
  },
  {
    name: 'Caelis',
    summary:
      'Membre du trio avancé de la Classe J ayant affronté le groupe dans la forêt lors de l’assaut des dortoirs, utilisant des pièges d’ombre.',
  },
  {
    name: 'Nohara',
    summary:
      'Membre du trio avancé de la Classe J ayant affronté le groupe dans la forêt lors de l’assaut des dortoirs, capable de relier deux adversaires entre eux par résonance.',
  },
  {
    name: 'Etsuko',
    summary:
      'Camarade de la Classe A (#101), combattante maniant les armes avec précision, qualifiée dans la classe des protagonistes.',
  },
  {
    name: 'Kayn',
    summary:
      'Élève de la Classe A (#40) et vainqueur du tournoi Classe A vs Classe K à l’issue d’une finale interrompue. A participé à la défense lors de l’assaut de la Classe J et à la sécurité du Banquet d’Ostraelys.',
  },
  {
    name: 'Lios',
    summary:
      'Élève de la Classe A (#105) et grand frère adoptif d’Alexander. A déjoué tous les pronostics en décrochant la 3e place au Tournoi de la Classe A et a participé à la défense contre la Classe J et au Banquet d’Ostraelys.',
  },
  {
    name: 'Illisio',
    summary: 'Élève arrivé en cours d’année de la Classe A.',
  },
];

// ============================================================================
// 1B. PNJ PUBLICS (is_revealed = true) + PNJ CIBLÉS (revealed_to_user_ids)
// ============================================================================
interface NpcKnowledgeDef {
  name: string;
  aliases?: string[];
  mode: 'public' | 'targeted';
  revealedTo?: PlayerKey[];
  summary: string;
}

const NPC_KNOWLEDGE: NpcKnowledgeDef[] = [
  // --- Section 1B : Public ---
  {
    name: 'Xavier Dravosk',
    mode: 'public',
    summary:
      'Fondateur et directeur de l’Académie Shining Diamond depuis environ 80 ans. Figure respectée qui supervise notamment les grands tournois et la sécurité de l’établissement.',
  },
  {
    name: 'Bisec',
    mode: 'public',
    summary:
      'Professeur responsable de la Classe A. Il encadre la classe, a annoncé le tournoi Classe A vs K et a indiqué aux élèves l’ouverture de la Guilde des Aventuriers et les entretiens de la Police Internationale.',
  },
  {
    name: 'Okada',
    mode: 'public',
    summary:
      'Professeur référent de métaphysique à Shining Diamond. Présent dès l’Éveil et aux débats sur la hiérarchie des dieux, il s’est montré attentif à la progression des élèves de la Classe A.',
  },
  {
    name: 'Herma Kursk',
    mode: 'public',
    summary:
      'Professeure référente de duel magique à Shining Diamond, réputée exigeante lors des entraînements pratiques.',
  },
  {
    name: 'Hélène',
    mode: 'public',
    summary:
      'Nouvelle professeure de combat au corps-à-corps recrutée cette année à Shining Diamond. Elle a recommandé Lios à l’académie lors de son arrivée.',
  },
  {
    name: 'Marian Norwin',
    mode: 'public',
    summary:
      'Professeure à temps complet de Shining Diamond, présente lors de la cérémonie de l’Éveil des premières années.',
  },
  {
    name: 'Kaelen Pegnory',
    mode: 'public',
    summary:
      'Professeur à temps complet à Shining Diamond et représentant de la famille ducale Pegnory, croisé notamment au Banquet d’Ostraelys.',
  },
  {
    name: 'Shise',
    mode: 'public',
    summary:
      'Nouvelle professeure de Shining Diamond. Elle s’est occupée d’Alexander juste après son épreuve d’Éveil.',
  },
  {
    name: 'Sairen',
    mode: 'public',
    summary:
      'Professeur principal à Shining Diamond, parfois aperçu en compagnie d’Okada et de Bisec.',
  },
  {
    name: 'Heatcliff',
    mode: 'public',
    summary: 'Professeur principal à Shining Diamond.',
  },
  {
    name: 'Shosuke',
    mode: 'public',
    summary:
      'Chef cuisinier de la cantine de Shining Diamond, époux de Tamera et père de Yuuki (Classe K).',
  },
  {
    name: 'Tamera',
    mode: 'public',
    summary: 'Cuisinière de l’Académie Shining Diamond, épouse de Shosuke et mère de Yuuki.',
  },
  {
    name: 'Hamish',
    mode: 'public',
    summary: 'Bibliothécaire de l’Académie Shining Diamond.',
  },
  {
    name: 'Yasunobu',
    mode: 'public',
    summary: 'Responsable de la sécurité au sein de l’Académie Shining Diamond.',
  },
  {
    name: 'Theliel',
    mode: 'public',
    summary:
      'Intermédiaire unique rencontrée par tous les jeunes lors de la cérémonie de l’Éveil (l’Oracle) pour accéder aux portes des divinités.',
  },
  {
    name: 'Shigeru Lysmeran',
    mode: 'public',
    summary:
      'Professeur impliqué derrière l’assaut nocturne de la Classe J contre la Classe A, agissant pour le compte d’une mystérieuse organisation nommée KuroHoshi.',
  },
  {
    name: 'Cassie Selmore',
    aliases: ['Cassiopée (Cassie) Selmore', 'Cassiopée Selmore'],
    mode: 'public',
    summary:
      'Agente de la Police Internationale intervenue lors de la crise de l’assaut de la Classe J, puis revenue à Shining Diamond pour mener des entretiens d’enquête auprès des élèves et professeurs.',
  },
  {
    name: 'Krir 15th',
    mode: 'public',
    summary:
      'Roi actuel de Krirjas, père de Stath et Midori. Il a ouvert le Banquet des Raretés d’Ostraelys par un discours solennel devant les délégations étrangères.',
  },
  {
    name: 'Thorkell',
    mode: 'public',
    summary: 'Prince héritier de la famille royale de Krirjas, présent au Banquet d’Ostraelys.',
  },
  {
    name: 'Dante',
    mode: 'public',
    summary:
      'Deuxième prince de la famille royale de Krirjas, aperçu parmi les dignitaires du Banquet d’Ostraelys.',
  },
  {
    name: 'Pedro',
    mode: 'public',
    summary:
      'Maître des enchères au masque et à la canne à pommeau d’argent lors du Banquet des Raretés d’Ostraelys.',
  },
  {
    name: 'Dracul Labutte Elkaera',
    mode: 'public',
    summary:
      'Combattant masqué de l’Armée Révolutionnaire ayant participé à l’attaque du Banquet d’Ostraelys.',
  },
  // Dignitaires d'Ostraelys validés (Lya + uniquement Seridan, Cleodia, Caiwel, Ulgital)
  {
    name: 'Lya',
    mode: 'public',
    summary: 'Invitée présente au Banquet des Raretés d’Ostraelys.',
  },
  {
    name: 'Seridan',
    mode: 'public',
    summary: 'Représentant de Tilvokh au Banquet des Raretés d’Ostraelys.',
  },
  {
    name: 'Cleodia',
    mode: 'public',
    summary: 'Représentante d’Hermarnos au Banquet des Raretés d’Ostraelys.',
  },
  {
    name: 'Caiwel Pegnory',
    aliases: ['Caiwel'],
    mode: 'public',
    summary: 'Représentant de la famille Pegnory au Banquet des Raretés d’Ostraelys.',
  },
  {
    name: 'Ulgital Pegnory',
    aliases: ['Ulgital'],
    mode: 'public',
    summary: 'Représentant de la famille Pegnory au Banquet des Raretés d’Ostraelys.',
  },
  // Trio Classe J
  {
    name: 'Nael Zhiren',
    mode: 'public',
    summary: 'Élève de la Classe J ayant pris part à l’assaut nocturne contre les dortoirs de la Classe A.',
  },
  {
    name: 'Velka Myris',
    mode: 'public',
    summary: 'Élève de la Classe J ayant pris part à l’assaut nocturne contre les dortoirs de la Classe A.',
  },
  {
    name: 'Arkaris Vell',
    mode: 'public',
    summary: 'Élève de la Classe J ayant pris part à l’assaut nocturne contre les dortoirs de la Classe A.',
  },

  // --- Section 2 : Illisio uniquement ---
  {
    name: 'Yuna',
    mode: 'targeted',
    revealedTo: ['Illisio'],
    summary: 'Réceptionniste du Colisée de Krirjas.',
  },
  {
    name: 'Darius Jolt',
    mode: 'targeted',
    revealedTo: ['Illisio'],
    summary: 'Commentateur officiel du Colisée de Krirjas croisé lors des combats en arène.',
  },
  {
    name: 'Rael Leukos',
    mode: 'targeted',
    revealedTo: ['Illisio'],
    summary: 'Héritier de la Famille Ducale Leukos.',
  },
  {
    name: 'Varedhel',
    aliases: ['Varedhel Leukos'],
    mode: 'targeted',
    revealedTo: ['Illisio'],
    summary: 'Parent du domaine ducal Leukos.',
  },
  {
    name: 'Darieth',
    aliases: ['Darieth Leukos'],
    mode: 'targeted',
    revealedTo: ['Illisio'],
    summary: 'Mère au domaine ducal Leukos.',
  },
  {
    name: 'Aebalar',
    aliases: ['Aebalar Leukos'],
    mode: 'targeted',
    revealedTo: ['Illisio'],
    summary: 'Patriarche de la Famille Ducale Leukos.',
  },
  {
    name: 'John Smith',
    mode: 'targeted',
    revealedTo: ['Illisio'],
    summary: 'Majordome du domaine ducal Leukos.',
  },
  {
    name: 'Gabriel Leukos',
    mode: 'targeted',
    revealedTo: ['Illisio'],
    summary: 'Ancien et conseiller du patriarche Aebalar au domaine Leukos.',
  },
  {
    name: 'Miguel',
    mode: 'targeted',
    revealedTo: ['Illisio'],
    summary: 'Contact rencontré au sein de KuroHoshi.',
  },
  {
    name: 'Certa',
    mode: 'targeted',
    revealedTo: ['Illisio'],
    summary: 'Responsable d’une cellule d’enquête de la Police Internationale.',
  },
  {
    name: 'Sena',
    mode: 'targeted',
    revealedTo: ['Illisio'],
    summary: 'Membre de la cellule d’enquête Certa (Police Internationale).',
  },
  {
    name: 'Ten',
    mode: 'targeted',
    revealedTo: ['Illisio'],
    summary: 'Membre de la cellule d’enquête Certa (Police Internationale).',
  },
  {
    name: 'Mr. Penguin',
    mode: 'targeted',
    revealedTo: ['Illisio'],
    summary: 'Membre de la cellule d’enquête Certa (Police Internationale).',
  },
  {
    name: 'Richal Solor',
    mode: 'targeted',
    revealedTo: ['Illisio'],
    summary: 'Duc identifié au cours de l’enquête sur Le Souffle Divin.',
  },
  {
    name: 'Steinbeck',
    mode: 'targeted',
    revealedTo: ['Illisio'],
    summary: 'Dirigeant de la Guilde des Marchands.',
  },
  {
    name: 'Hemel',
    mode: 'targeted',
    revealedTo: ['Illisio'],
    summary: 'Vieil homme qui aidait l’orphelinat de Yuna.',
  },
  {
    name: 'Jean Michel du 73',
    mode: 'targeted',
    revealedTo: ['Illisio'],
    summary: 'Combattant affronté au Colisée de Krirjas.',
  },
  {
    name: 'Thierry',
    mode: 'targeted',
    revealedTo: ['Illisio'],
    summary: 'Combattant affronté au Colisée de Krirjas.',
  },
  {
    name: 'Erth',
    mode: 'targeted',
    revealedTo: ['Illisio'],
    summary: 'Candidat expulsé avant l’examen d’entrée à Shining Diamond.',
  },

  // --- Section 3 : Kayn uniquement ---
  {
    name: 'Kim Nak-Oh',
    mode: 'targeted',
    revealedTo: ['Kayn'],
    summary: 'Agent de la Police Internationale.',
  },
  {
    name: 'Zeltiel',
    aliases: ['Zeltiel Pegnory'],
    mode: 'targeted',
    revealedTo: ['Kayn'],
    summary: 'Patriarche de la Famille Ducale Pegnory.',
  },
  {
    name: 'Zealdinim Pegnory',
    aliases: ['Zealdinim'],
    mode: 'targeted',
    revealedTo: ['Kayn'],
    summary: 'Membre de la Famille Ducale Pegnory.',
  },
  {
    name: 'Wylrel',
    aliases: ['Wylrel Pegnory'],
    mode: 'targeted',
    revealedTo: ['Kayn'],
    summary: 'Membre de la Famille Ducale Pegnory.',
  },
  {
    name: 'Reinem',
    aliases: ['Reinem Pegnory'],
    mode: 'targeted',
    revealedTo: ['Kayn'],
    summary: 'Membre de la Famille Ducale Pegnory.',
  },
  {
    name: 'Mylgil',
    aliases: ['Mylgil Pegnory'],
    mode: 'targeted',
    revealedTo: ['Kayn'],
    summary: 'Membre de la Famille Ducale Pegnory.',
  },
  {
    name: 'Yklivain Pegnory',
    aliases: ['Yklivain'],
    mode: 'targeted',
    revealedTo: ['Kayn'],
    summary: 'Ancien de la Famille Ducale Pegnory.',
  },
  {
    name: 'Niri Pegnory',
    aliases: ['Niri'],
    mode: 'targeted',
    revealedTo: ['Kayn'],
    summary: 'Ancienne de la Famille Ducale Pegnory.',
  },
  {
    name: 'Dralvola Pegnory',
    aliases: ['Dralvola'],
    mode: 'targeted',
    revealedTo: ['Kayn'],
    summary: 'Ancienne de la Famille Ducale Pegnory.',
  },
  {
    name: 'Elwin Pegnory',
    aliases: ['Elwin'],
    mode: 'targeted',
    revealedTo: ['Kayn'],
    summary: 'Ancien de la Famille Ducale Pegnory.',
  },
  {
    name: 'Mendar',
    mode: 'targeted',
    revealedTo: ['Kayn'],
    summary: 'Chef des colporteurs itinérants ayant escorté Kayn jusqu’à la capitale.',
  },
  {
    name: 'Platane',
    mode: 'targeted',
    revealedTo: ['Kayn'],
    summary: 'Vendeur de catalyseurs à la capitale.',
  },
  {
    name: 'Umeko',
    mode: 'targeted',
    revealedTo: ['Kayn'],
    summary: 'Contact rencontré lors de l’inscription à la Guilde des Aventuriers.',
  },

  // --- Section 4 : Lios uniquement ---
  {
    name: 'Sarah',
    mode: 'targeted',
    revealedTo: ['Lios'],
    summary: 'Dieu du temps que je connais depuis l’Éveil.',
  },

  // --- Section 5 : Duo Illisio + Kayn uniquement ---
  {
    name: 'Emma',
    mode: 'targeted',
    revealedTo: ['Illisio', 'Kayn'],
    summary:
      'Agente de la Police Internationale rencontrée à Shining Diamond lors des entretiens menés par la cellule de Cassie.',
  },
];

// ============================================================================
// 1C. ORGANISATIONS PUBLIQUES & CIBLÉES
// ============================================================================
interface OrgKnowledgeDef {
  name: string;
  mode: 'public' | 'targeted';
  revealedTo?: PlayerKey[];
  summary: string;
}

const ORG_KNOWLEDGE: OrgKnowledgeDef[] = [
  {
    name: 'Académie Shining Diamond',
    mode: 'public',
    summary:
      'Plus grande académie de magie et d’arts martiaux du royaume de Krirjas, fondée par Xavier Dravosk.',
  },
  {
    name: 'Famille Royale de Krirjas',
    mode: 'public',
    summary:
      'Maison souveraine du royaume de Krirjas dirigée par le roi Krir 15th (princes Thorkell, Dante, Stath et princesse Midori).',
  },
  {
    name: 'Arène de Krirjas',
    mode: 'public',
    summary:
      'Grand colisée de la capitale accueillant des combats officiels classés par ligues (Iron, Bronze, Silver, Gold).',
  },
  {
    name: 'Guilde des Aventuriers',
    mode: 'public',
    summary:
      'Guilde continentale de missions et d’exploration dont l’ouverture à la capitale a été annoncée par Bisec.',
  },
  {
    name: 'Guilde des Marchands',
    mode: 'public',
    summary: 'Principale guilde commerciale de la capitale de Krirjas.',
  },
  {
    name: 'Police Internationale',
    mode: 'public',
    summary:
      'Organisme d’enquête et d’intervention international venu enquêter à Shining Diamond après l’assaut de la Classe J et le Banquet d’Ostraelys.',
  },
  {
    name: 'Famille Ducale Leukos',
    mode: 'public',
    summary: 'L’une des 4 grandes familles ducales du royaume de Krirjas (Elfes).',
  },
  {
    name: 'Famille Ducale Pegnory',
    mode: 'public',
    summary: 'L’une des 4 grandes familles ducales du royaume de Krirjas (Aasimars).',
  },
  {
    name: 'Famille Ducale Astares (Kitsune)',
    mode: 'public',
    summary: 'L’une des 4 grandes familles ducales du royaume de Krirjas (Kitsune).',
  },
  {
    name: 'Famille Ducale Polignac (Nains)',
    mode: 'public',
    summary: 'L’une des 4 grandes familles ducales du royaume de Krirjas (Nains).',
  },
  {
    name: 'Armée Révolutionnaire de Krirjas',
    mode: 'public',
    summary: 'Faction armée responsable de l’attaque terroriste contre le Banquet d’Ostraelys.',
  },
  {
    name: 'KuroHoshi',
    mode: 'public',
    summary:
      'Mystérieuse organisation clandestine mentionnée lors de l’assaut de la Classe J (liée à Shigeru).',
  },
  // Organisations ciblées
  {
    name: 'Unknown',
    mode: 'targeted',
    revealedTo: ['Kayn'],
    summary: 'Organisation secrète.',
  },
  {
    name: 'Tarot Club',
    mode: 'targeted',
    revealedTo: ['Lios'],
    summary: 'Cercle secret structuré autour des Arcanes du Tarot.',
  },
];

// ============================================================================
// NOTES PRIVÉES PAR JOUEUR (entity_notes, is_private = true)
// ============================================================================
interface PrivateNoteDef {
  author: PlayerKey;
  entityType: 'student' | 'npc' | 'organization';
  entityName: string;
  content: string;
}

const PRIVATE_NOTES: PrivateNoteDef[] = [
  // --- Section 2 : Illisio ---
  {
    author: 'Illisio',
    entityType: 'npc',
    entityName: 'Yuna',
    content:
      'Réceptionniste du Colisée de Krirjas avec qui j’ai partagé un repas et noué un lien fort.',
  },
  {
    author: 'Illisio',
    entityType: 'npc',
    entityName: 'Darius Jolt',
    content: 'Commentateur officiel du Colisée de Krirjas croisé lors de mes combats en arène.',
  },
  {
    author: 'Illisio',
    entityType: 'npc',
    entityName: 'Rael Leukos',
    content:
      'Mon frère aîné au domaine Leukos. Cloué au lit par une grave maladie pendant 1 an et demi suite à un pari lors de son Éveil, il est désormais remis sur pied et devenu apôtre du Dieu de la Justice (Tyr). Je prenais sa place à Shining Diamond.',
  },
  {
    author: 'Illisio',
    entityType: 'npc',
    entityName: 'Varedhel',
    content:
      'Mes parents (Varedhel et Darieth) et le patriarche Aebalar au domaine ducal Leukos. Ils m’ont rappelé au domaine après le rétablissement de Rael et discuté avec Okada de la suite de ma scolarité.',
  },
  {
    author: 'Illisio',
    entityType: 'npc',
    entityName: 'Darieth',
    content:
      'Mes parents (Varedhel et Darieth) et le patriarche Aebalar au domaine ducal Leukos. Ils m’ont rappelé au domaine après le rétablissement de Rael et discuté avec Okada de la suite de ma scolarité.',
  },
  {
    author: 'Illisio',
    entityType: 'npc',
    entityName: 'Aebalar',
    content:
      'Mes parents (Varedhel et Darieth) et le patriarche Aebalar au domaine ducal Leukos. Ils m’ont rappelé au domaine après le rétablissement de Rael et discuté avec Okada de la suite de ma scolarité.',
  },
  {
    author: 'Illisio',
    entityType: 'npc',
    entityName: 'John Smith',
    content:
      'Majordome du domaine Leukos, seul domestique bienveillant envers moi. Il m’a prévenu que je devais rentrer au domaine.',
  },
  {
    author: 'Illisio',
    entityType: 'npc',
    entityName: 'Gabriel Leukos',
    content:
      'Très vieil ancien et conseiller du patriarche Aebalar (non combattant, cercle 2–3). J’ai reçu un billet anonyme m’ordonnant de l’assassiner ; la Division 4 de KuroHoshi a découvert qu’il faisait lui-même partie de KuroHoshi.',
  },
  {
    author: 'Illisio',
    entityType: 'student',
    entityName: 'Reinhold',
    content:
      'Après notre échange au tournoi, Reinhold m’a chuchoté qu’il avait compris ma véritable identité (Illisio et non Rael) et m’a assuré qu’il garderait le secret. Il m’a aussi prévenu avant Ostraelys de la menace terroriste.',
  },
  {
    author: 'Illisio',
    entityType: 'organization',
    entityName: 'KuroHoshi',
    content:
      'J’ai intégré la Division 3 de KuroHoshi sous les ordres de Shigeru (et rencontré les 13 chefs de section ainsi que Miguel). Ma mission actuelle est de constituer un dossier (Bingo Book) sur les jeunes élèves à fort potentiel. La Division 4 enquête sur une taupe interne suite au billet concernant Gabriel.',
  },
  {
    author: 'Illisio',
    entityType: 'npc',
    entityName: 'Shigeru Lysmeran',
    content:
      'J’ai intégré la Division 3 de KuroHoshi sous les ordres de Shigeru (et rencontré les 13 chefs de section ainsi que Miguel). Ma mission actuelle est de constituer un dossier (Bingo Book) sur les jeunes élèves à fort potentiel.',
  },
  {
    author: 'Illisio',
    entityType: 'npc',
    entityName: 'Miguel',
    content:
      'Rencontré au sein de KuroHoshi ; la Division 4 enquête sur une taupe interne suite au billet concernant Gabriel.',
  },
  {
    author: 'Illisio',
    entityType: 'npc',
    entityName: 'Certa',
    content:
      'Branche d’enquête de la Police Internationale dirigée par Certa (distincte de la cellule de Cassie et Kim Nak-Oh). Sur demande du directeur Dravosk, j’ai coopéré avec Sena, Ten et Mr. Penguin sur l’affaire de la drogue Le Souffle Divin circulant dans l’académie (victimes identifiées : Rimeil, Shioh, Shunro).',
  },
  {
    author: 'Illisio',
    entityType: 'npc',
    entityName: 'Sena',
    content:
      'Membre de la cellule d’enquête de Certa (Police Internationale) avec qui j’ai coopéré sur l’affaire du Souffle Divin.',
  },
  {
    author: 'Illisio',
    entityType: 'npc',
    entityName: 'Ten',
    content:
      'Membre de la cellule d’enquête de Certa (Police Internationale) avec qui j’ai coopéré sur l’affaire du Souffle Divin.',
  },
  {
    author: 'Illisio',
    entityType: 'npc',
    entityName: 'Mr. Penguin',
    content:
      'Membre de la cellule d’enquête de Certa (Police Internationale) avec qui j’ai coopéré sur l’affaire du Souffle Divin.',
  },
  {
    author: 'Illisio',
    entityType: 'npc',
    entityName: 'Richal Solor',
    content:
      'Duc identifié au cours de l’enquête avec la cellule Certa comme intermédiaire dans l’introduction du Souffle Divin à Shining Diamond.',
  },
  {
    author: 'Illisio',
    entityType: 'npc',
    entityName: 'Steinbeck',
    content: 'Dirigeant de la Guilde des Marchands.',
  },
  {
    author: 'Illisio',
    entityType: 'npc',
    entityName: 'Hemel',
    content: 'Vieil homme qui aidait l’orphelinat de Yuna.',
  },
  {
    author: 'Illisio',
    entityType: 'student',
    entityName: 'Mahiru Hiruma',
    content:
      'Combattant affronté en ligue Silver au Colisée de Krirjas ; j’en ai appris davantage sur lui et sa bande lors d’un repas au restaurant.',
  },
  {
    author: 'Illisio',
    entityType: 'npc',
    entityName: 'Jean Michel du 73',
    content: 'Combattant affronté en ligue Iron/Bronze au Colisée de Krirjas.',
  },
  {
    author: 'Illisio',
    entityType: 'npc',
    entityName: 'Thierry',
    content: 'Combattant affronté en ligue Iron/Bronze au Colisée de Krirjas.',
  },
  {
    author: 'Illisio',
    entityType: 'npc',
    entityName: 'Erth',
    content:
      'Candidat prétentieux m’ayant provoqué et attaqué à l’entrée de Shining Diamond ; un professeur aux longs cheveux rouges a brisé sa baguette et l’a fait expulser.',
  },
  {
    author: 'Illisio',
    entityType: 'student',
    entityName: 'Akifumi',
    content:
      'Combattant affronté en ligue Silver au Colisée de Krirjas ; je l’ai également recroisé au Colisée en compagnie de Kayn.',
  },

  // --- Section 3 : Kayn ---
  {
    author: 'Kayn',
    entityType: 'organization',
    entityName: 'Unknown',
    content:
      'Organisation secrète dans laquelle j’ai été enrôlé de force. Première mission confiée : localiser discrètement un fragment de relique caché à Shining Diamond (dans la salle des trésors sous la Stèle).',
  },
  {
    author: 'Kayn',
    entityType: 'npc',
    entityName: 'Kim Nak-Oh',
    content:
      'Agent brutal de la Police Internationale qui m’a arrêté et passé à tabac en interrogatoire après mon entretien tendu avec Cassie. En m’évadant, j’ai incendié le poste et gravement brûlé son visage.',
  },
  {
    author: 'Kayn',
    entityType: 'npc',
    entityName: 'Emma',
    content:
      'Jeune agente de la Police Internationale envoyée pour m’interpeller avant Kim Nak-Oh ; elle a été sauvée de l’incendie du poste par Cassie.',
  },
  {
    author: 'Kayn',
    entityType: 'npc',
    entityName: 'Cassie Selmore',
    content:
      'Mon entretien tendu avec elle (où Okada est intervenu) a débouché sur mon arrestation pour entrave à une enquête officielle par sa cellule.',
  },
  {
    author: 'Kayn',
    entityType: 'student',
    entityName: 'Akifumi',
    content:
      'Rencontré sur indication d’Etsuko. Il m’entraîne à l’escrime de Bylanthes en échange de mon aide pour une mission Rang Gold de la Guilde des Aventuriers : explorer des ruines en périphérie du territoire Aasimar afin de trouver un artefact capable de guérir la fille malade de Nargerk Dowsworn.',
  },
  {
    author: 'Kayn',
    entityType: 'student',
    entityName: 'Kaïren',
    content: 'Combattant affronté et vaincu en ligue Silver au Colisée de Krirjas.',
  },
  {
    author: 'Kayn',
    entityType: 'npc',
    entityName: 'Heatcliff',
    content:
      'Sortie d’entraînement avec lui après l’obtention de ma technique Point Mort auprès de Bisec.',
  },
  {
    author: 'Kayn',
    entityType: 'organization',
    entityName: 'Famille Ducale Pegnory',
    content:
      'Domaine familial à la frontière d’Elhorelosea où j’étais domestique avant de recevoir l’invitation à Shining Diamond signée “M”. Le patriarche Zeltiel et ses fils sont condescendants envers les serviteurs (seule Mylgil ne m’a jamais maltraité), et les anciens Yklivain, Caiwel, Niri, Dralvola et Elwin dirigent la maison.',
  },
  {
    author: 'Kayn',
    entityType: 'npc',
    entityName: 'Mendar',
    content: 'Chef des colporteurs itinérants qui m’ont escorté jusqu’à la capitale.',
  },
  {
    author: 'Kayn',
    entityType: 'npc',
    entityName: 'Platane',
    content:
      'Vendeur de catalyseurs qui m’a vendu ma baguette en sapin et corne de basilic.',
  },
  {
    author: 'Kayn',
    entityType: 'npc',
    entityName: 'Umeko',
    content: 'Contact rencontré lors de mon inscription à la Guilde des Aventuriers.',
  },

  // --- Section 4 : Lios ---
  {
    author: 'Lios',
    entityType: 'organization',
    entityName: 'Tarot Club',
    content: 'Cercle secret auquel j’appartiens, structuré autour des Arcanes du Tarot.',
  },
  {
    author: 'Lios',
    entityType: 'npc',
    entityName: 'Okada',
    content:
      'Après notre discussion autour de l’étrange montre disparue à l’Éveil, il a accepté de m’entraîner en particulier pendant le mois libre (avec Kaelen), m’aidant à développer mes applications temporelles (Dive Back Feinte, Rewind Time, Temporal Surge), m’a remis mon sablier à l’Auberge de la Lune Bleue et m’a proposé des missions.',
  },
  {
    author: 'Lios',
    entityType: 'npc',
    entityName: 'Sarah',
    content: 'Dieu du temps que je connais depuis l’Éveil.',
  },
  {
    author: 'Lios',
    entityType: 'student',
    entityName: 'Mahiru Hiruma',
    content: 'Observé lors d’un match à l’Arène de Krirjas et partagé un repas avec lui durant le mois libre.',
  },
];

// ============================================================================
// RELATIONS PUBLIQUES & PRIVÉES (entity_relations)
// ============================================================================
interface RelationDef {
  key: string;
  sourceType: 'student' | 'npc' | 'organization';
  sourceName: string;
  targetType: 'student' | 'npc' | 'organization';
  targetName: string;
  relationType: RelationType;
  label: string;
  description: string | null;
  bidirectional: boolean;
  visibility: 'public' | 'private';
  owner?: PlayerKey;
}

const RELATIONS: RelationDef[] = [
  // Publiques (Section 1C + Sharalei/Herma)
  {
    key: 'pk-v7:pub:lios-alexander',
    sourceType: 'student',
    sourceName: 'Lios',
    targetType: 'student',
    targetName: 'Alexander',
    relationType: 'Famille',
    label: 'Frères adoptifs',
    description: null,
    bidirectional: true,
    visibility: 'public',
  },
  {
    key: 'pk-v7:pub:stath-midori',
    sourceType: 'student',
    sourceName: 'Stath',
    targetType: 'student',
    targetName: 'Midori',
    relationType: 'Famille',
    label: 'Frère et sœur jumeaux royaux',
    description: null,
    bidirectional: true,
    visibility: 'public',
  },
  {
    key: 'pk-v7:pub:sharalei-taelith',
    sourceType: 'student',
    sourceName: 'Sharalei',
    targetType: 'student',
    targetName: 'Taelith',
    relationType: 'Famille',
    label: 'Sœurs',
    description: null,
    bidirectional: true,
    visibility: 'public',
  },
  {
    key: 'pk-v7:pub:sharalei-herma',
    sourceType: 'student',
    sourceName: 'Sharalei',
    targetType: 'npc',
    targetName: 'Herma Kursk',
    relationType: 'Famille',
    label: 'Fille adoptive',
    description: 'Sharalei est la fille adoptive de la professeure Herma Kursk.',
    bidirectional: false,
    visibility: 'public',
  },
  {
    key: 'pk-v7:pub:yuuki-shosuke',
    sourceType: 'student',
    sourceName: 'Yuuki',
    targetType: 'npc',
    targetName: 'Shosuke',
    relationType: 'Famille',
    label: 'Fils des cuisiniers',
    description: null,
    bidirectional: false,
    visibility: 'public',
  },
  {
    key: 'pk-v7:pub:yuuki-tamera',
    sourceType: 'student',
    sourceName: 'Yuuki',
    targetType: 'npc',
    targetName: 'Tamera',
    relationType: 'Famille',
    label: 'Fils des cuisiniers',
    description: null,
    bidirectional: false,
    visibility: 'public',
  },
  // Privées Illisio
  {
    key: 'pk-v7:illisio:illisio-rael',
    sourceType: 'student',
    sourceName: 'Illisio',
    targetType: 'npc',
    targetName: 'Rael Leukos',
    relationType: 'Famille',
    label: 'Frère aîné',
    description: 'Je prenais sa place à Shining Diamond.',
    bidirectional: true,
    visibility: 'private',
    owner: 'Illisio',
  },
  {
    key: 'pk-v7:illisio:johnsmith-illisio',
    sourceType: 'npc',
    sourceName: 'John Smith',
    targetType: 'student',
    targetName: 'Illisio',
    relationType: 'Allié',
    label: 'Majordome bienveillant',
    description: null,
    bidirectional: false,
    visibility: 'private',
    owner: 'Illisio',
  },
  // Privées Kayn
  {
    key: 'pk-v7:kayn:kim-kayn',
    sourceType: 'npc',
    sourceName: 'Kim Nak-Oh',
    targetType: 'student',
    targetName: 'Kayn',
    relationType: 'Ennemi',
    label: 'Affrontement au poste',
    description: 'Brûlé au visage lors de l’évasion de Kayn.',
    bidirectional: false,
    visibility: 'private',
    owner: 'Kayn',
  },
  {
    key: 'pk-v7:kayn:akifumi-kayn',
    sourceType: 'student',
    sourceName: 'Akifumi',
    targetType: 'student',
    targetName: 'Kayn',
    relationType: 'Mentor',
    label: 'Entraînement escrime de Bylanthes',
    description: null,
    bidirectional: false,
    visibility: 'private',
    owner: 'Kayn',
  },
  // Privées Lios
  {
    key: 'pk-v7:lios:okada-lios',
    sourceType: 'npc',
    sourceName: 'Okada',
    targetType: 'student',
    targetName: 'Lios',
    relationType: 'Mentor',
    label: 'Professeur particulier',
    description: 'Entraînement temporel pendant le mois libre.',
    bidirectional: false,
    visibility: 'private',
    owner: 'Lios',
  },
];

// ============================================================================
// EXÉCUTION (DRY-RUN & APPLY)
// ============================================================================
async function main() {
  const mdPath = findMarkdownPath();
  const parsedStudents = parseStudents(mdPath);
  const parsedTop10 = parseTop10(mdPath);
  const parsedNpcs = parseNpcs(mdPath, parsedStudents, parsedTop10);
  const parsedOrgs = parseOrganizations(parsedStudents, parsedNpcs, parsedTop10);

  // Construire les index de référence complets (parse-markdown + sync-gm-updates)
  const localStuMap = new Map<string, string>();
  for (const s of parsedStudents) localStuMap.set(norm(s.name), s.name);

  const localNpcByNorm = new Map<string, { name: string; slug: string; parsed?: ParsedNpc; syncDef?: (typeof VALIDATED_NEW_NPCS)[number] }>();
  for (const n of parsedNpcs) {
    const entry = { name: n.name, slug: n.slug, parsed: n };
    localNpcByNorm.set(norm(n.name), entry);
    for (const a of n.aliases ?? []) localNpcByNorm.set(norm(a), entry);
  }
  for (const d of VALIDATED_NEW_NPCS) {
    if (!localNpcByNorm.has(norm(d.name))) {
      const entry = { name: d.name, slug: slugify(d.name), syncDef: d };
      localNpcByNorm.set(norm(d.name), entry);
      for (const a of d.aliases ?? []) {
        if (!localNpcByNorm.has(norm(a))) localNpcByNorm.set(norm(a), entry);
      }
    }
  }

  const localOrgByNorm = new Map<string, string>();
  for (const o of parsedOrgs) localOrgByNorm.set(norm(o.name), o.name);
  for (const o of VALIDATED_NEW_ORGS) {
    if (!localOrgByNorm.has(norm(o.name))) localOrgByNorm.set(norm(o.name), o.name);
  }

  const findLocalNpc = (def: { name: string; aliases?: string[] }) => {
    for (const k of [def.name, ...(def.aliases ?? [])]) {
      const hit = localNpcByNorm.get(norm(k));
      if (hit) return hit;
    }
    return undefined;
  };

  // Vérification complète des cibles
  const missingTargets: string[] = [];

  for (const s of PUBLIC_STUDENT_SUMMARIES) {
    if (!localStuMap.has(norm(s.name))) missingTargets.push(`student:${s.name}`);
  }
  for (const n of NPC_KNOWLEDGE) {
    if (!findLocalNpc(n)) missingTargets.push(`npc:${n.name}`);
  }
  for (const o of ORG_KNOWLEDGE) {
    if (!localOrgByNorm.has(norm(o.name))) missingTargets.push(`org:${o.name}`);
  }
  for (const note of PRIVATE_NOTES) {
    if (note.entityType === 'student' && !localStuMap.has(norm(note.entityName))) {
      missingTargets.push(`note-student:${note.entityName}`);
    } else if (note.entityType === 'npc' && !findLocalNpc({ name: note.entityName })) {
      missingTargets.push(`note-npc:${note.entityName}`);
    } else if (note.entityType === 'organization' && !localOrgByNorm.has(norm(note.entityName))) {
      missingTargets.push(`note-org:${note.entityName}`);
    }
  }
  for (const rel of RELATIONS) {
    const check = (t: 'student' | 'npc' | 'organization', name: string) => {
      if (t === 'student') return localStuMap.has(norm(name));
      if (t === 'npc') return Boolean(findLocalNpc({ name }));
      return localOrgByNorm.has(norm(name));
    };
    if (!check(rel.sourceType, rel.sourceName)) missingTargets.push(`rel-src:${rel.sourceType}:${rel.sourceName}`);
    if (!check(rel.targetType, rel.targetName)) missingTargets.push(`rel-tgt:${rel.targetType}:${rel.targetName}`);
  }

  const publicNpcCount = NPC_KNOWLEDGE.filter((n) => n.mode === 'public').length;
  const targetedNpcCount = NPC_KNOWLEDGE.filter((n) => n.mode === 'targeted').length;
  const publicOrgCount = ORG_KNOWLEDGE.filter((o) => o.mode === 'public').length;
  const targetedOrgCount = ORG_KNOWLEDGE.filter((o) => o.mode === 'targeted').length;
  const notesByAuthor = {
    Illisio: PRIVATE_NOTES.filter((n) => n.author === 'Illisio').length,
    Kayn: PRIVATE_NOTES.filter((n) => n.author === 'Kayn').length,
    Lios: PRIVATE_NOTES.filter((n) => n.author === 'Lios').length,
  };
  const pubRelCount = RELATIONS.filter((r) => r.visibility === 'public').length;
  const privRelCount = RELATIONS.filter((r) => r.visibility === 'private').length;

  console.log(`\n=== SEED PLAYER KNOWLEDGE v7 (${isDryRun ? 'DRY-RUN' : 'APPLY'}) ===`);
  console.log(`  1A. Résumés élèves publics      : ${PUBLIC_STUDENT_SUMMARIES.length}`);
  console.log(`  1B. PNJ publics (is_revealed)   : ${publicNpcCount}`);
  console.log(`  1C. Organisations publiques     : ${publicOrgCount}`);
  console.log(`  1C. Relations publiques         : ${pubRelCount}`);
  console.log(`  2-5. PNJ ciblés (par joueur)    : ${targetedNpcCount}`);
  console.log(`  2-5. Organisations ciblées      : ${targetedOrgCount}`);
  console.log(`  Notes privées (Illisio/Kayn/Lios): ${notesByAuthor.Illisio} / ${notesByAuthor.Kayn} / ${notesByAuthor.Lios}`);
  console.log(`  Relations privées               : ${privRelCount}`);
  console.log(`  Cibles manquantes               : ${missingTargets.length}`);

  if (missingTargets.length > 0) {
    console.error('\nCibles introuvables :', missingTargets.join(', '));
    process.exit(1);
  }

  // Vérifications de conformité explicites aux arbitrages utilisateur
  const checks: [string, boolean][] = [
    ['Strix sans Duskaran', !PUBLIC_STUDENT_SUMMARIES.find((s) => s.name === 'Strix')!.summary.includes('Duskaran')],
    ['Sharalei fille adoptive de Herma', PUBLIC_STUDENT_SUMMARIES.find((s) => s.name === 'Sharalei')!.summary.includes('Herma')],
    ['Isana sans lourde/silencieuse + haut de la promo', !/lourde|silencieuse/i.test(PUBLIC_STUDENT_SUMMARIES.find((s) => s.name === 'Isana')!.summary) && /haut de la promo/i.test(PUBLIC_STUDENT_SUMMARIES.find((s) => s.name === 'Isana')!.summary)],
    ['Gojelion 1er au classement', /1er au classement/i.test(PUBLIC_STUDENT_SUMMARIES.find((s) => s.name === 'Gojelion')!.summary) && !/major/i.test(PUBLIC_STUDENT_SUMMARIES.find((s) => s.name === 'Gojelion')!.summary)],
    ['Caelis pièges d’ombre uniquement', !/spatiaux/i.test(PUBLIC_STUDENT_SUMMARIES.find((s) => s.name === 'Caelis')!.summary)],
    ['Illisio public minimal', PUBLIC_STUDENT_SUMMARIES.find((s) => s.name === 'Illisio')!.summary === 'Élève arrivé en cours d’année de la Classe A.'],
    ['Heatcliff sans entraînements avancés', NPC_KNOWLEDGE.find((n) => n.name === 'Heatcliff')!.summary === 'Professeur principal à Shining Diamond.'],
    ['Hamish sans fondation', NPC_KNOWLEDGE.find((n) => n.name === 'Hamish')!.summary === 'Bibliothécaire de l’Académie Shining Diamond.'],
    ['Pedro sans attaque terroriste', !/terroriste|attaque/i.test(NPC_KNOWLEDGE.find((n) => n.name === 'Pedro')!.summary)],
    ['Uniquement Dracul parmi révolutionnaires', NPC_KNOWLEDGE.some((n) => n.name === 'Dracul Labutte Elkaera') && !NPC_KNOWLEDGE.some((n) => /Icarus|Prophet|Vatul|Sharina|Tarca/i.test(n.name))],
    ['Lya présente sans Astrelya/Top 10', Boolean(NPC_KNOWLEDGE.find((n) => n.name === 'Lya')) && !/astrely|top 10/i.test(NPC_KNOWLEDGE.find((n) => n.name === 'Lya')!.summary)],
    ['KuroHoshi public sans Ostraelys', !/ostraelys/i.test(ORG_KNOWLEDGE.find((o) => o.name === 'KuroHoshi')!.summary)],
    ['Cassie Selmore sans Cassiopée', NPC_KNOWLEDGE.some((n) => n.name === 'Cassie Selmore') && !NPC_KNOWLEDGE.some((n) => n.name.includes('Cassiop'))],
    ['Yuna sans disparition', !/disparu|claquement|clone/i.test(PRIVATE_NOTES.find((n) => n.entityName === 'Yuna')!.content)],
    ['Darius Jolt ajouté pour Illisio', NPC_KNOWLEDGE.some((n) => n.name === 'Darius Jolt' && n.revealedTo?.includes('Illisio'))],
    ['Rael : Je prenais sa place', /Je prenais sa place/.test(PRIVATE_NOTES.find((n) => n.entityName === 'Rael Leukos')!.content)],
    ['John Smith sans bague', !/bague/i.test(PRIVATE_NOTES.find((n) => n.entityName === 'John Smith')!.content)],
    ['Steinbeck minimal', PRIVATE_NOTES.find((n) => n.entityName === 'Steinbeck')!.content === 'Dirigeant de la Guilde des Marchands.'],
    ['Hemel minimal', PRIVATE_NOTES.find((n) => n.entityName === 'Hemel')!.content === 'Vieil homme qui aidait l’orphelinat de Yuna.'],
    ['Kim Nak-Oh sans traque', !/traque/i.test(PRIVATE_NOTES.find((n) => n.entityName === 'Kim Nak-Oh')!.content)],
    ['Akifumi sans premier ministre', !/ministre/i.test(PRIVATE_NOTES.find((n) => n.entityName === 'Akifumi' && n.author === 'Kayn')!.content)],
    ['Pegnory : l’invitation', /l’invitation/.test(PRIVATE_NOTES.find((n) => n.entityName === 'Famille Ducale Pegnory')!.content)],
    ['Guilde Aventuriers : Umeko uniquement', NPC_KNOWLEDGE.some((n) => n.name === 'Umeko') && !NPC_KNOWLEDGE.some((n) => /Kali|Kagurazawa/i.test(n.name))],
    ['Okada Lios : mon sablier / Lune Bleue', /mon sablier.*Lune Bleue/i.test(PRIVATE_NOTES.find((n) => n.entityName === 'Okada' && n.author === 'Lios')!.content)],
    ['Sarah Lios exacte', PRIVATE_NOTES.find((n) => n.entityName === 'Sarah' && n.author === 'Lios')!.content === 'Dieu du temps que je connais depuis l’Éveil.'],
    ['Duo Illisio+Lios exclus (Illisio & Erth)', !PRIVATE_NOTES.some((n) => n.author === 'Lios' && (n.entityName === 'Illisio' || n.entityName === 'Erth')) && !NPC_KNOWLEDGE.find((n) => n.name === 'Erth')?.revealedTo?.includes('Lios')],
  ];

  const failed = checks.filter(([, ok]) => !ok);
  console.log(`\nContrôles arbitrages utilisateur : ${checks.length - failed.length}/${checks.length} OK`);
  for (const [label, ok] of checks) {
    if (!ok) console.error(`  [ECHEC] ${label}`);
  }
  if (failed.length > 0) process.exit(1);

  if (isDryRun) {
    console.log('\nDry-run terminé avec succès : aucune donnée modifiée en base.');
    return;
  }

  // Connexion Supabase Service Role
  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceKey) {
    throw new Error('SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY requis pour exécuter sans --dry-run.');
  }

  const supabase = createClient(supabaseUrl, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  // Charger profils joueurs (Illisio, Kayn, Lios)
  const { data: profiles, error: profErr } = await supabase
    .from('profiles')
    .select('id, username, role');
  if (profErr) throw profErr;

  const playerIds = new Map<PlayerKey, string>();
  for (const p of profiles ?? []) {
    const u = norm(p.username || '');
    if (u === 'illisio') playerIds.set('Illisio', p.id);
    if (u === 'kayn') playerIds.set('Kayn', p.id);
    if (u === 'lios') playerIds.set('Lios', p.id);
  }
  for (const k of ['Illisio', 'Kayn', 'Lios'] as PlayerKey[]) {
    if (!playerIds.has(k)) {
      throw new Error(`Profil joueur « ${k} » introuvable. Lance d’abord : npm run seed:players`);
    }
  }

  // Charger entités existantes
  const { data: dbStudents } = await supabase.from('students').select('id, name, slug, summary');
  const { data: dbNpcs } = await supabase
    .from('npcs')
    .select('id, name, slug, public_summary, is_revealed, revealed_to_user_ids');
  const { data: dbOrgs } = await supabase
    .from('organizations')
    .select('id, name, slug, public_summary, is_revealed, revealed_to_user_ids');

  const stuByNorm = new Map<string, { id: string; name: string; summary: string | null }>();
  for (const s of dbStudents ?? []) stuByNorm.set(norm(s.name), s);

  const npcByNorm = new Map<
    string,
    { id: string; name: string; slug: string; public_summary: string | null; is_revealed: boolean; revealed_to_user_ids: string[] }
  >();
  for (const n of dbNpcs ?? []) {
    npcByNorm.set(norm(n.name), {
      ...n,
      revealed_to_user_ids: Array.isArray(n.revealed_to_user_ids) ? n.revealed_to_user_ids : [],
    });
  }

  const orgByNorm = new Map<
    string,
    { id: string; name: string; slug: string; public_summary: string | null; is_revealed: boolean; revealed_to_user_ids: string[] }
  >();
  for (const o of dbOrgs ?? []) {
    orgByNorm.set(norm(o.name), {
      ...o,
      revealed_to_user_ids: Array.isArray(o.revealed_to_user_ids) ? o.revealed_to_user_ids : [],
    });
  }

  // Helper pour trouver ou insérer un PNJ manquant (ex: Lya, Cleodia, ou PNJ sync)
  async function ensureNpc(def: { name: string; aliases?: string[] }) {
    for (const k of [def.name, ...(def.aliases ?? [])]) {
      const hit = npcByNorm.get(norm(k));
      if (hit) return hit;
    }
    const local = findLocalNpc(def);
    if (!local) return null;
    const p = local.parsed;
    const s = local.syncDef;
    const payload = {
      slug: local.slug,
      name: p?.name ?? s!.name,
      category: p?.category ?? s!.category,
      role_title: p?.role_title ?? s!.role_title,
      affiliation: p?.affiliation ?? s!.affiliation,
      race: null,
      race_confirmed: false,
      status: p?.status ?? s!.status,
      public_summary: null,
      is_revealed: false,
      revealed_to_user_ids: [],
    };
    const { data: inserted, error } = await supabase
      .from('npcs')
      .upsert(payload, { onConflict: 'slug' })
      .select('id, name, slug, public_summary, is_revealed, revealed_to_user_ids')
      .single();
    if (error || !inserted) throw error ?? new Error(`Échec insertion PNJ ${payload.name}`);

    await supabase.from('npc_gm_notes').upsert(
      {
        npc_id: inserted.id,
        gm_summary: p?.gmNotes.gm_summary ?? s!.gm_summary,
        gm_backstory: p?.gmNotes.gm_backstory ?? null,
        gm_personality: p?.gmNotes.gm_personality ?? null,
        gm_abilities: p?.gmNotes.gm_abilities ?? null,
        gm_stats: p?.gmNotes.gm_stats ?? {},
        gm_deity: p?.gmNotes.gm_deity ?? s?.gm_deity ?? null,
        gm_race: p?.gmNotes.gm_race ?? s?.race ?? null,
        inspiration_ref: p?.gmNotes.inspiration_ref ?? null,
        secret_notes: p?.gmNotes.secret_notes ?? s?.secret_notes ?? null,
        source_section: p?.gmNotes.source_section ?? s!.source_section,
      },
      { onConflict: 'npc_id' },
    );

    const record = {
      ...inserted,
      revealed_to_user_ids: Array.isArray(inserted.revealed_to_user_ids) ? inserted.revealed_to_user_ids : [],
    };
    npcByNorm.set(norm(record.name), record);
    return record;
  }

  let stuUpdated = 0;
  let npcUpdated = 0;
  let orgUpdated = 0;
  let notesInserted = 0;
  let relsUpserted = 0;

  // 1A. Résumés élèves (uniquement si summary est vide/null — zéro écrasement)
  for (const sDef of PUBLIC_STUDENT_SUMMARIES) {
    const stu = stuByNorm.get(norm(sDef.name));
    if (!stu) continue;
    if (!stu.summary || !stu.summary.trim()) {
      const { error } = await supabase
        .from('students')
        .update({ summary: sDef.summary })
        .eq('id', stu.id);
      if (!error) stuUpdated++;
    }
  }

  // 1B + 2-5. PNJ publics et ciblés
  for (const nDef of NPC_KNOWLEDGE) {
    const npc = await ensureNpc(nDef);
    if (!npc) continue;
    const updates: Record<string, unknown> = {};
    if (!npc.public_summary || !npc.public_summary.trim()) {
      updates.public_summary = nDef.summary;
    }
    if (nDef.mode === 'public') {
      if (!npc.is_revealed) updates.is_revealed = true;
    } else if (!npc.is_revealed && nDef.revealedTo?.length) {
      const wantedIds = nDef.revealedTo.map((k) => playerIds.get(k)!);
      const merged = Array.from(new Set([...npc.revealed_to_user_ids, ...wantedIds]));
      if (merged.length !== npc.revealed_to_user_ids.length) {
        updates.revealed_to_user_ids = merged;
      }
    }
    if (Object.keys(updates).length > 0) {
      const { error } = await supabase.from('npcs').update(updates).eq('id', npc.id);
      if (!error) npcUpdated++;
    }
  }

  // 1C + 2-5. Organisations publiques et ciblées
  for (const oDef of ORG_KNOWLEDGE) {
    const org = orgByNorm.get(norm(oDef.name));
    if (!org) continue;
    const updates: Record<string, unknown> = {};
    if (!org.public_summary || !org.public_summary.trim()) {
      updates.public_summary = oDef.summary;
    }
    if (oDef.mode === 'public') {
      if (!org.is_revealed) updates.is_revealed = true;
    } else if (!org.is_revealed && oDef.revealedTo?.length) {
      const wantedIds = oDef.revealedTo.map((k) => playerIds.get(k)!);
      const merged = Array.from(new Set([...org.revealed_to_user_ids, ...wantedIds]));
      if (merged.length !== org.revealed_to_user_ids.length) {
        updates.revealed_to_user_ids = merged;
      }
    }
    if (Object.keys(updates).length > 0) {
      const { error } = await supabase.from('organizations').update(updates).eq('id', org.id);
      if (!error) orgUpdated++;
    }
  }

  // Notes privées (idempotent : n'ajoute pas si l'auteur a déjà une note privée identique)
  for (const note of PRIVATE_NOTES) {
    const authorId = playerIds.get(note.author)!;
    let entityId: string | undefined;
    if (note.entityType === 'student') entityId = stuByNorm.get(norm(note.entityName))?.id;
    else if (note.entityType === 'npc') entityId = (await ensureNpc({ name: note.entityName }))?.id;
    else entityId = orgByNorm.get(norm(note.entityName))?.id;
    if (!entityId) continue;

    const { data: existing } = await supabase
      .from('entity_notes')
      .select('id, content')
      .eq('entity_type', note.entityType)
      .eq('entity_id', entityId)
      .eq('author_id', authorId)
      .eq('is_private', true);

    const alreadyExists = (existing ?? []).some((row) => row.content.trim() === note.content.trim());
    if (!alreadyExists) {
      const { error } = await supabase.from('entity_notes').insert({
        entity_type: note.entityType,
        entity_id: entityId,
        author_id: authorId,
        content: note.content,
        is_private: true,
      });
      if (!error) notesInserted++;
    }
  }

  // Relations (upsert idempotent par relation_key pk-v7:...)
  for (const rel of RELATIONS) {
    const resolveId = async (t: 'student' | 'npc' | 'organization', name: string) => {
      if (t === 'student') return stuByNorm.get(norm(name))?.id;
      if (t === 'npc') return (await ensureNpc({ name }))?.id;
      return orgByNorm.get(norm(name))?.id;
    };
    const sourceId = await resolveId(rel.sourceType, rel.sourceName);
    const targetId = await resolveId(rel.targetType, rel.targetName);
    if (!sourceId || !targetId) continue;

    const { error } = await supabase.from('entity_relations').upsert(
      {
        relation_key: rel.key,
        source_type: rel.sourceType,
        source_id: sourceId,
        target_type: rel.targetType,
        target_id: targetId,
        relation_type: rel.relationType,
        label: rel.label,
        description: rel.description,
        is_bidirectional: rel.bidirectional,
        visibility: rel.visibility,
        created_by: rel.owner ? playerIds.get(rel.owner)! : null,
      },
      { onConflict: 'relation_key' },
    );
    if (!error) relsUpserted++;
  }

  console.log(
    `\nSeed connaissances v7 terminé : +${stuUpdated} résumés élèves, +${npcUpdated} PNJ mis à jour, +${orgUpdated} organisations mises à jour, +${notesInserted} notes privées, +${relsUpserted} relations upsertées.`,
  );
}

main().catch((err) => {
  console.error('Échec seed-player-knowledge :', err);
  process.exit(1);
});
