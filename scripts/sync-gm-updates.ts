import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import dotenv from 'dotenv';
import { createClient } from '@supabase/supabase-js';
import {
  findMarkdownPath,
  parseNpcs,
  parseOrganizations,
  parseRelations,
  parseStudents,
  parseTop10,
  REVEALED_RACE_STUDENT_SLUGS,
  slugify,
  type NpcStatus,
  type RelationType,
} from './parse-markdown';
import {
  buildNpcIndex,
  FALSE_POSITIVE_NAME_RX,
  findNpcRow,
  npcMatchKey,
} from './npc-matching';
import { KNOWN_RACES } from '../src/lib/knownRaces';
import {
  buildPortraitMapFromLocalAndSheet,
  parseSheetEntries,
  resolvePortraitForName,
} from './portrait-utils';

dotenv.config({ path: path.resolve('.env.local') });
dotenv.config({ path: path.resolve('.env') });

const isDryRun = process.argv.includes('--dry-run');
const baselineFlagIdx = process.argv.indexOf('--baseline');
const baselinePathArg = baselineFlagIdx !== -1 ? process.argv[baselineFlagIdx + 1] : null;
const SYNC_MARKER = '[SYNC-GM-V5]';

// ============================================================================
// DONNÉES VALIDÉES DE L'AUDIT ÉTAPE 1 (SECTIONS A, B, C, D — HORS #16 THORSFIN)
// Arbitrages officiels :
//   - Exclus : Thorsfin Claudo (#16)
//   - Fusions : Toshin -> Tobi, Kratos -> Kaelen Pegnory, Illusio -> Illisio Leukos
//   - Séparation : Sairen (Prof) != Seren / Fern (KuroHoshi)
//   - Canoniques : Bellenephia (#2), Astrelya (#8), Admond Traphine (#2),
//     Illisio Leukos (#5), Isana (rank public NULL, gm_rank=0), Varedhel,
//     John Smith (alias Minoru MJ), Shosuke, Steinbeck (Guilde des Marchands),
//     Armée Révolutionnaire de Krirjas, Hélène, Folmed Nalrifk, Chun Ciaoy,
//     Raelyn, Xavier Dravosk, Bisec, Zealdinim, Kim Nak-Oh, Duskaran, Eriasta, Okada.
// ============================================================================

interface SyncNpcDef {
  name: string;
  category: string;
  role_title: string | null;
  affiliation: string | null;
  race: string | null;
  status: NpcStatus;
  aliases?: string[];
  gm_summary: string;
  gm_deity?: string | null;
  secret_notes: string;
  source_section: string;
}

export const VALIDATED_NEW_NPCS: SyncNpcDef[] = [
  // A1. Famille Ducale Pegnory (#1–8)
  { name: 'Elwin Pegnory', category: 'Noblesse de Krirjas', role_title: 'Ancien (Top 5)', affiliation: 'Famille Ducale Pegnory', race: 'Aasimar', status: 'Vivant', gm_summary: 'Ancien de la famille Pegnory (273 ans, né en 1241), père caché de Kayn.', gm_deity: 'Hermès (Apôtre)', secret_notes: 'Père biologique secret de Kayn (Elliot).', source_section: 'Audit A1 #1 (Script.md, Personnages.md L5073)' },
  { name: 'Caiwel Pegnory', category: 'Noblesse de Krirjas', role_title: 'Ancien', affiliation: 'Famille Ducale Pegnory', race: 'Aasimar', status: 'Vivant', gm_summary: 'Ancien Pegnory (196 ans), présent au Banquet d’Ostraelys.', gm_deity: 'Hadès', secret_notes: 'Budget 200 po au Banquet d’Ostraelys.', source_section: 'Audit A1 #2 (Script.md, 4e Session.md)' },
  { name: 'Ulgital Pegnory', category: 'Noblesse de Krirjas', role_title: 'Noble Pegnory', affiliation: 'Famille Ducale Pegnory', race: 'Aasimar', status: 'Vivant', gm_summary: 'Fils de Caiwel Pegnory.', secret_notes: 'Présent au Banquet d’Ostraelys.', source_section: 'Audit A1 #3 (Script.md, 4e Session.md)' },
  { name: 'Yklivain Pegnory', category: 'Noblesse de Krirjas', role_title: 'Ancien (Top 5)', affiliation: 'Famille Ducale Pegnory', race: 'Aasimar', status: 'Vivant', gm_summary: 'Ancien Pegnory (360 ans, né en 1154), sans enfant.', gm_deity: 'Arès', secret_notes: 'Top 5 de la famille Pegnory.', source_section: 'Audit A1 #4 (Script.md, Personnages.md L5064)' },
  { name: 'Niri Pegnory', category: 'Noblesse de Krirjas', role_title: 'Ancienne (Top 5)', affiliation: 'Famille Ducale Pegnory', race: 'Aasimar', status: 'Vivant', gm_summary: 'Ancienne Pegnory (260 ans, née en 1254), sœur jumelle de Dralvola.', gm_deity: 'Apollon', secret_notes: 'Top 5 de la famille. Mère d’Olint et Valde.', source_section: 'Audit A1 #5 (Script.md, Personnages.md L5066)' },
  { name: 'Dralvola Pegnory', category: 'Noblesse de Krirjas', role_title: 'Ancienne', affiliation: 'Famille Ducale Pegnory', race: 'Aasimar', status: 'Vivant', gm_summary: 'Ancienne Pegnory (260 ans, née en 1254), sœur jumelle de Niri.', gm_deity: 'Artémis', secret_notes: 'Mère de Volasah et Hiade.', source_section: 'Audit A1 #6 (Script.md, Personnages.md L5069)' },
  { name: 'Draslia Pegnory', category: 'Noblesse de Krirjas', role_title: 'Matriarche', affiliation: 'Famille Ducale Pegnory', race: 'Aasimar', status: 'Vivant', gm_summary: 'Épouse du patriarche Zeltiel (née en 1048).', secret_notes: 'Mère de Zealdinim, Wylrel, Mylgil et Reinem.', source_section: 'Audit A1 #7 (Script.md, Personnages.md L5060)' },
  { name: 'Zealdinim Pegnory', category: 'Noblesse de Krirjas', role_title: 'Enfant de Zeltiel', affiliation: 'Famille Ducale Pegnory', race: 'Aasimar', status: 'Vivant', aliases: ['Zealdinim', 'Zealdinium'], gm_summary: 'Fils du patriarche Zeltiel et de Draslia.', secret_notes: 'Orthographe canonique : Zealdinim (ignorer Zealdinium).', source_section: 'Audit A1 #7' },
  { name: 'Wylrel Pegnory', category: 'Noblesse de Krirjas', role_title: 'Enfant de Zeltiel', affiliation: 'Famille Ducale Pegnory', race: 'Aasimar', status: 'Vivant', aliases: ['Wylrel'], gm_summary: 'Enfant du patriarche Zeltiel et de Draslia.', secret_notes: 'Issu de l’arbre généalogique Pegnory.', source_section: 'Audit A1 #7' },
  { name: 'Mylgil Pegnory', category: 'Noblesse de Krirjas', role_title: 'Enfant de Zeltiel', affiliation: 'Famille Ducale Pegnory', race: 'Aasimar', status: 'Vivant', aliases: ['Mylgil'], gm_summary: 'Fille (garçon manqué) du patriarche Zeltiel et de Draslia.', secret_notes: 'Issue de l’arbre généalogique Pegnory.', source_section: 'Audit A1 #7' },
  { name: 'Reinem Pegnory', category: 'Noblesse de Krirjas', role_title: 'Cadet de Zeltiel', affiliation: 'Famille Ducale Pegnory', race: 'Aasimar', status: 'Vivant', aliases: ['Reinem'], gm_summary: 'Cadet du patriarche Zeltiel et de Draslia.', secret_notes: 'Issu de l’arbre généalogique Pegnory.', source_section: 'Audit A1 #7' },
  { name: 'Olint Pegnory', category: 'Noblesse de Krirjas', role_title: 'Membre Pegnory', affiliation: 'Famille Ducale Pegnory', race: 'Aasimar', status: 'Vivant', aliases: ['Olint'], gm_summary: 'Enfant de Niri Pegnory.', secret_notes: 'Arbre généalogique Pegnory.', source_section: 'Audit A1 #8' },
  { name: 'Valde Pegnory', category: 'Noblesse de Krirjas', role_title: 'Membre Pegnory', affiliation: 'Famille Ducale Pegnory', race: 'Aasimar', status: 'Vivant', aliases: ['Valde'], gm_summary: 'Enfant de Niri Pegnory.', secret_notes: 'Arbre généalogique Pegnory.', source_section: 'Audit A1 #8' },
  { name: 'Volasah Pegnory', category: 'Noblesse de Krirjas', role_title: 'Membre Pegnory', affiliation: 'Famille Ducale Pegnory', race: 'Aasimar', status: 'Vivant', aliases: ['Volasah'], gm_summary: 'Fille de Dralvola Pegnory.', secret_notes: 'Arbre généalogique Pegnory.', source_section: 'Audit A1 #8' },
  { name: 'Hiade Pegnory', category: 'Noblesse de Krirjas', role_title: 'Membre Pegnory', affiliation: 'Famille Ducale Pegnory', race: 'Aasimar', status: 'Vivant', aliases: ['Hiade'], gm_summary: 'Fille de Dralvola Pegnory.', secret_notes: 'Arbre généalogique Pegnory.', source_section: 'Audit A1 #8' },
  { name: 'Rarrim Pegnory', category: 'Noblesse de Krirjas', role_title: 'Ancêtre', affiliation: 'Famille Ducale Pegnory', race: 'Aasimar', status: 'Inconnu', aliases: ['Rarrim'], gm_summary: 'Ancêtre de la Famille Ducale Pegnory.', secret_notes: 'Arbre généalogique Pegnory.', source_section: 'Audit A1 #8' },
  { name: 'Haleim Pegnory', category: 'Noblesse de Krirjas', role_title: 'Ancêtre', affiliation: 'Famille Ducale Pegnory', race: 'Aasimar', status: 'Inconnu', aliases: ['Haleim'], gm_summary: 'Ancêtre de la Famille Ducale Pegnory.', secret_notes: 'Arbre généalogique Pegnory.', source_section: 'Audit A1 #8' },
  { name: 'Rirko Pegnory', category: 'Noblesse de Krirjas', role_title: 'Ancêtre', affiliation: 'Famille Ducale Pegnory', race: 'Aasimar', status: 'Inconnu', aliases: ['Rirko'], gm_summary: 'Ancêtre de la Famille Ducale Pegnory.', secret_notes: 'Arbre généalogique Pegnory.', source_section: 'Audit A1 #8' },

  // A2. Famille Ducale Leukos (#9–10 + vrai Rael Leukos)
  { name: 'Rael Leukos', category: 'Noblesse de Krirjas', role_title: 'Héritier Leukos (hors académie)', affiliation: 'Famille Ducale Leukos', race: 'Elfe', status: 'Vivant', aliases: ['Rael'], gm_summary: 'Vrai Rael Leukos, guéri et devenu Apôtre de Tyr.', gm_deity: 'Tyr (Dieu de la Justice)', secret_notes: 'Remplacé au rang #5 de Shining Diamond par Illisio Leukos. Fiche de boss : L’Épée de la Justice et du Serment.', source_section: 'Audit A2 / B #36 (Arbitrage v5)' },
  { name: 'Gabriel Leukos', category: 'KuroHoshi', role_title: 'Ancien conseiller Leukos / Taupe', affiliation: 'Famille Ducale Leukos', race: 'Elfe', status: 'Vivant', gm_summary: 'Ancien conseiller d’Aebalar (cercle 2–3, non combattant).', secret_notes: 'Taupe de la Division I de KuroHoshi (tatouage dans le dos, copie secrète des archives Leukos). Cible d’un contrat d’assassinat glissé à Illisio.', source_section: 'Audit A2 #9 (Session 4.5 Solo)' },
  { name: 'Petnorin Leukos', category: 'Noblesse de Krirjas', role_title: 'Branche extérieure', affiliation: 'Famille Ducale Leukos', race: 'Elfe', status: 'Vivant', aliases: ['Petnorin'], gm_summary: 'Membre de la branche extérieure des Leukos.', secret_notes: 'Parent de Zinhana (avec Ravarel).', source_section: 'Audit A2 #10' },
  { name: 'Ravarel Leukos', category: 'Noblesse de Krirjas', role_title: 'Branche extérieure', affiliation: 'Famille Ducale Leukos', race: 'Elfe', status: 'Vivant', aliases: ['Ravarel'], gm_summary: 'Membre de la branche extérieure des Leukos.', secret_notes: 'Parent de Zinhana (avec Petnorin).', source_section: 'Audit A2 #10' },
  { name: 'Zinhana Leukos', category: 'Noblesse de Krirjas', role_title: 'Branche extérieure', affiliation: 'Famille Ducale Leukos', race: 'Elfe', status: 'Vivant', aliases: ['Zinhana'], gm_summary: 'Enfant de Petnorin et Ravarel.', secret_notes: 'Arbre généalogique Leukos.', source_section: 'Audit A2 #10' },
  { name: 'Zylgwyn Leukos', category: 'Noblesse de Krirjas', role_title: 'Branche extérieure', affiliation: 'Famille Ducale Leukos', race: 'Elfe', status: 'Vivant', aliases: ['Zylgwyn'], gm_summary: 'Membre de la branche extérieure des Leukos.', secret_notes: 'Arbre généalogique Leukos.', source_section: 'Audit A2 #10' },
  { name: 'Erran Leukos', category: 'Noblesse de Krirjas', role_title: 'Branche extérieure', affiliation: 'Famille Ducale Leukos', race: 'Elfe', status: 'Vivant', aliases: ['Erran'], gm_summary: 'Membre de la branche extérieure des Leukos.', secret_notes: 'Arbre généalogique Leukos.', source_section: 'Audit A2 #10' },
  { name: 'Lumyar Leukos', category: 'Noblesse de Krirjas', role_title: 'Branche extérieure', affiliation: 'Famille Ducale Leukos', race: 'Elfe', status: 'Vivant', aliases: ['Lumyar'], gm_summary: 'Membre de la branche extérieure des Leukos.', secret_notes: 'Arbre généalogique Leukos.', source_section: 'Audit A2 #10' },
  { name: 'Lialeth Leukos', category: 'Noblesse de Krirjas', role_title: 'Branche extérieure', affiliation: 'Famille Ducale Leukos', race: 'Elfe', status: 'Vivant', aliases: ['Lialeth'], gm_summary: 'Membre de la branche extérieure des Leukos.', secret_notes: 'Arbre généalogique Leukos.', source_section: 'Audit A2 #10' },

  // A3. Élèves / Candidats non importés (#11–13, #17 — #14 Toshin fusionné dans Tobi, #15 Kratos fusionné dans Kaelen, #16 Thorsfin EXCLU)
  { name: 'Nael Zhiren', category: 'Shining Diamond (Élèves)', role_title: 'Élève (Classe J)', affiliation: 'Académie Shining Diamond', race: null, status: 'Vivant', gm_summary: 'Élève de la Classe J ayant participé à l’assaut des dortoirs.', secret_notes: 'Session 3 (assaut Classe J).', source_section: 'Audit A3 #11 (3ème session.md)' },
  { name: 'Velka Myris', category: 'Shining Diamond (Élèves)', role_title: 'Élève (Classe J)', affiliation: 'Académie Shining Diamond', race: null, status: 'Vivant', gm_summary: 'Élève de la Classe J ayant participé à l’assaut des dortoirs.', secret_notes: 'Session 3 (assaut Classe J).', source_section: 'Audit A3 #12 (3ème session.md)' },
  { name: 'Arkaris Vell', category: 'Shining Diamond (Élèves)', role_title: 'Élève arcaniste (Classe J)', affiliation: 'Académie Shining Diamond', race: null, status: 'Vivant', gm_summary: 'Élève arcaniste élémentaire de la Classe J.', secret_notes: 'Session 3 (assaut Classe J).', source_section: 'Audit A3 #13 (3ème session.md)' },
  { name: 'Erth', category: 'Shining Diamond (Divers)', role_title: 'Candidat expulsé', affiliation: null, race: null, status: 'Vivant', gm_summary: 'A défié Rael/Illisio lors de l’examen d’entrée.', secret_notes: 'Baguette brisée et expulsé par la sécurité.', source_section: 'Audit A3 #17 (Script.md L76)' },

  // A4. PNJ majeurs de sessions, factions & intrigues (#18–33)
  { name: 'Theliel', category: 'Panthéon / Divin', role_title: 'Apôtre intermédiaire des Éveils', affiliation: 'Hall des Dieux', race: 'Aasimar', status: 'Vivant', gm_summary: 'Intermédiaire unique gérant les Éveils (Oracle) des jeunes.', secret_notes: 'Hall des Dieux.', source_section: 'Audit A4 #18' },
  { name: 'Yuriko', category: 'Autres', role_title: 'Mère de Lios', affiliation: null, race: 'Humain', status: 'Vivant', gm_summary: 'Mère biologique de Lios (Paul).', secret_notes: 'Croit le père de Lios (Okada) mort et enterré au cimetière de la capitale.', source_section: 'Audit A4 #19 (Notes actuelles.md)' },
  { name: 'Nargerk Dowsworn', category: 'Royaume de Bylanthes', role_title: '1er Ministre', affiliation: 'Royaume de Bylanthes', race: null, status: 'Vivant', gm_summary: 'Premier ministre de Bylanthes.', secret_notes: 'Sa fille est gravement malade ; Akifumi cherche l’artefact d’Hypérion/Solarian pour la sauver.', source_section: 'Audit A4 #20 (Notes actuelles.md, Session 4.5)' },
  { name: 'Kémara Chopebrune', category: 'Guildes', role_title: 'Maîtresse brasseuse', affiliation: 'Guilde des Ombres', race: 'Halfelin', status: 'Vivant', gm_summary: 'Tenancière de la Brasserie de la Lune Bleue.', secret_notes: 'Point d’accès secret aux requêtes de la Guilde des Ombres.', source_section: 'Audit A4 #21 (Vrac.md)' },
  { name: 'Richal Solor', category: 'Noblesse de Krirjas', role_title: 'Duc', affiliation: null, race: null, status: 'Vivant', gm_summary: 'Duc impliqué dans le trafic de la drogue Le Souffle Divin.', secret_notes: 'Fourni par le 2e prince Dante Roll pour introduire la drogue à Shining Diamond.', source_section: 'Audit A4 #22 (Session 4.5 Solo)' },
  { name: 'Hemel', category: 'Entités / Reliques', role_title: 'Marchand de reliques', affiliation: null, race: null, status: 'Inconnu', gm_summary: 'Marchand mystérieux de reliques.', secret_notes: 'Propose à Illisio d’échanger la Relique du Dieu de la Technique contre celle du Dieu des Ombres ou un pacte lié à Yuna.', source_section: 'Audit A4 #23 (Session 4.5 Solo)' },
  { name: 'Yuro', category: 'Noblesse de Krirjas', role_title: 'Représentant Kitsune', affiliation: 'Famille Ducale Astares (Kitsune)', race: 'Kitsune', status: 'Vivant', gm_summary: 'Représentant Kitsune présent au Banquet d’Ostraelys.', secret_notes: 'Inspiration : Ino Hatsune.', source_section: 'Audit A4 #24 (4e Session.md)' },
  { name: 'Adolf K Weismann', category: 'Duskaran (Vampires)', role_title: 'Roi des Vampires', affiliation: 'Duskaran', race: 'Vampire', status: 'Vivant', gm_summary: 'Roi du royaume vampire de Duskaran, père d’Isana.', secret_notes: 'Orthographe canonique du royaume : Duskaran.', source_section: 'Audit A4 #25 (Isana.md)' },
  { name: 'Claudia K Weismann', category: 'Panthéon / Divin', role_title: 'Déesse des Vampires', affiliation: 'Duskaran', race: 'Divinité', status: 'Vivant', gm_summary: 'Déesse des vampires.', gm_deity: 'Déesse des Vampires', secret_notes: 'Voyage incognito avec Isana sous forme de chat.', source_section: 'Audit A4 #26 (Isana.md)' },
  { name: 'Sarah', category: 'Panthéon / Divin', role_title: 'Entité liée à Lios', affiliation: null, race: 'Divinité', status: 'Inconnu', gm_summary: 'Apparaît à Lios en songe.', secret_notes: 'Explique la compétence Descente d’Apôtre et la suite après le tournoi intercontinental.', source_section: 'Audit A4 #27 (Session 4.5 Solo)' },
  { name: 'Noé', category: 'Noblesse de Krirjas', role_title: 'Enfant futur d’Illisio & Yuna', affiliation: 'Famille Ducale Leukos', race: 'Elfe / Changelin', status: 'Inconnu', gm_summary: 'Enfant à naître (dans 6 mois) d’Illisio et Yuna.', secret_notes: 'En sécurité auprès de Yuna et des parents d’Illisio.', source_section: 'Audit A4 #28 (Session 4.5 Solo)' },
  { name: 'Mendar', category: 'Autres', role_title: 'Chef de colporteurs', affiliation: null, race: null, status: 'Vivant', gm_summary: 'Chef de colporteurs itinérants ayant escorté Kayn.', secret_notes: 'Script.md L148.', source_section: 'Audit A4 #29 (Script.md)' },
  { name: 'Platane', category: 'Autres', role_title: 'Vendeur de catalyseurs', affiliation: null, race: null, status: 'Vivant', gm_summary: 'Vendeur de catalyseurs et baguettes dans la capitale.', secret_notes: 'Script.md L156.', source_section: 'Audit A4 #29 (Script.md)' },
  { name: 'Azael', category: 'Antagonistes Fin de JDR', role_title: 'Antagoniste majeur', affiliation: null, race: null, status: 'Inconnu', gm_summary: 'Boss majeur potentiel de fin de campagne.', secret_notes: 'Session 4.5 Solo L456.', source_section: 'Audit A4 #30 (Session 4.5 Solo)' },
  // Seren (KuroHoshi / Fern) — DISTINCT du professeur Sairen !
  { name: 'Seren', category: 'KuroHoshi', role_title: 'Antagoniste majeur (Fern)', affiliation: 'KuroHoshi', race: null, status: 'Inconnu', aliases: ['Fern'], gm_summary: 'Personnage lié à KuroHoshi (alias Fern) — DISTINCT du professeur Sairen.', secret_notes: '[Arbitrage v5] Ne jamais confondre avec le professeur Sairen de Shining Diamond. Boss potentiel de fin de JDR.', source_section: 'Audit A4 #30 (Arbitrage v5)' },
  { name: 'Niacula', category: 'Panthéon / Divin', role_title: 'Divinité manipulatrice', affiliation: null, race: 'Divinité', status: 'Inconnu', gm_summary: 'Divinité à l’origine de la trahison du Panthéon et de la chute des Titans.', secret_notes: 'Grand Schisme Divin.', source_section: 'Audit A4 #31 (Session 4.5 Solo)' },
  { name: 'Marie', category: 'Police Internationale', role_title: 'Agent (Division 1)', affiliation: 'Police Internationale', race: null, status: 'Vivant', aliases: ['Marie Dunareth'], gm_summary: 'Agent de la Police Internationale (cellule perquisition).', secret_notes: 'Mentionnée en Arc 6.', source_section: 'Audit A4 #32 (Arc 6)' },
  { name: 'Jean Michel du 73', category: 'Arène de Krirjas', role_title: 'Adversaire d’arène (Iron/Bronze)', affiliation: 'Arène de Krirjas', race: null, status: 'Vivant', gm_summary: 'Adversaire d’Illisio au Colisée de Krirjas.', secret_notes: 'Session 4.5 / Anciens combats.', source_section: 'Audit A4 #33' },
  { name: 'Thierry', category: 'Arène de Krirjas', role_title: 'Adversaire d’arène (Iron/Bronze)', affiliation: 'Arène de Krirjas', race: null, status: 'Vivant', gm_summary: 'Adversaire d’Illisio au Colisée de Krirjas.', secret_notes: 'Session 4.5 / Anciens combats.', source_section: 'Audit A4 #33' },
];

// B. Évolutions / compléments MJ sur personnages existants (jamais d'écrasement joueur)
const VALIDATED_STUDENT_EVOLUTIONS: { matchNames: string[]; note: string; gmRank?: number }[] = [
  {
    matchNames: ['isana', 'isariel'],
    gmRank: 0,
    note: `${SYNC_MARKER} Rang réel #0 (score 152/200, caché au public). Race Vampire (descendant de l’ancêtre). Héritier incognito du royaume vampire Duskaran, fils du roi Adolf K Weismann, lié à Claudia K Weismann (forme de chat). Ciblé par Eriasta. Compétences : Lame Sanguine, Étreinte du Crépuscule, Baiser du Dieu-Sang, Chambre Sanguine, Présence Hypnotique, Sang Béni, Seigneur de la Soif (PV 150).`,
  },
  {
    matchNames: ['alexander'],
    note: `${SYNC_MARKER} Héritier perdu de la Famille Ducale Astares (Kitsune), identifié par sa marque de naissance en cœur sur le cou. Sauvé de la purge du duché par Okada puis placé en orphelinat. Adopté officiellement comme petit frère de Lios. Stats : DEX 70, PHY 70, MEN 25, SOC 30, PV 78. Compétences : Déferlante du Loup, Griffes de Rupture, Tornade bestiale, Saut du Loup, Combo animal, Jet du survivant.`,
  },
  {
    matchNames: ['illisio', 'illisio leukos', 'rael leukos'],
    note: `${SYNC_MARKER} Identité secrète : Illisio (Leukos — Changelin, Dieu des Ombres) remplace le vrai Rael Leukos au rang #5 de Shining Diamond (les joueurs ignorent la substitution et le nom Leukos). A rejoint KuroHoshi (Div. 3, assistant de Shigeru), coopère temporairement avec la cellule Certa sur Le Souffle Divin, attend un enfant (Noé) avec Yuna.`,
  },
  {
    matchNames: ['kayn'],
    note: `${SYNC_MARKER} Mi-Gobelin / Mi-Aasimar, fils caché d’Elwin Pegnory. Vainqueur du Tournoi Classe A vs Classe K. Enrôlé de force dans Unknown (fragment de relique sous la Stèle). Rang Mid Silver au Colisée. Évadé de la Police Internationale après incendie (visage de Kim Nak-Oh brûlé). 2 Zingai : Bjorn & Phoenix. Compétences : Point Mort, Crimson Moon, Escrime de Bylanthes, Regard de Titan. Arc 6 : avis de recherche « Kayn Pegnory » 50 po.`,
  },
  {
    matchNames: ['lios'],
    note: `${SYNC_MARKER} 3e place au Tournoi Classe A. Membre du Tarot Club. Entraîné par Okada (son père biologique caché ; sa mère Yuriko le croit mort). Possède le sablier, connaît le secret d’Illisio. Compétences : Dive Back Feinte, It’s Rewind Time, Temporal Surge, Pourriture, Byakuren Kōhō.`,
  },
  {
    matchNames: ['yugo'],
    note: `${SYNC_MARKER} Apôtre / réceptacle du Dieu Démoniaque Suk’Zarr. Double fiche de boss : L’Éclat du Dieu Démoniaque + Apôtre du Dieu Démoniaque (Découpe de l’Âme, Pacte du Sang Inversé, Regard de Suk’Zarr). Cible de recrutement de Shigeru.`,
  },
  {
    matchNames: ['gojelion'],
    note: `${SYNC_MARKER} Fiche de boss : Apôtre des Mathématiques (Asymptote Parfaite, Bleu/Rouge/Violet).`,
  },
  {
    matchNames: ['caelis'],
    note: `${SYNC_MARKER} Fiche de boss : Stratège de l’Ombre Ordonnée.`,
  },
  {
    matchNames: ['nohara'],
    note: `${SYNC_MARKER} Fiche de boss : Voix de l’Esprit Fragmenté.`,
  },
  {
    matchNames: ['akifumi', 'akifumi salujah'],
    note: `${SYNC_MARKER} Prince Déchu de Bylanthes (lié à Nargerk Dowsworn). Forme Kayn à l’escrime de Bylanthes.`,
  },
  {
    matchNames: ['tobi', 'tobi otogiri'],
    note: `${SYNC_MARKER} Alias fusionné : Toshin (dortoir 42, Classe P). Fiche de combat : L’Ombre Solitaire du Duo (11 tours en 1v1).`,
  },
  {
    matchNames: ['kairen', 'kaïren'],
    note: `${SYNC_MARKER} Hakuryuu Ren — La Lame Vengeresse.`,
  },
  {
    matchNames: ['mahiru hiruma', 'mahiru iruma'],
    note: `${SYNC_MARKER} Dieu des Marionnettes — Ghost Avenue. Relation d’amitié à sens unique avec Tobi.`,
  },
  {
    matchNames: ['rimeil rhulur', 'shioh aon', 'shunro'],
    note: `${SYNC_MARKER} Victime identifiée de la drogue Le Souffle Divin (réseau Richal Solor / Dante Roll).`,
  },
  {
    matchNames: ['stath'],
    note: `${SYNC_MARKER} 4e prince de Krirjas (15–16 ans), vainqueur du Tournoi de la Classe A (face à Kath 2e et Lios 3e).`,
  },
  {
    matchNames: ['midori'],
    note: `${SYNC_MARKER} Sœur jumelle aînée de Stath (princesse de Krirjas).`,
  },
];

const VALIDATED_NPC_EVOLUTIONS: { matchNames: string[]; note: string }[] = [
  {
    matchNames: ['yuna'],
    note: `${SYNC_MARKER} Disparue aux yeux d’Illisio (emmenée volontairement par Minoru / John Smith auprès de la mère d’Illisio). Enceinte de Noé. Fuira ensuite vers Tereval (QG de Shadow Garden).`,
  },
  {
    matchNames: ['okada', 'okada rentaro'],
    note: `${SYNC_MARKER} Nom canonique : Okada. Père biologique de Lios (s’est fait passer pour mort pour fuir Bellenephia). A sauvé Alexander bébé. Ancien proche/amour manqué de Lya / Astrelya (#8). 11 compétences temporelles (Dive Back, Frozen In Time, Rollback, Cadence Parfaite).`,
  },
  {
    matchNames: ['shigeru', 'shigeru lysmeran'],
    note: `${SYNC_MARKER} Instigateur officiel de l’assaut de la Classe J contre la Classe A (ciblait un artefact d’Admond et Yugo). Chef de la section 3 de KuroHoshi (recruteur d’Illisio). Cicatrices au front, compétence Horizon d’Annihilation.`,
  },
  {
    matchNames: ['dante', 'dante roll'],
    note: `${SYNC_MARKER} 2e Prince de Krirjas, véritable commanditaire du trafic du Souffle Divin (darwinisme social).`,
  },
  {
    matchNames: ['thorkell', 'thorkell ragnar'],
    note: `${SYNC_MARKER} Prince héritier de Krirjas.`,
  },
  {
    matchNames: ['kim nak oh', 'kim nak ho'],
    note: `${SYNC_MARKER} Orthographe canonique : Kim Nak-Oh. Visage gravement brûlé lors de l’évasion de Kayn ; le traque personnellement.`,
  },
  {
    matchNames: ['emma'],
    note: `${SYNC_MARKER} Sauvée de l’incendie du poste par Cassie Selmore.`,
  },
  {
    matchNames: ['steinbeck'],
    note: `${SYNC_MARKER} Chef officiel de la Guilde des Marchands (ignorer Linebeck). Secrètement manipulé par le Mastermind.`,
  },
  {
    matchNames: ['john smith'],
    note: `${SYNC_MARKER} Nom canonique : John Smith. Apparence/alias secret MJ : Minoru (chef de division KuroHoshi / Shadow Garden).`,
  },
  {
    matchNames: ['shosuke'],
    note: `${SYNC_MARKER} Nom canonique : Shosuke (ignorer Soichiro).`,
  },
  {
    matchNames: ['kaelen pegnory'],
    note: `${SYNC_MARKER} Alias fusionné : Kratos (ne pas dupliquer). Présent au Banquet d’Ostraelys (Lanterne de Vérité Voilée, 40 po). Quitte le groupe en Arc 6 (crise Pegnory).`,
  },
  {
    matchNames: ['icarus curgo', 'dracul labutte elkaera', 'the prophet', 'pedro'],
    note: `${SYNC_MARKER} Fiche de boss multi-phases (Armée Révolutionnaire de Krirjas — attaque d’Ostraelys).`,
  },
  {
    matchNames: ['jo geol'],
    note: `${SYNC_MARKER} Colisée Rang Or. Divinité : Shin / Vaisya.`,
  },
  {
    matchNames: ['ren akatsuki'],
    note: `${SYNC_MARKER} Blue Pegasus / Magashira. Divinité : Vayu / Fūjin.`,
  },
];

export const VALIDATED_NEW_ORGS: {
  name: string;
  org_type: string;
  public_summary: string;
  tags: string[];
  secret_notes: string;
  source_section: string;
}[] = [
  {
    name: 'Famille Ducale Astares (Kitsune)',
    org_type: 'Famille noble',
    public_summary: 'L’une des 4 grandes familles ducales de Krirjas (spécialité Berserker).',
    tags: ['Krirjas', 'Kitsune', 'Noblesse'],
    secret_notes: `${SYNC_MARKER} Victime d’une purge suite à la trahison de la Faction des Renards. Alexander est l’héritier perdu.`,
    source_section: 'Audit C #54',
  },
  {
    name: 'Famille Ducale Polignac (Nains)',
    org_type: 'Famille noble',
    public_summary: '4e grande famille ducale de Krirjas (armuriers d’obsidienne).',
    tags: ['Krirjas', 'Nains', 'Noblesse'],
    secret_notes: `${SYNC_MARKER} Membre notable : Kromnir.`,
    source_section: 'Audit C #55',
  },
  {
    name: 'Guilde des Ombres',
    org_type: 'Faction',
    public_summary: 'Réseau d’espionnage clandestin rattaché au royaume de Krirjas.',
    tags: ['Espionnage', 'Clandestin'],
    secret_notes: `${SYNC_MARKER} Accessible via mot de passe à la Brasserie de la Lune Bleue (Kémara Chopebrune).`,
    source_section: 'Audit C #56',
  },
  {
    name: "Faction d'Urijor",
    org_type: 'Faction',
    public_summary: 'Parti politique du 1er prince soutenu majoritairement par la famille Leukos.',
    tags: ['Politique', 'Leukos'],
    secret_notes: `${SYNC_MARKER} World building.md L166–168.`,
    source_section: 'Audit C #58',
  },
  {
    name: 'Équipe « 7 Deadly Sins »',
    org_type: 'Équipe',
    public_summary: 'Anciens vainqueurs du Tournoi Intercontinental.',
    tags: ['Tournoi', 'Légende'],
    secret_notes: `${SYNC_MARKER} Menés par Ban.`,
    source_section: 'Audit C #59',
  },
  {
    name: 'Académie de Willow Creek',
    org_type: 'Académie',
    public_summary: '2e meilleure école de magie du royaume de Krirjas.',
    tags: ['Krirjas', 'Éducation'],
    secret_notes: `${SYNC_MARKER} Script.md L152.`,
    source_section: 'Audit C #60',
  },
];

// C. Mises à jour de structure & membres gm_only (Audit #54–#69 — jamais Thorsfin/Toshin/Kratos)
const VALIDATED_ORG_NOTES: { orgName: string; note: string }[] = [
  {
    orgName: 'KuroHoshi',
    note: `${SYNC_MARKER} Structurée en 13 sections (1 chef + jusqu’à 3 adjoints + dimension des rêves propre ; Div. 4 = surveillance interne). Nouveaux membres : Illisio Leukos (Div. 3), Gabriel Leukos (informateur Div. 1), John Smith / Minoru (chef de division), Seren / Fern.`,
  },
  {
    orgName: 'Tarot Club',
    note: `${SYNC_MARKER} Structuré en 21 Arcanes Majeurs + arcanes mineurs. Nouveau membre : Lios.`,
  },
  {
    orgName: 'Unknown',
    note: `${SYNC_MARKER} ~10 membres surqualifiés. Nouveau membre : Kayn (enrôlé de force pour localiser le fragment de relique sous la Stèle).`,
  },
  {
    orgName: 'Shadow Garden',
    note: `${SYNC_MARKER} Centaines de membres dirigés par les lettres grecques ; QG secret à Tereval. Liens futurs : Minoru (John Smith), parents d’Illisio, Yuna.`,
  },
  {
    orgName: 'Police Internationale',
    note: `${SYNC_MARKER} Deux branches : Cellule d’enquête Certa (QG Yeohadan : Sena, Ten, Mr. Penguin / Bellenephia) et Cellule perquisition (Cassie Selmore, Kim Nak-Oh, Emma, Marie).`,
  },
  {
    orgName: 'Guilde des Marchands',
    note: `${SYNC_MARKER} Chef officiel : Steinbeck (ignorer Linebeck). Secrètement manipulé par le Mastermind.`,
  },
  {
    orgName: 'Guilde des Aventuriers',
    note: `${SYNC_MARKER} Direction & contacts : Kagurazawa Yuuki (chef), Kali (branche Ouest), Umeko (accueil), Kayn (membre inscrit, rang Mid Silver au Colisée).`,
  },
  {
    orgName: 'Armée Révolutionnaire de Krirjas',
    note: `${SYNC_MARKER} Faction unifiée (remplace Rebelles de Krirjas). Inclut Icarus Curgo, Dracul Labutte Elkaera, The Prophet, Pedro.`,
  },
];

const VALIDATED_ORG_MEMBERS: { orgName: string; entityName: string; role: string }[] = [
  // Famille Ducale Astares (Kitsune) (#54)
  { orgName: 'Famille Ducale Astares (Kitsune)', entityName: 'Yuro', role: 'Représentant Kitsune' },
  { orgName: 'Famille Ducale Astares (Kitsune)', entityName: 'Alexander', role: 'Héritier perdu (secret MJ)' },
  // Famille Ducale Polignac (Nains) (#55)
  { orgName: 'Famille Ducale Polignac (Nains)', entityName: 'Kromnir', role: 'Représentant Nain' },
  // Guilde des Ombres (#56)
  { orgName: 'Guilde des Ombres', entityName: 'Kémara Chopebrune', role: 'Point d’accès (Brasserie de la Lune Bleue)' },
  // KuroHoshi (#61)
  { orgName: 'KuroHoshi', entityName: 'Illisio', role: 'Division 3 (assistant de Shigeru)' },
  { orgName: 'KuroHoshi', entityName: 'Gabriel Leukos', role: 'Informateur (Division 1)' },
  { orgName: 'KuroHoshi', entityName: 'John Smith', role: 'Chef de division (Minoru MJ)' },
  { orgName: 'KuroHoshi', entityName: 'Seren', role: 'Antagoniste (Fern)' },
  // Tarot Club (#62)
  { orgName: 'Tarot Club', entityName: 'Lios', role: 'Membre' },
  // Unknown (#63)
  { orgName: 'Unknown', entityName: 'Kayn', role: 'Enrôlé de force' },
  // Shadow Garden (#64)
  { orgName: 'Shadow Garden', entityName: 'John Smith', role: 'Majordome / Agent (Minoru MJ)' },
  // Famille Ducale Pegnory (#65)
  { orgName: 'Famille Ducale Pegnory', entityName: 'Elwin Pegnory', role: 'Ancien (Top 5)' },
  { orgName: 'Famille Ducale Pegnory', entityName: 'Caiwel Pegnory', role: 'Ancien' },
  { orgName: 'Famille Ducale Pegnory', entityName: 'Ulgital Pegnory', role: 'Membre' },
  { orgName: 'Famille Ducale Pegnory', entityName: 'Yklivain Pegnory', role: 'Ancien (Top 5)' },
  { orgName: 'Famille Ducale Pegnory', entityName: 'Niri Pegnory', role: 'Ancienne (Top 5)' },
  { orgName: 'Famille Ducale Pegnory', entityName: 'Dralvola Pegnory', role: 'Ancienne' },
  { orgName: 'Famille Ducale Pegnory', entityName: 'Draslia Pegnory', role: 'Matriarche' },
  { orgName: 'Famille Ducale Pegnory', entityName: 'Zealdinim Pegnory', role: 'Fils de Zeltiel' },
  { orgName: 'Famille Ducale Pegnory', entityName: 'Wylrel Pegnory', role: 'Enfant de Zeltiel' },
  { orgName: 'Famille Ducale Pegnory', entityName: 'Mylgil Pegnory', role: 'Fille de Zeltiel' },
  { orgName: 'Famille Ducale Pegnory', entityName: 'Reinem Pegnory', role: 'Cadet de Zeltiel' },
  { orgName: 'Famille Ducale Pegnory', entityName: 'Olint Pegnory', role: 'Enfant de Niri' },
  { orgName: 'Famille Ducale Pegnory', entityName: 'Valde Pegnory', role: 'Enfant de Niri' },
  { orgName: 'Famille Ducale Pegnory', entityName: 'Volasah Pegnory', role: 'Fille de Dralvola' },
  { orgName: 'Famille Ducale Pegnory', entityName: 'Hiade Pegnory', role: 'Fille de Dralvola' },
  { orgName: 'Famille Ducale Pegnory', entityName: 'Rarrim Pegnory', role: 'Ancêtre' },
  { orgName: 'Famille Ducale Pegnory', entityName: 'Haleim Pegnory', role: 'Ancêtre' },
  { orgName: 'Famille Ducale Pegnory', entityName: 'Rirko Pegnory', role: 'Ancêtre' },
  { orgName: 'Famille Ducale Pegnory', entityName: 'Kayn', role: 'Fils caché d’Elwin (secret MJ)' },
  // Famille Ducale Leukos (#66)
  { orgName: 'Famille Ducale Leukos', entityName: 'Gabriel Leukos', role: 'Ancien conseiller (taupe Div. 1)' },
  { orgName: 'Famille Ducale Leukos', entityName: 'John Smith', role: 'Majordome (Minoru MJ)' },
  { orgName: 'Famille Ducale Leukos', entityName: 'Rael Leukos', role: 'Héritier (hors académie)' },
  { orgName: 'Famille Ducale Leukos', entityName: 'Petnorin Leukos', role: 'Branche extérieure' },
  { orgName: 'Famille Ducale Leukos', entityName: 'Ravarel Leukos', role: 'Branche extérieure' },
  { orgName: 'Famille Ducale Leukos', entityName: 'Zinhana Leukos', role: 'Branche extérieure' },
  { orgName: 'Famille Ducale Leukos', entityName: 'Zylgwyn Leukos', role: 'Branche extérieure' },
  { orgName: 'Famille Ducale Leukos', entityName: 'Erran Leukos', role: 'Branche extérieure' },
  { orgName: 'Famille Ducale Leukos', entityName: 'Lumyar Leukos', role: 'Branche extérieure' },
  { orgName: 'Famille Ducale Leukos', entityName: 'Lialeth Leukos', role: 'Branche extérieure' },
  // Guilde des Aventuriers & Marchands (#67)
  { orgName: 'Guilde des Aventuriers', entityName: 'Umeko', role: 'Accueil' },
  { orgName: 'Guilde des Aventuriers', entityName: 'Kali', role: 'Responsable branche Ouest' },
  { orgName: 'Guilde des Aventuriers', entityName: 'Kagurazawa Yuuki', role: 'Chef de guilde' },
  { orgName: 'Guilde des Aventuriers', entityName: 'Kayn', role: 'Membre inscrit' },
  { orgName: 'Guilde des Marchands', entityName: 'Steinbeck', role: 'Chef officiel' },
  // Police Internationale (#68)
  { orgName: 'Police Internationale', entityName: 'Marie', role: 'Agent (cellule perquisition)' },
  { orgName: 'Police Internationale', entityName: 'Kim Nak-Oh', role: 'Agent (cellule perquisition)' },
  { orgName: 'Police Internationale', entityName: 'Emma', role: 'Agent (cellule perquisition)' },
  { orgName: 'Police Internationale', entityName: 'Cassie Selmore', role: 'Agent (cellule perquisition)' },
  // Académie Shining Diamond (#69 — sans Thorsfin, Toshin ni Kratos)
  { orgName: 'Académie Shining Diamond', entityName: 'Nael Zhiren', role: 'Élève (Classe J)' },
  { orgName: 'Académie Shining Diamond', entityName: 'Velka Myris', role: 'Élève (Classe J)' },
  { orgName: 'Académie Shining Diamond', entityName: 'Arkaris Vell', role: 'Élève arcaniste (Classe J)' },
];

interface SyncRelationDef {
  source: string;
  target: string;
  type: RelationType;
  label: string;
  description?: string;
  bidirectional?: boolean;
}

const VALIDATED_NEW_RELATIONS: SyncRelationDef[] = [
  { source: 'Lios', target: 'Alexander', type: 'Famille', label: 'Frères adoptifs', description: 'Lios a officiellement reconnu Alexander comme son petit frère.', bidirectional: true },
  { source: 'Okada', target: 'Lios', type: 'Famille', label: 'Père biologique caché', description: 'Lios ignore l’identité réelle de son professeur.', bidirectional: false },
  { source: 'Yuriko', target: 'Lios', type: 'Famille', label: 'Mère', bidirectional: false },
  { source: 'Yuriko', target: 'Okada', type: 'Amour', label: 'Épouse (le croit mort)', bidirectional: true },
  { source: 'Okada', target: 'Alexander', type: 'Allié', label: 'Sauveur', description: 'A exfiltré Alexander de la purge du duché Astares.', bidirectional: false },
  { source: 'Elwin Pegnory', target: 'Kayn', type: 'Famille', label: 'Père biologique secret', description: 'Apôtre d’Hermès.', bidirectional: false },
  { source: 'Illisio', target: 'Yuna', type: 'Amour', label: 'Compagne (enceinte de Noé)', bidirectional: true },
  { source: 'Rael Leukos', target: 'Illisio', type: 'Famille', label: 'Frères', bidirectional: true },
  { source: 'Shigeru', target: 'Illisio', type: 'Mentor', label: 'Recruteur KuroHoshi (Div. 3)', bidirectional: false },
  { source: 'Kim Nak-Oh', target: 'Kayn', type: 'Ennemi', label: 'Traque personnelle', description: 'Visage brûlé lors de l’évasion de Kayn.', bidirectional: false },
  { source: 'Cassie Selmore', target: 'Emma', type: 'Allié', label: 'Sauvée de l’incendie', bidirectional: false },
  { source: 'Akifumi', target: 'Kayn', type: 'Mentor', label: 'Entraîneur (escrime de Bylanthes)', bidirectional: false },
  { source: 'Akifumi', target: 'Nargerk Dowsworn', type: 'Allié', label: 'Proche de la famille', bidirectional: true },
  { source: 'Astrelya', target: 'Okada', type: 'Amour', label: 'Ancienne relation (ligne Bêta)', bidirectional: true },
  { source: 'Bellenephia', target: 'Okada', type: 'Ennemi', label: 'Traque à mort', description: 'Raison de la disparition volontaire d’Okada.', bidirectional: false },
  { source: 'Bellenephia', target: 'Calborak', type: 'Rival', label: 'Désolidarisé du roi démon', bidirectional: false },
  { source: 'Shiragael', target: 'Yzhalor', type: 'Ennemi', label: 'Ennemis jurés', bidirectional: true },
  { source: 'Erius', target: 'Isana', type: 'Ennemi', label: 'Casus belli contre Duskaran', bidirectional: false },
  { source: 'Adolf K Weismann', target: 'Isana', type: 'Famille', label: 'Père (Roi de Duskaran)', bidirectional: false },
  { source: 'Isana', target: 'Strix', type: 'Allié', label: 'Venus ensemble de Duskaran', bidirectional: true },
  { source: 'Dante', target: 'Richal Solor', type: 'Allié', label: 'Fournisseur du Souffle Divin', bidirectional: false },
  { source: 'Gabriel Leukos', target: 'Aebalar', type: 'Suspect', label: 'Conseiller traître (KuroHoshi Div. 1)', bidirectional: false },
  { source: 'John Smith', target: 'Illisio', type: 'Allié', label: 'Majordome fidèle (Minoru MJ)', bidirectional: false },
  { source: 'Zeltiel', target: 'Draslia Pegnory', type: 'Amour', label: 'Époux (Pegnory)', bidirectional: true },
  { source: 'Zeltiel', target: 'Zealdinim Pegnory', type: 'Famille', label: 'Père / Fils', bidirectional: false },
  { source: 'Zeltiel', target: 'Wylrel Pegnory', type: 'Famille', label: 'Père / Enfant', bidirectional: false },
  { source: 'Zeltiel', target: 'Mylgil Pegnory', type: 'Famille', label: 'Père / Fille', bidirectional: false },
  { source: 'Zeltiel', target: 'Reinem Pegnory', type: 'Famille', label: 'Père / Cadet', bidirectional: false },
  { source: 'Niri Pegnory', target: 'Dralvola Pegnory', type: 'Famille', label: 'Sœurs jumelles', bidirectional: true },
  { source: 'Niri Pegnory', target: 'Olint Pegnory', type: 'Famille', label: 'Mère / Enfant', bidirectional: false },
  { source: 'Niri Pegnory', target: 'Valde Pegnory', type: 'Famille', label: 'Mère / Enfant', bidirectional: false },
  { source: 'Dralvola Pegnory', target: 'Volasah Pegnory', type: 'Famille', label: 'Mère / Fille', bidirectional: false },
  { source: 'Dralvola Pegnory', target: 'Hiade Pegnory', type: 'Famille', label: 'Mère / Fille', bidirectional: false },
  { source: 'Caiwel Pegnory', target: 'Ulgital Pegnory', type: 'Famille', label: 'Père / Fils', bidirectional: false },
  // Liens Toshin -> Tobi confirmés
  { source: 'Mahiru Hiruma', target: 'Tobi', type: 'Allié', label: 'Amitié à sens unique', bidirectional: false },
  { source: 'Baku', target: 'Tobi', type: 'Collègue', label: 'Zingai de Tobi', bidirectional: false },
];

function norm(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/gi, ' ')
    .trim()
    .toLowerCase();
}

function appendIfMissing(existing: string | null | undefined, addition: string): string {
  const cur = (existing ?? '').trim();
  if (cur.includes(addition.slice(0, 48))) return cur;
  return cur ? `${cur}\n\n${addition}` : addition;
}

async function main() {
  const mdPath = findMarkdownPath();
  const parsedStudents = parseStudents(mdPath);
  const parsedTop10 = parseTop10(mdPath);
  const parsedNpcs = parseNpcs(mdPath, parsedStudents, parsedTop10);
  const parsedOrgs = parseOrganizations(parsedStudents, parsedNpcs, parsedTop10);
  const { resolved: parsedRels } = parseRelations(mdPath, parsedStudents, parsedNpcs, parsedTop10);

  let npcPortraitMap = new Map<string, string>();
  try {
    // Anti-spoiler strict : jamais d'alias GM/Top 10 sur les portraits PNJ (ex: Lya)
    npcPortraitMap = buildPortraitMapFromLocalAndSheet(parseSheetEntries(), { includeGmAliases: false });
  } catch {
    console.warn('[WARN] Export Sheet absent : portraits ignorés pour les nouveaux PNJ.');
  }
  const getSafeNpcPortrait = (name: string): string | null => {
    const p = resolvePortraitForName(name, npcPortraitMap, { includeGmAliases: false });
    if (!p || p.startsWith('images/top10/')) return null;
    return p;
  };

  // Vérifications d'invariants obligatoires avant tout
  const hasThorsfin =
    parsedNpcs.some((n) => /thorsfin/i.test(n.name)) ||
    VALIDATED_NEW_NPCS.some((n) => /thorsfin/i.test(n.name));
  const hasToshinNpc = VALIDATED_NEW_NPCS.some((n) => /^toshin$/i.test(n.name));
  const hasKratosNpc = VALIDATED_NEW_NPCS.some((n) => /^kratos$/i.test(n.name));
  const hasSairen = parsedNpcs.some((n) => /^sairen$/i.test(n.name));
  const hasSeren = VALIDATED_NEW_NPCS.some((n) => /^seren$/i.test(n.name));
  const illisioStu = parsedStudents.find((s) => s.slug === 'illisio');
  const kaynStu = parsedStudents.find((s) => s.slug === 'kayn');
  const isanaStu = parsedStudents.find((s) => s.slug === 'isana');
  const bakuStu = parsedStudents.find((s) => /^baku$/i.test(s.name));
  const lilinStu = parsedStudents.find((s) => /^(lilin|linlin)$/i.test(s.name));
  const bakuNpc = parsedNpcs.find((n) => n.slug === 'baku');
  const lilinNpc = parsedNpcs.find((n) => n.slug === 'lilin');
  const revealedStudents = parsedStudents.filter((s) => s.race_confirmed);
  const hiddenRaceStudents = parsedStudents.filter((s) => !s.race_confirmed);
  const top2 = parsedTop10.find((p) => p.rank === 2);
  const top8 = parsedTop10.find((p) => p.rank === 8);
  const bakuToTobiRel = parsedRels.find((r) => r.source_slug === 'baku' && r.target_slug === 'tobi');
  const mahiruToLilinRel = parsedRels.find((r) => r.source_slug === 'mahiru-hiruma' && r.target_slug === 'lilin');

  // Union PNJ MJ dédupliquée (parse ∪ VALIDATED_NEW_NPCS) + détection doublons / faux positifs
  const unionByKey = new Map<string, { name: string; category: string; source: 'parse' | 'sync'; hasPortrait: boolean }>();
  const unionAliasMap = new Map<string, string>();
  const duplicateCollisions: string[] = [];
  for (const n of parsedNpcs) {
    const k = npcMatchKey(n.name);
    if (unionByKey.has(k)) {
      duplicateCollisions.push(`parse:${n.name} (${n.slug})`);
      continue;
    }
    const hasPortrait = Boolean(getSafeNpcPortrait(n.name));
    unionByKey.set(k, { name: n.name, category: n.category, source: 'parse', hasPortrait });
    unionAliasMap.set(k, k);
    for (const a of n.aliases ?? []) {
      const ak = npcMatchKey(a);
      if (ak && !unionAliasMap.has(ak)) unionAliasMap.set(ak, k);
    }
  }
  for (const d of VALIDATED_NEW_NPCS) {
    const dk = npcMatchKey(d.name);
    const shared =
      unionAliasMap.get(dk) ??
      (d.aliases ?? []).map((a) => unionAliasMap.get(npcMatchKey(a))).find(Boolean);
    if (shared && unionByKey.has(shared)) continue;
    const hasPortrait = Boolean(getSafeNpcPortrait(d.name));
    unionByKey.set(dk, { name: d.name, category: d.category, source: 'sync', hasPortrait });
    unionAliasMap.set(dk, dk);
    for (const a of d.aliases ?? []) {
      const ak = npcMatchKey(a);
      if (ak && !unionAliasMap.has(ak)) unionAliasMap.set(ak, dk);
    }
  }
  const unionList = [...unionByKey.values()];
  const unionWithPortrait = unionList.filter((x) => x.hasPortrait).length;
  const unionWithoutPortrait = unionList.length - unionWithPortrait;
  const falsePositives = unionList.filter((x) => FALSE_POSITIVE_NAME_RX.test(x.name));

  // Invariants v9 (complétude personnages)
  const hasGoldNpc = unionList.some((x) => /^gold$/i.test(x.name));
  const raelEntries = parsedNpcs.filter((n) => /^rael(\s+leukos)?$/i.test(n.name));
  const hasExactOneRaelLeukos =
    raelEntries.length === 1 && raelEntries[0].slug === 'rael-leukos' && raelEntries[0].name === 'Rael Leukos';
  const hasRenji = parsedNpcs.some((n) => /^renji$/i.test(n.name) && n.category === 'Arène de Krirjas');
  const astaresExpected = ['Nightwalker', 'Kalego', 'Narnia', 'Henri', 'Ameli'];
  const hasAllAstares = astaresExpected.every((nm) =>
    parsedNpcs.some((n) => n.name === nm && n.affiliation === 'Famille Ducale Astares (Kitsune)'),
  );
  const hasErivan = parsedNpcs.some((n) => n.name === 'Erivan');
  const deityNpcs = parsedNpcs.filter((n) => n.category === 'Panthéon / Divin');
  const sarahCount = unionList.filter((x) => /^sarah$/i.test(x.name)).length;
  const allParsedHiddenAndNullRace = parsedNpcs.every((n) => n.race === null && n.is_revealed === false);

  console.log('=== AUDIT & SYNC GM v9 (ZERO ÉCRASEMENT JOUEURS) ===');
  console.log(`Source Markdown : ${mdPath}`);
  console.log(`Mode            : ${isDryRun ? 'DRY-RUN (aucune écriture)' : 'LIVE SUPABASE'}`);
  console.log('\n--- Invariants officiels vérifiés ---');
  console.log(`  [OK=${!hasThorsfin}] Thorsfin Claudo exclu`);
  console.log(`  [OK=${!hasToshinNpc}] Toshin non créé (fusionné dans Tobi)`);
  console.log(`  [OK=${!hasKratosNpc}] Kratos non créé (fusionné dans Kaelen Pegnory)`);
  console.log(`  [OK=${hasSairen && hasSeren}] Sairen (Prof) != Seren/Fern (KuroHoshi)`);
  console.log(`  [OK=${illisioStu?.rank === 5 && illisioStu?.name === 'Illisio'}] Top 100 #5 = ${illisioStu?.name ?? 'MANQUANT'} (sans "Leukos" en public)`);
  console.log(`  [OK=${kaynStu?.race === 'Gobelin' && kaynStu?.race_confirmed && kaynStu?.gmNotes.gm_race === 'Mi-Gobelin / Mi-Aasimar'}] Kayn : race publique = ${kaynStu?.race}, gm_race = ${kaynStu?.gmNotes.gm_race}`);
  console.log(
    `  [OK=${isanaStu?.rank === null && isanaStu?.gmNotes.gm_rank === 0 && isanaStu?.race === null}] Isana : rank public = ${String(isanaStu?.rank)}, gm_rank = ${String(isanaStu?.gmNotes.gm_rank)}, race publique = ${String(isanaStu?.race)}, gm_race = ${String(isanaStu?.gmNotes.gm_race)}`,
  );
  console.log(`  [OK=${!bakuStu && !lilinStu && Boolean(bakuNpc) && Boolean(lilinNpc)}] Baku & Lilin retirés des élèves -> PNJ Zingai (gm_race=Zingai, race=null)`);
  console.log(`  [OK=${bakuToTobiRel?.source_type === 'npc' && mahiruToLilinRel?.target_type === 'npc'}] Relations Baku->Tobi (${bakuToTobiRel?.source_type}) & Mahiru->Lilin (${mahiruToLilinRel?.target_type}) pointent vers NPC`);
  console.log(`  [OK=${revealedStudents.length === 32 && REVEALED_RACE_STUDENT_SLUGS.size === 32}] Races publiques révélées : ${revealedStudents.length}/32 (cachées : ${hiddenRaceStudents.length})`);
  console.log(`  [OK=${parsedTop10.every((p) => p.revealed_lore === null && Boolean(p.public_lore))}] Stèle Top 10 : 10/10 légendes publiques officielles (revealed_lore=null)`);
  console.log(`  [OK=${top2?.name === 'Bellenephia'}] Top 10 #2 = ${top2?.name} (WebP : ${top2?.illustration_path})`);
  console.log(`  [OK=${top8?.name === 'Astrelya'}] Top 10 #8 = ${top8?.name} (WebP : ${top8?.illustration_path})`);
  console.log(`  [OK=${!hasGoldNpc}] Faux positif "Gold" absent`);
  console.log(`  [OK=${hasExactOneRaelLeukos}] Exactement un "Rael Leukos" et aucun doublon "Rael"`);
  console.log(`  [OK=${hasRenji}] Renji présent (Arène de Krirjas)`);
  console.log(`  [OK=${hasAllAstares}] 5 membres Famille Astares présents (${astaresExpected.join(', ')})`);
  console.log(`  [OK=${hasErivan}] Erivan présent (Patron of Villain Big 7)`);
  console.log(`  [OK=${deityNpcs.length >= 25 && sarahCount === 1}] Divinités nommées : ${deityNpcs.length} (Sarah unique : ${sarahCount})`);
  console.log(`  [OK=${allParsedHiddenAndNullRace}] Tous les PNJ parsés ont race=null et is_revealed=false`);
  console.log(`  [OK=${duplicateCollisions.length === 0}] Doublons : ${duplicateCollisions.length}`);
  console.log(`  [OK=${falsePositives.length === 0}] Faux positifs : ${falsePositives.length}`);

  if (
    hasThorsfin ||
    hasToshinNpc ||
    hasKratosNpc ||
    !hasSairen ||
    !hasSeren ||
    illisioStu?.rank !== 5 ||
    illisioStu?.name !== 'Illisio' ||
    kaynStu?.race !== 'Gobelin' ||
    !kaynStu?.race_confirmed ||
    isanaStu?.rank !== null ||
    isanaStu?.gmNotes.gm_rank !== 0 ||
    isanaStu?.race !== null ||
    Boolean(bakuStu) ||
    Boolean(lilinStu) ||
    !bakuNpc ||
    !lilinNpc ||
    bakuToTobiRel?.source_type !== 'npc' ||
    mahiruToLilinRel?.target_type !== 'npc' ||
    revealedStudents.length !== 32 ||
    top2?.name !== 'Bellenephia' ||
    top8?.name !== 'Astrelya' ||
    hasGoldNpc ||
    !hasExactOneRaelLeukos ||
    !hasRenji ||
    !hasAllAstares ||
    !hasErivan ||
    deityNpcs.length < 25 ||
    sarahCount !== 1 ||
    !allParsedHiddenAndNullRace ||
    duplicateCollisions.length > 0 ||
    falsePositives.length > 0
  ) {
    throw new Error('Un invariant officiel v9 a échoué ! Abandon avant écriture.');
  }

  // Comparaison AVANT / APRÈS si --baseline fourni
  if (baselinePathArg) {
    const absBaseline = path.resolve(baselinePathArg);
    if (fs.existsSync(absBaseline)) {
      const baselineRows = JSON.parse(fs.readFileSync(absBaseline, 'utf8')) as {
        name: string;
        category: string;
        source: string;
        hasPortrait: boolean;
      }[];
      const baseWith = baselineRows.filter((r) => r.hasPortrait).length;
      const baseWithout = baselineRows.length - baseWith;
      const baseKeys = new Set(baselineRows.map((r) => npcMatchKey(r.name)));
      const added = unionList.filter((x) => !baseKeys.has(npcMatchKey(x.name)));
      const removed = baselineRows.filter((r) => !unionByKey.has(npcMatchKey(r.name)));

      console.log('\n--- Comparaison AVANT / APRÈS (baseline) ---');
      console.log(`  AVANT (PNJ MJ) : ${baselineRows.length} (${baseWith} avec portrait, ${baseWithout} sans portrait)`);
      console.log(`  APRÈS (PNJ MJ) : ${unionList.length} (${unionWithPortrait} avec portrait, ${unionWithoutPortrait} sans portrait)`);
      console.log(`  Total personnages MJ (élèves + Top 10 + PNJ) : ${parsedStudents.length + parsedTop10.length + unionList.length}`);
      console.log(`  Nouveaux PNJ ajoutés (${added.length}) :`);
      const addedByCat = new Map<string, string[]>();
      for (const a of added) {
        const arr = addedByCat.get(a.category) ?? [];
        arr.push(`${a.name}${a.hasPortrait ? ' [portrait]' : ''}`);
        addedByCat.set(a.category, arr);
      }
      for (const [cat, names] of addedByCat) {
        console.log(`    • ${cat} (${names.length}) : ${names.join(', ')}`);
      }
      if (removed.length > 0) {
        console.log(`  Nettoyés / fusionnés (${removed.length}) : ${removed.map((r) => r.name).join(', ')}`);
      }
    } else {
      console.warn(`[WARN] Baseline introuvable : ${absBaseline}`);
    }
  } else {
    console.log(`\n--- Totaux PNJ MJ ---`);
    console.log(`  Union PNJ MJ dédupliquée : ${unionList.length} (${unionWithPortrait} avec portrait, ${unionWithoutPortrait} sans portrait)`);
    console.log(`  Total personnages MJ     : ${parsedStudents.length + parsedTop10.length + unionList.length}`);
  }

  console.log('\n--- 32 élèves à race publique révélée (race_confirmed=true) ---');
  revealedStudents.forEach((s, i) => {
    const cover = s.race !== s.gmNotes.gm_race ? ` [COUVERTURE — gm_race: ${s.gmNotes.gm_race}]` : '';
    console.log(`  ${String(i + 1).padStart(2, '0')}. ${s.name} (rang ${s.rank ?? 'N/C'}) -> ${s.race}${cover}`);
  });

  console.log(`\n--- Races officielles pour Combobox joueurs (${KNOWN_RACES.length}) ---`);
  console.log(`  ${KNOWN_RACES.join(', ')}`);

  console.log('\n--- Bilan des opérations planifiées (GM-only) ---');
  console.log(`  Top 10 légendes publiques    : ${parsedTop10.length} (#2 Bellenephia, #8 Astrelya — WebP conservés, prouesses archivées en MJ)`);
  console.log(`  Élèves normalisés            : ${parsedStudents.length} (Admond Traphine #2, Illisio #5 sans Leukos, Isana rank=NULL / gm_rank=0)`);
  console.log(`  PNJ de base (parse-markdown) : ${parsedNpcs.length} (inclut Baku & Lilin en Zingai, race=NULL)`);
  console.log(`  Nouveaux PNJ Audit validés   : ${VALIDATED_NEW_NPCS.length} (tous is_revealed=false)`);
  console.log(`  Évolutions élèves (GM notes) : ${VALIDATED_STUDENT_EVOLUTIONS.length}`);
  console.log(`  Évolutions PNJ (GM notes)    : ${VALIDATED_NPC_EVOLUTIONS.length}`);
  console.log(`  Nouvelles organisations      : ${VALIDATED_NEW_ORGS.length} (toutes is_revealed=false)`);
  console.log(`  Notes structure orgs (Audit C): ${VALIDATED_ORG_NOTES.length}`);
  console.log(`  Liens membres orgs (gm_only) : ${VALIDATED_ORG_MEMBERS.length} (tous visibility=gm_only)`);
  console.log(`  Organisations parsées        : ${parsedOrgs.length} (Rebelles -> Armée Révolutionnaire de Krirjas)`);
  console.log(`  Relations base (gm_only)     : ${parsedRels.length}`);
  console.log(`  Nouvelles relations (Audit D): ${VALIDATED_NEW_RELATIONS.length} (toutes visibility=gm_only)`);
  console.log('\n--- Protections joueurs garanties ---');
  console.log('  - students.player_notes, deity, deity_tier, deity_confirmed, avatar_url existants : INTOUCHABLES');
  console.log('  - npcs créés par joueurs (created_by IS NOT NULL), player_notes, public_summary, avatar_url existants : INTOUCHABLES');
  console.log('  - entity_relations (public/private), organization_members (public), entity_notes, bingo_books, codex_entries, character_sheets : INTOUCHABLES');

  if (isDryRun) {
    console.log('\nMode --dry-run terminé : aucune écriture Supabase effectuée.');
    return;
  }

  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceRoleKey) {
    console.error('Erreur : SUPABASE_URL (ou VITE_SUPABASE_URL) et SUPABASE_SERVICE_ROLE_KEY sont requis.');
    process.exit(1);
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // 1. Top 10 : légendes publiques officielles sans prouesses (sans écraser is_revealed ni custom_image_url)
  for (const p of parsedTop10) {
    await supabase
      .from('top10_powers')
      .update({
        name: p.name,
        public_lore: p.public_lore,
        revealed_lore: null,
      })
      .eq('rank', p.rank);
    const { data: existingSec } = await supabase
      .from('top10_gm_secrets')
      .select('secret_notes')
      .eq('power_rank', p.rank)
      .maybeSingle();
    await supabase.from('top10_gm_secrets').upsert(
      {
        power_rank: p.rank,
        true_name: p.gmSecrets.true_name,
        inspiration_ref: p.gmSecrets.inspiration_ref,
        secret_notes: appendIfMissing(existingSec?.secret_notes, p.gmSecrets.secret_notes || ''),
      },
      { onConflict: 'power_rank' },
    );
  }

  // 2. Élèves : renommages canoniques + races 32/53 + gm_race (ZÉRO écrasement player_notes / deity / avatar_url)
  const { data: dbStudents = [] } = await supabase
    .from('students')
    .select('id, slug, name, rank, race, race_confirmed, avatar_url');
  const studentRenames: { oldSlugs: string[]; targetSlug: string; targetName: string; forceRank?: number | null }[] = [
    { oldSlugs: ['admon-traphine'], targetSlug: 'admond-traphine', targetName: 'Admond Traphine' },
    { oldSlugs: ['rael-leukos', 'illisio-leukos'], targetSlug: 'illisio', targetName: 'Illisio' },
    { oldSlugs: ['isariel'], targetSlug: 'isana', targetName: 'Isana', forceRank: null },
  ];
  for (const r of studentRenames) {
    const match = (dbStudents ?? []).find((s) => r.oldSlugs.includes(s.slug));
    if (match) {
      const payload: Record<string, unknown> = { slug: r.targetSlug, name: r.targetName };
      if (r.forceRank !== undefined) payload.rank = r.forceRank;
      await supabase.from('students').update(payload).eq('id', match.id);
    }
  }

  // Synchroniser race / race_confirmed / gm_race sur les élèves
  const { data: freshStudents = [] } = await supabase
    .from('students')
    .select('id, slug, name, race, race_confirmed');
  const studentByNorm = new Map<string, { id: string; slug: string; name: string }>();
  for (const s of freshStudents ?? []) studentByNorm.set(norm(s.name), s);

  for (const ps of parsedStudents) {
    const target = studentByNorm.get(norm(ps.name)) ?? (freshStudents ?? []).find((s) => s.slug === ps.slug);
    if (!target) continue;
    if (ps.race_confirmed && ps.race) {
      await supabase
        .from('students')
        .update({ race: ps.race, race_confirmed: true })
        .eq('id', target.id);
    }
    if (ps.gmNotes.gm_race) {
      const { data: curGm } = await supabase
        .from('student_gm_notes')
        .select('gm_race')
        .eq('student_id', target.id)
        .maybeSingle();
      if (!curGm?.gm_race) {
        await supabase.from('student_gm_notes').upsert(
          { student_id: target.id, gm_race: ps.gmNotes.gm_race },
          { onConflict: 'student_id' },
        );
      }
    }
  }

  for (const evo of VALIDATED_STUDENT_EVOLUTIONS) {
    for (const mn of evo.matchNames) {
      const target = studentByNorm.get(norm(mn));
      if (!target) continue;
      const { data: curGm } = await supabase
        .from('student_gm_notes')
        .select('secret_notes, gm_rank')
        .eq('student_id', target.id)
        .maybeSingle();
      await supabase.from('student_gm_notes').upsert(
        {
          student_id: target.id,
          secret_notes: appendIfMissing(curGm?.secret_notes, evo.note),
          gm_rank: evo.gmRank !== undefined ? evo.gmRank : (curGm?.gm_rank ?? null),
        },
        { onConflict: 'student_id' },
      );
    }
  }

  // 3. PNJ : renommages canoniques (uniquement created_by IS NULL) + suppression ancien doublon Illusio
  const { data: dbNpcs = [] } = await supabase
    .from('npcs')
    .select('id, slug, name, created_by, avatar_url');
  for (const npc of dbNpcs ?? []) {
    if (npc.created_by !== null) continue; // Protéger les PNJ créés par des joueurs
    if (/^okada rentaro$/i.test(npc.name)) {
      await supabase.from('npcs').update({ slug: 'okada', name: 'Okada' }).eq('id', npc.id);
    } else if (/^john smith$/i.test(npc.name) && npc.name !== 'John Smith') {
      await supabase.from('npcs').update({ name: 'John Smith' }).eq('id', npc.id);
    } else if (/^kim nak[- ]ho$/i.test(npc.name)) {
      await supabase.from('npcs').update({ slug: 'kim-nak-oh', name: 'Kim Nak-Oh' }).eq('id', npc.id);
    } else if (/^el[eé]na$/i.test(npc.name)) {
      await supabase.from('npcs').update({ slug: 'helene', name: 'Hélène' }).eq('id', npc.id);
    } else if (/^illusio$/i.test(npc.name)) {
      await supabase.from('npcs').delete().eq('id', npc.id);
    }
  }

  // Insertion des nouveaux PNJ validés (tous is_revealed = false, race = null, created_by = null)
  const { data: refreshedNpcs = [] } = await supabase
    .from('npcs')
    .select('id, slug, name, created_by, updated_by, avatar_url, race, race_confirmed, is_revealed, revealed_to_user_ids, player_notes');
  type DbNpcRow = {
    id: string;
    slug: string;
    name: string;
    created_by: string | null;
    updated_by: string | null;
    avatar_url: string | null;
    race: string | null;
    race_confirmed: boolean;
    is_revealed: boolean;
    revealed_to_user_ids: string[] | null;
    player_notes: string | null;
  };
  let npcIdx = buildNpcIndex((refreshedNpcs ?? []) as DbNpcRow[]);
  const npcByNorm = new Map<string, DbNpcRow>();
  for (const n of (refreshedNpcs ?? []) as DbNpcRow[]) npcByNorm.set(norm(n.name), n);

  const takenSlugs = new Set(((refreshedNpcs ?? []) as DbNpcRow[]).map((r) => r.slug.toLowerCase()));

  let insertedNpcs = 0;
  let cleanedValidatedRace = 0;
  for (const def of VALIDATED_NEW_NPCS) {
    const existing = findNpcRow(npcIdx, { slug: slugify(def.name), name: def.name, aliases: def.aliases });
    if (existing) {
      // Correction bug v5 : retirer race publique si jamais insérée non confirmée sans édition humaine
      if (
        existing.created_by === null &&
        existing.updated_by === null &&
        !existing.race_confirmed &&
        def.race &&
        existing.race === def.race
      ) {
        await supabase.from('npcs').update({ race: null }).eq('id', existing.id);
        cleanedValidatedRace++;
      }
      if (existing.created_by === null && def.race) {
        const { data: gmRow } = await supabase
          .from('npc_gm_notes')
          .select('npc_id, gm_race')
          .eq('npc_id', existing.id)
          .maybeSingle();
        if (!gmRow) {
          await supabase.from('npc_gm_notes').insert({
            npc_id: existing.id,
            gm_summary: def.gm_summary,
            gm_deity: def.gm_deity ?? null,
            gm_race: def.race,
            secret_notes: `${SYNC_MARKER} ${def.secret_notes}`,
            source_section: def.source_section,
          });
        } else if (!gmRow.gm_race) {
          await supabase.from('npc_gm_notes').update({ gm_race: def.race }).eq('npc_id', existing.id);
        }
      }
      continue;
    }

    let slug = slugify(def.name);
    if (takenSlugs.has(slug.toLowerCase())) slug = `${slug}-${slugify(def.category)}`;
    takenSlugs.add(slug.toLowerCase());
    const portrait = getSafeNpcPortrait(def.name);
    const { data: created, error } = await supabase
      .from('npcs')
      .insert({
        slug,
        name: def.name,
        category: def.category,
        role_title: def.role_title,
        affiliation: def.affiliation,
        race: null,
        race_confirmed: false,
        status: def.status,
        avatar_url: portrait,
        public_summary: null,
        player_notes: null,
        is_revealed: false,
        revealed_to_user_ids: [],
        created_by: null,
      })
      .select('id, slug, name, created_by, updated_by, avatar_url, race, race_confirmed, is_revealed, revealed_to_user_ids, player_notes')
      .single();
    if (error || !created) {
      console.warn(`[WARN] Insertion PNJ ignorée (${def.name}) : ${error?.message}`);
      continue;
    }
    const createdRow = created as DbNpcRow;
    npcByNorm.set(norm(createdRow.name), createdRow);
    for (const al of def.aliases ?? []) npcByNorm.set(norm(al), createdRow);
    await supabase.from('npc_gm_notes').upsert(
      {
        npc_id: createdRow.id,
        gm_summary: def.gm_summary,
        gm_deity: def.gm_deity ?? null,
        gm_race: def.race ?? null,
        secret_notes: `${SYNC_MARKER} ${def.secret_notes}`,
        source_section: def.source_section,
      },
      { onConflict: 'npc_id' },
    );
    insertedNpcs++;
  }

  // 3bis. Complétude parse-markdown (ajoute TOUS les PNJ parsés manquants côté MJ, répare avatars/noms/notes null)
  const { data: allNpcsAfterVal = [] } = await supabase
    .from('npcs')
    .select('id, slug, name, created_by, updated_by, avatar_url, race, race_confirmed, is_revealed, revealed_to_user_ids, player_notes');
  npcIdx = buildNpcIndex((allNpcsAfterVal ?? []) as DbNpcRow[]);
  const allDbNpcs = [...((allNpcsAfterVal ?? []) as DbNpcRow[])];
  for (const n of allDbNpcs) npcByNorm.set(norm(n.name), n);

  const addedFromParseByCat = new Map<string, string[]>();
  let insertedFromParse = 0;
  let clearedTop10Avatars = 0;
  let filledAvatars = 0;
  let renamedParenNames = 0;

  for (const n of parsedNpcs) {
    const existing = findNpcRow(npcIdx, { slug: n.slug, name: n.name, aliases: n.aliases });
    if (existing) {
      if (existing.created_by === null) {
        const patch: Record<string, unknown> = {};
        if (existing.avatar_url && existing.avatar_url.startsWith('images/top10/')) {
          patch.avatar_url = null;
          clearedTop10Avatars++;
        } else if (!existing.avatar_url) {
          const p = getSafeNpcPortrait(n.name);
          if (p) {
            patch.avatar_url = p;
            filledAvatars++;
          }
        }
        if (existing.name.includes('(') && existing.updated_by === null && !n.name.includes('(')) {
          patch.name = n.name;
          renamedParenNames++;
        }
        if (Object.keys(patch).length > 0) {
          await supabase.from('npcs').update(patch).eq('id', existing.id);
        }

        // Remplir uniquement les champs NULL dans npc_gm_notes (zéro écrasement)
        const { data: curGm } = await supabase
          .from('npc_gm_notes')
          .select('*')
          .eq('npc_id', existing.id)
          .maybeSingle();
        if (!curGm) {
          await supabase.from('npc_gm_notes').insert({
            npc_id: existing.id,
            gm_summary: n.gmNotes.gm_summary,
            gm_backstory: n.gmNotes.gm_backstory,
            gm_personality: n.gmNotes.gm_personality,
            gm_abilities: n.gmNotes.gm_abilities,
            gm_stats: n.gmNotes.gm_stats,
            gm_deity: n.gmNotes.gm_deity,
            gm_race: n.gmNotes.gm_race,
            inspiration_ref: n.gmNotes.inspiration_ref,
            secret_notes: n.gmNotes.secret_notes,
            source_section: n.gmNotes.source_section,
          });
        } else {
          const gmPatch: Record<string, unknown> = {};
          if (!curGm.gm_summary && n.gmNotes.gm_summary) gmPatch.gm_summary = n.gmNotes.gm_summary;
          if (!curGm.gm_backstory && n.gmNotes.gm_backstory) gmPatch.gm_backstory = n.gmNotes.gm_backstory;
          if (!curGm.gm_personality && n.gmNotes.gm_personality) gmPatch.gm_personality = n.gmNotes.gm_personality;
          if (!curGm.gm_abilities && n.gmNotes.gm_abilities) gmPatch.gm_abilities = n.gmNotes.gm_abilities;
          if (!curGm.gm_deity && n.gmNotes.gm_deity) gmPatch.gm_deity = n.gmNotes.gm_deity;
          if (!curGm.gm_race && n.gmNotes.gm_race) gmPatch.gm_race = n.gmNotes.gm_race;
          if (!curGm.inspiration_ref && n.gmNotes.inspiration_ref) gmPatch.inspiration_ref = n.gmNotes.inspiration_ref;
          if (!curGm.secret_notes && n.gmNotes.secret_notes) gmPatch.secret_notes = n.gmNotes.secret_notes;
          if (!curGm.source_section && n.gmNotes.source_section) gmPatch.source_section = n.gmNotes.source_section;
          if (Object.keys(gmPatch).length > 0) {
            await supabase.from('npc_gm_notes').update(gmPatch).eq('npc_id', existing.id);
          }
        }
      }
      continue;
    }

    let slug = n.slug;
    if (takenSlugs.has(slug.toLowerCase())) slug = `${slug}-${slugify(n.category)}`;
    takenSlugs.add(slug.toLowerCase());

    const portrait = getSafeNpcPortrait(n.name);
    const { data: created, error } = await supabase
      .from('npcs')
      .insert({
        slug,
        name: n.name,
        category: n.category,
        role_title: n.role_title,
        affiliation: n.affiliation,
        race: null,
        race_confirmed: false,
        status: n.status,
        avatar_url: portrait,
        public_summary: null,
        player_notes: null,
        is_revealed: false,
        revealed_to_user_ids: [],
        created_by: null,
      })
      .select('id, slug, name, created_by, updated_by, avatar_url, race, race_confirmed, is_revealed, revealed_to_user_ids, player_notes')
      .single();

    if (error || !created) {
      console.warn(`[WARN] Insertion PNJ parse ignorée (${n.name}) : ${error?.message}`);
      continue;
    }
    const row = created as DbNpcRow;
    allDbNpcs.push(row);
    npcIdx = buildNpcIndex(allDbNpcs);
    npcByNorm.set(norm(row.name), row);

    await supabase.from('npc_gm_notes').upsert(
      {
        npc_id: row.id,
        gm_summary: n.gmNotes.gm_summary,
        gm_backstory: n.gmNotes.gm_backstory,
        gm_personality: n.gmNotes.gm_personality,
        gm_abilities: n.gmNotes.gm_abilities,
        gm_stats: n.gmNotes.gm_stats,
        gm_deity: n.gmNotes.gm_deity,
        gm_race: n.gmNotes.gm_race,
        inspiration_ref: n.gmNotes.inspiration_ref,
        secret_notes: n.gmNotes.secret_notes,
        source_section: n.gmNotes.source_section,
      },
      { onConflict: 'npc_id' },
    );
    insertedFromParse++;
    const arr = addedFromParseByCat.get(n.category) ?? [];
    arr.push(n.name);
    addedFromParseByCat.set(n.category, arr);
  }

  // Déduplication DB sécurisée : faux positif "Gold" et doublon "Rael" -> "Rael Leukos"
  const canSafelyDeleteNpc = async (row: DbNpcRow): Promise<boolean> => {
    if (row.created_by !== null) return false;
    if (row.is_revealed) return false;
    if ((row.revealed_to_user_ids ?? []).length > 0) return false;
    if (row.player_notes !== null && row.player_notes.trim() !== '') return false;
    const { count: noteCnt } = await supabase
      .from('entity_notes')
      .select('id', { count: 'exact', head: true })
      .eq('entity_type', 'npc')
      .eq('entity_id', row.id);
    if ((noteCnt ?? 0) > 0) return false;
    const { count: relSrcCnt } = await supabase
      .from('entity_relations')
      .select('id', { count: 'exact', head: true })
      .eq('source_type', 'npc')
      .eq('source_id', row.id)
      .in('visibility', ['public', 'private']);
    const { count: relTgtCnt } = await supabase
      .from('entity_relations')
      .select('id', { count: 'exact', head: true })
      .eq('target_type', 'npc')
      .eq('target_id', row.id)
      .in('visibility', ['public', 'private']);
    if ((relSrcCnt ?? 0) > 0 || (relTgtCnt ?? 0) > 0) return false;
    const { count: codexCnt } = await supabase
      .from('codex_entries')
      .select('id', { count: 'exact', head: true })
      .eq('npc_id', row.id);
    if ((codexCnt ?? 0) > 0) return false;
    return true;
  };

  let dedupedNpcs = 0;
  const goldRow = allDbNpcs.find((r) => r.slug === 'gold' && /^gold$/i.test(r.name));
  if (goldRow) {
    if (await canSafelyDeleteNpc(goldRow)) {
      await supabase.from('npcs').delete().eq('id', goldRow.id);
      dedupedNpcs++;
      console.log(`[CLEANUP] Faux positif supprimé : ${goldRow.name} (${goldRow.slug})`);
    } else {
      console.warn(`[WARN] Suppression ignorée pour "${goldRow.name}" (liens joueurs/visibilité détectés).`);
    }
  }
  const raelShortRow = allDbNpcs.find((r) => r.slug === 'rael' && /^rael$/i.test(r.name));
  const raelFullRow = allDbNpcs.find((r) => r.slug === 'rael-leukos');
  if (raelShortRow && raelFullRow && raelShortRow.id !== raelFullRow.id) {
    if (await canSafelyDeleteNpc(raelShortRow)) {
      await supabase
        .from('entity_relations')
        .update({ source_id: raelFullRow.id })
        .eq('source_type', 'npc')
        .eq('source_id', raelShortRow.id)
        .eq('visibility', 'gm_only');
      await supabase
        .from('entity_relations')
        .update({ target_id: raelFullRow.id })
        .eq('target_type', 'npc')
        .eq('target_id', raelShortRow.id)
        .eq('visibility', 'gm_only');
      await supabase
        .from('organization_members')
        .update({ entity_id: raelFullRow.id })
        .eq('entity_type', 'npc')
        .eq('entity_id', raelShortRow.id);
      const { data: shortGm } = await supabase
        .from('npc_gm_notes')
        .select('secret_notes')
        .eq('npc_id', raelShortRow.id)
        .maybeSingle();
      if (shortGm?.secret_notes) {
        const { data: fullGm } = await supabase
          .from('npc_gm_notes')
          .select('secret_notes')
          .eq('npc_id', raelFullRow.id)
          .maybeSingle();
        await supabase.from('npc_gm_notes').upsert(
          {
            npc_id: raelFullRow.id,
            secret_notes: appendIfMissing(fullGm?.secret_notes, shortGm.secret_notes),
          },
          { onConflict: 'npc_id' },
        );
      }
      await supabase.from('npcs').delete().eq('id', raelShortRow.id);
      dedupedNpcs++;
      console.log(`[CLEANUP] Doublon fusionné : Rael -> Rael Leukos`);
    } else {
      console.warn('[WARN] Fusion ignorée pour "Rael" (liens joueurs/visibilité détectés).');
    }
  }

  // Évolutions MJ sur PNJ existants (jamais sur PNJ créés par des joueurs)
  for (const evo of VALIDATED_NPC_EVOLUTIONS) {
    for (const mn of evo.matchNames) {
      const target = npcByNorm.get(norm(mn));
      if (!target || target.created_by !== null) continue;
      const { data: curGm } = await supabase
        .from('npc_gm_notes')
        .select('secret_notes')
        .eq('npc_id', target.id)
        .maybeSingle();
      await supabase.from('npc_gm_notes').upsert(
        {
          npc_id: target.id,
          secret_notes: appendIfMissing(curGm?.secret_notes, evo.note),
          source_section: 'Audit Étape 2 v5',
        },
        { onConflict: 'npc_id' },
      );
    }
  }

  // 4. Organisations : renommage Rebelles -> Armée Révolutionnaire de Krirjas + nouvelles orgs (is_revealed = false)
  const { data: dbOrgs = [] } = await supabase.from('organizations').select('id, slug, name');
  for (const org of dbOrgs ?? []) {
    if (/^rebelles de krirjas$/i.test(org.name)) {
      await supabase
        .from('organizations')
        .update({
          slug: 'armee-revolutionnaire-de-krirjas',
          name: 'Armée Révolutionnaire de Krirjas',
        })
        .eq('id', org.id);
    }
  }
  const { data: refreshedOrgs = [] } = await supabase.from('organizations').select('id, name');
  const orgByNorm = new Map<string, string>();
  for (const o of refreshedOrgs ?? []) orgByNorm.set(norm(o.name), o.id);

  let insertedOrgs = 0;
  for (const def of VALIDATED_NEW_ORGS) {
    if (orgByNorm.has(norm(def.name))) continue;
    const { data: created, error } = await supabase
      .from('organizations')
      .insert({
        slug: slugify(def.name),
        name: def.name,
        org_type: def.org_type,
        public_summary: def.public_summary,
        tags: def.tags,
        is_revealed: false,
      })
      .select('id, name')
      .single();
    if (error || !created) {
      console.warn(`[WARN] Insertion org ignorée (${def.name}) : ${error?.message}`);
      continue;
    }
    orgByNorm.set(norm(created.name), created.id);
    await supabase.from('organization_gm_notes').upsert(
      {
        organization_id: created.id,
        gm_summary: `${def.org_type} — ${def.source_section}`,
        secret_notes: def.secret_notes,
        source_section: def.source_section,
      },
      { onConflict: 'organization_id' },
    );
    insertedOrgs++;
  }

  // 5. Relations gm_only & membres d'organisations gm_only (jamais de modification du public !)
  const { data: dbPowers = [] } = await supabase.from('top10_powers').select('rank, name');
  const resolveEntity = (name: string): { type: 'student' | 'npc' | 'power'; id: string } | null => {
    const k = norm(name);
    const stu = studentByNorm.get(k);
    if (stu) return { type: 'student', id: stu.id };
    const pwr = (dbPowers ?? []).find((p) => norm(p.name) === k);
    if (pwr) return { type: 'power', id: String(pwr.rank) };
    const npc = npcByNorm.get(k);
    if (npc) return { type: 'npc', id: npc.id };
    return null;
  };

  // Notes de structure dans organization_gm_notes
  for (const onote of VALIDATED_ORG_NOTES) {
    const orgId = orgByNorm.get(norm(onote.orgName));
    if (!orgId) continue;
    const { data: curOrgGm } = await supabase
      .from('organization_gm_notes')
      .select('secret_notes')
      .eq('organization_id', orgId)
      .maybeSingle();
    await supabase.from('organization_gm_notes').upsert(
      {
        organization_id: orgId,
        secret_notes: appendIfMissing(curOrgGm?.secret_notes, onote.note),
        source_section: 'Audit Étape 2 v5 (Section C)',
      },
      { onConflict: 'organization_id' },
    );
  }

  // Membres d'organisations gm_only (idempotent via member_key v5__, sans écraser public)
  let insertedOrgMembers = 0;
  for (const om of VALIDATED_ORG_MEMBERS) {
    const orgId = orgByNorm.get(norm(om.orgName));
    const ent = resolveEntity(om.entityName);
    if (!orgId || !ent) {
      console.warn(`[WARN] Membre org ignoré (${om.orgName} <- ${om.entityName}) : entité ou org absente.`);
      continue;
    }
    const memberKey = `v5__${orgId}__${ent.type}:${ent.id}`;
    const { data: existingMember } = await supabase
      .from('organization_members')
      .select('id, visibility')
      .eq('organization_id', orgId)
      .eq('entity_type', ent.type)
      .eq('entity_id', ent.id)
      .maybeSingle();
    if (existingMember?.visibility === 'public') continue; // Ne jamais écraser un membre public
    const { error } = await supabase.from('organization_members').upsert(
      {
        member_key: memberKey,
        organization_id: orgId,
        entity_type: ent.type,
        entity_id: ent.id,
        role_in_org: om.role,
        visibility: 'gm_only',
      },
      { onConflict: 'member_key' },
    );
    if (!error) insertedOrgMembers++;
  }

  // Liens parseOrganizations (gm_only, ignoreDuplicates) + liens explicites Famille Astares
  const { data: dbOrgSlugs = [] } = await supabase.from('organizations').select('id, slug');
  const orgIdBySlug = new Map<string, string>();
  for (const o of (dbOrgSlugs ?? []) as { id: string; slug: string }[]) orgIdBySlug.set(o.slug, o.id);
  const stuIdBySlug = new Map<string, string>();
  for (const s of (dbStudents ?? []) as { id: string; slug: string }[]) stuIdBySlug.set(s.slug, s.id);
  const npcIdBySlug = new Map<string, string>();
  for (const n of npcIdx.rows) npcIdBySlug.set(n.slug, n.id);

  const parsedMemberRows: {
    member_key: string;
    organization_id: string;
    entity_type: 'student' | 'npc' | 'power';
    entity_id: string;
    role_in_org: string | null;
    visibility: 'gm_only';
  }[] = [];

  for (const org of parsedOrgs) {
    const orgId = orgIdBySlug.get(org.slug);
    if (!orgId) continue;
    for (const m of org.members) {
      let entId: string | undefined;
      if (m.entity_type === 'student') entId = stuIdBySlug.get(m.entity_slug);
      else if (m.entity_type === 'npc') entId = npcIdBySlug.get(m.entity_slug);
      else entId = m.entity_slug;
      if (!entId) continue;
      parsedMemberRows.push({
        member_key: m.member_key,
        organization_id: orgId,
        entity_type: m.entity_type,
        entity_id: entId,
        role_in_org: m.role_in_org,
        visibility: 'gm_only',
      });
    }
  }

  const astaresOrgId = orgByNorm.get(norm('Famille Ducale Astares (Kitsune)'));
  if (astaresOrgId) {
    for (const n of parsedNpcs) {
      if (n.affiliation === 'Famille Ducale Astares (Kitsune)') {
        const nid = findNpcRow(npcIdx, { slug: n.slug, name: n.name, aliases: n.aliases })?.id;
        if (nid) {
          parsedMemberRows.push({
            member_key: `v9__famille-ducale-astares__npc__${n.slug}`,
            organization_id: astaresOrgId,
            entity_type: 'npc',
            entity_id: nid,
            role_in_org: n.role_title,
            visibility: 'gm_only',
          });
        }
      }
    }
  }

  if (parsedMemberRows.length > 0) {
    await supabase
      .from('organization_members')
      .upsert(parsedMemberRows, { onConflict: 'member_key', ignoreDuplicates: true });
  }

  let insertedRels = 0;
  for (const rel of VALIDATED_NEW_RELATIONS) {
    const src = resolveEntity(rel.source);
    const tgt = resolveEntity(rel.target);
    if (!src || !tgt) {
      console.warn(`[WARN] Relation ignorée (${rel.source} -> ${rel.target}) : entité absente.`);
      continue;
    }
    const pair = [`${src.type}:${src.id}`, `${tgt.type}:${tgt.id}`].sort();
    const key = rel.bidirectional
      ? `v5__${pair[0]}__${pair[1]}__${slugify(rel.type)}`
      : `v5__${src.type}:${src.id}__${tgt.type}:${tgt.id}__${slugify(rel.type)}`;
    const { error } = await supabase.from('entity_relations').upsert(
      {
        relation_key: key,
        source_type: src.type,
        source_id: src.id,
        target_type: tgt.type,
        target_id: tgt.id,
        relation_type: rel.type,
        label: rel.label,
        description: rel.description ?? null,
        is_bidirectional: rel.bidirectional ?? true,
        visibility: 'gm_only',
      },
      { onConflict: 'relation_key' },
    );
    if (!error) insertedRels++;
  }

  console.log(
    `\nSynchronisation v9 terminée : +${insertedNpcs} PNJ validés, +${insertedFromParse} PNJ parse-markdown, ${cleanedValidatedRace} races corrigées->NULL, ${filledAvatars} portraits complétés, ${clearedTop10Avatars} avatars Top10 retirés, ${renamedParenNames} noms normalisés, ${dedupedNpcs} doublons/faux positifs nettoyés, +${insertedOrgs} orgs, +${insertedOrgMembers} membres gm_only, +${insertedRels} relations gm_only.`,
  );
  if (addedFromParseByCat.size > 0) {
    console.log('Nouveaux PNJ parse-markdown ajoutés par catégorie :');
    for (const [cat, list] of addedFromParseByCat) {
      console.log(`  • ${cat} (${list.length}) : ${list.join(', ')}`);
    }
  }
}

const isEntrypoint =
  typeof process.argv[1] === 'string' &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isEntrypoint) {
  main().catch((err) => {
    console.error('Échec sync-gm-updates :', err);
    process.exit(1);
  });
}
