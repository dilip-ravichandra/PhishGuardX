import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../../services/api-client';
import type { ApiResponse } from '../../types/api-response';

async function unwrap<T>(promise: Promise<{ data: ApiResponse<T> }>): Promise<T> {
  const { data } = await promise;
  if (!data.success) throw new Error(data.error.message);
  return data.data;
}

/** Downloads an authenticated file (PDF/CSV) through the API client so the JWT is attached. */
export async function downloadFile(path: string, fallbackName: string): Promise<void> {
  const response = await apiClient.get(path, { responseType: 'blob' });
  const disposition = String(response.headers['content-disposition'] ?? '');
  const name = disposition.match(/filename="?([^"]+)"?/)?.[1] ?? fallbackName;
  const url = URL.createObjectURL(response.data as Blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/* ------------------------------- Threat intel ------------------------------ */

export type ThreatVerdict = 'malicious' | 'suspicious' | 'clean';
export interface ThreatCheck {
  id: string;
  label: string;
  status: 'pass' | 'warn' | 'fail' | 'info';
  detail: string;
  weight: number;
}
export interface ProviderStatus {
  name: string;
  status: 'used' | 'not_configured' | 'error';
  summary: string;
}
export interface ThreatReport {
  indicator: string;
  type: 'url' | 'domain' | 'ip' | 'email';
  host: string;
  registrableDomain: string;
  score: number;
  verdict: ThreatVerdict;
  checks: ThreatCheck[];
  dns: { a: string[]; mx: string[]; spf: string | null; dmarc: string | null; resolves: boolean };
  whois: { registered: string | null; ageDays: number | null; registrar: string | null } | null;
  providers: ProviderStatus[];
  checkedAt: string;
}
export interface AttachmentReport {
  fileName: string;
  sizeBytes: number;
  sha256: string;
  md5: string;
  detectedType: string;
  declaredExtension: string;
  score: number;
  verdict: ThreatVerdict;
  checks: ThreatCheck[];
  providers: ProviderStatus[];
  checkedAt: string;
}
export interface ThreatHistory {
  counts: { malicious: number; suspicious: number; clean: number; total: number };
  items: Array<{ id: string; kind: 'indicator' | 'file'; indicator: string; indicatorType: string; score: number; verdict: ThreatVerdict; createdAt: string }>;
}

export function useThreatLookup() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (indicator: string) => unwrap(apiClient.post<ApiResponse<ThreatReport>>('/threat-intel/lookup', { indicator })),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['threat-history'] })
  });
}

export function useAttachmentScan() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (file: File) => {
      const form = new FormData();
      form.append('file', file);
      return unwrap(
        apiClient.post<ApiResponse<AttachmentReport>>('/threat-intel/file', form, { headers: { 'Content-Type': 'multipart/form-data' }, timeout: 30000 })
      );
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['threat-history'] })
  });
}

export function useThreatHistory() {
  return useQuery({ queryKey: ['threat-history'], queryFn: () => unwrap(apiClient.get<ApiResponse<ThreatHistory>>('/threat-intel/history')) });
}

export function fetchThreatLookup(id: string) {
  return unwrap(apiClient.get<ApiResponse<{ kind: 'indicator' | 'file'; report: ThreatReport | AttachmentReport }>>(`/threat-intel/history/${id}`));
}

/* -------------------------------- Assistant -------------------------------- */

export interface AssistantCard {
  type: 'email' | 'indicator' | 'stats';
  data: Record<string, unknown>;
}
export interface AssistantMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  meta?: { suggestions?: string[]; card?: AssistantCard | null } | null;
  createdAt?: string;
}

export function useAssistantHistory() {
  return useQuery({
    queryKey: ['assistant-history'],
    queryFn: () => unwrap(apiClient.get<ApiResponse<AssistantMessage[]>>('/assistant/history'))
  });
}

export function sendAssistantMessage(message: string) {
  return unwrap(
    apiClient.post<ApiResponse<{ id: string; reply: string; suggestions: string[]; card?: AssistantCard }>>('/assistant/chat', { message }, { timeout: 30000 })
  );
}

export function clearAssistantHistory() {
  return unwrap(apiClient.delete<ApiResponse<{ cleared: true }>>('/assistant/history'));
}

/* -------------------------------- Training -------------------------------- */

export interface QuizItem {
  id: string;
  from: string;
  subject: string;
  body: string;
  difficulty: 'easy' | 'medium' | 'hard';
}
export interface QuizResult {
  total: number;
  correct: number;
  scorePercent: number;
  results: Array<{
    id: string;
    category: string;
    answer: string;
    correctAnswer: string;
    correct: boolean;
    signals: string[];
    explanation: string;
    subject: string;
  }>;
}
export interface TrainingStats {
  attempts: number;
  average: number;
  best: number;
  level: string;
  history: Array<{ date: string; score: number }>;
  categories: Array<{ category: string; accuracy: number; answered: number }>;
}

export function fetchQuiz(count = 8) {
  return unwrap(apiClient.get<ApiResponse<{ items: QuizItem[] }>>(`/training/quiz?count=${count}`));
}

export function useSubmitQuiz() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: { answers: Array<{ id: string; answer: 'phishing' | 'legitimate' }>; durationSeconds: number }) =>
      unwrap(apiClient.post<ApiResponse<QuizResult>>('/training/submit', payload)),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['training-stats'] })
  });
}

export function useTrainingStats() {
  return useQuery({ queryKey: ['training-stats'], queryFn: () => unwrap(apiClient.get<ApiResponse<TrainingStats>>('/training/stats')) });
}

/* --------------------------------- Reports --------------------------------- */

export interface ReportSummary {
  rangeDays: number;
  generatedAt: string;
  totals: { total: number; phishing: number; suspicious: number; legitimate: number; avgRisk: number; detectionRate: number };
  series: Array<{ date: string; phishing: number; suspicious: number; legitimate: number }>;
  topIndicators: Array<{ label: string; count: number }>;
  topSenderDomains: Array<{ domain: string; count: number; avgRisk: number }>;
  riskBuckets: Array<{ bucket: string; count: number }>;
  threatLookups: { total: number; malicious: number; suspicious: number; clean: number };
  training: { attempts: number; average: number; best: number };
  model: { active: string; accuracy: number | null; f1: number | null; rocAuc: number | null; trainedOn: string | null };
}

export function useReportSummary(days: number) {
  return useQuery({
    queryKey: ['report-summary', days],
    queryFn: () => unwrap(apiClient.get<ApiResponse<ReportSummary>>(`/reports/summary?days=${days}`))
  });
}

/* --------------------------------- Settings -------------------------------- */

export interface Preferences {
  emailAlerts: boolean;
  weeklyDigest: boolean;
  extensionAutoScan: boolean;
  showAiSignals: boolean;
  highRiskThreshold: number;
}
export interface SettingsData {
  profile: { id: string; name: string; email: string; role: string; createdAt: string };
  preferences: Preferences;
  usage?: { scans: number; lookups: number; quizzes: number };
}

export function useSettings() {
  return useQuery({ queryKey: ['settings'], queryFn: () => unwrap(apiClient.get<ApiResponse<SettingsData>>('/settings')) });
}

export const settingsApi = {
  updateProfile: (name: string) => unwrap(apiClient.patch<ApiResponse<SettingsData>>('/settings/profile', { name })),
  updatePreferences: (prefs: Partial<Preferences>) => unwrap(apiClient.patch<ApiResponse<SettingsData>>('/settings/preferences', prefs)),
  changePassword: (currentPassword: string, newPassword: string) =>
    unwrap(apiClient.post<ApiResponse<{ changed: boolean }>>('/settings/password', { currentPassword, newPassword })),
  clearScans: () => unwrap(apiClient.delete<ApiResponse<{ scansDeleted: number; lookupsDeleted: number }>>('/settings/scans')),
  deleteAccount: (password: string) => unwrap(apiClient.post<ApiResponse<{ deleted: boolean }>>('/settings/delete-account', { password }))
};

/* ------------------------------ Model metadata ----------------------------- */

export function usePreferences() {
  const settings = useSettings();
  return settings.data?.preferences;
}
