// Mirrors app/models.py in secure-api-platform.

export const SEVERITIES = ['low', 'medium', 'high', 'critical'] as const;
export const STATUSES = ['open', 'triage', 'contained', 'closed'] as const;

export type Severity = (typeof SEVERITIES)[number];
export type Status = (typeof STATUSES)[number];

export interface Incident {
  id: number;
  title: string;
  description: string;
  severity: Severity;
  status: Status;
  mitre_technique: string | null;
  owner: string;
  created_at: string;
  updated_at: string;
}

export interface IncidentCreate {
  title: string;
  description: string;
  severity: Severity;
  mitre_technique: string | null;
}

export interface IncidentUpdate {
  status?: Status;
  severity?: Severity;
  description?: string;
}

export interface AuditEntry {
  id: number;
  at: string;
  actor: string;
  action: string;
  target: string;
}

export interface TokenResponse {
  access_token: string;
  token_type: string;
}

export interface ListIncidentsParams {
  status?: Status | undefined;
  limit: number;
  offset: number;
}
