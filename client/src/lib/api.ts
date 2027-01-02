import {
  AccessCodeRecord,
  ActivityOverview,
  BrandingConfig,
  HistorySummary,
  MatchResultPayload,
  PublicQuestion,
  QuestionRecord,
  QuizConfig,
  SystemStatus,
  Topic,
} from '../types';

const ADMIN_PIN_KEY = 'compworld_admin_pin';
const ACCESS_TOKEN_KEY = 'compworld_access_token';

export function getSavedAccessToken(): string {
  return localStorage.getItem(ACCESS_TOKEN_KEY) ?? '';
}

export function setSavedAccessToken(token: string) {
  if (token) localStorage.setItem(ACCESS_TOKEN_KEY, token);
  else localStorage.removeItem(ACCESS_TOKEN_KEY);
}

export function getSavedAdminPin(): string {
  return sessionStorage.getItem(ADMIN_PIN_KEY) ?? '';
}

export function setSavedAdminPin(pin: string) {
  sessionStorage.setItem(ADMIN_PIN_KEY, pin);
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((init?.headers as Record<string, string>) ?? {}),
  };
  const pin = getSavedAdminPin();
  if (pin) headers['x-admin-pin'] = pin;
  const accessToken = getSavedAccessToken();
  if (accessToken) headers['x-access-token'] = accessToken;

  const res = await fetch(path, { ...init, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && data.accessRequired) {
      setSavedAccessToken('');
    }
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export const api = {
  getSystemStatus: () => request<SystemStatus>('/api/system/status'),
  verifyAdminPin: (pin: string) =>
    request<{ ok: boolean; required: boolean }>('/api/system/verify-pin', {
      method: 'POST',
      body: JSON.stringify({ pin }),
    }),

  getBranding: () => request<{ branding: BrandingConfig }>('/api/branding'),
  updateBranding: (body: Partial<BrandingConfig>) =>
    request<{ branding: BrandingConfig }>('/api/branding', {
      method: 'PUT',
      body: JSON.stringify(body),
    }),
  resetBranding: () =>
    request<{ branding: BrandingConfig }>('/api/branding', { method: 'DELETE' }),

  pingVisit: (body: { page: string; playerName?: string; referrer?: string }) =>
    request<{ ok: boolean }>('/api/activity/visit', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  getActivityOverview: () => request<ActivityOverview>('/api/activity/overview'),
  clearActivityLogs: () =>
    request<{ ok: boolean }>('/api/activity/logs', { method: 'DELETE' }),

  getAccessStatus: () =>
    request<{ required: boolean; unlocked: boolean; label?: string }>('/api/access/status'),
  verifyAccessCode: (code: string) =>
    request<{ ok: boolean; token: string; label: string }>('/api/access/verify', {
      method: 'POST',
      body: JSON.stringify({ code }),
    }),
  listAccessCodes: () =>
    request<{ codes: AccessCodeRecord[]; accessRequired: boolean }>('/api/access/codes'),
  createAccessCode: (body: {
    label: string;
    customCode?: string;
    maxUses?: number | null;
    expiresInDays?: number | null;
  }) =>
    request<{ code: AccessCodeRecord }>('/api/access/codes', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  setAccessCodeActive: (id: string, active: boolean) =>
    request<{ code: AccessCodeRecord }>(`/api/access/codes/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ active }),
    }),
  deleteAccessCode: (id: string) =>
    request<{ ok: boolean }>(`/api/access/codes/${id}`, { method: 'DELETE' }),

  getTopics: (includeSubtopics = false) =>
    request<{ topics: Topic[] }>(
      `/api/topics${includeSubtopics ? '?includeSubtopics=true' : ''}`
    ),
  getHistory: (params?: { playerName?: string; topicId?: string }) => {
    const qs = new URLSearchParams();
    if (params?.playerName) qs.set('playerName', params.playerName);
    if (params?.topicId && params.topicId !== 'all') qs.set('topicId', params.topicId);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request<HistorySummary>(`/api/history${suffix}`);
  },
  createTopic: (body: {
    name: string;
    icon?: string;
    color?: string;
    description?: string;
    otdbCategoryId?: number | null;
  }) => request<{ topic: Topic }>('/api/topics', { method: 'POST', body: JSON.stringify(body) }),
  updateTopic: (
    id: string,
    body: Partial<{
      name: string;
      icon: string;
      color: string;
      description: string;
      otdbCategoryId: number | null;
    }>
  ) =>
    request<{ topic: Topic }>(`/api/topics/${id}`, {
      method: 'PUT',
      body: JSON.stringify(body),
    }),
  deleteTopic: (id: string) =>
    request<{ ok: boolean }>(`/api/topics/${id}`, { method: 'DELETE' }),

  getQuestions: (params?: {
    topicId?: string;
    difficulty?: string;
    source?: string;
    search?: string;
  }) => {
    const qs = new URLSearchParams();
    if (params?.topicId) qs.set('topicId', params.topicId);
    if (params?.difficulty) qs.set('difficulty', params.difficulty);
    if (params?.source) qs.set('source', params.source);
    if (params?.search) qs.set('search', params.search);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request<{ questions: QuestionRecord[] }>(`/api/questions${suffix}`);
  },
  createQuestion: (body: {
    topicId: string;
    questionText: string;
    options: [string, string, string, string];
    correctIndex: number;
    explanation?: string;
    difficulty?: 'easy' | 'medium' | 'hard';
  }) =>
    request<{ question: QuestionRecord }>('/api/questions', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  createQuestionsBulk: (questions: Array<Omit<QuestionRecord, 'id' | 'createdAt' | 'topicName'>>) =>
    request<{ inserted: number }>('/api/questions/bulk', {
      method: 'POST',
      body: JSON.stringify({ questions }),
    }),
  updateQuestion: (
    id: string,
    body: Partial<{
      topicId: string;
      questionText: string;
      options: [string, string, string, string];
      correctIndex: number;
      explanation: string;
      difficulty: 'easy' | 'medium' | 'hard';
    }>
  ) =>
    request<{ question: QuestionRecord }>(`/api/questions/${id}`, {
      method: 'PUT',
      body: JSON.stringify(body),
    }),
  deleteQuestion: (id: string) =>
    request<{ ok: boolean }>(`/api/questions/${id}`, { method: 'DELETE' }),
  generateQuestions: (body: {
    provider: 'opentdb' | 'ai';
    topicId: string;
    topicName?: string;
    count: number;
    difficulty: 'easy' | 'medium' | 'hard' | 'mixed';
    saveToBank: boolean;
  }) =>
    request<{ questions: QuestionRecord[]; saved: boolean; count: number }>(
      '/api/questions/generate',
      { method: 'POST', body: JSON.stringify(body) }
    ),

  startSolo: (body: {
    displayName: string;
    topicId: string;
    config: QuizConfig;
    excludeIds?: string[];
  }) =>
    request<{
      sessionId: string;
      topicName: string;
      config: QuizConfig;
      questions: PublicQuestion[];
      endsAt: number;
      note?: string;
      exhaustedPool?: boolean;
    }>('/api/solo/start', { method: 'POST', body: JSON.stringify(body) }),
  submitSolo: (body: { sessionId: string; answers: Record<string, number | null> }) =>
    request<MatchResultPayload>('/api/solo/submit', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  previewRoom: (code: string) =>
    request<{
      room: {
        code: string;
        topicId: string;
        topicName: string;
        status: string;
        playerCount: number;
        maxPlayers: number;
        creatorName: string;
        config: QuizConfig;
      };
    }>(`/api/rooms/${encodeURIComponent(code)}`),
};
