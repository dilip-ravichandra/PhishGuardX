import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../../services/api-client';
import type { ApiResponse } from '../../types/api-response';

export interface RiskIndicator {
  label: string;
  severity: 'high' | 'medium' | 'low';
  explanation: string;
}

export interface ScanResult {
  scanId: string;
  prediction: 'phishing' | 'suspicious' | 'legitimate';
  confidence: number;
  riskScore: number;
  verdict: string;
  emailMetadata: {
    subject: string;
    sender: string;
    recipient: string;
    date: string;
    hasAttachments: boolean;
    urlCount: number;
  };
  riskIndicators: RiskIndicator[];
  modelVersion: string;
  technicalAnalysis?: TechnicalAnalysis | null;
  createdAt: string;
}

export interface TechnicalAnalysis {
  senderDomain: string;
  authentication: { spf: string; dkim: string; dmarc: string; source: 'headers' | 'dns' | 'none' };
  senderDomainRecords: { spf: string | null; dmarc: string | null } | null;
  displayNameSpoof: string | null;
  links: Array<{ url: string; host: string; score: number; verdict: 'malicious' | 'suspicious' | 'clean'; reasons: string[] }>;
}

export interface ScanHistoryResponse {
  scans: ScanResult[];
  total: number;
  page: number;
  totalPages: number;
}

export interface DashboardStats {
  total: number;
  phishing: number;
  suspicious: number;
  legitimate: number;
}

async function unwrap<T>(promise: Promise<{ data: ApiResponse<T> }>): Promise<T> {
  const { data } = await promise;
  if (!data.success) throw new Error(data.error.message);
  return data.data;
}

export const scanApi = {
  async scanText(text: string): Promise<ScanResult> {
    return unwrap(apiClient.post<ApiResponse<ScanResult>>('/scans/email/text', { text }));
  },

  async scanEml(file: File): Promise<ScanResult> {
    const form = new FormData();
    form.append('file', file);
    return unwrap(
      apiClient.post<ApiResponse<ScanResult>>('/scans/email/eml', form, {
        headers: { 'Content-Type': 'multipart/form-data' }
      })
    );
  },

  async getHistory(page = 1, limit = 10, q = '', verdict = ''): Promise<ScanHistoryResponse> {
    const params = new URLSearchParams({ page: String(page), limit: String(limit) });
    if (q) params.set('q', q);
    if (verdict) params.set('verdict', verdict);
    return unwrap(apiClient.get<ApiResponse<ScanHistoryResponse>>(`/scans/history?${params.toString()}`));
  },

  async getScanById(id: string): Promise<ScanResult> {
    return unwrap(apiClient.get<ApiResponse<ScanResult>>(`/scans/${id}`));
  },

  async getDashboardStats(): Promise<DashboardStats> {
    return unwrap(apiClient.get<ApiResponse<DashboardStats>>('/scans/stats'));
  }
};

export function useScanText() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (text: string) => scanApi.scanText(text),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['scan-history'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-stats'] });
    }
  });
}

export function useScanEml() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (file: File) => scanApi.scanEml(file),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['scan-history'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-stats'] });
    }
  });
}

export function useScanHistory(page = 1, limit = 10, q = '', verdict = '') {
  return useQuery({
    queryKey: ['scan-history', page, limit, q, verdict],
    queryFn: () => scanApi.getHistory(page, limit, q, verdict)
  });
}

export function useScanById(id: string | null) {
  return useQuery({
    queryKey: ['scan', id],
    queryFn: () => scanApi.getScanById(id!),
    enabled: !!id
  });
}

export function useDashboardStats() {
  return useQuery({
    queryKey: ['dashboard-stats'],
    queryFn: () => scanApi.getDashboardStats()
  });
}
