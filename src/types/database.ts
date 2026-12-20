export type UserRole = 'ADMIN' | 'USER';

export interface Profile {
  id: string;
  username: string | null;
  avatar_url: string | null;
  role: UserRole;
  can_edit_bingo_book: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface StudentStats {
  dexterite?: number;
  mental?: number;
  physique?: number;
  social?: number;
  reussite?: number;
  hp?: number;
  [key: string]: number | undefined;
}

export interface Student {
  id: string;
  slug: string;
  name: string;
  rank: number | null;
  initial_score: number | null;
  school_class: string | null;
  race: string | null;
  race_confirmed: boolean;
  deity: string | null;
  deity_tier: 'Majeur' | 'Mineur' | 'Aucun' | null;
  deity_confirmed: boolean;
  role_title: string | null;
  summary: string | null;
  player_notes: string | null;
  backstory: string | null;
  personality: string | null;
  abilities: string | null;
  stats: StudentStats;
  tags: string[];
  avatar_url: string | null;
  created_by?: string | null;
  updated_by?: string | null;
  created_at: string;
  updated_at: string;
}

export interface StudentGmNotes {
  student_id: string;
  inspiration_ref: string | null;
  gm_deity: string | null;
  gm_deity_tier: 'Majeur' | 'Mineur' | 'Aucun' | null;
  gm_race?: string | null;
  gm_rank?: number | null;
  gm_stats: StudentStats;
  gm_backstory: string | null;
  gm_personality: string | null;
  gm_abilities: string | null;
  secret_notes: string | null;
  updated_at?: string;
}

export interface PortraitRegistryEntry {
  normalized_name: string;
  display_name: string;
  image_url: string;
  source_type?: string | null;
}

export interface Top10Power {
  rank: number;
  slug: string;
  title: string;
  name: string;
  epithet: string | null;
  race: string | null;
  affiliation: string | null;
  public_lore: string | null;
  revealed_lore: string | null;
  logo_path: string;
  silhouette_path: string;
  illustration_path: string;
  custom_image_url: string | null;
  is_revealed: boolean;
  updated_by?: string | null;
  updated_at: string;
}

export interface Top10GmSecrets {
  power_rank: number;
  true_name: string | null;
  inspiration_ref: string | null;
  secret_notes: string | null;
  updated_at?: string;
}

export type CodexCategory = 'bingo_book' | 'lore' | 'faction' | 'rumeur' | 'lieu' | 'autre';
export type ThreatLevel = 'Inconnu' | 'Faible' | 'Modéré' | 'Élevé' | 'Critique' | 'Calamité';
export type CodexVisibility = 'shared' | 'private';

export interface BingoBook {
  id: string;
  owner_id: string;
  owner_name?: string | null;
  title: string;
  description: string | null;
  is_shared: boolean;
  created_at: string;
  updated_at: string;
}

export interface CodexEntry {
  id: string;
  bingo_book_id: string | null;
  title: string;
  category: CodexCategory;
  content: string;
  threat_level: ThreatLevel | null;
  tags: string[];
  visibility: CodexVisibility;
  student_id: string | null;
  npc_id?: string | null;
  power_rank: number | null;
  image_url: string | null;
  author_id: string;
  author_name?: string | null;
  student_name?: string | null;
  student_rank?: number | null;
  npc_name?: string | null;
  created_at: string;
  updated_at: string;
}

export interface AccessToken {
  id: string;
  code: string;
  permission: 'bingo_book';
  label: string | null;
  max_uses: number;
  uses_count: number;
  expires_at: string | null;
  created_by: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export type NpcStatus = 'Vivant' | 'Disparu' | 'Décédé' | 'Inconnu';

export interface Npc {
  id: string;
  slug: string;
  name: string;
  category: string;
  role_title: string | null;
  affiliation: string | null;
  race: string | null;
  race_confirmed: boolean;
  status: NpcStatus;
  avatar_url: string | null;
  public_summary: string | null;
  player_notes: string | null;
  is_revealed: boolean;
  revealed_to_user_ids?: string[];
  created_by?: string | null;
  updated_by?: string | null;
  created_at: string;
  updated_at: string;
}

export interface NpcGmNotes {
  npc_id: string;
  gm_summary: string | null;
  gm_backstory: string | null;
  gm_personality: string | null;
  gm_abilities: string | null;
  gm_stats: StudentStats;
  gm_deity: string | null;
  gm_race?: string | null;
  inspiration_ref: string | null;
  secret_notes: string | null;
  source_section: string | null;
  updated_at?: string;
}

export type EntityType = 'student' | 'npc' | 'power' | 'organization';
export type RelationType =
  | 'Allié'
  | 'Rival'
  | 'Ennemi'
  | 'Famille'
  | 'Maître / Élève'
  | 'Amour'
  | 'Mentor'
  | 'Collègue'
  | 'Suspect'
  | 'Membre'
  | 'Chef'
  | 'Autre';
export type RelationVisibility = 'public' | 'private' | 'gm_only';

export type NoteEntityType = 'student' | 'npc' | 'power' | 'organization';

export interface EntityNote {
  id: string;
  entity_type: NoteEntityType;
  entity_id: string;
  author_id: string;
  author_name?: string | null;
  content: string;
  is_private: boolean;
  created_at: string;
  updated_at: string;
}

export interface EntityRelation {
  id: string;
  relation_key?: string | null;
  source_type: EntityType;
  source_id: string;
  target_type: EntityType;
  target_id: string;
  relation_type: RelationType;
  label: string | null;
  description: string | null;
  is_bidirectional: boolean;
  visibility: RelationVisibility;
  created_by?: string | null;
  created_at: string;
  updated_at: string;
}

export interface GraphEntityRef {
  key: string; // `${type}:${id}`
  type: EntityType;
  id: string;
  name: string;
  subtitle: string | null;
  avatarUrl: string | null;
  group: string;
}

// === Organisations / Factions ===
export interface Organization {
  id: string;
  slug: string;
  name: string;
  org_type: string;
  logo_url: string | null;
  public_summary: string | null;
  player_notes: string | null;
  tags: string[];
  is_revealed: boolean;
  revealed_to_user_ids?: string[];
  created_by?: string | null;
  updated_by?: string | null;
  created_at: string;
  updated_at: string;
}

export interface OrganizationGmNotes {
  organization_id: string;
  gm_summary: string | null;
  secret_notes: string | null;
  source_section: string | null;
  updated_at?: string;
}

export interface OrganizationMember {
  id: string;
  member_key?: string | null;
  organization_id: string;
  entity_type: 'student' | 'npc' | 'power';
  entity_id: string;
  role_in_org: string | null;
  visibility: RelationVisibility;
  created_by?: string | null;
  created_at: string;
  updated_at?: string;
}

// === Tournois ===
export type TournamentStatus = 'completed' | 'ongoing' | 'upcoming';
export type TournamentStageType = 'presentation' | 'elimination' | 'repechage' | 'draft_bracket';

export interface Tournament {
  id: string;
  slug: string;
  title: string;
  subtitle: string | null;
  status: TournamentStatus;
  description: string | null;
  banner_url: string | null;
  challonge_url: string | null;
  official_note: string | null;
  is_interactive: boolean;
  is_visible_to_players: boolean;
  current_stage_index: number;
  display_order: number;
  created_at: string;
  updated_at: string;
}

export interface TournamentGmNotes {
  tournament_id: string;
  secret_notes: string | null;
  updated_at?: string;
}

export interface TournamentStage {
  id: string;
  tournament_id: string;
  stage_order: number;
  slug: string;
  title: string;
  stage_type: TournamentStageType;
  description: string | null;
  rules_markdown: string | null;
  image_url: string | null;
  target_eliminations: number | null;
  target_repicks: number | null;
  is_visible_to_players: boolean;
  created_at: string;
  updated_at: string;
}

export interface TournamentParticipant {
  id: string;
  tournament_id: string;
  student_id: string | null;
  npc_id: string | null;
  display_name: string;
  school_class: string | null;
  rank: number | null;
  avatar_url: string | null;
  eliminated_at_stage_order: number | null;
  repeched_at_stage_order: number | null;
  entered_at_stage_order: number;
  is_lcq_wildcard: boolean;
  seed: number | null;
  drafted_by_slot: number | null;
  smash_info: string | null;
  created_at: string;
  updated_at: string;
}

export interface TournamentDraftSlot {
  id: string;
  tournament_id: string;
  slot_number: number;
  slot_name: string;
  slot_color: string;
  assigned_user_id: string | null;
  pick_order: number;
  seed_positions: number[];
  created_at: string;
  updated_at: string;
}

export type MatchStatus = 'pending' | 'completed' | 'forfeit' | 'double_forfeit';
export type ForfeitSide = 'a' | 'b' | 'both' | null;

export interface TournamentMatch {
  id: string;
  tournament_id: string;
  round_number: number;
  match_number: number;
  round_label: string | null;
  participant_a_id: string | null;
  participant_b_id: string | null;
  winner_id: string | null;
  score_a: number | null;
  score_b: number | null;
  status: MatchStatus;
  forfeit_side: ForfeitSide;
  match_note: string | null;
  updated_at: string;
}

export interface SmashSideCharacter {
  name: string;
  used: boolean;
}

export interface TournamentSmashLoadout {
  id: string;
  tournament_id: string;
  participant_id: string | null;
  student_id: string | null;
  character_name: string;
  main_characters: string[];
  side_characters: SmashSideCharacter[];
  created_at: string;
  updated_at: string;
}

// === Fiches de Personnage (Skill Sheet View Mode) ===
export interface CharacterSheetRecord {
  id: string;
  title: string;
  character_name: string | null;
  sheet_data: Record<string, unknown>;
  assigned_user_id: string | null;
  uploaded_by: string | null;
  created_at: string;
  updated_at: string;
}

// === Module Chroniques (Livres POV & Liseuse) ===
export type ChronicleVisibility = 'gm_only' | 'targeted' | 'players' | 'public';

export interface ChronicleBook {
  id: string;
  owner_id: string | null;
  slug: string;
  title: string;
  subtitle: string | null;
  pov_character: string | null;
  author_name: string | null;
  synopsis: string | null;
  cover_url: string | null;
  accent_color: string;
  visibility: ChronicleVisibility;
  revealed_to_user_ids: string[];
  share_link_enabled: boolean;
  share_token: string;
  allow_epub_export: boolean;
  created_at: string;
  updated_at: string;
}

export interface ChronicleChapter {
  id: string;
  book_id: string;
  chapter_number: number;
  title: string;
  content_md: string;
  word_count: number;
  reading_time_min: number;
  is_published: boolean;
  created_at: string;
  updated_at: string;
}

export interface ChronicleBookWithStats extends ChronicleBook {
  published_chapter_count: number;
  total_chapter_count: number;
  total_words: number;
  total_reading_time_min: number;
}
