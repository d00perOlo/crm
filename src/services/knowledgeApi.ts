import type {
  AgentId,
  KnowledgeAgentTestResult,
  KnowledgeAuditLogEntry,
  KnowledgeAuthStatus,
  KnowledgeChunk,
  KnowledgeDocument,
  KnowledgeRole,
  KnowledgeSearchHit,
  KnowledgeSystemStatus,
  KnowledgeUserPublic,
  OrchestratorKnowledgeQueryResult,
} from '../types/milvita';

// In-memory session store ONLY (never persisted to localStorage or sessionStorage)
let memoryAuthToken: string | null = null;
let memoryCurrentUser: KnowledgeUserPublic | null = null;
const authListeners = new Set<(user: KnowledgeUserPublic | null) => void>();

export function getKnowledgeAuthToken(): string | null {
  return memoryAuthToken;
}

export function getKnowledgeCurrentUser(): KnowledgeUserPublic | null {
  return memoryCurrentUser;
}

export function setKnowledgeSession(token: string | null, user: KnowledgeUserPublic | null): void {
  memoryAuthToken = token;
  memoryCurrentUser = user;
  authListeners.forEach((cb) => cb(user));
}

export function subscribeKnowledgeSession(
  listener: (user: KnowledgeUserPublic | null) => void
): () => void {
  authListeners.add(listener);
  return () => {
    authListeners.delete(listener);
  };
}

function buildAuthHeaders(extra?: Record<string, string>): Record<string, string> {
  const headers: Record<string, string> = { ...(extra || {}) };
  if (memoryAuthToken) {
    headers.Authorization = `Bearer ${memoryAuthToken}`;
  }
  return headers;
}

async function parseJsonResponse<T>(res: Response): Promise<T> {
  const text = await res.text();
  let data: Record<string, unknown> = {};
  if (text) {
    try {
      data = JSON.parse(text) as Record<string, unknown>;
    } catch {
      throw new Error(`Nieprawidłowa odpowiedź serwera (${res.status}).`);
    }
  }

  if (!res.ok) {
    if (res.status === 401 && memoryAuthToken) {
      setKnowledgeSession(null, null);
    }
    const errMessage =
      typeof data.error === 'string' && data.error
        ? data.error
        : `Żądanie API zakończone błędem HTTP ${res.status}.`;
    throw new Error(errMessage);
  }

  return data as T;
}

export async function getKnowledgeAuthStatus(): Promise<KnowledgeAuthStatus> {
  const res = await fetch('/api/knowledge/auth/status', {
    headers: buildAuthHeaders(),
  });
  const data = await parseJsonResponse<KnowledgeAuthStatus>(res);
  if (data.authenticated && data.user) {
    memoryCurrentUser = data.user;
  }
  return data;
}

export async function setupKnowledgeAdmin(payload: {
  username: string;
  displayName: string;
  passcode: string;
}): Promise<{ user: KnowledgeUserPublic; token: string; expiresAt: string }> {
  const res = await fetch('/api/knowledge/auth/setup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await parseJsonResponse<{
    user: KnowledgeUserPublic;
    token: string;
    expiresAt: string;
  }>(res);
  setKnowledgeSession(data.token, data.user);
  return data;
}

export async function loginKnowledgeUser(payload: {
  username: string;
  passcode: string;
}): Promise<{ user: KnowledgeUserPublic; token: string; expiresAt: string }> {
  const res = await fetch('/api/knowledge/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await parseJsonResponse<{
    user: KnowledgeUserPublic;
    token: string;
    expiresAt: string;
  }>(res);
  setKnowledgeSession(data.token, data.user);
  return data;
}

export async function logoutKnowledgeUser(): Promise<void> {
  try {
    await fetch('/api/knowledge/auth/logout', {
      method: 'POST',
      headers: buildAuthHeaders(),
    });
  } finally {
    setKnowledgeSession(null, null);
  }
}

export async function listKnowledgeUsers(): Promise<KnowledgeUserPublic[]> {
  const res = await fetch('/api/knowledge/auth/users', {
    headers: buildAuthHeaders(),
  });
  const data = await parseJsonResponse<{ users: KnowledgeUserPublic[] }>(res);
  return data.users;
}

export async function createKnowledgeUser(payload: {
  username: string;
  displayName: string;
  role: KnowledgeRole;
  passcode: string;
}): Promise<KnowledgeUserPublic> {
  const res = await fetch('/api/knowledge/auth/users', {
    method: 'POST',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  const data = await parseJsonResponse<{ user: KnowledgeUserPublic }>(res);
  return data.user;
}

export async function getKnowledgeAuditLog(limit = 100): Promise<KnowledgeAuditLogEntry[]> {
  const res = await fetch(`/api/knowledge/audit-log?limit=${encodeURIComponent(String(limit))}`, {
    headers: buildAuthHeaders(),
  });
  const data = await parseJsonResponse<{ entries: KnowledgeAuditLogEntry[] }>(res);
  return data.entries;
}

export async function getKnowledgeStatus(): Promise<KnowledgeSystemStatus> {
  const res = await fetch('/api/knowledge/status', {
    headers: buildAuthHeaders(),
  });
  return parseJsonResponse<KnowledgeSystemStatus>(res);
}

export async function listKnowledgeDocuments(): Promise<KnowledgeDocument[]> {
  const res = await fetch('/api/knowledge/documents', {
    headers: buildAuthHeaders(),
  });
  const data = await parseJsonResponse<{ documents: KnowledgeDocument[] }>(res);
  return data.documents;
}

export async function getKnowledgeDocumentDetail(
  documentId: string
): Promise<{ document: KnowledgeDocument; chunks: KnowledgeChunk[] }> {
  const res = await fetch(`/api/knowledge/documents/${encodeURIComponent(documentId)}`, {
    headers: buildAuthHeaders(),
  });
  return parseJsonResponse<{ document: KnowledgeDocument; chunks: KnowledgeChunk[] }>(res);
}

export async function uploadKnowledgeDocument(payload: {
  file: File;
  title: string;
  category: string;
  categories?: string[];
  tags: string[];
  assignedAgents: AgentId[];
  allowedRoles?: KnowledgeRole[];
  validUntil?: string | null;
  isOutdated?: boolean;
  syncGemini: boolean;
}): Promise<{ document: KnowledgeDocument; chunksCount: number; warning: string | null }> {
  const formData = new FormData();
  formData.append('file', payload.file);
  formData.append('title', payload.title);
  formData.append('category', payload.category);
  if (payload.categories && payload.categories.length > 0) {
    formData.append('categories', JSON.stringify(payload.categories));
  }
  formData.append('tags', JSON.stringify(payload.tags));
  formData.append('assignedAgents', JSON.stringify(payload.assignedAgents));
  if (payload.allowedRoles && payload.allowedRoles.length > 0) {
    formData.append('allowedRoles', JSON.stringify(payload.allowedRoles));
  }
  if (payload.validUntil) {
    formData.append('validUntil', payload.validUntil);
  }
  if (payload.isOutdated) {
    formData.append('isOutdated', 'true');
  }
  formData.append('syncGemini', String(payload.syncGemini));

  const res = await fetch('/api/knowledge/documents', {
    method: 'POST',
    headers: buildAuthHeaders(),
    body: formData,
  });

  return parseJsonResponse<{
    document: KnowledgeDocument;
    chunksCount: number;
    warning: string | null;
  }>(res);
}

export async function updateKnowledgeDocument(
  documentId: string,
  patch: {
    title?: string;
    category?: string;
    categories?: string[];
    tags?: string[];
    assignedAgents?: AgentId[];
    allowedRoles?: KnowledgeRole[];
    validUntil?: string | null;
    isOutdated?: boolean;
  }
): Promise<KnowledgeDocument> {
  const res = await fetch(`/api/knowledge/documents/${encodeURIComponent(documentId)}`, {
    method: 'PATCH',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(patch),
  });
  const data = await parseJsonResponse<{ document: KnowledgeDocument }>(res);
  return data.document;
}

export async function reindexKnowledgeDocument(
  documentId: string,
  syncGemini: boolean
): Promise<KnowledgeDocument> {
  const res = await fetch(`/api/knowledge/documents/${encodeURIComponent(documentId)}/reindex`, {
    method: 'POST',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ syncGemini }),
  });
  const data = await parseJsonResponse<{ document: KnowledgeDocument }>(res);
  return data.document;
}

export async function runKnowledgeDocumentOcr(documentId: string): Promise<KnowledgeDocument> {
  const res = await fetch(`/api/knowledge/documents/${encodeURIComponent(documentId)}/ocr`, {
    method: 'POST',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
  });
  const data = await parseJsonResponse<{ document: KnowledgeDocument }>(res);
  return data.document;
}

export async function deleteKnowledgeDocument(documentId: string): Promise<string> {
  const res = await fetch(`/api/knowledge/documents/${encodeURIComponent(documentId)}`, {
    method: 'DELETE',
    headers: buildAuthHeaders(),
  });
  const data = await parseJsonResponse<{ deletedId: string }>(res);
  return data.deletedId;
}

export async function searchKnowledgeChunks(params: {
  q: string;
  category?: string;
  tag?: string;
  agentId?: AgentId | 'ALL';
  documentId?: string;
}): Promise<KnowledgeSearchHit[]> {
  const sp = new URLSearchParams();
  if (params.q.trim()) sp.set('q', params.q.trim());
  if (params.category && params.category !== 'ALL') sp.set('category', params.category);
  if (params.tag) sp.set('tag', params.tag);
  if (params.agentId && params.agentId !== 'ALL') sp.set('agentId', params.agentId);
  if (params.documentId) sp.set('documentId', params.documentId);

  const res = await fetch(`/api/knowledge/search?${sp.toString()}`, {
    headers: buildAuthHeaders(),
  });
  const data = await parseJsonResponse<{ hits: KnowledgeSearchHit[] }>(res);
  return data.hits;
}

export async function testAgentKnowledge(payload: {
  documentId: string;
  agentId: AgentId;
  question: string;
  mode: 'GEMINI_FILE_SEARCH' | 'LOCAL_EXCERPT_ONLY';
}): Promise<KnowledgeAgentTestResult> {
  const res = await fetch('/api/knowledge/agent-test', {
    method: 'POST',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  return parseJsonResponse<KnowledgeAgentTestResult>(res);
}

export async function queryKnowledgeForOrchestrator(payload: {
  command: string;
  agentIds: AgentId[];
}): Promise<OrchestratorKnowledgeQueryResult> {
  const res = await fetch('/api/knowledge/orchestrator-query', {
    method: 'POST',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  return parseJsonResponse<OrchestratorKnowledgeQueryResult>(res);
}
