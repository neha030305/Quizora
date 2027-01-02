import initSqlJs, { Database } from 'sql.js';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { HistoryAttempt, QuestionRecord, Topic } from './types.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = path.resolve(__dirname, '../data');
const DB_FILE = path.join(DATA_DIR, 'compworld.sqlite');
const SEED_FILE = path.join(DATA_DIR, 'seed-questions.json');
const PACKS_DIR = path.join(DATA_DIR, 'packs');
const SUBBLOCKS_FILE = path.join(DATA_DIR, 'subblocks.json');

let dbInstance: Database | null = null;

function persist() {
  if (!dbInstance) return;
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const data = dbInstance.export();
  fs.writeFileSync(DB_FILE, Buffer.from(data));
}

export function getDb(): Database {
  if (!dbInstance) {
    throw new Error('Database not initialized. Call initDatabase() first.');
  }
  return dbInstance;
}

export async function initDatabase(): Promise<Database> {
  if (dbInstance) return dbInstance;

  const SQL = await initSqlJs();
  if (fs.existsSync(DB_FILE)) {
    const buffer = fs.readFileSync(DB_FILE);
    dbInstance = new SQL.Database(buffer);
  } else {
    dbInstance = new SQL.Database();
  }

  dbInstance.run(`
    CREATE TABLE IF NOT EXISTS topics (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      slug TEXT UNIQUE NOT NULL,
      icon TEXT NOT NULL DEFAULT 'book-open',
      color TEXT NOT NULL DEFAULT 'indigo',
      description TEXT NOT NULL DEFAULT '',
      otdb_category_id INTEGER,
      is_mixed INTEGER NOT NULL DEFAULT 0,
      parent_id TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS questions (
      id TEXT PRIMARY KEY,
      topic_id TEXT NOT NULL,
      question_text TEXT NOT NULL,
      options_json TEXT NOT NULL,
      correct_index INTEGER NOT NULL,
      explanation TEXT NOT NULL DEFAULT '',
      difficulty TEXT NOT NULL DEFAULT 'medium',
      source TEXT NOT NULL DEFAULT 'bank',
      created_at TEXT NOT NULL,
      FOREIGN KEY (topic_id) REFERENCES topics(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS matches (
      id TEXT PRIMARY KEY,
      room_code TEXT,
      topic_id TEXT NOT NULL,
      mode TEXT NOT NULL,
      config_json TEXT NOT NULL,
      started_at TEXT NOT NULL,
      ended_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS match_players (
      id TEXT PRIMARY KEY,
      match_id TEXT NOT NULL,
      display_name TEXT NOT NULL,
      is_creator INTEGER NOT NULL DEFAULT 0,
      correct_count INTEGER NOT NULL,
      wrong_count INTEGER NOT NULL,
      skipped_count INTEGER NOT NULL,
      time_taken_sec REAL NOT NULL,
      total_score REAL NOT NULL,
      rank INTEGER NOT NULL,
      FOREIGN KEY (match_id) REFERENCES matches(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS access_codes (
      id TEXT PRIMARY KEY,
      code TEXT UNIQUE NOT NULL,
      label TEXT NOT NULL,
      max_uses INTEGER,
      used_count INTEGER NOT NULL DEFAULT 0,
      active INTEGER NOT NULL DEFAULT 1,
      expires_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS access_sessions (
      token TEXT PRIMARY KEY,
      access_code_id TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (access_code_id) REFERENCES access_codes(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS app_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS activity_logs (
      id TEXT PRIMARY KEY,
      event_type TEXT NOT NULL,
      actor TEXT NOT NULL DEFAULT '',
      topic_name TEXT NOT NULL DEFAULT '',
      room_code TEXT NOT NULL DEFAULT '',
      details TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );
  `);

  dbInstance.run('PRAGMA foreign_keys = ON;');

  // Safely migrate existing topics table to support sub-blocks (parent_id)
  try {
    const cols = dbInstance.exec('PRAGMA table_info(topics)');
    const hasParentId = cols[0]?.values?.some((r) => r[1] === 'parent_id');
    if (!hasParentId) {
      dbInstance.run('ALTER TABLE topics ADD COLUMN parent_id TEXT');
      persist();
    }
  } catch {
    // ignore migration check error
  }

  // Ensure built-in History sub-blocks exist under parent 'history'
  const historySubBlocks = [
    {
      id: 'ancient-history',
      name: 'Ancient History',
      slug: 'ancient-history',
      icon: 'landmark',
      color: 'amber',
      description: 'Indus Valley, Vedic Age, Mauryas, Guptas, Buddhism, Jainism & Early Dynasties',
      otdbCategoryId: 23,
      parentId: 'history',
    },
    {
      id: 'medieval-history',
      name: 'Medieval History',
      slug: 'medieval-history',
      icon: 'shield',
      color: 'rose',
      description: 'Delhi Sultanate, Mughals, Vijayanagara, Marathas, Sikhs, Bhakti & Sufi',
      otdbCategoryId: 23,
      parentId: 'history',
    },
    {
      id: 'modern-history',
      name: 'Modern Indian History',
      slug: 'modern-history',
      icon: 'flag',
      color: 'indigo',
      description: 'British Rule, 1857 Revolt, Reforms, Freedom Struggle (1885–1947) & Acts',
      otdbCategoryId: 23,
      parentId: 'history',
    },
    {
      id: 'world-history',
      name: 'World History',
      slug: 'world-history',
      icon: 'globe',
      color: 'sky',
      description: 'Ancient Civilizations, Renaissance, Revolutions, World Wars & Cold War',
      otdbCategoryId: 23,
      parentId: 'history',
    },
  ];
  {
    const now = new Date().toISOString();
    const stmtSub = dbInstance.prepare(
      `INSERT OR IGNORE INTO topics (id, name, slug, icon, color, description, otdb_category_id, is_mixed, parent_id, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`
    );
    for (const s of historySubBlocks) {
      stmtSub.run([
        s.id,
        s.name,
        s.slug,
        s.icon,
        s.color,
        s.description,
        s.otdbCategoryId,
        s.parentId,
        now,
      ]);
    }
    stmtSub.free();
    persist();
  }

  if (fs.existsSync(SEED_FILE)) {
    const seedRaw = JSON.parse(fs.readFileSync(SEED_FILE, 'utf-8'));
    const now = new Date().toISOString();

    const existingRows = mapRows<{ id: string }>(dbInstance.exec('SELECT id FROM topics'));
    const existingTopicIds = new Set(existingRows.map((r) => r.id));

    const insertTopic = dbInstance.prepare(
      `INSERT OR IGNORE INTO topics (id, name, slug, icon, color, description, otdb_category_id, is_mixed, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    const newlyAddedTopicIds = new Set<string>();
    for (const t of seedRaw.topics) {
      if (!existingTopicIds.has(t.id)) {
        insertTopic.run([
          t.id,
          t.name,
          t.slug,
          t.icon,
          t.color,
          t.description,
          t.otdbCategoryId ?? null,
          t.isMixed ? 1 : 0,
          now,
        ]);
        newlyAddedTopicIds.add(t.id);
      }
    }
    insertTopic.free();

    if (newlyAddedTopicIds.size > 0) {
      const insertQuestion = dbInstance.prepare(
        `INSERT INTO questions (id, topic_id, question_text, options_json, correct_index, explanation, difficulty, source, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'bank', ?)`
      );
      let addedQuestions = 0;
      for (const q of seedRaw.questions) {
        if (newlyAddedTopicIds.has(q.topicId)) {
          insertQuestion.run([
            crypto.randomUUID(),
            q.topicId,
            q.questionText,
            JSON.stringify(q.options),
            q.correctIndex,
            q.explanation ?? '',
            q.difficulty ?? 'medium',
            now,
          ]);
          addedQuestions += 1;
        }
      }
      insertQuestion.free();
      persist();
      console.log(
        `[DB] Added ${newlyAddedTopicIds.size} new topic block(s) and ${addedQuestions} curated MCQs.`
      );
    } else {
      persist();
    }
  } else {
    persist();
  }

  // Idempotently load extended question packs from server/data/packs/*.json
  // First ensure sub-block topic rows exist so pack files targeting sub-blocks load immediately.
  let subblockGroups: Array<{
    parentId: string;
    subblocks: Array<{
      id: string;
      name: string;
      icon: string;
      color: string;
      description: string;
      keywords: string[];
    }>;
  }> = [];
  if (fs.existsSync(SUBBLOCKS_FILE)) {
    subblockGroups = JSON.parse(fs.readFileSync(SUBBLOCKS_FILE, 'utf-8'));
    const now = new Date().toISOString();
    const stmtSub = dbInstance.prepare(
      `INSERT OR IGNORE INTO topics (id, name, slug, icon, color, description, otdb_category_id, is_mixed, parent_id, created_at)
       VALUES (?, ?, ?, ?, ?, ?, NULL, 0, ?, ?)`
    );
    for (const grp of subblockGroups) {
      for (const s of grp.subblocks) {
        stmtSub.run([s.id, s.name, s.id, s.icon, s.color, s.description, grp.parentId, now]);
      }
    }
    stmtSub.free();
  }

  // Deduplicate any previously duplicated question texts (keeping sub-block copies first)
  {
    const allQRows = mapRows<{ id: string; topic_id: string; question_text: string }>(
      dbInstance.exec(
        `SELECT q.id, q.topic_id, q.question_text
         FROM questions q
         LEFT JOIN topics t ON t.id = q.topic_id
         ORDER BY CASE WHEN t.parent_id IS NOT NULL THEN 0 ELSE 1 END, q.rowid ASC`
      )
    );
    const keepSeen = new Set<string>();
    const deleteIds: string[] = [];
    for (const r of allQRows) {
      const norm = String(r.question_text).trim().toLowerCase();
      if (keepSeen.has(norm)) {
        deleteIds.push(r.id);
      } else {
        keepSeen.add(norm);
      }
    }
    if (deleteIds.length > 0) {
      const delStmt = dbInstance.prepare('DELETE FROM questions WHERE id = ?');
      for (const id of deleteIds) delStmt.run([id]);
      delStmt.free();
      console.log(`[DB] Removed ${deleteIds.length} duplicate MCQ row(s).`);
      persist();
    }
  }

  if (fs.existsSync(PACKS_DIR)) {
    const packFiles = fs.readdirSync(PACKS_DIR).filter((f) => f.endsWith('.json'));
    if (packFiles.length > 0) {
      const existingTopicRows = mapRows<{ id: string }>(dbInstance.exec('SELECT id FROM topics'));
      const validTopicIds = new Set(existingTopicRows.map((r) => r.id));

      const existingQRows = mapRows<{ question_text: string }>(
        dbInstance.exec('SELECT question_text FROM questions')
      );
      const seenTexts = new Set(
        existingQRows.map((r) => String(r.question_text).trim().toLowerCase())
      );

      const now = new Date().toISOString();
      const insertPackQ = dbInstance.prepare(
        `INSERT INTO questions (id, topic_id, question_text, options_json, correct_index, explanation, difficulty, source, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'bank', ?)`
      );
      let packInserted = 0;

      for (const file of packFiles) {
        try {
          const raw = JSON.parse(fs.readFileSync(path.join(PACKS_DIR, file), 'utf-8'));
          const items = Array.isArray(raw) ? raw : raw.questions;
          if (!Array.isArray(items)) continue;
          for (const q of items) {
            if (
              !q ||
              typeof q.topicId !== 'string' ||
              !validTopicIds.has(q.topicId) ||
              typeof q.questionText !== 'string' ||
              !Array.isArray(q.options) ||
              q.options.length !== 4 ||
              typeof q.correctIndex !== 'number' ||
              q.correctIndex < 0 ||
              q.correctIndex > 3
            ) {
              continue;
            }
            const normText = q.questionText.trim().toLowerCase();
            if (seenTexts.has(normText)) continue;
            seenTexts.add(normText);

            const diff =
              q.difficulty === 'easy' || q.difficulty === 'hard'
                ? q.difficulty
                : 'medium';
            insertPackQ.run([
              crypto.randomUUID(),
              q.topicId,
              q.questionText.trim(),
              JSON.stringify(q.options.map((o: unknown) => String(o).trim())),
              q.correctIndex,
              typeof q.explanation === 'string' ? q.explanation.trim() : '',
              diff,
              now,
            ]);
            packInserted += 1;
          }
        } catch (err) {
          console.error(`[DB] Failed loading pack ${file}:`, (err as Error).message);
        }
      }
      insertPackQ.free();
      if (packInserted > 0) {
        persist();
        console.log(`[DB] Loaded ${packInserted} new MCQs from ${packFiles.length} pack file(s).`);
      }
    }
  }

  // Classify any direct questions sitting on a parent topic that has subblocks
  if (subblockGroups.length > 0) {
    let reclassified = 0;
    const updateQTopic = dbInstance.prepare('UPDATE questions SET topic_id = ? WHERE id = ?');
    for (const grp of subblockGroups) {
      const qRows = mapRows<{ id: string; question_text: string; explanation: string }>(
        dbInstance.exec(
          `SELECT id, question_text, explanation FROM questions WHERE topic_id = '${grp.parentId.replace(/'/g, "''")}'`
        )
      );
      if (!qRows.length) continue;

      const bucketCounts = grp.subblocks.map(() => 0);
      for (const q of qRows) {
        const hay = `${q.question_text} ${q.explanation}`.toLowerCase();
        let bestIdx = -1;
        let bestScore = 0;
        grp.subblocks.forEach((sb, idx) => {
          let score = 0;
          for (const kw of sb.keywords) {
            if (hay.includes(kw)) score += kw.length > 5 ? 2 : 1;
          }
          if (score > bestScore) {
            bestScore = score;
            bestIdx = idx;
          }
        });
        // If no keyword matched, assign to the least populated sub-block to keep balance
        if (bestIdx === -1) {
          let minVal = Infinity;
          bucketCounts.forEach((cnt, idx) => {
            if (cnt < minVal) {
              minVal = cnt;
              bestIdx = idx;
            }
          });
        }
        bucketCounts[bestIdx] += 1;
        updateQTopic.run([grp.subblocks[bestIdx].id, q.id]);
        reclassified += 1;
      }
    }
    updateQTopic.free();
    if (reclassified > 0) {
      console.log(`[DB] Organized ${reclassified} existing MCQs into topic sub-blocks.`);
    }
    persist();
  }

  return dbInstance;
}

function mapRows<T>(res: ReturnType<Database['exec']>): T[] {
  if (!res.length) return [];
  const { columns, values } = res[0];
  return values.map((row) => {
    const obj: Record<string, unknown> = {};
    columns.forEach((col, i) => {
      obj[col] = row[i];
    });
    return obj as T;
  });
}

export function listTopics(opts?: { includeSubtopics?: boolean }): Topic[] {
  const db = getDb();
  const rows = mapRows<{
    id: string;
    name: string;
    slug: string;
    icon: string;
    color: string;
    description: string;
    otdb_category_id: number | null;
    is_mixed: number;
    parent_id: string | null;
    created_at: string;
  }>(db.exec('SELECT * FROM topics ORDER BY is_mixed ASC, created_at ASC, name ASC'));

  const counts = mapRows<{
    topic_id: string;
    difficulty: string;
    cnt: number;
  }>(
    db.exec(
      'SELECT topic_id, difficulty, COUNT(*) as cnt FROM questions GROUP BY topic_id, difficulty'
    )
  );

  let totalQuestions = 0;
  const totalDiff = { easy: 0, medium: 0, hard: 0 };
  const byTopic = new Map<string, { easy: number; medium: number; hard: number; total: number }>();

  for (const c of counts) {
    const entry = byTopic.get(c.topic_id) ?? { easy: 0, medium: 0, hard: 0, total: 0 };
    const n = Number(c.cnt);
    if (c.difficulty === 'easy') {
      entry.easy += n;
      totalDiff.easy += n;
    } else if (c.difficulty === 'hard') {
      entry.hard += n;
      totalDiff.hard += n;
    } else {
      entry.medium += n;
      totalDiff.medium += n;
    }
    entry.total += n;
    totalQuestions += n;
    byTopic.set(c.topic_id, entry);
  }

  const allTopics: Topic[] = rows.map((r) => {
    const isMixed = r.is_mixed === 1;
    const stats = isMixed
      ? { ...totalDiff, total: totalQuestions }
      : byTopic.get(r.id) ?? { easy: 0, medium: 0, hard: 0, total: 0 };
    return {
      id: r.id,
      name: r.name,
      slug: r.slug,
      icon: r.icon,
      color: r.color,
      description: r.description,
      otdbCategoryId: r.otdb_category_id,
      isMixed,
      parentId: r.parent_id ?? null,
      questionCount: stats.total,
      difficultyBreakdown: {
        easy: stats.easy,
        medium: stats.medium,
        hard: stats.hard,
      },
      createdAt: r.created_at,
    };
  });

  // Attach subtopics to their parent main blocks and roll up counts
  const childrenMap = new Map<string, Topic[]>();
  for (const t of allTopics) {
    if (t.parentId) {
      const list = childrenMap.get(t.parentId) ?? [];
      list.push(t);
      childrenMap.set(t.parentId, list);
    }
  }

  for (const t of allTopics) {
    const kids = childrenMap.get(t.id);
    if (kids && kids.length > 0) {
      t.subtopics = kids;
      const own = byTopic.get(t.id) ?? { easy: 0, medium: 0, hard: 0, total: 0 };
      const sumEasy = own.easy + kids.reduce((s, k) => s + (k.difficultyBreakdown?.easy ?? 0), 0);
      const sumMed = own.medium + kids.reduce((s, k) => s + (k.difficultyBreakdown?.medium ?? 0), 0);
      const sumHard = own.hard + kids.reduce((s, k) => s + (k.difficultyBreakdown?.hard ?? 0), 0);
      t.difficultyBreakdown = { easy: sumEasy, medium: sumMed, hard: sumHard };
      t.questionCount = sumEasy + sumMed + sumHard;
    }
  }

  if (opts?.includeSubtopics) {
    return allTopics;
  }
  return allTopics.filter((t) => !t.parentId);
}

export function getTopicById(id: string): Topic | null {
  return listTopics({ includeSubtopics: true }).find((t) => t.id === id || t.slug === id) ?? null;
}

export function getTopicAndChildIds(id: string): string[] {
  const all = listTopics({ includeSubtopics: true });
  const target = all.find((t) => t.id === id || t.slug === id);
  if (!target) return [id];
  const ids = [target.id];
  if (target.subtopics) {
    for (const sub of target.subtopics) ids.push(sub.id);
  }
  return ids;
}

export function createTopic(input: {
  name: string;
  icon?: string;
  color?: string;
  description?: string;
  otdbCategoryId?: number | null;
}): Topic {
  const db = getDb();
  const slugBase = input.name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
  const slug = slugBase || `topic-${Date.now()}`;
  const id = `${slug}-${crypto.randomBytes(2).toString('hex')}`;
  const now = new Date().toISOString();

  db.run(
    `INSERT INTO topics (id, name, slug, icon, color, description, otdb_category_id, is_mixed, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)`,
    [
      id,
      input.name.trim(),
      slug + '-' + crypto.randomBytes(2).toString('hex'),
      input.icon ?? 'book-open',
      input.color ?? 'indigo',
      input.description?.trim() ?? '',
      input.otdbCategoryId ?? null,
      now,
    ]
  );
  persist();
  return getTopicById(id)!;
}

export function updateTopic(
  id: string,
  input: {
    name?: string;
    icon?: string;
    color?: string;
    description?: string;
    otdbCategoryId?: number | null;
  }
): Topic | null {
  const db = getDb();
  const existing = getTopicById(id);
  if (!existing) return null;

  db.run(
    `UPDATE topics
     SET name = ?, icon = ?, color = ?, description = ?, otdb_category_id = ?
     WHERE id = ?`,
    [
      input.name?.trim() ?? existing.name,
      input.icon ?? existing.icon,
      input.color ?? existing.color,
      input.description?.trim() ?? existing.description,
      input.otdbCategoryId === undefined ? existing.otdbCategoryId : input.otdbCategoryId,
      existing.id,
    ]
  );
  persist();
  return getTopicById(existing.id);
}

export function deleteTopic(id: string): boolean {
  const db = getDb();
  const existing = getTopicById(id);
  if (!existing || existing.isMixed) return false;
  db.run('DELETE FROM questions WHERE topic_id = ?', [existing.id]);
  db.run('DELETE FROM topics WHERE id = ?', [existing.id]);
  persist();
  return true;
}

export function listQuestions(filters?: {
  topicId?: string;
  difficulty?: string;
  source?: string;
  search?: string;
}): QuestionRecord[] {
  const db = getDb();
  const clauses: string[] = [];
  const params: (string | number)[] = [];

  if (filters?.topicId && filters.topicId !== 'all' && filters.topicId !== 'mixed') {
    const ids = getTopicAndChildIds(filters.topicId);
    const placeholders = ids.map(() => '?').join(', ');
    clauses.push(`q.topic_id IN (${placeholders})`);
    params.push(...ids);
  }
  if (filters?.difficulty && filters.difficulty !== 'mixed' && filters.difficulty !== 'all') {
    clauses.push('q.difficulty = ?');
    params.push(filters.difficulty);
  }
  if (filters?.source && filters.source !== 'mixed' && filters.source !== 'all') {
    clauses.push('q.source = ?');
    params.push(filters.source);
  }
  if (filters?.search?.trim()) {
    clauses.push('(LOWER(q.question_text) LIKE ? OR LOWER(q.explanation) LIKE ?)');
    const like = `%${filters.search.trim().toLowerCase()}%`;
    params.push(like, like);
  }

  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  const stmt = db.prepare(
    `SELECT q.*, t.name as topic_name
     FROM questions q
     LEFT JOIN topics t ON q.topic_id = t.id
     ${where}
     ORDER BY q.created_at DESC`
  );
  stmt.bind(params);

  const results: QuestionRecord[] = [];
  while (stmt.step()) {
    const r = stmt.getAsObject() as Record<string, unknown>;
    const options = JSON.parse(String(r.options_json)) as [string, string, string, string];
    results.push({
      id: String(r.id),
      topicId: String(r.topic_id),
      topicName: r.topic_name ? String(r.topic_name) : undefined,
      questionText: String(r.question_text),
      options,
      correctIndex: Number(r.correct_index),
      explanation: String(r.explanation ?? ''),
      difficulty: (r.difficulty as 'easy' | 'medium' | 'hard') ?? 'medium',
      source: (r.source as 'bank' | 'opentdb' | 'ai') ?? 'bank',
      createdAt: String(r.created_at),
    });
  }
  stmt.free();
  return results;
}

export function createQuestion(input: {
  topicId: string;
  questionText: string;
  options: [string, string, string, string];
  correctIndex: number;
  explanation?: string;
  difficulty?: 'easy' | 'medium' | 'hard';
  source?: 'bank' | 'opentdb' | 'ai';
}): QuestionRecord {
  const db = getDb();
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  db.run(
    `INSERT INTO questions (id, topic_id, question_text, options_json, correct_index, explanation, difficulty, source, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      input.topicId,
      input.questionText.trim(),
      JSON.stringify(input.options.map((o) => o.trim())),
      input.correctIndex,
      input.explanation?.trim() ?? '',
      input.difficulty ?? 'medium',
      input.source ?? 'bank',
      now,
    ]
  );
  persist();
  return listQuestions({ topicId: input.topicId }).find((q) => q.id === id)!;
}

export function createQuestionsBulk(
  items: Array<{
    topicId: string;
    questionText: string;
    options: [string, string, string, string];
    correctIndex: number;
    explanation?: string;
    difficulty?: 'easy' | 'medium' | 'hard';
    source?: 'bank' | 'opentdb' | 'ai';
  }>
): number {
  const db = getDb();
  const now = new Date().toISOString();
  const stmt = db.prepare(
    `INSERT INTO questions (id, topic_id, question_text, options_json, correct_index, explanation, difficulty, source, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  let inserted = 0;
  for (const item of items) {
    stmt.run([
      crypto.randomUUID(),
      item.topicId,
      item.questionText.trim(),
      JSON.stringify(item.options.map((o) => o.trim())),
      item.correctIndex,
      item.explanation?.trim() ?? '',
      item.difficulty ?? 'medium',
      item.source ?? 'bank',
      now,
    ]);
    inserted += 1;
  }
  stmt.free();
  persist();
  return inserted;
}

export function updateQuestion(
  id: string,
  input: Partial<{
    topicId: string;
    questionText: string;
    options: [string, string, string, string];
    correctIndex: number;
    explanation: string;
    difficulty: 'easy' | 'medium' | 'hard';
  }>
): QuestionRecord | null {
  const db = getDb();
  const existing = listQuestions().find((q) => q.id === id);
  if (!existing) return null;

  db.run(
    `UPDATE questions
     SET topic_id = ?, question_text = ?, options_json = ?, correct_index = ?, explanation = ?, difficulty = ?
     WHERE id = ?`,
    [
      input.topicId ?? existing.topicId,
      input.questionText?.trim() ?? existing.questionText,
      JSON.stringify(input.options ?? existing.options),
      input.correctIndex ?? existing.correctIndex,
      input.explanation?.trim() ?? existing.explanation,
      input.difficulty ?? existing.difficulty,
      id,
    ]
  );
  persist();
  return listQuestions().find((q) => q.id === id) ?? null;
}

export function deleteQuestion(id: string): boolean {
  const db = getDb();
  db.run('DELETE FROM questions WHERE id = ?', [id]);
  persist();
  return true;
}

export function saveMatchHistory(payload: {
  id: string;
  roomCode?: string;
  topicId: string;
  mode: 'solo' | 'multiplayer';
  configJson: string;
  startedAt: string;
  endedAt: string;
  players: Array<{
    displayName: string;
    isCreator: boolean;
    correctCount: number;
    wrongCount: number;
    skippedCount: number;
    timeTakenSec: number;
    totalScore: number;
    rank: number;
  }>;
}) {
  const db = getDb();
  db.run(
    `INSERT OR REPLACE INTO matches (id, room_code, topic_id, mode, config_json, started_at, ended_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      payload.id,
      payload.roomCode ?? null,
      payload.topicId,
      payload.mode,
      payload.configJson,
      payload.startedAt,
      payload.endedAt,
    ]
  );
  const stmt = db.prepare(
    `INSERT INTO match_players (id, match_id, display_name, is_creator, correct_count, wrong_count, skipped_count, time_taken_sec, total_score, rank)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  for (const p of payload.players) {
    stmt.run([
      crypto.randomUUID(),
      payload.id,
      p.displayName,
      p.isCreator ? 1 : 0,
      p.correctCount,
      p.wrongCount,
      p.skippedCount,
      p.timeTakenSec,
      p.totalScore,
      p.rank,
    ]);
  }
  stmt.free();
  persist();
}

export function getHistorySummary(filters?: { playerName?: string; topicId?: string }) {
  const db = getDb();
  const clauses: string[] = [];
  const params: (string | number)[] = [];

  if (filters?.playerName?.trim()) {
    clauses.push('LOWER(mp.display_name) = ?');
    params.push(filters.playerName.trim().toLowerCase());
  }
  if (filters?.topicId && filters.topicId !== 'all') {
    const ids = getTopicAndChildIds(filters.topicId);
    const placeholders = ids.map(() => '?').join(', ');
    clauses.push(`m.topic_id IN (${placeholders})`);
    params.push(...ids);
  }

  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  const stmt = db.prepare(
    `SELECT
       mp.id,
       mp.match_id,
       mp.display_name,
       mp.correct_count,
       mp.wrong_count,
       mp.skipped_count,
       mp.time_taken_sec,
       mp.total_score,
       mp.rank,
       m.room_code,
       m.topic_id,
       m.mode,
       m.ended_at,
       t.name as topic_name,
       (SELECT COUNT(*) FROM match_players mp2 WHERE mp2.match_id = m.id) as total_players
     FROM match_players mp
     JOIN matches m ON m.id = mp.match_id
     LEFT JOIN topics t ON t.id = m.topic_id
     ${where}
     ORDER BY m.ended_at ASC`
  );
  stmt.bind(params);

  const rawAttempts: HistoryAttempt[] = [];
  let prevScore: number | null = null;
  let prevAcc: number | null = null;

  while (stmt.step()) {
    const r = stmt.getAsObject() as Record<string, unknown>;
    const correctCount = Number(r.correct_count);
    const wrongCount = Number(r.wrong_count);
    const skippedCount = Number(r.skipped_count);
    const totalQuestions = correctCount + wrongCount + skippedCount;
    const attempted = correctCount + wrongCount;
    const accuracyPct =
      attempted > 0 ? Math.round((correctCount / attempted) * 1000) / 10 : 0;
    const totalScore = Math.round(Number(r.total_score) * 100) / 100;

    const scoreDelta =
      prevScore !== null ? Math.round((totalScore - prevScore) * 100) / 100 : null;
    const accuracyDelta =
      prevAcc !== null ? Math.round((accuracyPct - prevAcc) * 10) / 10 : null;

    prevScore = totalScore;
    prevAcc = accuracyPct;

    rawAttempts.push({
      id: String(r.id),
      matchId: String(r.match_id),
      roomCode: r.room_code ? String(r.room_code) : null,
      topicId: String(r.topic_id),
      topicName: r.topic_name ? String(r.topic_name) : String(r.topic_id),
      mode: (r.mode as 'solo' | 'multiplayer') ?? 'solo',
      displayName: String(r.display_name),
      correctCount,
      wrongCount,
      skippedCount,
      totalQuestions,
      accuracyPct,
      timeTakenSec: Math.round(Number(r.time_taken_sec) * 10) / 10,
      totalScore,
      rank: Number(r.rank),
      totalPlayers: Number(r.total_players),
      endedAt: String(r.ended_at),
      scoreDelta,
      accuracyDelta,
    });
  }
  stmt.free();

  // Compute topic-wise improvement (chronological: first -> latest)
  const topicBuckets = new Map<string, HistoryAttempt[]>();
  for (const a of rawAttempts) {
    const arr = topicBuckets.get(a.topicId) ?? [];
    arr.push(a);
    topicBuckets.set(a.topicId, arr);
  }
  const byTopic = Array.from(topicBuckets.entries()).map(([topicId, list]) => {
    const first = list[0];
    const latest = list[list.length - 1];
    const bestScore = Math.max(...list.map((x) => x.totalScore));
    return {
      topicId,
      topicName: latest.topicName,
      attempts: list.length,
      firstAccuracy: first.accuracyPct,
      latestAccuracy: latest.accuracyPct,
      accuracyDelta: Math.round((latest.accuracyPct - first.accuracyPct) * 10) / 10,
      firstScore: first.totalScore,
      latestScore: latest.totalScore,
      scoreDelta: Math.round((latest.totalScore - first.totalScore) * 100) / 100,
      bestScore,
    };
  });

  const totalTests = rawAttempts.length;
  const avgAccuracyPct =
    totalTests > 0
      ? Math.round((rawAttempts.reduce((s, x) => s + x.accuracyPct, 0) / totalTests) * 10) / 10
      : 0;
  const avgScore =
    totalTests > 0
      ? Math.round((rawAttempts.reduce((s, x) => s + x.totalScore, 0) / totalTests) * 100) / 100
      : 0;
  const bestScore = totalTests > 0 ? Math.max(...rawAttempts.map((x) => x.totalScore)) : 0;

  const first = totalTests > 0 ? rawAttempts[0] : null;
  const latest = totalTests > 0 ? rawAttempts[totalTests - 1] : null;
  const previous = totalTests > 1 ? rawAttempts[totalTests - 2] : null;

  const scoreDeltaVsPrev =
    latest && previous
      ? Math.round((latest.totalScore - previous.totalScore) * 100) / 100
      : null;
  const overallScoreDelta =
    latest && first && totalTests > 1
      ? Math.round((latest.totalScore - first.totalScore) * 100) / 100
      : null;
  const overallAccuracyDelta =
    latest && first && totalTests > 1
      ? Math.round((latest.accuracyPct - first.accuracyPct) * 10) / 10
      : null;

  let trend: 'improved' | 'declined' | 'steady' | 'new' = 'new';
  if (scoreDeltaVsPrev !== null) {
    trend =
      scoreDeltaVsPrev > 0 ? 'improved' : scoreDeltaVsPrev < 0 ? 'declined' : 'steady';
  }

  return {
    totalTests,
    avgAccuracyPct,
    avgScore,
    bestScore,
    latestScore: latest?.totalScore ?? null,
    previousScore: previous?.totalScore ?? null,
    scoreDeltaVsPrev,
    overallAccuracyDelta,
    overallScoreDelta,
    trend,
    byTopic,
    // Return newest-first for table display
    attempts: [...rawAttempts].reverse(),
  };
}

export interface AccessCodeRecord {
  id: string;
  code: string;
  label: string;
  maxUses: number | null;
  usedCount: number;
  active: boolean;
  expiresAt: string | null;
  createdAt: string;
}

function generateAccessCodeString(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const pick = (n: number) =>
    Array.from({ length: n }, () => chars[crypto.randomInt(0, chars.length)]).join('');
  return `QZ-${pick(4)}-${pick(4)}`;
}

export function listAccessCodes(): AccessCodeRecord[] {
  const db = getDb();
  const rows = mapRows<{
    id: string;
    code: string;
    label: string;
    max_uses: number | null;
    used_count: number;
    active: number;
    expires_at: string | null;
    created_at: string;
  }>(db.exec('SELECT * FROM access_codes ORDER BY created_at DESC'));

  return rows.map((r) => ({
    id: r.id,
    code: r.code,
    label: r.label,
    maxUses: r.max_uses === null ? null : Number(r.max_uses),
    usedCount: Number(r.used_count),
    active: r.active === 1,
    expiresAt: r.expires_at,
    createdAt: r.created_at,
  }));
}

export function createAccessCode(input: {
  label: string;
  customCode?: string;
  maxUses?: number | null;
  expiresInDays?: number | null;
}): AccessCodeRecord {
  const db = getDb();
  const id = crypto.randomUUID();
  const code = (input.customCode?.trim().toUpperCase() || generateAccessCodeString()).replace(
    /\s+/g,
    '-'
  );
  const now = new Date();
  const expiresAt =
    input.expiresInDays && input.expiresInDays > 0
      ? new Date(now.getTime() + input.expiresInDays * 86_400_000).toISOString()
      : null;

  db.run(
    `INSERT INTO access_codes (id, code, label, max_uses, used_count, active, expires_at, created_at)
     VALUES (?, ?, ?, ?, 0, 1, ?, ?)`,
    [
      id,
      code,
      input.label.trim().slice(0, 80) || 'Client Access',
      input.maxUses && input.maxUses > 0 ? input.maxUses : null,
      expiresAt,
      now.toISOString(),
    ]
  );
  persist();
  return listAccessCodes().find((c) => c.id === id)!;
}

export function setAccessCodeActive(id: string, active: boolean): AccessCodeRecord | null {
  const db = getDb();
  db.run('UPDATE access_codes SET active = ? WHERE id = ?', [active ? 1 : 0, id]);
  if (!active) {
    db.run('DELETE FROM access_sessions WHERE access_code_id = ?', [id]);
  }
  persist();
  return listAccessCodes().find((c) => c.id === id) ?? null;
}

export function deleteAccessCode(id: string): boolean {
  const db = getDb();
  db.run('DELETE FROM access_sessions WHERE access_code_id = ?', [id]);
  db.run('DELETE FROM access_codes WHERE id = ?', [id]);
  persist();
  return true;
}

export function redeemAccessCode(rawCode: string): { token: string; label: string } {
  const db = getDb();
  const normalized = rawCode.trim().toUpperCase();
  const row = listAccessCodes().find((c) => c.code.toUpperCase() === normalized);
  if (!row) {
    throw new Error('Invalid access code. Ask the owner for an approved invite code.');
  }
  if (!row.active) {
    throw new Error('This access code has been revoked by the owner.');
  }
  if (row.expiresAt && new Date(row.expiresAt).getTime() < Date.now()) {
    throw new Error('This access code has expired. Contact the owner to renew.');
  }
  if (row.maxUses !== null && row.usedCount >= row.maxUses) {
    throw new Error('This access code has reached its maximum device/use limit.');
  }

  const token = crypto.randomUUID() + '.' + crypto.randomBytes(12).toString('hex');
  db.run('UPDATE access_codes SET used_count = used_count + 1 WHERE id = ?', [row.id]);
  db.run('INSERT INTO access_sessions (token, access_code_id, created_at) VALUES (?, ?, ?)', [
    token,
    row.id,
    new Date().toISOString(),
  ]);
  persist();
  return { token, label: row.label };
}

export function validateAccessToken(token: string | undefined | null): {
  valid: boolean;
  label?: string;
} {
  if (!token) return { valid: false };
  const db = getDb();
  const stmt = db.prepare(
    `SELECT c.label, c.active, c.expires_at
     FROM access_sessions s
     JOIN access_codes c ON c.id = s.access_code_id
     WHERE s.token = ?`
  );
  stmt.bind([token]);
  let result: { valid: boolean; label?: string } = { valid: false };
  if (stmt.step()) {
    const r = stmt.getAsObject() as Record<string, unknown>;
    const active = Number(r.active) === 1;
    const expired = r.expires_at ? new Date(String(r.expires_at)).getTime() < Date.now() : false;
    if (active && !expired) {
      result = { valid: true, label: String(r.label) };
    }
  }
  stmt.free();
  return result;
}

export type BrandAccent =
  | 'indigo'
  | 'emerald'
  | 'rose'
  | 'amber'
  | 'sky'
  | 'violet'
  | 'monochrome'
  | 'custom';

export interface BrandingConfig {
  appName: string;
  tagline: string;
  logoUrl: string;
  accent: BrandAccent;
  customHex: string;
  contactNote: string;
}

const VALID_ACCENTS: BrandAccent[] = [
  'indigo',
  'emerald',
  'rose',
  'amber',
  'sky',
  'violet',
  'monochrome',
  'custom',
];

export function getBrandingDefaults(): BrandingConfig {
  const envAccent = (process.env.APP_ACCENT?.trim().toLowerCase() ?? 'indigo') as BrandAccent;
  return {
    appName: process.env.APP_NAME?.trim() || 'CompWorld',
    tagline: process.env.APP_TAGLINE?.trim() || 'Competitive Quiz Arena',
    logoUrl: process.env.APP_LOGO_URL?.trim() || '',
    accent: VALID_ACCENTS.includes(envAccent) ? envAccent : 'indigo',
    customHex: process.env.APP_COLOR_HEX?.trim() || '#111827',
    contactNote: process.env.SUPPORT_CONTACT?.trim() || '',
  };
}

export function getBranding(): BrandingConfig {
  const db = getDb();
  const defaults = getBrandingDefaults();
  const rows = mapRows<{ key: string; value: string }>(
    db.exec('SELECT key, value FROM app_settings WHERE key LIKE "brand_%"')
  );
  const map = new Map(rows.map((r) => [r.key, r.value]));

  const accentCandidate = (map.get('brand_accent') ?? defaults.accent) as BrandAccent;
  return {
    appName: map.get('brand_name') ?? defaults.appName,
    tagline: map.get('brand_tagline') ?? defaults.tagline,
    logoUrl: map.get('brand_logo_url') ?? defaults.logoUrl,
    accent: VALID_ACCENTS.includes(accentCandidate) ? accentCandidate : defaults.accent,
    customHex: map.get('brand_custom_hex') ?? defaults.customHex,
    contactNote: map.get('brand_contact_note') ?? defaults.contactNote,
  };
}

export function updateBranding(input: Partial<BrandingConfig>): BrandingConfig {
  const db = getDb();
  const stmt = db.prepare(
    'INSERT OR REPLACE INTO app_settings (key, value) VALUES (?, ?)'
  );
  if (input.appName !== undefined) stmt.run(['brand_name', input.appName.trim().slice(0, 60)]);
  if (input.tagline !== undefined) stmt.run(['brand_tagline', input.tagline.trim().slice(0, 80)]);
  if (input.logoUrl !== undefined) stmt.run(['brand_logo_url', input.logoUrl.trim().slice(0, 400)]);
  if (input.accent !== undefined && VALID_ACCENTS.includes(input.accent)) {
    stmt.run(['brand_accent', input.accent]);
  }
  if (input.customHex !== undefined && /^#[0-9a-fA-F]{6}$/.test(input.customHex.trim())) {
    stmt.run(['brand_custom_hex', input.customHex.trim()]);
  }
  if (input.contactNote !== undefined) {
    stmt.run(['brand_contact_note', input.contactNote.trim().slice(0, 160)]);
  }
  stmt.free();
  persist();
  return getBranding();
}

export function resetBranding(): BrandingConfig {
  const db = getDb();
  db.run('DELETE FROM app_settings WHERE key LIKE "brand_%"');
  persist();
  return getBrandingDefaults();
}

export type ActivityEventType =
  | 'site_visit'
  | 'code_redeemed'
  | 'solo_start'
  | 'solo_finish'
  | 'room_create'
  | 'room_join'
  | 'room_start'
  | 'room_finish';

export interface ActivityLogRecord {
  id: string;
  eventType: ActivityEventType;
  actor: string;
  topicName: string;
  roomCode: string;
  details: string;
  createdAt: string;
}

export function logActivity(entry: {
  eventType: ActivityEventType;
  actor?: string;
  topicName?: string;
  roomCode?: string;
  details?: string;
}) {
  try {
    const db = getDb();
    db.run(
      `INSERT INTO activity_logs (id, event_type, actor, topic_name, room_code, details, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        crypto.randomUUID(),
        entry.eventType,
        (entry.actor ?? '').trim().slice(0, 60),
        (entry.topicName ?? '').trim().slice(0, 80),
        (entry.roomCode ?? '').trim().slice(0, 12),
        (entry.details ?? '').trim().slice(0, 200),
        new Date().toISOString(),
      ]
    );
    // Keep only the latest 500 activity entries so DB stays compact
    db.run(
      `DELETE FROM activity_logs
       WHERE id NOT IN (
         SELECT id FROM activity_logs ORDER BY created_at DESC LIMIT 500
       )`
    );
    persist();
  } catch (err) {
    console.error('[DB] logActivity error:', (err as Error).message);
  }
}

export function getActivityLogs(limit = 150): {
  logs: ActivityLogRecord[];
  counts: Record<string, number>;
} {
  const db = getDb();
  const safeLimit = Math.max(1, Math.min(500, limit));
  const rows = mapRows<{
    id: string;
    event_type: ActivityEventType;
    actor: string;
    topic_name: string;
    room_code: string;
    details: string;
    created_at: string;
  }>(
    db.exec(
      `SELECT * FROM activity_logs ORDER BY created_at DESC LIMIT ${safeLimit}`
    )
  );

  const countRows = mapRows<{ event_type: string; cnt: number }>(
    db.exec('SELECT event_type, COUNT(*) as cnt FROM activity_logs GROUP BY event_type')
  );
  const counts: Record<string, number> = {};
  for (const r of countRows) {
    counts[r.event_type] = Number(r.cnt);
  }

  return {
    logs: rows.map((r) => ({
      id: r.id,
      eventType: r.event_type,
      actor: r.actor,
      topicName: r.topic_name,
      roomCode: r.room_code,
      details: r.details,
      createdAt: r.created_at,
    })),
    counts,
  };
}

export function clearActivityLogs(): void {
  const db = getDb();
  db.run('DELETE FROM activity_logs');
  persist();
}
