import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { PreviewRole } from '../contexts/AuthContext';
import type {
  AccessToken,
  BingoBook,
  CharacterSheetRecord,
  ChronicleBook,
  ChronicleBookWithStats,
  ChronicleChapter,
  ChronicleVisibility,
  CodexCategory,
  CodexEntry,
  CodexVisibility,
  EntityNote,
  EntityRelation,
  EntityType,
  ForfeitSide,
  MatchStatus,
  NoteEntityType,
  Npc,
  NpcGmNotes,
  NpcStatus,
  Organization,
  OrganizationGmNotes,
  OrganizationMember,
  PortraitRegistryEntry,
  Profile,
  RelationType,
  RelationVisibility,
  SmashSideCharacter,
  Student,
  StudentGmNotes,
  ThreatLevel,
  Top10GmSecrets,
  Top10Power,
  Tournament,
  TournamentDraftSlot,
  TournamentGmNotes,
  TournamentMatch,
  TournamentParticipant,
  TournamentSmashLoadout,
  TournamentStage,
} from '../types/database';
import {
  PREVIEW_BINGO_BOOKS,
  PREVIEW_CHARACTER_SHEETS,
  PREVIEW_CHRONICLE_BOOKS,
  PREVIEW_CHRONICLE_CHAPTERS,
  PREVIEW_CODEX,
  PREVIEW_ENTITY_NOTES,
  PREVIEW_NPCS,
  PREVIEW_ORG_MEMBERS,
  PREVIEW_ORGANIZATIONS,
  PREVIEW_PORTRAIT_LOOKUP,
  PREVIEW_PROFILES,
  PREVIEW_RELATIONS,
  PREVIEW_STUDENTS,
  PREVIEW_TOKENS,
  PREVIEW_TOP10,
  PREVIEW_TOURNAMENT_MATCHES,
  PREVIEW_TOURNAMENT_PARTICIPANTS,
  PREVIEW_TOURNAMENT_SLOTS,
  PREVIEW_TOURNAMENT_SMASH_LOADOUTS,
  PREVIEW_TOURNAMENT_STAGES,
  PREVIEW_TOURNAMENTS,
} from './previewData';

const STORAGE_KEYS = {
  students: 'jdr_orv_preview_students_v10',
  top10: 'jdr_orv_preview_top10_v10',
  bingoBooks: 'jdr_orv_preview_bingo_books_v10',
  codex: 'jdr_orv_preview_codex_v10',
  npcs: 'jdr_orv_preview_npcs_v10',
  organizations: 'jdr_orv_preview_orgs_v10',
  orgMembers: 'jdr_orv_preview_org_members_v10',
  relations: 'jdr_orv_preview_relations_v10',
  entityNotes: 'jdr_orv_preview_entity_notes_v10',
  tokens: 'jdr_orv_preview_tokens_v10',
  profiles: 'jdr_orv_preview_profiles_v10',
  tournaments: 'jdr_orv_preview_tournaments_v10',
  tournamentStages: 'jdr_orv_preview_t_stages_v10',
  tournamentParticipants: 'jdr_orv_preview_t_participants_v10',
  tournamentSlots: 'jdr_orv_preview_t_slots_v10',
  tournamentMatches: 'jdr_orv_preview_t_matches_v10',
  tournamentSmashLoadouts: 'jdr_orv_preview_t_smash_v1',
  characterSheets: 'jdr_orv_preview_sheets_v10',
  chronicleBooks: 'jdr_orv_preview_chronicle_books_v1',
  chronicleChapters: 'jdr_orv_preview_chronicle_chapters_v1',
};

let viewAsReadOnly = false;

export function setViewAsReadOnly(active: boolean): void {
  viewAsReadOnly = active;
}

export function isViewAsReadOnly(): boolean {
  return viewAsReadOnly;
}

function assertNotViewingAs(): void {
  if (viewAsReadOnly) {
    throw new Error('Lecture seule en mode aperçu MJ : quittez l’aperçu pour modifier les données.');
  }
}

function loadLocal<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return structuredClone(fallback);
    return JSON.parse(raw) as T;
  } catch {
    return structuredClone(fallback);
  }
}

function saveLocal<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore quota errors in preview mode
  }
}

export function resetPreviewData(): void {
  try {
    Object.values(STORAGE_KEYS).forEach((k) => localStorage.removeItem(k));
  } catch {
    // Ignore
  }
}

function makeSlug(name: string): string {
  return (
    name
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || `entry-${Date.now()}`
  );
}

// ============================================================================
// ÉLÈVES (Shining Diamond)
// ============================================================================

export async function fetchStudents(): Promise<Student[]> {
  if (!isSupabaseConfigured || !supabase) {
    return loadLocal<Student[]>(STORAGE_KEYS.students, PREVIEW_STUDENTS);
  }

  const { data, error } = await supabase
    .from('students')
    .select('*')
    .order('rank', { ascending: true, nullsFirst: false })
    .order('name', { ascending: true });

  if (error) throw error;
  return (data ?? []) as Student[];
}

export interface UpsertStudentInput {
  id?: string;
  name: string;
  rank: number | null;
  initial_score: number | null;
  school_class: string | null;
  race: string | null;
  race_confirmed?: boolean;
  deity: string | null;
  deity_tier: 'Majeur' | 'Mineur' | 'Aucun' | null;
  deity_confirmed?: boolean;
  role_title: string | null;
  summary: string | null;
  player_notes: string | null;
  tags: string[];
  avatar_url: string | null;
}

export async function saveStudent(
  input: UpsertStudentInput,
  userId?: string | null,
  isAdmin = false,
): Promise<Student> {
  assertNotViewingAs();
  const confirmed = isAdmin ? Boolean(input.deity_confirmed) : false;

  if (!isSupabaseConfigured || !supabase) {
    const list = loadLocal<Student[]>(STORAGE_KEYS.students, PREVIEW_STUDENTS);
    const now = new Date().toISOString();

    if (input.id) {
      const idx = list.findIndex((s) => s.id === input.id);
      if (idx === -1) throw new Error('Élève introuvable.');
      const existing = list[idx];
      const deityChanged =
        input.deity !== existing.deity || input.deity_tier !== existing.deity_tier;
      const raceChanged = input.race !== existing.race;
      const updated: Student = {
        ...existing,
        ...input,
        race_confirmed: isAdmin
          ? (input.race_confirmed ?? existing.race_confirmed)
          : raceChanged
            ? false
            : existing.race_confirmed,
        deity_confirmed: isAdmin
          ? (input.deity_confirmed ?? existing.deity_confirmed)
          : deityChanged
            ? false
            : existing.deity_confirmed,
        updated_at: now,
      };
      list[idx] = updated;
      saveLocal(STORAGE_KEYS.students, list);
      return updated;
    }

    const created: Student = {
      id: `preview-student-${Date.now()}`,
      slug: `${makeSlug(input.name)}-${Date.now().toString(36)}`,
      name: input.name,
      rank: input.rank,
      initial_score: input.initial_score,
      school_class: input.school_class,
      race: input.race,
      race_confirmed: isAdmin ? Boolean(input.race_confirmed) : false,
      deity: input.deity,
      deity_tier: input.deity_tier,
      deity_confirmed: confirmed,
      role_title: input.role_title,
      summary: input.summary,
      player_notes: input.player_notes,
      backstory: null,
      personality: null,
      abilities: null,
      stats: {},
      tags: input.tags,
      avatar_url: input.avatar_url,
      created_at: now,
      updated_at: now,
    };
    list.push(created);
    saveLocal(STORAGE_KEYS.students, list);
    return created;
  }

  if (input.id) {
    const payload: Record<string, unknown> = {
      name: input.name,
      rank: input.rank,
      initial_score: input.initial_score,
      school_class: input.school_class,
      race: input.race,
      deity: input.deity,
      deity_tier: input.deity_tier,
      role_title: input.role_title,
      summary: input.summary,
      player_notes: input.player_notes,
      tags: input.tags,
      avatar_url: input.avatar_url,
      updated_by: userId ?? null,
    };
    if (isAdmin && input.deity_confirmed !== undefined) {
      payload.deity_confirmed = input.deity_confirmed;
    }
    if (isAdmin && input.race_confirmed !== undefined) {
      payload.race_confirmed = input.race_confirmed;
    }

    const { data, error } = await supabase
      .from('students')
      .update(payload)
      .eq('id', input.id)
      .select()
      .single();

    if (error) throw error;
    return data as Student;
  }

  const slug = `${makeSlug(input.name)}-${Date.now().toString(36)}`;
  const { data, error } = await supabase
    .from('students')
    .insert({
      slug,
      name: input.name,
      rank: input.rank,
      initial_score: input.initial_score,
      school_class: input.school_class,
      race: input.race,
      race_confirmed: isAdmin ? Boolean(input.race_confirmed) : false,
      deity: input.deity,
      deity_tier: input.deity_tier,
      deity_confirmed: confirmed,
      role_title: input.role_title,
      summary: input.summary,
      player_notes: input.player_notes,
      tags: input.tags,
      avatar_url: input.avatar_url,
      created_by: userId ?? null,
      updated_by: userId ?? null,
    })
    .select()
    .single();

  if (error) throw error;
  return data as Student;
}

export async function revealStudentDeity(
  studentId: string,
  gmDeity: string | null,
  gmDeityTier: 'Majeur' | 'Mineur' | 'Aucun' | null,
  userId?: string | null,
): Promise<Student> {
  assertNotViewingAs();
  if (!isSupabaseConfigured || !supabase) {
    const list = loadLocal<Student[]>(STORAGE_KEYS.students, PREVIEW_STUDENTS);
    const idx = list.findIndex((s) => s.id === studentId);
    if (idx === -1) throw new Error('Élève introuvable.');
    const updated: Student = {
      ...list[idx],
      deity: gmDeity,
      deity_tier: gmDeityTier,
      deity_confirmed: true,
      updated_at: new Date().toISOString(),
    };
    list[idx] = updated;
    saveLocal(STORAGE_KEYS.students, list);
    return updated;
  }

  const { data, error } = await supabase
    .from('students')
    .update({
      deity: gmDeity,
      deity_tier: gmDeityTier,
      deity_confirmed: true,
      updated_by: userId ?? null,
    })
    .eq('id', studentId)
    .select()
    .single();

  if (error) throw error;
  return data as Student;
}

export async function resetStudentDeity(
  studentId: string,
  userId?: string | null,
): Promise<Student> {
  assertNotViewingAs();
  if (!isSupabaseConfigured || !supabase) {
    const list = loadLocal<Student[]>(STORAGE_KEYS.students, PREVIEW_STUDENTS);
    const idx = list.findIndex((s) => s.id === studentId);
    if (idx === -1) throw new Error('Élève introuvable.');
    const updated: Student = {
      ...list[idx],
      deity: null,
      deity_tier: null,
      deity_confirmed: false,
      updated_at: new Date().toISOString(),
    };
    list[idx] = updated;
    saveLocal(STORAGE_KEYS.students, list);
    return updated;
  }

  const { data, error } = await supabase
    .from('students')
    .update({
      deity: null,
      deity_tier: null,
      deity_confirmed: false,
      updated_by: userId ?? null,
    })
    .eq('id', studentId)
    .select()
    .single();

  if (error) throw error;
  return data as Student;
}

export async function revealStudentRace(
  studentId: string,
  raceValue: string | null,
  userId?: string | null,
): Promise<Student> {
  assertNotViewingAs();
  if (!isSupabaseConfigured || !supabase) {
    const list = loadLocal<Student[]>(STORAGE_KEYS.students, PREVIEW_STUDENTS);
    const idx = list.findIndex((s) => s.id === studentId);
    if (idx === -1) throw new Error('Élève introuvable.');
    const updated: Student = {
      ...list[idx],
      race: raceValue,
      race_confirmed: Boolean(raceValue),
      updated_at: new Date().toISOString(),
    };
    list[idx] = updated;
    saveLocal(STORAGE_KEYS.students, list);
    return updated;
  }

  const { data, error } = await supabase
    .from('students')
    .update({
      race: raceValue,
      race_confirmed: Boolean(raceValue),
      updated_by: userId ?? null,
    })
    .eq('id', studentId)
    .select()
    .single();
  if (error) throw error;
  return data as Student;
}

export async function resetStudentRace(
  studentId: string,
  userId?: string | null,
): Promise<Student> {
  assertNotViewingAs();
  if (!isSupabaseConfigured || !supabase) {
    const list = loadLocal<Student[]>(STORAGE_KEYS.students, PREVIEW_STUDENTS);
    const idx = list.findIndex((s) => s.id === studentId);
    if (idx === -1) throw new Error('Élève introuvable.');
    const updated: Student = {
      ...list[idx],
      race: null,
      race_confirmed: false,
      updated_at: new Date().toISOString(),
    };
    list[idx] = updated;
    saveLocal(STORAGE_KEYS.students, list);
    return updated;
  }

  const { data, error } = await supabase
    .from('students')
    .update({ race: null, race_confirmed: false, updated_by: userId ?? null })
    .eq('id', studentId)
    .select()
    .single();
  if (error) throw error;
  return data as Student;
}

export async function setStudentPublicRank(
  studentId: string,
  newRank: number | null,
  userId?: string | null,
): Promise<Student> {
  assertNotViewingAs();
  if (!isSupabaseConfigured || !supabase) {
    const list = loadLocal<Student[]>(STORAGE_KEYS.students, PREVIEW_STUDENTS);
    const idx = list.findIndex((s) => s.id === studentId);
    if (idx === -1) throw new Error('Élève introuvable.');
    const updated: Student = {
      ...list[idx],
      rank: newRank,
      updated_at: new Date().toISOString(),
    };
    list[idx] = updated;
    saveLocal(STORAGE_KEYS.students, list);
    return updated;
  }

  const { data, error } = await supabase
    .from('students')
    .update({
      rank: newRank,
      updated_by: userId ?? null,
    })
    .eq('id', studentId)
    .select()
    .single();

  if (error) throw error;
  return data as Student;
}

export function subscribeStudentsRealtime(onUpdate: () => void): () => void {
  if (!isSupabaseConfigured || !supabase) return () => { };
  const channel = supabase
    .channel('students-realtime')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'students' }, () => onUpdate())
    .subscribe();
  return () => {
    supabase?.removeChannel(channel);
  };
}

export async function fetchPortraitRegistry(): Promise<PortraitRegistryEntry[]> {
  if (isViewAsReadOnly()) return [];
  if (!isSupabaseConfigured || !supabase) {
    return Object.entries(PREVIEW_PORTRAIT_LOOKUP).map(([normName, url]) => ({
      normalized_name: normName,
      display_name: normName
        .split(' ')
        .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : w))
        .join(' '),
      image_url: url,
      source_type: 'preview',
    }));
  }
  const { data, error } = await supabase
    .from('character_image_registry')
    .select('normalized_name, display_name, image_url, source_type')
    .order('display_name', { ascending: true });
  if (error) throw error;
  return (data ?? []) as PortraitRegistryEntry[];
}

export async function deleteStudent(id: string): Promise<void> {
  assertNotViewingAs();
  if (!isSupabaseConfigured || !supabase) {
    const list = loadLocal<Student[]>(STORAGE_KEYS.students, PREVIEW_STUDENTS);
    saveLocal(
      STORAGE_KEYS.students,
      list.filter((s) => s.id !== id),
    );
    return;
  }

  const { error } = await supabase.from('students').delete().eq('id', id);
  if (error) throw error;
}

export async function fetchStudentGmNotes(studentId: string): Promise<StudentGmNotes | null> {
  if (isViewAsReadOnly()) return null;
  if (!isSupabaseConfigured || !supabase) return null;

  const { data, error } = await supabase
    .from('student_gm_notes')
    .select('*')
    .eq('student_id', studentId)
    .maybeSingle();

  if (error) return null;
  return data as StudentGmNotes | null;
}

export async function saveStudentGmNotes(notes: StudentGmNotes): Promise<StudentGmNotes> {
  assertNotViewingAs();
  if (!isSupabaseConfigured || !supabase) {
    throw new Error('La sauvegarde des notes secrètes MJ nécessite Supabase.');
  }

  const { data, error } = await supabase
    .from('student_gm_notes')
    .upsert(notes, { onConflict: 'student_id' })
    .select()
    .single();

  if (error) throw error;
  return data as StudentGmNotes;
}

// ============================================================================
// STÈLE DES 10 GRANDES PUISSANCES
// ============================================================================

export async function fetchTop10Powers(): Promise<Top10Power[]> {
  if (!isSupabaseConfigured || !supabase) {
    return loadLocal<Top10Power[]>(STORAGE_KEYS.top10, PREVIEW_TOP10);
  }

  const { data, error } = await supabase
    .from('top10_powers')
    .select('*')
    .order('rank', { ascending: true });

  if (error) throw error;
  return (data ?? []) as Top10Power[];
}

export async function toggleTop10Reveal(
  rank: number,
  isRevealed: boolean,
  userId?: string | null,
): Promise<Top10Power> {
  assertNotViewingAs();
  if (!isSupabaseConfigured || !supabase) {
    const list = loadLocal<Top10Power[]>(STORAGE_KEYS.top10, PREVIEW_TOP10);
    const idx = list.findIndex((p) => p.rank === rank);
    if (idx === -1) throw new Error('Puissance introuvable.');
    const updated: Top10Power = {
      ...list[idx],
      is_revealed: isRevealed,
      updated_at: new Date().toISOString(),
    };
    list[idx] = updated;
    saveLocal(STORAGE_KEYS.top10, list);
    return updated;
  }

  const { data, error } = await supabase
    .from('top10_powers')
    .update({ is_revealed: isRevealed, updated_by: userId ?? null })
    .eq('rank', rank)
    .select()
    .single();

  if (error) throw error;
  return data as Top10Power;
}

export async function updateTop10Power(
  rank: number,
  patch: Partial<
    Pick<
      Top10Power,
      'name' | 'epithet' | 'race' | 'affiliation' | 'public_lore' | 'revealed_lore' | 'custom_image_url'
    >
  >,
  userId?: string | null,
): Promise<Top10Power> {
  assertNotViewingAs();
  if (!isSupabaseConfigured || !supabase) {
    const list = loadLocal<Top10Power[]>(STORAGE_KEYS.top10, PREVIEW_TOP10);
    const idx = list.findIndex((p) => p.rank === rank);
    if (idx === -1) throw new Error('Puissance introuvable.');
    const updated: Top10Power = {
      ...list[idx],
      ...patch,
      updated_at: new Date().toISOString(),
    };
    list[idx] = updated;
    saveLocal(STORAGE_KEYS.top10, list);
    return updated;
  }

  const { data, error } = await supabase
    .from('top10_powers')
    .update({ ...patch, updated_by: userId ?? null })
    .eq('rank', rank)
    .select()
    .single();

  if (error) throw error;
  return data as Top10Power;
}

export async function fetchTop10GmSecrets(rank: number): Promise<Top10GmSecrets | null> {
  if (isViewAsReadOnly()) return null;
  if (!isSupabaseConfigured || !supabase) return null;

  const { data, error } = await supabase
    .from('top10_gm_secrets')
    .select('*')
    .eq('power_rank', rank)
    .maybeSingle();

  if (error) return null;
  return data as Top10GmSecrets | null;
}

export function subscribeTop10Realtime(onChange: (updated: Top10Power) => void): () => void {
  if (!isSupabaseConfigured || !supabase) return () => { };

  const channel = supabase
    .channel('top10-powers-realtime')
    .on(
      'postgres_changes',
      { event: 'UPDATE', schema: 'public', table: 'top10_powers' },
      (payload) => {
        if (payload.new) {
          onChange(payload.new as Top10Power);
        }
      },
    )
    .subscribe();

  return () => {
    supabase?.removeChannel(channel);
  };
}

// ============================================================================
// CODEX / BINGO BOOK & TOKENS D'ACCÈS
// ============================================================================

interface RawCodexRow
  extends Omit<CodexEntry, 'author_name' | 'student_name' | 'student_rank' | 'npc_name'> {
  profiles?: { username: string | null } | null;
  students?: { name: string; rank: number | null } | null;
  npcs?: { name: string } | null;
}

interface RawBingoBookRow extends Omit<BingoBook, 'owner_name'> {
  profiles?: { username: string | null } | null;
}

export async function fetchBingoBooks(
  isAdmin: boolean,
  currentUserId?: string | null,
): Promise<BingoBook[]> {
  if (!isSupabaseConfigured || !supabase) {
    const all = loadLocal<BingoBook[]>(STORAGE_KEYS.bingoBooks, PREVIEW_BINGO_BOOKS);
    return all
      .filter((b) => isAdmin || b.is_shared || (currentUserId && b.owner_id === currentUserId))
      .sort((a, b) => a.created_at.localeCompare(b.created_at));
  }

  const { data, error } = await supabase
    .from('bingo_books')
    .select(
      `
      *,
      profiles:owner_id ( username )
    `,
    )
    .order('created_at', { ascending: true });

  if (error) throw error;
  const rows = ((data ?? []) as RawBingoBookRow[]).map((row) => ({
    ...row,
    owner_name: row.profiles?.username ?? 'Joueur',
  }));
  if (isAdmin) return rows;
  if (!currentUserId) return [];
  return rows.filter((b) => b.is_shared || b.owner_id === currentUserId);
}

export async function saveBingoBook(
  input: {
    id?: string;
    title: string;
    description: string | null;
    is_shared: boolean;
  },
  ownerId: string,
  ownerName?: string | null,
): Promise<BingoBook> {
  assertNotViewingAs();
  if (!isSupabaseConfigured || !supabase) {
    const list = loadLocal<BingoBook[]>(STORAGE_KEYS.bingoBooks, PREVIEW_BINGO_BOOKS);
    const now = new Date().toISOString();
    if (input.id) {
      const idx = list.findIndex((b) => b.id === input.id);
      if (idx === -1) throw new Error('Bingo Book introuvable.');
      const updated: BingoBook = {
        ...list[idx],
        title: input.title,
        description: input.description,
        is_shared: input.is_shared,
        updated_at: now,
      };
      list[idx] = updated;
      saveLocal(STORAGE_KEYS.bingoBooks, list);
      return updated;
    }
    const created: BingoBook = {
      id: `preview-book-${Date.now()}`,
      owner_id: ownerId,
      owner_name: ownerName ?? 'Joueur',
      title: input.title,
      description: input.description,
      is_shared: input.is_shared,
      created_at: now,
      updated_at: now,
    };
    list.push(created);
    saveLocal(STORAGE_KEYS.bingoBooks, list);
    return created;
  }

  if (input.id) {
    const { data, error } = await supabase
      .from('bingo_books')
      .update({
        title: input.title,
        description: input.description,
        is_shared: input.is_shared,
      })
      .eq('id', input.id)
      .select()
      .single();
    if (error) throw error;
    return data as BingoBook;
  }

  const { data, error } = await supabase
    .from('bingo_books')
    .insert({
      owner_id: ownerId,
      title: input.title,
      description: input.description,
      is_shared: input.is_shared,
    })
    .select()
    .single();
  if (error) throw error;
  return data as BingoBook;
}

export async function deleteBingoBook(id: string): Promise<void> {
  assertNotViewingAs();
  if (!isSupabaseConfigured || !supabase) {
    const books = loadLocal<BingoBook[]>(STORAGE_KEYS.bingoBooks, PREVIEW_BINGO_BOOKS);
    saveLocal(STORAGE_KEYS.bingoBooks, books.filter((b) => b.id !== id));
    const entries = loadLocal<CodexEntry[]>(STORAGE_KEYS.codex, PREVIEW_CODEX);
    saveLocal(STORAGE_KEYS.codex, entries.filter((e) => e.bingo_book_id !== id));
    return;
  }
  const { error } = await supabase.from('bingo_books').delete().eq('id', id);
  if (error) throw error;
}

export function subscribeBingoBooksRealtime(onChange: () => void): () => void {
  if (!isSupabaseConfigured || !supabase) return () => { };
  const ch = supabase
    .channel('bingo-books-realtime')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'bingo_books' }, onChange)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'codex_entries' }, onChange)
    .subscribe();
  return () => {
    supabase?.removeChannel(ch);
  };
}

export async function fetchCodexEntries(
  viewerRole: PreviewRole,
  currentUserId?: string | null,
): Promise<CodexEntry[]> {
  if (!isSupabaseConfigured || !supabase) {
    if (viewerRole === 'GUEST') return [];
    const all = loadLocal<CodexEntry[]>(STORAGE_KEYS.codex, PREVIEW_CODEX);
    const books = loadLocal<BingoBook[]>(STORAGE_KEYS.bingoBooks, PREVIEW_BINGO_BOOKS);
    const bookMap = new Map(books.map((b) => [b.id, b]));
    const students = loadLocal<Student[]>(STORAGE_KEYS.students, PREVIEW_STUDENTS);
    const stuMap = new Map(students.map((s) => [s.id, s]));
    const npcs = loadLocal<Npc[]>(STORAGE_KEYS.npcs, PREVIEW_NPCS);
    const npcMap = new Map(npcs.map((n) => [n.id, n]));

    return all
      .filter((entry) => {
        if (viewerRole === 'ADMIN') return true;
        if (currentUserId && entry.author_id === currentUserId) return true;
        if (entry.visibility !== 'shared') return false;
        if (!entry.bingo_book_id) return true;
        const book = bookMap.get(entry.bingo_book_id);
        return Boolean(book && (book.is_shared || (currentUserId && book.owner_id === currentUserId)));
      })
      .map((entry) => {
        const linkedStu = entry.student_id ? stuMap.get(entry.student_id) : undefined;
        const linkedNpc = entry.npc_id ? npcMap.get(entry.npc_id) : undefined;
        return {
          ...entry,
          student_name: linkedStu?.name ?? entry.student_name ?? null,
          student_rank: linkedStu?.rank ?? entry.student_rank ?? null,
          npc_name: linkedNpc?.name ?? entry.npc_name ?? null,
        };
      })
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
  }

  if (viewerRole === 'GUEST') return [];

  const { data, error } = await supabase
    .from('codex_entries')
    .select(
      `
      *,
      profiles:author_id ( username ),
      students:student_id ( name, rank ),
      npcs:npc_id ( name ),
      bingo_books:bingo_book_id ( is_shared, owner_id )
    `,
    )
    .order('created_at', { ascending: false });

  if (error) throw error;

  interface JoinedCodexRow extends RawCodexRow {
    bingo_books?: { is_shared: boolean; owner_id: string } | null;
  }

  return ((data ?? []) as JoinedCodexRow[])
    .filter((row) => {
      if (viewerRole === 'ADMIN') return true;
      if (currentUserId && row.author_id === currentUserId) return true;
      if (row.visibility !== 'shared') return false;
      if (!row.bingo_book_id) return true;
      return Boolean(
        row.bingo_books &&
          (row.bingo_books.is_shared || (currentUserId && row.bingo_books.owner_id === currentUserId)),
      );
    })
    .map((row) => {
      const { bingo_books: _bb, ...rest } = row;
      void _bb;
      return {
        ...rest,
        author_name: row.profiles?.username ?? 'Anonyme',
        student_name: row.students?.name ?? null,
        student_rank: row.students?.rank ?? null,
        npc_name: row.npcs?.name ?? null,
      };
    });
}

export interface SaveCodexInput {
  id?: string;
  bingo_book_id?: string | null;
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
}

export async function saveCodexEntry(
  input: SaveCodexInput,
  authorId: string,
  authorName?: string | null,
): Promise<CodexEntry> {
  assertNotViewingAs();
  if (!isSupabaseConfigured || !supabase) {
    const list = loadLocal<CodexEntry[]>(STORAGE_KEYS.codex, PREVIEW_CODEX);
    const now = new Date().toISOString();

    if (input.id) {
      const idx = list.findIndex((c) => c.id === input.id);
      if (idx === -1) throw new Error('Note Codex introuvable.');
      const updated: CodexEntry = {
        ...list[idx],
        ...input,
        bingo_book_id: input.bingo_book_id ?? list[idx].bingo_book_id ?? null,
        npc_id: input.npc_id ?? null,
        updated_at: now,
      };
      list[idx] = updated;
      saveLocal(STORAGE_KEYS.codex, list);
      return updated;
    }

    const created: CodexEntry = {
      id: `preview-codex-${Date.now()}`,
      bingo_book_id: input.bingo_book_id ?? null,
      title: input.title,
      category: input.category,
      content: input.content,
      threat_level: input.threat_level,
      tags: input.tags,
      visibility: input.visibility,
      student_id: input.student_id,
      npc_id: input.npc_id ?? null,
      power_rank: input.power_rank,
      image_url: input.image_url,
      author_id: authorId,
      author_name: authorName ?? 'Utilisateur (Aperçu)',
      created_at: now,
      updated_at: now,
    };
    list.unshift(created);
    saveLocal(STORAGE_KEYS.codex, list);
    return created;
  }

  if (input.id) {
    const { data, error } = await supabase
      .from('codex_entries')
      .update({
        bingo_book_id: input.bingo_book_id ?? null,
        title: input.title,
        category: input.category,
        content: input.content,
        threat_level: input.threat_level,
        tags: input.tags,
        visibility: input.visibility,
        student_id: input.student_id,
        npc_id: input.npc_id ?? null,
        power_rank: input.power_rank,
        image_url: input.image_url,
      })
      .eq('id', input.id)
      .select()
      .single();

    if (error) throw error;
    return data as CodexEntry;
  }

  const { data, error } = await supabase
    .from('codex_entries')
    .insert({
      bingo_book_id: input.bingo_book_id ?? null,
      title: input.title,
      category: input.category,
      content: input.content,
      threat_level: input.threat_level,
      tags: input.tags,
      visibility: input.visibility,
      student_id: input.student_id,
      npc_id: input.npc_id ?? null,
      power_rank: input.power_rank,
      image_url: input.image_url,
      author_id: authorId,
    })
    .select()
    .single();

  if (error) throw error;
  return data as CodexEntry;
}

export async function deleteCodexEntry(id: string): Promise<void> {
  assertNotViewingAs();
  if (!isSupabaseConfigured || !supabase) {
    const list = loadLocal<CodexEntry[]>(STORAGE_KEYS.codex, PREVIEW_CODEX);
    saveLocal(
      STORAGE_KEYS.codex,
      list.filter((c) => c.id !== id),
    );
    return;
  }

  const { error } = await supabase.from('codex_entries').delete().eq('id', id);
  if (error) throw error;
}

export async function redeemBingoToken(
  tokenCode: string,
): Promise<{ success: boolean; message: string }> {
  const clean = tokenCode.trim().toUpperCase();
  if (!clean) throw new Error('Veuillez saisir un code d’accès.');

  if (!isSupabaseConfigured || !supabase) {
  assertNotViewingAs();
    const tokens = loadLocal<AccessToken[]>(STORAGE_KEYS.tokens, PREVIEW_TOKENS);
    const idx = tokens.findIndex((t) => t.code.toUpperCase() === clean);
    if (idx === -1) throw new Error('Code invalide (en aperçu local, essayez ORV-BINGO-DEMO).');
    const tok = tokens[idx];
    if (!tok.is_active) throw new Error('Ce code a été révoqué.');
    if (tok.expires_at && new Date(tok.expires_at) <= new Date()) {
      throw new Error('Ce code a expiré.');
    }
    if (tok.uses_count >= tok.max_uses) throw new Error('Limite d’utilisations atteinte.');

    tokens[idx] = { ...tok, uses_count: tok.uses_count + 1 };
    saveLocal(STORAGE_KEYS.tokens, tokens);
    return { success: true, message: 'Accès au Bingo Book débloqué (Aperçu local) !' };
  }

  const { data, error } = await supabase.rpc('redeem_bingo_token', {
    token_code: clean,
  });
  if (error) throw new Error(error.message);
  const res = data as { success?: boolean; message?: string } | null;
  return {
    success: Boolean(res?.success ?? true),
    message: res?.message ?? 'Accès au Bingo Book débloqué !',
  };
}

export async function fetchAccessTokens(): Promise<AccessToken[]> {
  if (isViewAsReadOnly()) return [];
  if (!isSupabaseConfigured || !supabase) {
    return loadLocal<AccessToken[]>(STORAGE_KEYS.tokens, PREVIEW_TOKENS);
  }

  const { data, error } = await supabase
    .from('access_tokens')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) throw error;
  return (data ?? []) as AccessToken[];
}

export async function createAccessToken(input: {
  code: string;
  label: string | null;
  max_uses: number;
  expires_at: string | null;
  created_by?: string | null;
}): Promise<AccessToken> {
  assertNotViewingAs();
  const cleanCode = input.code.trim().toUpperCase();
  if (!cleanCode) throw new Error('Code requis.');

  if (!isSupabaseConfigured || !supabase) {
    const list = loadLocal<AccessToken[]>(STORAGE_KEYS.tokens, PREVIEW_TOKENS);
    if (list.some((t) => t.code.toUpperCase() === cleanCode)) {
      throw new Error('Ce code existe déjà.');
    }
    const now = new Date().toISOString();
    const created: AccessToken = {
      id: `preview-token-${Date.now()}`,
      code: cleanCode,
      permission: 'bingo_book',
      label: input.label,
      max_uses: input.max_uses,
      uses_count: 0,
      expires_at: input.expires_at,
      created_by: input.created_by ?? 'preview-admin',
      is_active: true,
      created_at: now,
      updated_at: now,
    };
    list.unshift(created);
    saveLocal(STORAGE_KEYS.tokens, list);
    return created;
  }

  const { data, error } = await supabase
    .from('access_tokens')
    .insert({
      code: cleanCode,
      permission: 'bingo_book',
      label: input.label,
      max_uses: input.max_uses,
      expires_at: input.expires_at,
      created_by: input.created_by ?? null,
    })
    .select()
    .single();

  if (error) throw error;
  return data as AccessToken;
}

export async function toggleAccessToken(id: string, isActive: boolean): Promise<void> {
  assertNotViewingAs();
  if (!isSupabaseConfigured || !supabase) {
    const list = loadLocal<AccessToken[]>(STORAGE_KEYS.tokens, PREVIEW_TOKENS);
    saveLocal(
      STORAGE_KEYS.tokens,
      list.map((t) => (t.id === id ? { ...t, is_active: isActive } : t)),
    );
    return;
  }

  const { error } = await supabase.from('access_tokens').update({ is_active: isActive }).eq('id', id);
  if (error) throw error;
}

export async function deleteAccessToken(id: string): Promise<void> {
  assertNotViewingAs();
  if (!isSupabaseConfigured || !supabase) {
    const list = loadLocal<AccessToken[]>(STORAGE_KEYS.tokens, PREVIEW_TOKENS);
    saveLocal(
      STORAGE_KEYS.tokens,
      list.filter((t) => t.id !== id),
    );
    return;
  }

  const { error } = await supabase.from('access_tokens').delete().eq('id', id);
  if (error) throw error;
}

export async function fetchAllProfiles(): Promise<Profile[]> {
  if (!isSupabaseConfigured || !supabase) {
    return loadLocal<Profile[]>(STORAGE_KEYS.profiles, PREVIEW_PROFILES);
  }

  const { data, error } = await supabase
    .from('profiles')
    .select('id, username, avatar_url, role, can_edit_bingo_book, created_at, updated_at')
    .order('role', { ascending: true })
    .order('username', { ascending: true });

  if (error) throw error;
  return (data ?? []) as Profile[];
}

export async function setProfileBingoPermission(profileId: string, allowed: boolean): Promise<void> {
  assertNotViewingAs();
  if (!isSupabaseConfigured || !supabase) {
    const list = loadLocal<Profile[]>(STORAGE_KEYS.profiles, PREVIEW_PROFILES);
    saveLocal(
      STORAGE_KEYS.profiles,
      list.map((p) => (p.id === profileId ? { ...p, can_edit_bingo_book: allowed } : p)),
    );
    return;
  }

  const { error } = await supabase
    .from('profiles')
    .update({ can_edit_bingo_book: allowed })
    .eq('id', profileId);
  if (error) throw error;
}

// ============================================================================
// GLOSSAIRE PNJ
// ============================================================================

function isEntityVisibleToUser(
  entity: { is_revealed: boolean; revealed_to_user_ids?: string[]; created_by?: string | null },
  isAdmin: boolean,
  currentUserId?: string | null,
): boolean {
  if (isAdmin) return true;
  if (entity.is_revealed) return true;
  if (currentUserId) {
    if (entity.created_by && entity.created_by === currentUserId) return true;
    if (Array.isArray(entity.revealed_to_user_ids) && entity.revealed_to_user_ids.includes(currentUserId)) {
      return true;
    }
  }
  return false;
}

export async function fetchNpcs(isAdmin = false, currentUserId?: string | null): Promise<Npc[]> {
  if (!isSupabaseConfigured || !supabase) {
    const list = loadLocal<Npc[]>(STORAGE_KEYS.npcs, PREVIEW_NPCS);
    return list.filter((n) => isEntityVisibleToUser(n, isAdmin, currentUserId));
  }

  const { data, error } = await supabase
    .from('npcs')
    .select('*')
    .order('category', { ascending: true })
    .order('name', { ascending: true });

  if (error) throw error;
  return ((data ?? []) as Npc[]).filter((n) => isEntityVisibleToUser(n, isAdmin, currentUserId));
}

export interface UpsertNpcInput {
  id?: string;
  name: string;
  category: string;
  role_title: string | null;
  affiliation: string | null;
  race: string | null;
  race_confirmed?: boolean;
  status: NpcStatus;
  avatar_url: string | null;
  public_summary: string | null;
  player_notes: string | null;
  is_revealed?: boolean;
  revealed_to_user_ids?: string[];
}

export async function saveNpc(
  input: UpsertNpcInput,
  userId?: string | null,
  isAdmin = false,
): Promise<Npc> {
  assertNotViewingAs();
  if (!isSupabaseConfigured || !supabase) {
    const list = loadLocal<Npc[]>(STORAGE_KEYS.npcs, PREVIEW_NPCS);
    const now = new Date().toISOString();

    if (input.id) {
      const idx = list.findIndex((n) => n.id === input.id);
      if (idx === -1) throw new Error('PNJ introuvable.');
      const raceChanged = input.race !== list[idx].race;
      const updated: Npc = {
        ...list[idx],
        ...input,
        race_confirmed: isAdmin
          ? (input.race_confirmed ?? list[idx].race_confirmed)
          : raceChanged
            ? false
            : list[idx].race_confirmed,
        is_revealed: isAdmin ? (input.is_revealed ?? list[idx].is_revealed) : list[idx].is_revealed,
        revealed_to_user_ids: isAdmin
          ? (input.revealed_to_user_ids ?? list[idx].revealed_to_user_ids ?? [])
          : (list[idx].revealed_to_user_ids ?? []),
        updated_at: now,
      };
      list[idx] = updated;
      saveLocal(STORAGE_KEYS.npcs, list);
      return updated;
    }

    const created: Npc = {
      id: `preview-npc-${Date.now()}`,
      slug: `${makeSlug(input.name)}-${Date.now().toString(36)}`,
      name: input.name,
      category: input.category || 'Autre',
      role_title: input.role_title,
      affiliation: input.affiliation,
      race: input.race,
      race_confirmed: isAdmin ? Boolean(input.race_confirmed) : false,
      status: input.status || 'Vivant',
      avatar_url: input.avatar_url,
      public_summary: input.public_summary,
      player_notes: input.player_notes,
      is_revealed: isAdmin ? (input.is_revealed ?? true) : true,
      revealed_to_user_ids: isAdmin ? (input.revealed_to_user_ids ?? []) : [],
      created_by: userId ?? null,
      created_at: now,
      updated_at: now,
    };
    list.unshift(created);
    saveLocal(STORAGE_KEYS.npcs, list);
    return created;
  }

  if (input.id) {
    const payload: Record<string, unknown> = {
      name: input.name,
      category: input.category,
      role_title: input.role_title,
      affiliation: input.affiliation,
      race: input.race,
      race_confirmed: isAdmin ? Boolean(input.race_confirmed) : false,
      status: input.status,
      avatar_url: input.avatar_url,
      public_summary: input.public_summary,
      player_notes: input.player_notes,
      updated_by: userId ?? null,
    };
    if (isAdmin && input.is_revealed !== undefined) {
      payload.is_revealed = input.is_revealed;
    }
    if (isAdmin && input.revealed_to_user_ids !== undefined) {
      payload.revealed_to_user_ids = input.revealed_to_user_ids;
    }
    if (isAdmin && input.race_confirmed !== undefined) {
      payload.race_confirmed = input.race_confirmed;
    }

    const { data, error } = await supabase
      .from('npcs')
      .update(payload)
      .eq('id', input.id)
      .select()
      .single();

    if (error) throw error;
    return data as Npc;
  }

  const slug = `${makeSlug(input.name)}-${Date.now().toString(36)}`;
  const { data, error } = await supabase
    .from('npcs')
    .insert({
      slug,
      name: input.name,
      category: input.category,
      role_title: input.role_title,
      affiliation: input.affiliation,
      race: input.race,
      race_confirmed: isAdmin ? Boolean(input.race_confirmed) : false,
      status: input.status,
      avatar_url: input.avatar_url,
      public_summary: input.public_summary,
      player_notes: input.player_notes,
      is_revealed: isAdmin ? (input.is_revealed ?? true) : true,
      revealed_to_user_ids: isAdmin ? (input.revealed_to_user_ids ?? []) : [],
      created_by: userId ?? null,
      updated_by: userId ?? null,
    })
    .select()
    .single();

  if (error) throw error;
  return data as Npc;
}

export async function revealNpcRace(
  npcId: string,
  raceValue: string | null,
  userId?: string | null,
): Promise<Npc> {
  assertNotViewingAs();
  if (!isSupabaseConfigured || !supabase) {
    const list = loadLocal<Npc[]>(STORAGE_KEYS.npcs, PREVIEW_NPCS);
    const idx = list.findIndex((n) => n.id === npcId);
    if (idx === -1) throw new Error('PNJ introuvable.');
    const updated: Npc = {
      ...list[idx],
      race: raceValue,
      race_confirmed: Boolean(raceValue),
      updated_at: new Date().toISOString(),
    };
    list[idx] = updated;
    saveLocal(STORAGE_KEYS.npcs, list);
    return updated;
  }

  const { data, error } = await supabase
    .from('npcs')
    .update({ race: raceValue, race_confirmed: Boolean(raceValue), updated_by: userId ?? null })
    .eq('id', npcId)
    .select()
    .single();
  if (error) throw error;
  return data as Npc;
}

export async function resetNpcRace(
  npcId: string,
  userId?: string | null,
): Promise<Npc> {
  assertNotViewingAs();
  if (!isSupabaseConfigured || !supabase) {
    const list = loadLocal<Npc[]>(STORAGE_KEYS.npcs, PREVIEW_NPCS);
    const idx = list.findIndex((n) => n.id === npcId);
    if (idx === -1) throw new Error('PNJ introuvable.');
    const updated: Npc = {
      ...list[idx],
      race: null,
      race_confirmed: false,
      updated_at: new Date().toISOString(),
    };
    list[idx] = updated;
    saveLocal(STORAGE_KEYS.npcs, list);
    return updated;
  }

  const { data, error } = await supabase
    .from('npcs')
    .update({ race: null, race_confirmed: false, updated_by: userId ?? null })
    .eq('id', npcId)
    .select()
    .single();
  if (error) throw error;
  return data as Npc;
}

export async function toggleNpcReveal(
  id: string,
  isRevealed: boolean,
  userId?: string | null,
): Promise<Npc> {
  assertNotViewingAs();
  if (!isSupabaseConfigured || !supabase) {
    const list = loadLocal<Npc[]>(STORAGE_KEYS.npcs, PREVIEW_NPCS);
    const idx = list.findIndex((n) => n.id === id);
    if (idx === -1) throw new Error('PNJ introuvable.');
    const updated: Npc = { ...list[idx], is_revealed: isRevealed, updated_at: new Date().toISOString() };
    list[idx] = updated;
    saveLocal(STORAGE_KEYS.npcs, list);
    return updated;
  }

  const { data, error } = await supabase
    .from('npcs')
    .update({ is_revealed: isRevealed, updated_by: userId ?? null })
    .eq('id', id)
    .select()
    .single();

  if (error) throw error;
  return data as Npc;
}

export async function updateNpcRevealedTo(
  id: string,
  userIds: string[],
  userId?: string | null,
): Promise<Npc> {
  assertNotViewingAs();
  const uniqueIds = Array.from(new Set(userIds.filter(Boolean)));
  if (!isSupabaseConfigured || !supabase) {
    const list = loadLocal<Npc[]>(STORAGE_KEYS.npcs, PREVIEW_NPCS);
    const idx = list.findIndex((n) => n.id === id);
    if (idx === -1) throw new Error('PNJ introuvable.');
    const updated: Npc = {
      ...list[idx],
      revealed_to_user_ids: uniqueIds,
      updated_at: new Date().toISOString(),
    };
    list[idx] = updated;
    saveLocal(STORAGE_KEYS.npcs, list);
    return updated;
  }

  const { data, error } = await supabase
    .from('npcs')
    .update({ revealed_to_user_ids: uniqueIds, updated_by: userId ?? null })
    .eq('id', id)
    .select()
    .single();

  if (error) throw error;
  return data as Npc;
}

export async function deleteNpc(id: string): Promise<void> {
  assertNotViewingAs();
  if (!isSupabaseConfigured || !supabase) {
    const list = loadLocal<Npc[]>(STORAGE_KEYS.npcs, PREVIEW_NPCS);
    saveLocal(
      STORAGE_KEYS.npcs,
      list.filter((n) => n.id !== id),
    );
    return;
  }

  const { error } = await supabase.from('npcs').delete().eq('id', id);
  if (error) throw error;
}

export async function fetchNpcGmNotes(npcId: string): Promise<NpcGmNotes | null> {
  if (isViewAsReadOnly()) return null;
  if (!isSupabaseConfigured || !supabase) return null;

  const { data, error } = await supabase
    .from('npc_gm_notes')
    .select('*')
    .eq('npc_id', npcId)
    .maybeSingle();

  if (error) return null;
  return data as NpcGmNotes | null;
}

export async function saveNpcGmNotes(notes: NpcGmNotes): Promise<NpcGmNotes> {
  assertNotViewingAs();
  if (!isSupabaseConfigured || !supabase) {
    throw new Error('La sauvegarde des notes secrètes PNJ nécessite Supabase.');
  }

  const { data, error } = await supabase
    .from('npc_gm_notes')
    .upsert(notes, { onConflict: 'npc_id' })
    .select()
    .single();

  if (error) throw error;
  return data as NpcGmNotes;
}

export function subscribeNpcsRealtime(onChange: (updated: Npc) => void): () => void {
  if (!isSupabaseConfigured || !supabase) return () => { };

  const channel = supabase
    .channel('npcs-realtime')
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'npcs' },
      (payload) => {
        if (payload.new && Object.keys(payload.new).length > 0) {
          onChange(payload.new as Npc);
        }
      },
    )
    .subscribe();

  return () => {
    supabase?.removeChannel(channel);
  };
}

// ============================================================================
// RELATIONS (Graphe unifié Élèves / PNJ / Top 10)
// ============================================================================

export async function fetchEntityRelations(
  includeGmOnly = false,
  currentUserId?: string | null,
): Promise<EntityRelation[]> {
  if (!isSupabaseConfigured || !supabase) {
    const list = loadLocal<EntityRelation[]>(STORAGE_KEYS.relations, PREVIEW_RELATIONS);
    return list.filter((r) => {
      if (includeGmOnly) return true;
      if (r.visibility === 'public') return true;
      if (r.visibility === 'private') return Boolean(currentUserId && r.created_by === currentUserId);
      return false;
    });
  }

  const query = supabase.from('entity_relations').select('*').order('created_at', { ascending: false });
  const { data, error } = includeGmOnly ? await query : await query.neq('visibility', 'gm_only');
  if (error) throw error;
  const rows = (data ?? []) as EntityRelation[];
  if (includeGmOnly) return rows;
  return rows.filter(
    (r) =>
      r.visibility === 'public' ||
      (r.visibility === 'private' && Boolean(currentUserId && r.created_by === currentUserId)),
  );
}

export interface SaveRelationInput {
  id?: string;
  source_type: EntityType;
  source_id: string;
  target_type: EntityType;
  target_id: string;
  relation_type: RelationType;
  label: string | null;
  description: string | null;
  is_bidirectional: boolean;
  visibility: RelationVisibility;
}

export async function saveEntityRelation(
  input: SaveRelationInput,
  userId?: string | null,
  isAdmin = false,
): Promise<EntityRelation> {
  assertNotViewingAs();
  const safeVisibility: RelationVisibility = isAdmin
    ? input.visibility
    : input.visibility === 'private'
      ? 'private'
      : 'public';

  if (!isSupabaseConfigured || !supabase) {
    const list = loadLocal<EntityRelation[]>(STORAGE_KEYS.relations, PREVIEW_RELATIONS);
    const now = new Date().toISOString();

    if (input.id) {
      const idx = list.findIndex((r) => r.id === input.id);
      if (idx === -1) throw new Error('Relation introuvable.');
      const updated: EntityRelation = {
        ...list[idx],
        ...input,
        visibility: safeVisibility,
        updated_at: now,
      };
      list[idx] = updated;
      saveLocal(STORAGE_KEYS.relations, list);
      return updated;
    }

    const created: EntityRelation = {
      id: `preview-rel-${Date.now()}`,
      relation_key: null,
      source_type: input.source_type,
      source_id: input.source_id,
      target_type: input.target_type,
      target_id: input.target_id,
      relation_type: input.relation_type,
      label: input.label,
      description: input.description,
      is_bidirectional: input.is_bidirectional,
      visibility: safeVisibility,
      created_by: userId ?? 'preview-kayn',
      created_at: now,
      updated_at: now,
    };
    list.unshift(created);
    saveLocal(STORAGE_KEYS.relations, list);
    return created;
  }

  if (input.id) {
    const { data, error } = await supabase
      .from('entity_relations')
      .update({
        source_type: input.source_type,
        source_id: input.source_id,
        target_type: input.target_type,
        target_id: input.target_id,
        relation_type: input.relation_type,
        label: input.label,
        description: input.description,
        is_bidirectional: input.is_bidirectional,
        visibility: safeVisibility,
      })
      .eq('id', input.id)
      .select()
      .single();

    if (error) throw error;
    return data as EntityRelation;
  }

  const { data, error } = await supabase
    .from('entity_relations')
    .insert({
      source_type: input.source_type,
      source_id: input.source_id,
      target_type: input.target_type,
      target_id: input.target_id,
      relation_type: input.relation_type,
      label: input.label,
      description: input.description,
      is_bidirectional: input.is_bidirectional,
      visibility: safeVisibility,
      created_by: userId ?? null,
    })
    .select()
    .single();

  if (error) throw error;
  return data as EntityRelation;
}

export async function publishRelationToPlayers(
  relation: EntityRelation,
  userId?: string | null,
): Promise<EntityRelation> {
  assertNotViewingAs();
  return saveEntityRelation(
    {
      source_type: relation.source_type,
      source_id: relation.source_id,
      target_type: relation.target_type,
      target_id: relation.target_id,
      relation_type: relation.relation_type,
      label: relation.label,
      description: relation.description,
      is_bidirectional: relation.is_bidirectional,
      visibility: 'public',
    },
    userId,
    true,
  );
}

export async function deleteEntityRelation(id: string): Promise<void> {
  assertNotViewingAs();
  if (!isSupabaseConfigured || !supabase) {
    const list = loadLocal<EntityRelation[]>(STORAGE_KEYS.relations, PREVIEW_RELATIONS);
    saveLocal(
      STORAGE_KEYS.relations,
      list.filter((r) => r.id !== id),
    );
    return;
  }

  const { error } = await supabase.from('entity_relations').delete().eq('id', id);
  if (error) throw error;
}

// ============================================================================
// CHANTIER 1 : AUTO-RÉSOLUTION PORTRAIT (RPC anti-spoiler)
// ============================================================================

function normalizePortraitKey(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/['’\-_]/g, ' ')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export async function lookupCharacterPortrait(name: string): Promise<string | null> {
  const clean = name.trim();
  if (clean.length < 2) return null;

  if (!isSupabaseConfigured || !supabase) {
    return PREVIEW_PORTRAIT_LOOKUP[normalizePortraitKey(clean)] ?? null;
  }

  const { data, error } = await supabase.rpc('lookup_character_portrait', {
    character_name: clean,
  });
  if (error || !data) return null;
  return String(data);
}

// ============================================================================
// CHANTIER 2 : ORGANISATIONS & MEMBRES
// ============================================================================

export async function fetchOrganizations(
  isAdmin = false,
  currentUserId?: string | null,
): Promise<Organization[]> {
  if (!isSupabaseConfigured || !supabase) {
    const list = loadLocal<Organization[]>(STORAGE_KEYS.organizations, PREVIEW_ORGANIZATIONS);
    return list.filter((o) => isEntityVisibleToUser(o, isAdmin, currentUserId));
  }

  const { data, error } = await supabase
    .from('organizations')
    .select('*')
    .order('org_type', { ascending: true })
    .order('name', { ascending: true });

  if (error) throw error;
  return ((data ?? []) as Organization[]).filter((o) =>
    isEntityVisibleToUser(o, isAdmin, currentUserId),
  );
}

export interface UpsertOrganizationInput {
  id?: string;
  name: string;
  org_type: string;
  logo_url: string | null;
  public_summary: string | null;
  player_notes: string | null;
  tags: string[];
  is_revealed?: boolean;
  revealed_to_user_ids?: string[];
}

export async function saveOrganization(
  input: UpsertOrganizationInput,
  userId?: string | null,
  isAdmin = false,
): Promise<Organization> {
  assertNotViewingAs();
  if (!isSupabaseConfigured || !supabase) {
    const list = loadLocal<Organization[]>(STORAGE_KEYS.organizations, PREVIEW_ORGANIZATIONS);
    const now = new Date().toISOString();

    if (input.id) {
      const idx = list.findIndex((o) => o.id === input.id);
      if (idx === -1) throw new Error('Organisation introuvable.');
      const updated: Organization = {
        ...list[idx],
        ...input,
        is_revealed: isAdmin ? (input.is_revealed ?? list[idx].is_revealed) : list[idx].is_revealed,
        revealed_to_user_ids: isAdmin
          ? (input.revealed_to_user_ids ?? list[idx].revealed_to_user_ids ?? [])
          : (list[idx].revealed_to_user_ids ?? []),
        updated_at: now,
      };
      list[idx] = updated;
      saveLocal(STORAGE_KEYS.organizations, list);
      return updated;
    }

    const created: Organization = {
      id: `preview-org-${Date.now()}`,
      slug: `${makeSlug(input.name)}-${Date.now().toString(36)}`,
      name: input.name,
      org_type: input.org_type || 'Faction',
      logo_url: input.logo_url,
      public_summary: input.public_summary,
      player_notes: input.player_notes,
      tags: input.tags,
      is_revealed: isAdmin ? (input.is_revealed ?? true) : true,
      revealed_to_user_ids: isAdmin ? (input.revealed_to_user_ids ?? []) : [],
      created_by: userId ?? null,
      created_at: now,
      updated_at: now,
    };
    list.unshift(created);
    saveLocal(STORAGE_KEYS.organizations, list);
    return created;
  }

  if (input.id) {
    const payload: Record<string, unknown> = {
      name: input.name,
      org_type: input.org_type,
      logo_url: input.logo_url,
      public_summary: input.public_summary,
      player_notes: input.player_notes,
      tags: input.tags,
      updated_by: userId ?? null,
    };
    if (isAdmin && input.is_revealed !== undefined) payload.is_revealed = input.is_revealed;
    if (isAdmin && input.revealed_to_user_ids !== undefined) {
      payload.revealed_to_user_ids = input.revealed_to_user_ids;
    }
    const { data, error } = await supabase
      .from('organizations')
      .update(payload)
      .eq('id', input.id)
      .select()
      .single();
    if (error) throw error;
    return data as Organization;
  }

  const { data, error } = await supabase
    .from('organizations')
    .insert({
      slug: `${makeSlug(input.name)}-${Date.now().toString(36)}`,
      name: input.name,
      org_type: input.org_type,
      logo_url: input.logo_url,
      public_summary: input.public_summary,
      player_notes: input.player_notes,
      tags: input.tags,
      is_revealed: isAdmin ? (input.is_revealed ?? true) : true,
      revealed_to_user_ids: isAdmin ? (input.revealed_to_user_ids ?? []) : [],
      created_by: userId ?? null,
      updated_by: userId ?? null,
    })
    .select()
    .single();
  if (error) throw error;
  return data as Organization;
}

export async function toggleOrganizationReveal(
  id: string,
  isRevealed: boolean,
  userId?: string | null,
): Promise<Organization> {
  assertNotViewingAs();
  if (!isSupabaseConfigured || !supabase) {
    const list = loadLocal<Organization[]>(STORAGE_KEYS.organizations, PREVIEW_ORGANIZATIONS);
    const idx = list.findIndex((o) => o.id === id);
    if (idx === -1) throw new Error('Organisation introuvable.');
    const updated = { ...list[idx], is_revealed: isRevealed, updated_at: new Date().toISOString() };
    list[idx] = updated;
    saveLocal(STORAGE_KEYS.organizations, list);
    return updated;
  }

  const { data, error } = await supabase
    .from('organizations')
    .update({ is_revealed: isRevealed, updated_by: userId ?? null })
    .eq('id', id)
    .select()
    .single();
  if (error) throw error;
  return data as Organization;
}

export async function updateOrganizationRevealedTo(
  id: string,
  userIds: string[],
  userId?: string | null,
): Promise<Organization> {
  assertNotViewingAs();
  const uniqueIds = Array.from(new Set(userIds.filter(Boolean)));
  if (!isSupabaseConfigured || !supabase) {
    const list = loadLocal<Organization[]>(STORAGE_KEYS.organizations, PREVIEW_ORGANIZATIONS);
    const idx = list.findIndex((o) => o.id === id);
    if (idx === -1) throw new Error('Organisation introuvable.');
    const updated: Organization = {
      ...list[idx],
      revealed_to_user_ids: uniqueIds,
      updated_at: new Date().toISOString(),
    };
    list[idx] = updated;
    saveLocal(STORAGE_KEYS.organizations, list);
    return updated;
  }

  const { data, error } = await supabase
    .from('organizations')
    .update({ revealed_to_user_ids: uniqueIds, updated_by: userId ?? null })
    .eq('id', id)
    .select()
    .single();
  if (error) throw error;
  return data as Organization;
}

export async function deleteOrganization(id: string): Promise<void> {
  assertNotViewingAs();
  if (!isSupabaseConfigured || !supabase) {
    const list = loadLocal<Organization[]>(STORAGE_KEYS.organizations, PREVIEW_ORGANIZATIONS);
    saveLocal(STORAGE_KEYS.organizations, list.filter((o) => o.id !== id));
    const mems = loadLocal<OrganizationMember[]>(STORAGE_KEYS.orgMembers, PREVIEW_ORG_MEMBERS);
    saveLocal(STORAGE_KEYS.orgMembers, mems.filter((m) => m.organization_id !== id));
    return;
  }
  const { error } = await supabase.from('organizations').delete().eq('id', id);
  if (error) throw error;
}

export async function fetchOrganizationGmNotes(orgId: string): Promise<OrganizationGmNotes | null> {
  if (isViewAsReadOnly()) return null;
  if (!isSupabaseConfigured || !supabase) return null;
  const { data, error } = await supabase
    .from('organization_gm_notes')
    .select('*')
    .eq('organization_id', orgId)
    .maybeSingle();
  if (error) return null;
  return data as OrganizationGmNotes | null;
}

export async function saveOrganizationGmNotes(
  notes: OrganizationGmNotes,
): Promise<OrganizationGmNotes> {
  assertNotViewingAs();
  if (!isSupabaseConfigured || !supabase) {
    throw new Error('La sauvegarde des notes secrètes nécessite Supabase.');
  }
  const { data, error } = await supabase
    .from('organization_gm_notes')
    .upsert(notes, { onConflict: 'organization_id' })
    .select()
    .single();
  if (error) throw error;
  return data as OrganizationGmNotes;
}

export async function fetchOrganizationMembers(
  isAdmin = false,
  currentUserId?: string | null,
): Promise<OrganizationMember[]> {
  if (!isSupabaseConfigured || !supabase) {
    const orgs = loadLocal<Organization[]>(STORAGE_KEYS.organizations, PREVIEW_ORGANIZATIONS);
    const visibleOrgIds = new Set(
      orgs.filter((o) => isEntityVisibleToUser(o, isAdmin, currentUserId)).map((o) => o.id),
    );
    const list = loadLocal<OrganizationMember[]>(STORAGE_KEYS.orgMembers, PREVIEW_ORG_MEMBERS);
    return list.filter((m) => isAdmin || (m.visibility === 'public' && visibleOrgIds.has(m.organization_id)));
  }
  interface JoinedOrgMember extends OrganizationMember {
    organizations?: {
      is_revealed: boolean;
      revealed_to_user_ids?: string[];
      created_by?: string | null;
    } | null;
  }
  const q = supabase
    .from('organization_members')
    .select('*, organizations:organization_id ( is_revealed, revealed_to_user_ids, created_by )');
  const { data, error } = isAdmin ? await q : await q.eq('visibility', 'public');
  if (error) throw error;
  return ((data ?? []) as JoinedOrgMember[])
    .filter((m) => {
      if (isAdmin) return true;
      if (m.visibility !== 'public' || !m.organizations) return false;
      return isEntityVisibleToUser(m.organizations, false, currentUserId);
    })
    .map(({ organizations: _org, ...rest }) => {
      void _org;
      return rest as OrganizationMember;
    });
}

export async function saveOrganizationMember(
  input: {
    organization_id: string;
    entity_type: 'student' | 'npc' | 'power';
    entity_id: string;
    role_in_org: string | null;
    visibility: RelationVisibility;
  },
  userId?: string | null,
  isAdmin = false,
): Promise<OrganizationMember> {
  assertNotViewingAs();
  const safeVis: RelationVisibility = isAdmin ? input.visibility : 'public';
  if (!isSupabaseConfigured || !supabase) {
    const list = loadLocal<OrganizationMember[]>(STORAGE_KEYS.orgMembers, PREVIEW_ORG_MEMBERS);
    const created: OrganizationMember = {
      id: `preview-om-${Date.now()}`,
      organization_id: input.organization_id,
      entity_type: input.entity_type,
      entity_id: input.entity_id,
      role_in_org: input.role_in_org,
      visibility: safeVis,
      created_by: userId ?? 'preview-kayn',
      created_at: new Date().toISOString(),
    };
    list.push(created);
    saveLocal(STORAGE_KEYS.orgMembers, list);
    return created;
  }

  const { data, error } = await supabase
    .from('organization_members')
    .insert({
      organization_id: input.organization_id,
      entity_type: input.entity_type,
      entity_id: input.entity_id,
      role_in_org: input.role_in_org,
      visibility: safeVis,
      created_by: userId ?? null,
    })
    .select()
    .single();
  if (error) throw error;
  return data as OrganizationMember;
}

export async function publishOrganizationMemberToPlayers(
  member: OrganizationMember,
  userId?: string | null,
): Promise<void> {
  assertNotViewingAs();
  if (!isSupabaseConfigured || !supabase) {
    const list = loadLocal<OrganizationMember[]>(STORAGE_KEYS.orgMembers, PREVIEW_ORG_MEMBERS);
    saveLocal(
      STORAGE_KEYS.orgMembers,
      list.map((m) => (m.id === member.id ? { ...m, visibility: 'public' } : m)),
    );
    return;
  }
  const { error } = await supabase
    .from('organization_members')
    .update({ visibility: 'public', created_by: userId ?? member.created_by ?? null })
    .eq('id', member.id);
  if (error) throw error;
}

export async function deleteOrganizationMember(id: string): Promise<void> {
  assertNotViewingAs();
  if (!isSupabaseConfigured || !supabase) {
    const list = loadLocal<OrganizationMember[]>(STORAGE_KEYS.orgMembers, PREVIEW_ORG_MEMBERS);
    saveLocal(STORAGE_KEYS.orgMembers, list.filter((m) => m.id !== id));
    return;
  }
  const { error } = await supabase.from('organization_members').delete().eq('id', id);
  if (error) throw error;
}

export function subscribeOrganizationsRealtime(onChange: () => void): () => void {
  if (!isSupabaseConfigured || !supabase) return () => { };
  const ch = supabase
    .channel('organizations-realtime')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'organizations' }, () => {
      onChange();
    })
    .subscribe();
  return () => {
    supabase?.removeChannel(ch);
  };
}

// ============================================================================
// CHANTIER 3 : TOURNOIS & INTERCLASSE INTERACTIF
// ============================================================================

const TOP16_SEED_PAIRS = [1, 16, 8, 9, 4, 13, 5, 12, 2, 15, 7, 10, 3, 14, 6, 11];

export async function fetchTournaments(isAdmin = false): Promise<Tournament[]> {
  if (!isSupabaseConfigured || !supabase) {
    return loadLocal<Tournament[]>(STORAGE_KEYS.tournaments, PREVIEW_TOURNAMENTS)
      .filter(
        (t) =>
          isAdmin ||
          (t.is_visible_to_players && (t.status === 'completed' || t.status === 'ongoing')),
      )
      .sort((a, b) => a.display_order - b.display_order);
  }
  const { data, error } = await supabase
    .from('tournaments')
    .select('*')
    .order('display_order', { ascending: true });
  if (error) throw error;
  return ((data ?? []) as Tournament[]).filter(
    (t) =>
      isAdmin || (t.is_visible_to_players && (t.status === 'completed' || t.status === 'ongoing')),
  );
}

export async function fetchTournamentDetail(
  tournamentId: string,
  isAdmin = false,
): Promise<{
  stages: TournamentStage[];
  participants: TournamentParticipant[];
  slots: TournamentDraftSlot[];
  matches: TournamentMatch[];
  smashLoadouts: TournamentSmashLoadout[];
}> {
  if (!isSupabaseConfigured || !supabase) {
    const stages = loadLocal<TournamentStage[]>(
      STORAGE_KEYS.tournamentStages,
      PREVIEW_TOURNAMENT_STAGES,
    )
      .filter((s) => s.tournament_id === tournamentId && (isAdmin || s.is_visible_to_players))
      .sort((a, b) => a.stage_order - b.stage_order);

    const participants = loadLocal<TournamentParticipant[]>(
      STORAGE_KEYS.tournamentParticipants,
      PREVIEW_TOURNAMENT_PARTICIPANTS,
    )
      .filter((p) => p.tournament_id === tournamentId)
      .map((p) => ({
        ...p,
        entered_at_stage_order: p.entered_at_stage_order ?? 0,
        is_lcq_wildcard: Boolean(p.is_lcq_wildcard),
      }))
      .sort((a, b) => (a.rank ?? 999) - (b.rank ?? 999) || a.display_name.localeCompare(b.display_name));

    const slots = loadLocal<TournamentDraftSlot[]>(
      STORAGE_KEYS.tournamentSlots,
      PREVIEW_TOURNAMENT_SLOTS,
    )
      .filter((s) => s.tournament_id === tournamentId)
      .sort((a, b) => a.pick_order - b.pick_order);

    const matches = loadLocal<TournamentMatch[]>(
      STORAGE_KEYS.tournamentMatches,
      PREVIEW_TOURNAMENT_MATCHES,
    )
      .filter((m) => m.tournament_id === tournamentId)
      .sort((a, b) => a.round_number - b.round_number || a.match_number - b.match_number);

    const draftedCount = participants.filter((p) => p.drafted_by_slot !== null).length;
    const rawSmash = loadLocal<TournamentSmashLoadout[]>(
      STORAGE_KEYS.tournamentSmashLoadouts,
      PREVIEW_TOURNAMENT_SMASH_LOADOUTS,
    ).filter((sl) => sl.tournament_id === tournamentId);
    const smashLoadouts = isAdmin || draftedCount >= 16 ? rawSmash : [];

    return { stages, participants, slots, matches, smashLoadouts };
  }

  const [stRes, pRes, slRes, mRes, smashRes] = await Promise.all([
    supabase
      .from('tournament_stages')
      .select('*')
      .eq('tournament_id', tournamentId)
      .order('stage_order', { ascending: true }),
    supabase
      .from('tournament_participants')
      .select('*')
      .eq('tournament_id', tournamentId)
      .order('rank', { ascending: true, nullsFirst: false })
      .order('display_name', { ascending: true }),
    supabase
      .from('tournament_draft_picks')
      .select('*')
      .eq('tournament_id', tournamentId)
      .order('pick_order', { ascending: true }),
    supabase
      .from('tournament_matches')
      .select('*')
      .eq('tournament_id', tournamentId)
      .order('round_number', { ascending: true })
      .order('match_number', { ascending: true }),
    isViewAsReadOnly()
      ? Promise.resolve({ data: [] as TournamentSmashLoadout[], error: null })
      : supabase
          .from('tournament_smash_loadouts')
          .select('*')
          .eq('tournament_id', tournamentId)
          .order('character_name', { ascending: true }),
  ]);

  if (stRes.error) throw stRes.error;
  if (pRes.error) throw pRes.error;
  if (slRes.error) throw slRes.error;
  if (mRes.error) throw mRes.error;

  const participants = ((pRes.data ?? []) as TournamentParticipant[]).map((p) => ({
    ...p,
    entered_at_stage_order: p.entered_at_stage_order ?? 0,
    is_lcq_wildcard: Boolean(p.is_lcq_wildcard),
  }));
  const draftedCount = participants.filter((p) => p.drafted_by_slot !== null).length;

  // En mode Aperçu MJ (« Voir en tant que… »), ne charger les fiches Smash que si la draft est terminée (16 picks)
  let smashLoadouts: TournamentSmashLoadout[] = [];
  if (isViewAsReadOnly()) {
    if (draftedCount >= 16) {
      const { data: viewAsSmash } = await supabase
        .from('tournament_smash_loadouts')
        .select('*')
        .eq('tournament_id', tournamentId)
        .order('character_name', { ascending: true });
      smashLoadouts = (viewAsSmash ?? []) as TournamentSmashLoadout[];
    }
  } else if (!smashRes.error) {
    const rawSmash = (smashRes.data ?? []) as TournamentSmashLoadout[];
    smashLoadouts = isAdmin || draftedCount >= 16 ? rawSmash : [];
  }

  return {
    stages: ((stRes.data ?? []) as TournamentStage[]).filter(
      (s) => isAdmin || s.is_visible_to_players,
    ),
    participants,
    slots: (slRes.data ?? []) as TournamentDraftSlot[],
    matches: (mRes.data ?? []) as TournamentMatch[],
    smashLoadouts,
  };
}

export async function fetchTournamentGmNotes(tournamentId: string): Promise<TournamentGmNotes | null> {
  if (isViewAsReadOnly()) return null;
  if (!isSupabaseConfigured || !supabase) return null;
  const { data, error } = await supabase
    .from('tournament_gm_notes')
    .select('*')
    .eq('tournament_id', tournamentId)
    .maybeSingle();
  if (error) return null;
  return data as TournamentGmNotes | null;
}

export async function updateTournament(
  id: string,
  patch: Partial<
    Pick<
      Tournament,
      | 'title'
      | 'subtitle'
      | 'description'
      | 'banner_url'
      | 'status'
      | 'official_note'
      | 'is_visible_to_players'
      | 'current_stage_index'
    >
  >,
): Promise<Tournament> {
  assertNotViewingAs();
  if (!isSupabaseConfigured || !supabase) {
    const list = loadLocal<Tournament[]>(STORAGE_KEYS.tournaments, PREVIEW_TOURNAMENTS);
    const idx = list.findIndex((t) => t.id === id);
    if (idx === -1) throw new Error('Tournoi introuvable.');
    const updated = { ...list[idx], ...patch, updated_at: new Date().toISOString() };
    list[idx] = updated;
    saveLocal(STORAGE_KEYS.tournaments, list);
    return updated;
  }

  const { data, error } = await supabase
    .from('tournaments')
    .update(patch)
    .eq('id', id)
    .select()
    .single();
  if (error) throw error;
  return data as Tournament;
}

export async function updateTournamentStage(
  stageId: string,
  patch: Partial<
    Pick<
      TournamentStage,
      'title' | 'description' | 'rules_markdown' | 'image_url' | 'target_eliminations' | 'target_repicks' | 'is_visible_to_players'
    >
  >,
): Promise<TournamentStage> {
  assertNotViewingAs();
  if (!isSupabaseConfigured || !supabase) {
    const list = loadLocal<TournamentStage[]>(
      STORAGE_KEYS.tournamentStages,
      PREVIEW_TOURNAMENT_STAGES,
    );
    const idx = list.findIndex((s) => s.id === stageId);
    if (idx === -1) throw new Error('Épreuve introuvable.');
    const updated = { ...list[idx], ...patch, updated_at: new Date().toISOString() };
    list[idx] = updated;
    saveLocal(STORAGE_KEYS.tournamentStages, list);
    return updated;
  }

  const { data, error } = await supabase
    .from('tournament_stages')
    .update(patch)
    .eq('id', stageId)
    .select()
    .single();
  if (error) throw error;
  return data as TournamentStage;
}

export async function saveTournamentParticipant(input: {
  tournament_id: string;
  student_id: string | null;
  npc_id?: string | null;
  display_name: string;
  school_class: string | null;
  rank: number | null;
  avatar_url: string | null;
  entered_at_stage_order?: number;
  repeched_at_stage_order?: number | null;
  is_lcq_wildcard?: boolean;
}): Promise<TournamentParticipant> {
  assertNotViewingAs();
  const enteredOrder = input.entered_at_stage_order ?? 0;
  const isWildcard = Boolean(input.is_lcq_wildcard);
  const repechedOrder = input.repeched_at_stage_order ?? null;

  if (!isSupabaseConfigured || !supabase) {
    const list = loadLocal<TournamentParticipant[]>(
      STORAGE_KEYS.tournamentParticipants,
      PREVIEW_TOURNAMENT_PARTICIPANTS,
    );
    const now = new Date().toISOString();
    const created: TournamentParticipant = {
      id: `preview-tp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      tournament_id: input.tournament_id,
      student_id: input.student_id,
      npc_id: input.npc_id ?? null,
      display_name: input.display_name,
      school_class: input.school_class,
      rank: input.rank,
      avatar_url: input.avatar_url,
      eliminated_at_stage_order: null,
      repeched_at_stage_order: repechedOrder,
      entered_at_stage_order: enteredOrder,
      is_lcq_wildcard: isWildcard,
      seed: null,
      drafted_by_slot: null,
      smash_info: null,
      created_at: now,
      updated_at: now,
    };
    list.push(created);
    saveLocal(STORAGE_KEYS.tournamentParticipants, list);

    // Auto-rattacher une fiche Smash pré-enregistrée (ex. Mahiru Hiruma, Akifumi, Alexander)
    if (isWildcard) {
      const loadouts = loadLocal<TournamentSmashLoadout[]>(
        STORAGE_KEYS.tournamentSmashLoadouts,
        PREVIEW_TOURNAMENT_SMASH_LOADOUTS,
      );
      const nameLow = created.display_name.trim().toLowerCase();
      let changed = false;
      const updated = loadouts.map((sl) => {
        if (sl.tournament_id !== created.tournament_id) return sl;
        const matchByStu = created.student_id && sl.student_id === created.student_id;
        const matchByName =
          sl.character_name.trim().toLowerCase() === nameLow ||
          (nameLow.startsWith('akifumi') && sl.character_name.toLowerCase() === 'akifumi') ||
          (nameLow.startsWith('mahiru') && sl.character_name.toLowerCase().startsWith('mahiru'));
        if ((matchByStu || matchByName) && !sl.participant_id) {
          changed = true;
          return { ...sl, participant_id: created.id, updated_at: now };
        }
        return sl;
      });
      if (changed) saveLocal(STORAGE_KEYS.tournamentSmashLoadouts, updated);
    }

    return created;
  }

  const { data, error } = await supabase
    .from('tournament_participants')
    .insert({
      tournament_id: input.tournament_id,
      student_id: input.student_id,
      npc_id: input.npc_id ?? null,
      display_name: input.display_name,
      school_class: input.school_class,
      rank: input.rank,
      avatar_url: input.avatar_url,
      entered_at_stage_order: enteredOrder,
      repeched_at_stage_order: repechedOrder,
      is_lcq_wildcard: isWildcard,
      smash_info: null,
    })
    .select()
    .single();
  if (error) throw error;
  const created = data as TournamentParticipant;

  // Auto-rattachement d'un loadout Smash pré-enregistré lors du repêchage d'un hors Top 32
  if (isWildcard) {
    const { data: preLoadouts } = await supabase
      .from('tournament_smash_loadouts')
      .select('id, student_id, character_name, participant_id')
      .eq('tournament_id', created.tournament_id)
      .is('participant_id', null);
    const nameLow = created.display_name.trim().toLowerCase();
    const matched = ((preLoadouts ?? []) as { id: string; student_id: string | null; character_name: string }[]).find(
      (sl) =>
        (created.student_id && sl.student_id === created.student_id) ||
        sl.character_name.trim().toLowerCase() === nameLow ||
        (nameLow.startsWith('akifumi') && sl.character_name.toLowerCase() === 'akifumi') ||
        (nameLow.startsWith('mahiru') && sl.character_name.toLowerCase().startsWith('mahiru')),
    );
    if (matched) {
      await supabase
        .from('tournament_smash_loadouts')
        .update({ participant_id: created.id })
        .eq('id', matched.id);
    }
  }

  return created;
}

export async function saveTournamentSmashLoadout(input: {
  id?: string;
  tournament_id: string;
  participant_id: string | null;
  student_id: string | null;
  character_name: string;
  main_characters: string[];
  side_characters: SmashSideCharacter[];
}): Promise<TournamentSmashLoadout> {
  assertNotViewingAs();
  const now = new Date().toISOString();
  const cleanMain = input.main_characters.map((s) => s.trim()).filter(Boolean);
  const cleanSides = input.side_characters
    .map((s) => ({ name: s.name.trim(), used: Boolean(s.used) }))
    .filter((s) => s.name.length > 0);

  if (!isSupabaseConfigured || !supabase) {
    const list = loadLocal<TournamentSmashLoadout[]>(
      STORAGE_KEYS.tournamentSmashLoadouts,
      PREVIEW_TOURNAMENT_SMASH_LOADOUTS,
    );
    const existingIdx = input.id
      ? list.findIndex((sl) => sl.id === input.id)
      : list.findIndex(
          (sl) =>
            sl.tournament_id === input.tournament_id &&
            (sl.participant_id && input.participant_id
              ? sl.participant_id === input.participant_id
              : sl.character_name.toLowerCase() === input.character_name.trim().toLowerCase()),
        );

    if (existingIdx !== -1) {
      const updated: TournamentSmashLoadout = {
        ...list[existingIdx],
        participant_id: input.participant_id ?? list[existingIdx].participant_id,
        student_id: input.student_id ?? list[existingIdx].student_id,
        character_name: input.character_name.trim(),
        main_characters: cleanMain,
        side_characters: cleanSides,
        updated_at: now,
      };
      list[existingIdx] = updated;
      saveLocal(STORAGE_KEYS.tournamentSmashLoadouts, list);
      return updated;
    }

    const created: TournamentSmashLoadout = {
      id: `preview-smash-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      tournament_id: input.tournament_id,
      participant_id: input.participant_id,
      student_id: input.student_id,
      character_name: input.character_name.trim(),
      main_characters: cleanMain,
      side_characters: cleanSides,
      created_at: now,
      updated_at: now,
    };
    list.push(created);
    saveLocal(STORAGE_KEYS.tournamentSmashLoadouts, list);
    return created;
  }

  const { data, error } = await supabase
    .from('tournament_smash_loadouts')
    .upsert(
      {
        tournament_id: input.tournament_id,
        participant_id: input.participant_id,
        student_id: input.student_id,
        character_name: input.character_name.trim(),
        main_characters: cleanMain,
        side_characters: cleanSides,
      },
      { onConflict: 'tournament_id,character_name' },
    )
    .select()
    .single();
  if (error) throw error;
  return data as TournamentSmashLoadout;
}

export async function toggleSmashSideCharacterUsed(
  loadoutId: string,
  sideIndex: number,
  used: boolean,
): Promise<TournamentSmashLoadout> {
  assertNotViewingAs();
  const now = new Date().toISOString();

  if (!isSupabaseConfigured || !supabase) {
    const list = loadLocal<TournamentSmashLoadout[]>(
      STORAGE_KEYS.tournamentSmashLoadouts,
      PREVIEW_TOURNAMENT_SMASH_LOADOUTS,
    );
    const idx = list.findIndex((sl) => sl.id === loadoutId);
    if (idx === -1) throw new Error('Fiche Smash introuvable.');
    const nextSides = list[idx].side_characters.map((s, i) =>
      i === sideIndex ? { ...s, used } : s,
    );
    const updated: TournamentSmashLoadout = {
      ...list[idx],
      side_characters: nextSides,
      updated_at: now,
    };
    list[idx] = updated;
    saveLocal(STORAGE_KEYS.tournamentSmashLoadouts, list);
    return updated;
  }

  const { data: current, error: readErr } = await supabase
    .from('tournament_smash_loadouts')
    .select('side_characters')
    .eq('id', loadoutId)
    .single();
  if (readErr) throw readErr;

  const curSides = (current.side_characters ?? []) as SmashSideCharacter[];
  const nextSides = curSides.map((s, i) => (i === sideIndex ? { ...s, used } : s));

  const { data, error } = await supabase
    .from('tournament_smash_loadouts')
    .update({ side_characters: nextSides })
    .eq('id', loadoutId)
    .select()
    .single();
  if (error) throw error;
  return data as TournamentSmashLoadout;
}

export async function deleteTournamentParticipant(id: string): Promise<void> {
  assertNotViewingAs();
  if (!isSupabaseConfigured || !supabase) {
    const list = loadLocal<TournamentParticipant[]>(
      STORAGE_KEYS.tournamentParticipants,
      PREVIEW_TOURNAMENT_PARTICIPANTS,
    );
    saveLocal(STORAGE_KEYS.tournamentParticipants, list.filter((p) => p.id !== id));
    return;
  }
  const { error } = await supabase.from('tournament_participants').delete().eq('id', id);
  if (error) throw error;
}

export async function toggleParticipantElimination(
  participantId: string,
  stageOrder: number,
  eliminate: boolean,
): Promise<void> {
  assertNotViewingAs();
  if (!isSupabaseConfigured || !supabase) {
    const list = loadLocal<TournamentParticipant[]>(
      STORAGE_KEYS.tournamentParticipants,
      PREVIEW_TOURNAMENT_PARTICIPANTS,
    );
    saveLocal(
      STORAGE_KEYS.tournamentParticipants,
      list.map((p) =>
        p.id === participantId
          ? {
            ...p,
            eliminated_at_stage_order: eliminate ? stageOrder : null,
            repeched_at_stage_order: eliminate ? null : p.repeched_at_stage_order,
            updated_at: new Date().toISOString(),
          }
          : p,
      ),
    );
    return;
  }

  const { error } = await supabase
    .from('tournament_participants')
    .update({
      eliminated_at_stage_order: eliminate ? stageOrder : null,
      repeched_at_stage_order: eliminate ? null : undefined,
    })
    .eq('id', participantId);
  if (error) throw error;
}

export async function toggleParticipantRepechage(
  participantId: string,
  stageOrder: number,
  repick: boolean,
): Promise<void> {
  assertNotViewingAs();
  if (!isSupabaseConfigured || !supabase) {
    const list = loadLocal<TournamentParticipant[]>(
      STORAGE_KEYS.tournamentParticipants,
      PREVIEW_TOURNAMENT_PARTICIPANTS,
    );
    saveLocal(
      STORAGE_KEYS.tournamentParticipants,
      list.map((p) =>
        p.id === participantId
          ? {
            ...p,
            repeched_at_stage_order: repick ? stageOrder : null,
            updated_at: new Date().toISOString(),
          }
          : p,
      ),
    );
    return;
  }

  const { error } = await supabase
    .from('tournament_participants')
    .update({ repeched_at_stage_order: repick ? stageOrder : null })
    .eq('id', participantId);
  if (error) throw error;
}

export async function updateDraftSlot(
  slotId: string,
  patch: Partial<Pick<TournamentDraftSlot, 'slot_name' | 'slot_color' | 'assigned_user_id' | 'pick_order' | 'seed_positions'>>,
): Promise<void> {
  assertNotViewingAs();
  if (!isSupabaseConfigured || !supabase) {
    const list = loadLocal<TournamentDraftSlot[]>(
      STORAGE_KEYS.tournamentSlots,
      PREVIEW_TOURNAMENT_SLOTS,
    );
    saveLocal(
      STORAGE_KEYS.tournamentSlots,
      list.map((s) => (s.id === slotId ? { ...s, ...patch } : s)),
    );
    return;
  }
  const { error } = await supabase.from('tournament_draft_picks').update(patch).eq('id', slotId);
  if (error) throw error;
}

export async function submitDraftPick(
  tournamentId: string,
  participantId: string,
  slotNumber?: number,
): Promise<void> {
  assertNotViewingAs();
  if (!isSupabaseConfigured || !supabase) {
    const parts = loadLocal<TournamentParticipant[]>(
      STORAGE_KEYS.tournamentParticipants,
      PREVIEW_TOURNAMENT_PARTICIPANTS,
    );
    const slots = loadLocal<TournamentDraftSlot[]>(
      STORAGE_KEYS.tournamentSlots,
      PREVIEW_TOURNAMENT_SLOTS,
    ).filter((s) => s.tournament_id === tournamentId);
    const matches = loadLocal<TournamentMatch[]>(
      STORAGE_KEYS.tournamentMatches,
      PREVIEW_TOURNAMENT_MATCHES,
    );

    const target = parts.find((p) => p.id === participantId);
    if (!target) throw new Error('Participant introuvable.');
    if (target.drafted_by_slot !== null) throw new Error('Déjà drafté.');

    const pickedCount = parts.filter(
      (p) => p.tournament_id === tournamentId && p.drafted_by_slot !== null,
    ).length;

    const slot =
      slotNumber !== undefined
        ? slots.find((s) => s.slot_number === slotNumber)
        : slots.find((s) => s.pick_order === (pickedCount % 4) + 1);
    if (!slot) throw new Error('Slot introuvable.');

    const usedSeeds = new Set(
      parts.filter((p) => p.tournament_id === tournamentId && p.seed !== null).map((p) => p.seed!),
    );
    const nextSeed =
      slot.seed_positions.find((s) => !usedSeeds.has(s)) ??
      Array.from({ length: 16 }, (_, i) => i + 1).find((s) => !usedSeeds.has(s)) ??
      1;

    saveLocal(
      STORAGE_KEYS.tournamentParticipants,
      parts.map((p) =>
        p.id === participantId
          ? { ...p, drafted_by_slot: slot.slot_number, seed: nextSeed }
          : p,
      ),
    );

    const pairIdx = TOP16_SEED_PAIRS.indexOf(nextSeed);
    if (pairIdx !== -1) {
      const matchNum = Math.floor(pairIdx / 2) + 1;
      const isSideA = pairIdx % 2 === 0;
      saveLocal(
        STORAGE_KEYS.tournamentMatches,
        matches.map((m) =>
          m.tournament_id === tournamentId && m.round_number === 1 && m.match_number === matchNum
            ? {
              ...m,
              participant_a_id: isSideA ? participantId : m.participant_a_id,
              participant_b_id: !isSideA ? participantId : m.participant_b_id,
              winner_id: null,
            }
            : m,
        ),
      );
    }
    return;
  }

  const { error } = await supabase.rpc('submit_tournament_draft_pick', {
    p_tournament_id: tournamentId,
    p_participant_id: participantId,
    p_slot_number: slotNumber ?? null,
  });
  if (error) throw new Error(error.message);
}

export async function updateTournamentMatch(
  match: TournamentMatch,
  patch: {
    participant_a_id?: string | null;
    participant_b_id?: string | null;
    winner_id?: string | null;
    score_a?: number | null;
    score_b?: number | null;
    status?: MatchStatus;
    forfeit_side?: ForfeitSide;
    match_note?: string | null;
    round_label?: string | null;
  },
  allMatches: TournamentMatch[],
): Promise<void> {
  assertNotViewingAs();
  const maxRound = Math.max(...allMatches.map((m) => m.round_number), match.round_number);
  const nextRound = match.round_number + 1;
  const nextMatchNumber = Math.ceil(match.match_number / 2);
  const nextIsSideA = match.match_number % 2 === 1;
  const shouldAdvance =
    patch.winner_id !== undefined &&
    patch.winner_id !== match.winner_id &&
    nextRound <= maxRound;

  if (!isSupabaseConfigured || !supabase) {
    const list = loadLocal<TournamentMatch[]>(
      STORAGE_KEYS.tournamentMatches,
      PREVIEW_TOURNAMENT_MATCHES,
    );
    const now = new Date().toISOString();
    saveLocal(
      STORAGE_KEYS.tournamentMatches,
      list.map((m) => {
        if (m.id === match.id) return { ...m, ...patch, updated_at: now };
        if (
          shouldAdvance &&
          m.tournament_id === match.tournament_id &&
          m.round_number === nextRound &&
          m.match_number === nextMatchNumber
        ) {
          return {
            ...m,
            participant_a_id: nextIsSideA ? patch.winner_id ?? null : m.participant_a_id,
            participant_b_id: !nextIsSideA ? patch.winner_id ?? null : m.participant_b_id,
            winner_id: null,
            updated_at: now,
          };
        }
        return m;
      }),
    );
    return;
  }

  const { error } = await supabase.from('tournament_matches').update(patch).eq('id', match.id);
  if (error) throw error;

  if (shouldAdvance) {
    const nextMatch = allMatches.find(
      (m) => m.round_number === nextRound && m.match_number === nextMatchNumber,
    );
    if (nextMatch) {
      const { error: e2 } = await supabase
        .from('tournament_matches')
        .update(
          nextIsSideA
            ? { participant_a_id: patch.winner_id ?? null, winner_id: null }
            : { participant_b_id: patch.winner_id ?? null, winner_id: null },
        )
        .eq('id', nextMatch.id);
      if (e2) throw e2;
    }
  }
}

export async function advanceBracketMatch(
  match: TournamentMatch,
  winnerId: string,
  allMatches: TournamentMatch[],
): Promise<void> {
  assertNotViewingAs();
  return updateTournamentMatch(
    match,
    {
      winner_id: winnerId,
      status: 'completed',
      forfeit_side: null,
    },
    allMatches,
  );
}

export async function resetInterclasseDraftAndBracket(tournamentId: string): Promise<void> {
  assertNotViewingAs();
  if (!isSupabaseConfigured || !supabase) {
    const parts = loadLocal<TournamentParticipant[]>(
      STORAGE_KEYS.tournamentParticipants,
      PREVIEW_TOURNAMENT_PARTICIPANTS,
    );
    saveLocal(
      STORAGE_KEYS.tournamentParticipants,
      parts.map((p) =>
        p.tournament_id === tournamentId ? { ...p, drafted_by_slot: null, seed: null } : p,
      ),
    );
    const matches = loadLocal<TournamentMatch[]>(
      STORAGE_KEYS.tournamentMatches,
      PREVIEW_TOURNAMENT_MATCHES,
    );
    saveLocal(
      STORAGE_KEYS.tournamentMatches,
      matches.map((m) =>
        m.tournament_id === tournamentId
          ? { ...m, participant_a_id: null, participant_b_id: null, winner_id: null, score_a: null, score_b: null }
          : m,
      ),
    );
    const loadouts = loadLocal<TournamentSmashLoadout[]>(
      STORAGE_KEYS.tournamentSmashLoadouts,
      PREVIEW_TOURNAMENT_SMASH_LOADOUTS,
    );
    saveLocal(
      STORAGE_KEYS.tournamentSmashLoadouts,
      loadouts.map((sl) =>
        sl.tournament_id === tournamentId
          ? {
              ...sl,
              side_characters: sl.side_characters.map((s) => ({ ...s, used: false })),
            }
          : sl,
      ),
    );
    return;
  }

  await supabase
    .from('tournament_participants')
    .update({ drafted_by_slot: null, seed: null })
    .eq('tournament_id', tournamentId);

  await supabase
    .from('tournament_matches')
    .update({ participant_a_id: null, participant_b_id: null, winner_id: null, score_a: null, score_b: null })
    .eq('tournament_id', tournamentId);

  const { data: smashRows } = await supabase
    .from('tournament_smash_loadouts')
    .select('id, side_characters')
    .eq('tournament_id', tournamentId);
  for (const row of (smashRows ?? []) as { id: string; side_characters: SmashSideCharacter[] }[]) {
    const resetSides = (row.side_characters ?? []).map((s) => ({ ...s, used: false }));
    await supabase
      .from('tournament_smash_loadouts')
      .update({ side_characters: resetSides })
      .eq('id', row.id);
  }
}

export function subscribeTournamentRealtime(onChange: () => void): () => void {
  if (!isSupabaseConfigured || !supabase) return () => { };
  const ch = supabase
    .channel('tournaments-realtime')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'tournaments' }, onChange)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'tournament_stages' }, onChange)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'tournament_participants' }, onChange)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'tournament_draft_picks' }, onChange)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'tournament_matches' }, onChange)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'tournament_smash_loadouts' }, onChange)
    .subscribe();
  return () => {
    supabase?.removeChannel(ch);
  };
}

// ============================================================================
// CHANTIER 4 : FICHES DE PERSONNAGE (Mode Vue Skill Sheet)
// ============================================================================

export async function fetchCharacterSheets(
  isAdmin: boolean,
  currentUserId?: string | null,
): Promise<CharacterSheetRecord[]> {
  if (!isSupabaseConfigured || !supabase) {
    const list = loadLocal<CharacterSheetRecord[]>(
      STORAGE_KEYS.characterSheets,
      PREVIEW_CHARACTER_SHEETS,
    );
    if (isAdmin) return list;
    return list.filter((s) => s.assigned_user_id === currentUserId);
  }

  const { data, error } = await supabase
    .from('character_sheets')
    .select('*')
    .order('updated_at', { ascending: false });
  if (error) throw error;
  const rows = (data ?? []) as CharacterSheetRecord[];
  if (isAdmin) return rows;
  if (!currentUserId) return [];
  return rows.filter((s) => s.assigned_user_id === currentUserId);
}

export async function importCharacterSheet(input: {
  title: string;
  character_name: string | null;
  sheet_data: Record<string, unknown>;
  assigned_user_id: string | null;
  uploaded_by?: string | null;
}): Promise<CharacterSheetRecord> {
  assertNotViewingAs();
  if (!isSupabaseConfigured || !supabase) {
    const list = loadLocal<CharacterSheetRecord[]>(
      STORAGE_KEYS.characterSheets,
      PREVIEW_CHARACTER_SHEETS,
    );
    const now = new Date().toISOString();
    const created: CharacterSheetRecord = {
      id: `preview-sheet-${Date.now()}`,
      title: input.title,
      character_name: input.character_name,
      sheet_data: input.sheet_data,
      assigned_user_id: input.assigned_user_id,
      uploaded_by: input.uploaded_by ?? 'preview-admin',
      created_at: now,
      updated_at: now,
    };
    list.unshift(created);
    saveLocal(STORAGE_KEYS.characterSheets, list);
    return created;
  }

  const { data, error } = await supabase
    .from('character_sheets')
    .insert({
      title: input.title,
      character_name: input.character_name,
      sheet_data: input.sheet_data,
      assigned_user_id: input.assigned_user_id,
      uploaded_by: input.uploaded_by ?? null,
    })
    .select()
    .single();
  if (error) throw error;
  return data as CharacterSheetRecord;
}

export async function replaceCharacterSheetJson(
  id: string,
  title: string,
  characterName: string | null,
  sheetData: Record<string, unknown>,
): Promise<CharacterSheetRecord> {
  assertNotViewingAs();
  if (!isSupabaseConfigured || !supabase) {
    const list = loadLocal<CharacterSheetRecord[]>(
      STORAGE_KEYS.characterSheets,
      PREVIEW_CHARACTER_SHEETS,
    );
    const idx = list.findIndex((s) => s.id === id);
    if (idx === -1) throw new Error('Fiche introuvable.');
    const updated: CharacterSheetRecord = {
      ...list[idx],
      title,
      character_name: characterName,
      sheet_data: sheetData,
      updated_at: new Date().toISOString(),
    };
    list[idx] = updated;
    saveLocal(STORAGE_KEYS.characterSheets, list);
    return updated;
  }

  const { data, error } = await supabase
    .from('character_sheets')
    .update({ title, character_name: characterName, sheet_data: sheetData })
    .eq('id', id)
    .select()
    .single();
  if (error) throw error;
  return data as CharacterSheetRecord;
}

export async function assignCharacterSheet(
  id: string,
  assignedUserId: string | null,
): Promise<void> {
  assertNotViewingAs();
  if (!isSupabaseConfigured || !supabase) {
    const list = loadLocal<CharacterSheetRecord[]>(
      STORAGE_KEYS.characterSheets,
      PREVIEW_CHARACTER_SHEETS,
    );
    saveLocal(
      STORAGE_KEYS.characterSheets,
      list.map((s) => (s.id === id ? { ...s, assigned_user_id: assignedUserId } : s)),
    );
    return;
  }
  const { error } = await supabase
    .from('character_sheets')
    .update({ assigned_user_id: assignedUserId })
    .eq('id', id);
  if (error) throw error;
}

// ============================================================================
// NOTES PAR ENTITÉ (Partagées par défaut + Option Privée)
// ============================================================================

interface RawEntityNoteRow extends EntityNote {
  profiles?: { username?: string | null } | null;
}

export async function fetchEntityNotes(
  entityType: NoteEntityType,
  entityId: string,
  isAdmin: boolean,
  currentUserId: string | null,
  isAuthenticated: boolean,
): Promise<EntityNote[]> {
  if (!isSupabaseConfigured || !supabase) {
    if (!isAuthenticated) return [];
    const list = loadLocal<EntityNote[]>(STORAGE_KEYS.entityNotes, PREVIEW_ENTITY_NOTES);
    return list
      .filter((n) => {
        if (n.entity_type !== entityType || n.entity_id !== entityId) return false;
        if (isAdmin) return true;
        if (!n.is_private) return true;
        return Boolean(currentUserId && n.author_id === currentUserId);
      })
      .sort((a, b) => a.created_at.localeCompare(b.created_at));
  }

  if (!isAuthenticated) return [];

  const { data, error } = await supabase
    .from('entity_notes')
    .select(
      `
      *,
      profiles:author_id ( username )
    `,
    )
    .eq('entity_type', entityType)
    .eq('entity_id', entityId)
    .order('created_at', { ascending: true });

  if (error) throw error;
  return ((data ?? []) as RawEntityNoteRow[])
    .filter(
      (row) =>
        isAdmin ||
        !row.is_private ||
        (Boolean(currentUserId) && row.author_id === currentUserId),
    )
    .map((row) => ({
      id: row.id,
      entity_type: row.entity_type,
      entity_id: row.entity_id,
      author_id: row.author_id,
      author_name: row.profiles?.username ?? 'Joueur',
      content: row.content,
      is_private: row.is_private,
      created_at: row.created_at,
      updated_at: row.updated_at,
    }));
}

export async function saveEntityNote(
  input: {
    id?: string;
    entity_type: NoteEntityType;
    entity_id: string;
    content: string;
    is_private: boolean;
  },
  authorId: string,
  authorName?: string | null,
): Promise<EntityNote> {
  assertNotViewingAs();
  if (!isSupabaseConfigured || !supabase) {
    const list = loadLocal<EntityNote[]>(STORAGE_KEYS.entityNotes, PREVIEW_ENTITY_NOTES);
    const now = new Date().toISOString();

    if (input.id) {
      const idx = list.findIndex((n) => n.id === input.id);
      if (idx === -1) throw new Error('Note introuvable.');
      const updated: EntityNote = {
        ...list[idx],
        content: input.content,
        is_private: input.is_private,
        updated_at: now,
      };
      list[idx] = updated;
      saveLocal(STORAGE_KEYS.entityNotes, list);
      return updated;
    }

    const created: EntityNote = {
      id: `preview-enote-${Date.now()}`,
      entity_type: input.entity_type,
      entity_id: input.entity_id,
      author_id: authorId,
      author_name: authorName ?? 'Joueur',
      content: input.content,
      is_private: input.is_private,
      created_at: now,
      updated_at: now,
    };
    list.push(created);
    saveLocal(STORAGE_KEYS.entityNotes, list);
    return created;
  }

  if (input.id) {
    const { data, error } = await supabase
      .from('entity_notes')
      .update({ content: input.content, is_private: input.is_private })
      .eq('id', input.id)
      .select()
      .single();
    if (error) throw error;
    return { ...(data as EntityNote), author_name: authorName ?? null };
  }

  const { data, error } = await supabase
    .from('entity_notes')
    .insert({
      entity_type: input.entity_type,
      entity_id: input.entity_id,
      author_id: authorId,
      content: input.content,
      is_private: input.is_private,
    })
    .select()
    .single();
  if (error) throw error;
  return { ...(data as EntityNote), author_name: authorName ?? null };
}

export async function deleteEntityNote(id: string): Promise<void> {
  assertNotViewingAs();
  if (!isSupabaseConfigured || !supabase) {
    const list = loadLocal<EntityNote[]>(STORAGE_KEYS.entityNotes, PREVIEW_ENTITY_NOTES);
    saveLocal(
      STORAGE_KEYS.entityNotes,
      list.filter((n) => n.id !== id),
    );
    return;
  }
  const { error } = await supabase.from('entity_notes').delete().eq('id', id);
  if (error) throw error;
}

export function subscribeEntityNotesRealtime(
  entityType: NoteEntityType,
  entityId: string,
  onUpdate: () => void,
): () => void {
  if (!isSupabaseConfigured || !supabase) return () => { };
  const channel = supabase
    .channel(`entity-notes-${entityType}-${entityId}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'entity_notes',
        filter: `entity_id=eq.${entityId}`,
      },
      () => onUpdate(),
    )
    .subscribe();
  return () => {
    supabase?.removeChannel(channel);
  };
}

export async function deleteCharacterSheet(id: string): Promise<void> {
  assertNotViewingAs();
  if (!isSupabaseConfigured || !supabase) {
    const list = loadLocal<CharacterSheetRecord[]>(
      STORAGE_KEYS.characterSheets,
      PREVIEW_CHARACTER_SHEETS,
    );
    saveLocal(STORAGE_KEYS.characterSheets, list.filter((s) => s.id !== id));
    return;
  }
  const { error } = await supabase.from('character_sheets').delete().eq('id', id);
  if (error) throw error;
}

// ============================================================================
// MODULE « CHRONIQUES » (Livres POV, Chapitres .md & Lien de partage direct)
// ============================================================================

function generateRandomToken(length = 16): string {
  const alphabet = 'abcdefghijklmnopqrstuvwxyz0123456789';
  const bytes = new Uint8Array(length);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < length; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('');
}

function estimateWordsAndTime(contentMd: string): { wordCount: number; readingTimeMin: number } {
  const cleaned = contentMd
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`[^`]*`/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/[*_~>#-]+/g, ' ')
    .trim();
  if (!cleaned) return { wordCount: 0, readingTimeMin: 1 };
  const words = cleaned.split(/\s+/).filter((w) => /[A-Za-zÀ-ÖØ-öø-ÿ0-9]/.test(w));
  const wordCount = words.length;
  return { wordCount, readingTimeMin: Math.max(1, Math.round(wordCount / 230)) };
}

function isChronicleBookVisible(
  book: ChronicleBook,
  isAdmin: boolean,
  currentUserId: string | null,
  isAuthenticated: boolean,
): boolean {
  if (isAdmin) return true;
  if (book.visibility === 'public') return true;
  if (!isAuthenticated || !currentUserId) return false;
  if (book.visibility === 'players') return true;
  if (book.visibility === 'targeted') {
    return (book.revealed_to_user_ids ?? []).includes(currentUserId);
  }
  return false;
}

function attachChronicleStats(
  books: ChronicleBook[],
  chapters: ChronicleChapter[],
  isAdmin: boolean,
): ChronicleBookWithStats[] {
  const map = new Map<string, ChronicleChapter[]>();
  for (const ch of chapters) {
    if (!isAdmin && !ch.is_published) continue;
    const arr = map.get(ch.book_id) ?? [];
    arr.push(ch);
    map.set(ch.book_id, arr);
  }

  return books.map((book) => {
    const list = map.get(book.id) ?? [];
    const published = list.filter((c) => c.is_published);
    const statList = isAdmin ? list : published;
    const totalWords = statList.reduce((sum, c) => sum + (c.word_count || 0), 0);
    const totalTime = statList.reduce((sum, c) => sum + (c.reading_time_min || 1), 0);
    return {
      ...book,
      published_chapter_count: published.length,
      total_chapter_count: list.length,
      total_words: totalWords,
      total_reading_time_min: totalTime,
    };
  });
}

export async function fetchChronicleBooks(
  isAdmin: boolean,
  currentUserId: string | null,
  isAuthenticated: boolean,
): Promise<ChronicleBookWithStats[]> {
  if (!isSupabaseConfigured || !supabase) {
    const allBooks = loadLocal<ChronicleBook[]>(
      STORAGE_KEYS.chronicleBooks,
      PREVIEW_CHRONICLE_BOOKS,
    );
    const allChapters = loadLocal<ChronicleChapter[]>(
      STORAGE_KEYS.chronicleChapters,
      PREVIEW_CHRONICLE_CHAPTERS,
    );
    const visibleBooks = allBooks.filter((b) =>
      isChronicleBookVisible(b, isAdmin, currentUserId, isAuthenticated),
    );
    return attachChronicleStats(visibleBooks, allChapters, isAdmin).sort((a, b) =>
      b.updated_at.localeCompare(a.updated_at),
    );
  }

  const { data: booksData, error: booksErr } = await supabase
    .from('chronicle_books')
    .select('*')
    .order('updated_at', { ascending: false });
  if (booksErr) throw booksErr;

  const rawBooks = (booksData ?? []) as ChronicleBook[];
  const visibleBooks = isViewAsReadOnly()
    ? rawBooks.filter((b) => isChronicleBookVisible(b, isAdmin, currentUserId, isAuthenticated))
    : rawBooks;

  if (visibleBooks.length === 0) return [];

  const visibleIds = visibleBooks.map((b) => b.id);
  const { data: chData, error: chErr } = await supabase
    .from('chronicle_chapters')
    .select('id, book_id, chapter_number, title, word_count, reading_time_min, is_published, created_at, updated_at')
    .in('book_id', visibleIds)
    .order('chapter_number', { ascending: true });
  if (chErr) throw chErr;

  const rawChapters = (chData ?? []) as ChronicleChapter[];
  const filteredChapters = isAdmin ? rawChapters : rawChapters.filter((c) => c.is_published);
  return attachChronicleStats(visibleBooks, filteredChapters, isAdmin);
}

export async function fetchChronicleBookBySlug(
  slug: string,
  isAdmin: boolean,
  currentUserId: string | null,
  isAuthenticated: boolean,
): Promise<{ book: ChronicleBook; chapters: ChronicleChapter[] } | null> {
  if (!isSupabaseConfigured || !supabase) {
    const allBooks = loadLocal<ChronicleBook[]>(
      STORAGE_KEYS.chronicleBooks,
      PREVIEW_CHRONICLE_BOOKS,
    );
    const book = allBooks.find((b) => b.slug === slug);
    if (!book || !isChronicleBookVisible(book, isAdmin, currentUserId, isAuthenticated)) {
      return null;
    }
    const allChapters = loadLocal<ChronicleChapter[]>(
      STORAGE_KEYS.chronicleChapters,
      PREVIEW_CHRONICLE_CHAPTERS,
    );
    const chapters = allChapters
      .filter((c) => c.book_id === book.id && (isAdmin || c.is_published))
      .sort((a, b) => a.chapter_number - b.chapter_number);
    return { book, chapters };
  }

  const { data: bookData, error: bookErr } = await supabase
    .from('chronicle_books')
    .select('*')
    .eq('slug', slug)
    .maybeSingle();
  if (bookErr) throw bookErr;
  if (!bookData) return null;

  const book = bookData as ChronicleBook;
  if (isViewAsReadOnly() && !isChronicleBookVisible(book, isAdmin, currentUserId, isAuthenticated)) {
    return null;
  }

  const { data: chData, error: chErr } = await supabase
    .from('chronicle_chapters')
    .select('*')
    .eq('book_id', book.id)
    .order('chapter_number', { ascending: true });
  if (chErr) throw chErr;

  const rawChapters = (chData ?? []) as ChronicleChapter[];
  const chapters = isAdmin ? rawChapters : rawChapters.filter((c) => c.is_published);
  return { book, chapters };
}

export async function fetchChronicleBookByShareLink(
  slug: string,
  token: string,
): Promise<{ book: ChronicleBook; chapters: ChronicleChapter[] } | null> {
  if (!isSupabaseConfigured || !supabase) {
    const allBooks = loadLocal<ChronicleBook[]>(
      STORAGE_KEYS.chronicleBooks,
      PREVIEW_CHRONICLE_BOOKS,
    );
    const book = allBooks.find(
      (b) =>
        b.slug === slug &&
        (b.visibility === 'public' || (b.share_link_enabled && b.share_token === token)),
    );
    if (!book) return null;
    const allChapters = loadLocal<ChronicleChapter[]>(
      STORAGE_KEYS.chronicleChapters,
      PREVIEW_CHRONICLE_CHAPTERS,
    );
    const chapters = allChapters
      .filter((c) => c.book_id === book.id && c.is_published)
      .sort((a, b) => a.chapter_number - b.chapter_number);
    return { book, chapters };
  }

  const { data, error } = await supabase.rpc('get_chronicle_book_by_share_link', {
    p_slug: slug,
    p_token: token,
  });
  if (error) throw error;
  if (!data || typeof data !== 'object') return null;
  const payload = data as { book: ChronicleBook; chapters: ChronicleChapter[] };
  if (!payload.book) return null;
  return {
    book: {
      ...payload.book,
      revealed_to_user_ids: payload.book.revealed_to_user_ids ?? [],
      share_token: payload.book.share_token ?? token,
    },
    chapters: Array.isArray(payload.chapters) ? payload.chapters : [],
  };
}

export async function saveChronicleBook(
  payload: {
    id?: string;
    slug?: string;
    title: string;
    subtitle?: string | null;
    pov_character?: string | null;
    author_name?: string | null;
    synopsis?: string | null;
    cover_url?: string | null;
    accent_color?: string;
    visibility: ChronicleVisibility;
    revealed_to_user_ids: string[];
    share_link_enabled: boolean;
    share_token?: string;
    allow_epub_export: boolean;
  },
  ownerId?: string | null,
): Promise<ChronicleBook> {
  assertNotViewingAs();
  const now = new Date().toISOString();
  const desiredSlug = (payload.slug?.trim() ? makeSlug(payload.slug) : makeSlug(payload.title));

  if (!isSupabaseConfigured || !supabase) {
    const list = loadLocal<ChronicleBook[]>(STORAGE_KEYS.chronicleBooks, PREVIEW_CHRONICLE_BOOKS);
    if (payload.id) {
      const idx = list.findIndex((b) => b.id === payload.id);
      if (idx === -1) throw new Error('Livre introuvable.');
      let slug = desiredSlug;
      if (list.some((b) => b.slug === slug && b.id !== payload.id)) {
        slug = `${desiredSlug}-${Date.now().toString(36).slice(-4)}`;
      }
      const updated: ChronicleBook = {
        ...list[idx],
        slug,
        title: payload.title.trim(),
        subtitle: payload.subtitle?.trim() || null,
        pov_character: payload.pov_character?.trim() || null,
        author_name: payload.author_name?.trim() || null,
        synopsis: payload.synopsis?.trim() || null,
        cover_url: payload.cover_url || null,
        accent_color: payload.accent_color || '#38bdf8',
        visibility: payload.visibility,
        revealed_to_user_ids: payload.revealed_to_user_ids ?? [],
        share_link_enabled: payload.share_link_enabled,
        share_token: payload.share_token || list[idx].share_token || generateRandomToken(16),
        allow_epub_export: payload.allow_epub_export,
        updated_at: now,
      };
      list[idx] = updated;
      saveLocal(STORAGE_KEYS.chronicleBooks, list);
      return updated;
    }

    let slug = desiredSlug;
    if (list.some((b) => b.slug === slug)) {
      slug = `${desiredSlug}-${Date.now().toString(36).slice(-4)}`;
    }
    const created: ChronicleBook = {
      id: `preview-book-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      owner_id: ownerId ?? null,
      slug,
      title: payload.title.trim(),
      subtitle: payload.subtitle?.trim() || null,
      pov_character: payload.pov_character?.trim() || null,
      author_name: payload.author_name?.trim() || null,
      synopsis: payload.synopsis?.trim() || null,
      cover_url: payload.cover_url || null,
      accent_color: payload.accent_color || '#38bdf8',
      visibility: payload.visibility,
      revealed_to_user_ids: payload.revealed_to_user_ids ?? [],
      share_link_enabled: payload.share_link_enabled,
      share_token: payload.share_token || generateRandomToken(16),
      allow_epub_export: payload.allow_epub_export,
      created_at: now,
      updated_at: now,
    };
    list.unshift(created);
    saveLocal(STORAGE_KEYS.chronicleBooks, list);
    return created;
  }

  const row = {
    slug: desiredSlug,
    title: payload.title.trim(),
    subtitle: payload.subtitle?.trim() || null,
    pov_character: payload.pov_character?.trim() || null,
    author_name: payload.author_name?.trim() || null,
    synopsis: payload.synopsis?.trim() || null,
    cover_url: payload.cover_url || null,
    accent_color: payload.accent_color || '#38bdf8',
    visibility: payload.visibility,
    revealed_to_user_ids: payload.revealed_to_user_ids ?? [],
    share_link_enabled: payload.share_link_enabled,
    allow_epub_export: payload.allow_epub_export,
  };

  if (payload.id) {
    const { data, error } = await supabase
      .from('chronicle_books')
      .update(row)
      .eq('id', payload.id)
      .select()
      .single();
    if (error) throw error;
    return data as ChronicleBook;
  }

  const { data, error } = await supabase
    .from('chronicle_books')
    .insert({
      ...row,
      owner_id: ownerId ?? null,
      share_token: payload.share_token || generateRandomToken(16),
    })
    .select()
    .single();
  if (error) throw error;
  return data as ChronicleBook;
}

export async function regenerateChronicleShareToken(bookId: string): Promise<ChronicleBook> {
  assertNotViewingAs();
  const nextToken = generateRandomToken(16);
  const now = new Date().toISOString();

  if (!isSupabaseConfigured || !supabase) {
    const list = loadLocal<ChronicleBook[]>(STORAGE_KEYS.chronicleBooks, PREVIEW_CHRONICLE_BOOKS);
    const idx = list.findIndex((b) => b.id === bookId);
    if (idx === -1) throw new Error('Livre introuvable.');
    const updated: ChronicleBook = { ...list[idx], share_token: nextToken, updated_at: now };
    list[idx] = updated;
    saveLocal(STORAGE_KEYS.chronicleBooks, list);
    return updated;
  }

  const { data, error } = await supabase
    .from('chronicle_books')
    .update({ share_token: nextToken })
    .eq('id', bookId)
    .select()
    .single();
  if (error) throw error;
  return data as ChronicleBook;
}

export async function deleteChronicleBook(bookId: string): Promise<void> {
  assertNotViewingAs();
  if (!isSupabaseConfigured || !supabase) {
    const books = loadLocal<ChronicleBook[]>(STORAGE_KEYS.chronicleBooks, PREVIEW_CHRONICLE_BOOKS);
    const chapters = loadLocal<ChronicleChapter[]>(
      STORAGE_KEYS.chronicleChapters,
      PREVIEW_CHRONICLE_CHAPTERS,
    );
    saveLocal(
      STORAGE_KEYS.chronicleBooks,
      books.filter((b) => b.id !== bookId),
    );
    saveLocal(
      STORAGE_KEYS.chronicleChapters,
      chapters.filter((c) => c.book_id !== bookId),
    );
    return;
  }

  const { error } = await supabase.from('chronicle_books').delete().eq('id', bookId);
  if (error) throw error;
}

export async function saveChronicleChapter(payload: {
  id?: string;
  book_id: string;
  chapter_number: number;
  title: string;
  content_md: string;
  is_published: boolean;
}): Promise<ChronicleChapter> {
  assertNotViewingAs();
  const { wordCount, readingTimeMin } = estimateWordsAndTime(payload.content_md);
  const now = new Date().toISOString();

  if (!isSupabaseConfigured || !supabase) {
    const list = loadLocal<ChronicleChapter[]>(
      STORAGE_KEYS.chronicleChapters,
      PREVIEW_CHRONICLE_CHAPTERS,
    );
    const books = loadLocal<ChronicleBook[]>(STORAGE_KEYS.chronicleBooks, PREVIEW_CHRONICLE_BOOKS);
    if (payload.id) {
      const idx = list.findIndex((c) => c.id === payload.id);
      if (idx === -1) throw new Error('Chapitre introuvable.');
      const updated: ChronicleChapter = {
        ...list[idx],
        chapter_number: payload.chapter_number,
        title: payload.title.trim(),
        content_md: payload.content_md,
        word_count: wordCount,
        reading_time_min: readingTimeMin,
        is_published: payload.is_published,
        updated_at: now,
      };
      list[idx] = updated;
      saveLocal(STORAGE_KEYS.chronicleChapters, list);
      const bIdx = books.findIndex((b) => b.id === payload.book_id);
      if (bIdx !== -1) {
        books[bIdx] = { ...books[bIdx], updated_at: now };
        saveLocal(STORAGE_KEYS.chronicleBooks, books);
      }
      return updated;
    }

    const created: ChronicleChapter = {
      id: `preview-ch-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      book_id: payload.book_id,
      chapter_number: payload.chapter_number,
      title: payload.title.trim(),
      content_md: payload.content_md,
      word_count: wordCount,
      reading_time_min: readingTimeMin,
      is_published: payload.is_published,
      created_at: now,
      updated_at: now,
    };
    list.push(created);
    saveLocal(STORAGE_KEYS.chronicleChapters, list);
    const bIdx = books.findIndex((b) => b.id === payload.book_id);
    if (bIdx !== -1) {
      books[bIdx] = { ...books[bIdx], updated_at: now };
      saveLocal(STORAGE_KEYS.chronicleBooks, books);
    }
    return created;
  }

  const row = {
    book_id: payload.book_id,
    chapter_number: payload.chapter_number,
    title: payload.title.trim(),
    content_md: payload.content_md,
    word_count: wordCount,
    reading_time_min: readingTimeMin,
    is_published: payload.is_published,
  };

  if (payload.id) {
    const { data, error } = await supabase
      .from('chronicle_chapters')
      .update(row)
      .eq('id', payload.id)
      .select()
      .single();
    if (error) throw error;
    await supabase.from('chronicle_books').update({ updated_at: now }).eq('id', payload.book_id);
    return data as ChronicleChapter;
  }

  const { data, error } = await supabase
    .from('chronicle_chapters')
    .insert(row)
    .select()
    .single();
  if (error) throw error;
  await supabase.from('chronicle_books').update({ updated_at: now }).eq('id', payload.book_id);
  return data as ChronicleChapter;
}

export interface ChronicleImportItem {
  chapter_number: number;
  title: string;
  content_md: string;
  is_published: boolean;
  conflictMode: 'replace' | 'append';
}

export async function importChronicleChapters(
  bookId: string,
  items: ChronicleImportItem[],
): Promise<ChronicleChapter[]> {
  assertNotViewingAs();
  if (items.length === 0) return [];
  const now = new Date().toISOString();

  if (!isSupabaseConfigured || !supabase) {
    const list = loadLocal<ChronicleChapter[]>(
      STORAGE_KEYS.chronicleChapters,
      PREVIEW_CHRONICLE_CHAPTERS,
    );
    const bookChapters = list.filter((c) => c.book_id === bookId);
    let maxNum = bookChapters.reduce((m, c) => Math.max(m, c.chapter_number), 0);
    const results: ChronicleChapter[] = [];

    for (const item of items) {
      const { wordCount, readingTimeMin } = estimateWordsAndTime(item.content_md);
      const existingIdx = list.findIndex(
        (c) => c.book_id === bookId && c.chapter_number === item.chapter_number,
      );
      if (existingIdx !== -1 && item.conflictMode === 'replace') {
        const updated: ChronicleChapter = {
          ...list[existingIdx],
          title: item.title.trim(),
          content_md: item.content_md,
          word_count: wordCount,
          reading_time_min: readingTimeMin,
          is_published: item.is_published,
          updated_at: now,
        };
        list[existingIdx] = updated;
        results.push(updated);
      } else {
        let num = item.chapter_number;
        if (list.some((c) => c.book_id === bookId && c.chapter_number === num)) {
          maxNum += 1;
          num = maxNum;
        } else if (num > maxNum) {
          maxNum = num;
        }
        const created: ChronicleChapter = {
          id: `preview-ch-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          book_id: bookId,
          chapter_number: num,
          title: item.title.trim(),
          content_md: item.content_md,
          word_count: wordCount,
          reading_time_min: readingTimeMin,
          is_published: item.is_published,
          created_at: now,
          updated_at: now,
        };
        list.push(created);
        results.push(created);
      }
    }

    saveLocal(STORAGE_KEYS.chronicleChapters, list);
    const books = loadLocal<ChronicleBook[]>(STORAGE_KEYS.chronicleBooks, PREVIEW_CHRONICLE_BOOKS);
    const bIdx = books.findIndex((b) => b.id === bookId);
    if (bIdx !== -1) {
      books[bIdx] = { ...books[bIdx], updated_at: now };
      saveLocal(STORAGE_KEYS.chronicleBooks, books);
    }
    return results;
  }

  // Supabase
  const { data: existingRows, error: fetchErr } = await supabase
    .from('chronicle_chapters')
    .select('id, chapter_number')
    .eq('book_id', bookId);
  if (fetchErr) throw fetchErr;

  const existingByNum = new Map<number, string>();
  let maxNum = 0;
  for (const r of (existingRows ?? []) as { id: string; chapter_number: number }[]) {
    existingByNum.set(r.chapter_number, r.id);
    if (r.chapter_number > maxNum) maxNum = r.chapter_number;
  }

  const results: ChronicleChapter[] = [];
  for (const item of items) {
    const { wordCount, readingTimeMin } = estimateWordsAndTime(item.content_md);
    const existingId = existingByNum.get(item.chapter_number);
    if (existingId && item.conflictMode === 'replace') {
      const { data, error } = await supabase
        .from('chronicle_chapters')
        .update({
          title: item.title.trim(),
          content_md: item.content_md,
          word_count: wordCount,
          reading_time_min: readingTimeMin,
          is_published: item.is_published,
        })
        .eq('id', existingId)
        .select()
        .single();
      if (error) throw error;
      results.push(data as ChronicleChapter);
    } else {
      let num = item.chapter_number;
      if (existingByNum.has(num)) {
        maxNum += 1;
        num = maxNum;
      } else if (num > maxNum) {
        maxNum = num;
      }
      const { data, error } = await supabase
        .from('chronicle_chapters')
        .insert({
          book_id: bookId,
          chapter_number: num,
          title: item.title.trim(),
          content_md: item.content_md,
          word_count: wordCount,
          reading_time_min: readingTimeMin,
          is_published: item.is_published,
        })
        .select()
        .single();
      if (error) throw error;
      const created = data as ChronicleChapter;
      existingByNum.set(created.chapter_number, created.id);
      results.push(created);
    }
  }

  await supabase.from('chronicle_books').update({ updated_at: now }).eq('id', bookId);
  return results;
}

export async function reorderChronicleChapters(
  bookId: string,
  orderedChapterIds: string[],
): Promise<void> {
  assertNotViewingAs();
  const now = new Date().toISOString();

  if (!isSupabaseConfigured || !supabase) {
    const list = loadLocal<ChronicleChapter[]>(
      STORAGE_KEYS.chronicleChapters,
      PREVIEW_CHRONICLE_CHAPTERS,
    );
    const rankMap = new Map<string, number>();
    orderedChapterIds.forEach((id, i) => rankMap.set(id, i + 1));
    let nextFallback = orderedChapterIds.length + 1;
    const updated = list.map((c) => {
      if (c.book_id !== bookId) return c;
      const nextNum = rankMap.get(c.id) ?? nextFallback++;
      return { ...c, chapter_number: nextNum, updated_at: now };
    });
    saveLocal(STORAGE_KEYS.chronicleChapters, updated);
    return;
  }

  const { error } = await supabase.rpc('reorder_chronicle_chapters', {
    p_book_id: bookId,
    p_ordered_ids: orderedChapterIds,
  });
  if (error) throw error;
  await supabase.from('chronicle_books').update({ updated_at: now }).eq('id', bookId);
}

export async function deleteChronicleChapter(chapterId: string): Promise<void> {
  assertNotViewingAs();
  if (!isSupabaseConfigured || !supabase) {
    const list = loadLocal<ChronicleChapter[]>(
      STORAGE_KEYS.chronicleChapters,
      PREVIEW_CHRONICLE_CHAPTERS,
    );
    saveLocal(
      STORAGE_KEYS.chronicleChapters,
      list.filter((c) => c.id !== chapterId),
    );
    return;
  }
  const { error } = await supabase.from('chronicle_chapters').delete().eq('id', chapterId);
  if (error) throw error;
}
