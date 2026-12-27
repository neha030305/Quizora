import crypto from 'node:crypto';
import {
  createQuestionsBulk,
  getTopicById,
  listQuestions,
} from '../db.js';
import {
  Difficulty,
  PublicQuestion,
  QuestionRecord,
  QuizConfig,
} from '../types.js';

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function decodeHtml(str: string): string {
  return str
    .replace(/&quot;/g, '"')
    .replace(/&#039;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&rsquo;/g, "'")
    .replace(/&lsquo;/g, "'")
    .replace(/&rdquo;/g, '"')
    .replace(/&ldquo;/g, '"')
    .replace(/&ndash;/g, '–')
    .replace(/&mdash;/g, '—')
    .replace(/&deg;/g, '°')
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)));
}

export function stripAnswers(questions: QuestionRecord[]): PublicQuestion[] {
  return questions.map((q) => ({
    id: q.id,
    topicId: q.topicId,
    topicName: q.topicName,
    questionText: q.questionText,
    options: q.options,
    difficulty: q.difficulty,
    source: q.source,
  }));
}

export function getAiStatus(): {
  geminiConfigured: boolean;
  openaiConfigured: boolean;
  aiEnabled: boolean;
} {
  const geminiConfigured = Boolean(process.env.GEMINI_API_KEY?.trim());
  const openaiConfigured = Boolean(process.env.OPENAI_API_KEY?.trim());
  return {
    geminiConfigured,
    openaiConfigured,
    aiEnabled: geminiConfigured || openaiConfigured,
  };
}

export async function fetchFromOpenTriviaDb(params: {
  topicId: string;
  count: number;
  difficulty: Difficulty;
  saveToBank?: boolean;
}): Promise<QuestionRecord[]> {
  const topic = getTopicById(params.topicId);
  const amount = Math.max(1, Math.min(25, params.count));
  const url = new URL('https://opentdb.com/api.php');
  url.searchParams.set('amount', String(amount));
  url.searchParams.set('type', 'multiple');
  if (topic?.otdbCategoryId && !topic.isMixed) {
    url.searchParams.set('category', String(topic.otdbCategoryId));
  }
  if (params.difficulty !== 'mixed') {
    url.searchParams.set('difficulty', params.difficulty);
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 9000);
  try {
    const res = await fetch(url.toString(), { signal: controller.signal });
    if (!res.ok) {
      throw new Error(`Open Trivia DB returned HTTP ${res.status}`);
    }
    const data = (await res.json()) as {
      response_code: number;
      results: Array<{
        category: string;
        difficulty: string;
        question: string;
        correct_answer: string;
        incorrect_answers: string[];
      }>;
    };

    if (!data.results?.length) {
      throw new Error('No matching questions returned by Open Trivia DB.');
    }

    const now = new Date().toISOString();
    const normalized: QuestionRecord[] = data.results.map((item) => {
      const correct = decodeHtml(item.correct_answer);
      const incorrect = item.incorrect_answers.slice(0, 3).map(decodeHtml);
      const options = shuffle([correct, ...incorrect]) as [
        string,
        string,
        string,
        string,
      ];
      const correctIndex = options.indexOf(correct);
      const diff =
        item.difficulty === 'easy' || item.difficulty === 'hard'
          ? item.difficulty
          : 'medium';

      return {
        id: `otdb-${crypto.randomUUID()}`,
        topicId: topic && !topic.isMixed ? topic.id : 'mixed',
        topicName: topic?.name ?? decodeHtml(item.category),
        questionText: decodeHtml(item.question),
        options,
        correctIndex,
        explanation: `Correct answer: ${correct} (fetched from Open Trivia DB — ${decodeHtml(item.category)}).`,
        difficulty: diff,
        source: 'opentdb',
        createdAt: now,
      };
    });

    if (params.saveToBank && normalized.length > 0 && topic && !topic.isMixed) {
      createQuestionsBulk(
        normalized.map((q) => ({
          topicId: topic.id,
          questionText: q.questionText,
          options: q.options,
          correctIndex: q.correctIndex,
          explanation: q.explanation,
          difficulty: q.difficulty,
          source: 'opentdb',
        }))
      );
    }

    return normalized;
  } finally {
    clearTimeout(timeout);
  }
}

interface RawAiQuestion {
  questionText: string;
  options: [string, string, string, string];
  correctIndex: number;
  explanation: string;
  difficulty: 'easy' | 'medium' | 'hard';
}

function parseAiJsonQuestions(rawText: string): RawAiQuestion[] {
  const cleaned = rawText
    .replace(/```json\s*/gi, '')
    .replace(/```\s*/g, '')
    .trim();
  const parsed = JSON.parse(cleaned);
  const arr = Array.isArray(parsed) ? parsed : parsed.questions;
  if (!Array.isArray(arr)) {
    throw new Error('AI response did not contain a JSON array of questions.');
  }
  return arr
    .filter(
      (q): q is RawAiQuestion =>
        typeof q?.questionText === 'string' &&
        Array.isArray(q?.options) &&
        q.options.length === 4 &&
        typeof q?.correctIndex === 'number' &&
        q.correctIndex >= 0 &&
        q.correctIndex <= 3
    )
    .map((q) => ({
      questionText: q.questionText.trim(),
      options: q.options.map((o) => String(o).trim()) as [
        string,
        string,
        string,
        string,
      ],
      correctIndex: q.correctIndex,
      explanation: typeof q.explanation === 'string' ? q.explanation.trim() : '',
      difficulty:
        q.difficulty === 'easy' || q.difficulty === 'hard'
          ? q.difficulty
          : 'medium',
    }));
}

export async function generateWithAi(params: {
  topicId: string;
  topicName?: string;
  count: number;
  difficulty: Difficulty;
  saveToBank?: boolean;
}): Promise<QuestionRecord[]> {
  const topic = getTopicById(params.topicId);
  const topicLabel = params.topicName?.trim() || topic?.name || 'General Knowledge';
  const count = Math.max(1, Math.min(20, params.count));
  const diffLabel =
    params.difficulty === 'mixed'
      ? 'a balanced mix of easy, medium, and hard'
      : params.difficulty;

  const prompt = `Generate exactly ${count} competitive-exam multiple-choice questions on the topic "${topicLabel}" with ${diffLabel} difficulty.
Return ONLY valid JSON (no markdown, no extra text) matching this exact array schema:
[
  {
    "questionText": "...",
    "options": ["Option A", "Option B", "Option C", "Option D"],
    "correctIndex": 0,
    "explanation": "Concise 1-2 sentence explanation of why the correct option is right.",
    "difficulty": "easy"
  }
]
Rules:
- Exactly 4 distinct options per question.
- correctIndex must be 0, 1, 2, or 3.
- Facts must be accurate and unambiguous.`;

  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  const openaiKey = process.env.OPENAI_API_KEY?.trim();

  if (!geminiKey && !openaiKey) {
    throw new Error(
      'AI generation is not configured yet. Add GEMINI_API_KEY or OPENAI_API_KEY in server/.env to enable it.'
    );
  }

  let rawText = '';
  if (geminiKey) {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(geminiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            responseMimeType: 'application/json',
            temperature: 0.5,
          },
        }),
      }
    );
    if (!res.ok) {
      throw new Error(`Gemini API failed with HTTP ${res.status}`);
    }
    const json = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    rawText = json.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
  } else if (openaiKey) {
    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${openaiKey}`,
      },
      body: JSON.stringify({
        model: 'gpt-4o-mini',
        temperature: 0.5,
        messages: [
          {
            role: 'system',
            content: 'You are a competitive exam question author. Output strict JSON only.',
          },
          { role: 'user', content: prompt },
        ],
      }),
    });
    if (!res.ok) {
      throw new Error(`OpenAI API failed with HTTP ${res.status}`);
    }
    const json = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    rawText = json.choices?.[0]?.message?.content ?? '';
  }

  const parsed = parseAiJsonQuestions(rawText);
  if (!parsed.length) {
    throw new Error('AI did not return any valid MCQ items.');
  }

  const now = new Date().toISOString();
  const records: QuestionRecord[] = parsed.map((q) => ({
    id: `ai-${crypto.randomUUID()}`,
    topicId: topic && !topic.isMixed ? topic.id : 'mixed',
    topicName: topicLabel,
    questionText: q.questionText,
    options: q.options,
    correctIndex: q.correctIndex,
    explanation: q.explanation,
    difficulty: q.difficulty,
    source: 'ai',
    createdAt: now,
  }));

  if (params.saveToBank && topic && !topic.isMixed) {
    createQuestionsBulk(
      records.map((q) => ({
        topicId: topic.id,
        questionText: q.questionText,
        options: q.options,
        correctIndex: q.correctIndex,
        explanation: q.explanation,
        difficulty: q.difficulty,
        source: 'ai',
      }))
    );
  }

  return records;
}

export async function selectQuizQuestions(
  topicId: string,
  config: QuizConfig,
  excludeIds: string[] = []
): Promise<{ questions: QuestionRecord[]; note?: string; exhaustedPool?: boolean }> {
  const topic = getTopicById(topicId);
  if (!topic) {
    throw new Error('Selected topic block was not found.');
  }

  const requestedCount = Math.max(1, Math.min(50, config.questionCount));
  const excludeSet = new Set(excludeIds);
  let note: string | undefined;
  let exhaustedPool = false;

  if (config.source === 'opentdb') {
    try {
      const ext = await fetchFromOpenTriviaDb({
        topicId: topic.id,
        count: requestedCount,
        difficulty: config.difficulty,
      });
      return { questions: shuffle(ext).slice(0, requestedCount) };
    } catch (err) {
      note = `Open Trivia DB unavailable (${(err as Error).message}). Using built-in question bank.`;
    }
  }

  if (config.source === 'ai') {
    try {
      const ai = await generateWithAi({
        topicId: topic.id,
        count: requestedCount,
        difficulty: config.difficulty,
      });
      return { questions: shuffle(ai).slice(0, requestedCount) };
    } catch (err) {
      note = `${(err as Error).message} Falling back to built-in question bank.`;
    }
  }

  // Deduplicate by normalized question text so duplicates never appear in the same match
  const dedupeByText = (arr: QuestionRecord[]): QuestionRecord[] => {
    const seen = new Set<string>();
    const out: QuestionRecord[] = [];
    for (const q of arr) {
      const key = q.questionText.trim().toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(q);
    }
    return out;
  };

  // Bank or Mixed source
  const dbFilters = {
    topicId: topic.isMixed ? undefined : topic.id,
    difficulty: config.difficulty === 'mixed' ? undefined : config.difficulty,
  };
  let pool = dedupeByText(listQuestions(dbFilters));

  // Filter out previously seen questions when possible
  let unseenPool = excludeSet.size
    ? pool.filter((q) => !excludeSet.has(q.id))
    : pool;

  // If difficulty-filtered unseen pool is too small, widen to all difficulties in this topic (still excluding seen!)
  if (unseenPool.length < requestedCount && config.difficulty !== 'mixed') {
    const widerUnseen = dedupeByText(
      listQuestions({ topicId: topic.isMixed ? undefined : topic.id })
    ).filter((q) => !excludeSet.has(q.id));
    const seenIds = new Set(unseenPool.map((q) => q.id));
    const seenText = new Set(unseenPool.map((q) => q.questionText.trim().toLowerCase()));
    for (const q of shuffle(widerUnseen)) {
      const tk = q.questionText.trim().toLowerCase();
      if (!seenIds.has(q.id) && !seenText.has(tk)) {
        unseenPool.push(q);
        seenIds.add(q.id);
        seenText.add(tk);
      }
      if (unseenPool.length >= requestedCount) break;
    }
  }

  // If user has exhausted all unseen questions in this topic, reset cycle gracefully
  if (unseenPool.length === 0 && pool.length > 0 && excludeSet.size > 0) {
    exhaustedPool = true;
    unseenPool = dedupeByText(
      listQuestions({ topicId: topic.isMixed ? undefined : topic.id })
    );
    note =
      note ??
      `You completed every question in ${topic.name}! Starting a fresh cycle with zero repeats.`;
  } else if (unseenPool.length < requestedCount && pool.length >= requestedCount && excludeSet.size > 0) {
    // Remaining unseen questions aren't enough to fill the quiz: take all unseen first, then flag reset
    exhaustedPool = true;
    const pickedIds = new Set(unseenPool.map((q) => q.id));
    const pickedTexts = new Set(unseenPool.map((q) => q.questionText.trim().toLowerCase()));
    const freshCycle = shuffle(
      dedupeByText(listQuestions({ topicId: topic.isMixed ? undefined : topic.id }))
    );
    for (const q of freshCycle) {
      const tk = q.questionText.trim().toLowerCase();
      if (!pickedIds.has(q.id) && !pickedTexts.has(tk)) {
        unseenPool.push(q);
        pickedIds.add(q.id);
        pickedTexts.add(tk);
      }
      if (unseenPool.length >= requestedCount) break;
    }
    note =
      note ??
      `Almost finished the full ${topic.name} bank — mixed in a fresh cycle to fill ${requestedCount} unique MCQs.`;
  }

  pool = unseenPool;

  // Optional top-up from Open Trivia DB when source === 'mixed' and bank needs more
  if (pool.length < requestedCount && config.source === 'mixed') {
    try {
      const extra = await fetchFromOpenTriviaDb({
        topicId: topic.id,
        count: requestedCount - pool.length,
        difficulty: config.difficulty,
      });
      pool = dedupeByText([...pool, ...extra]);
    } catch {
      // silently keep local pool
    }
  }

  if (!pool.length) {
    pool = dedupeByText(listQuestions());
    if (!pool.length) {
      throw new Error('No questions are available in the database yet.');
    }
    note =
      note ??
      `Topic "${topic.name}" has no questions yet. Add some in Admin — using mixed bank for now.`;
  }

  const chosen = shuffle(pool).slice(0, requestedCount);
  if (chosen.length < requestedCount && !note) {
    note = `Only ${chosen.length} question(s) currently exist for ${topic.name}. Add more in Admin anytime!`;
  }

  return { questions: chosen, note, exhaustedPool };
}
