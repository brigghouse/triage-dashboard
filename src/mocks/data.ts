import type { AuditEntry, Incident } from '../api/types';

export const DEMO_PASSWORD = 'demo-password-123';

export const USERS = {
  alice: { role: 'admin' },
  bob: { role: 'analyst' },
} as const;

export type MockUser = keyof typeof USERS;

function base64Url(value: string): string {
  return btoa(value).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** An unsigned JWT-shaped token. Only the mock API reads it. */
export function fakeToken(sub: string, role: string, expiresInSeconds = 3600, issuedSecondsAgo = 0): string {
  const header = base64Url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload = base64Url(
    JSON.stringify({
      sub,
      role,
      iat: Math.floor(Date.now() / 1000) - issuedSecondsAgo,
      exp: Math.floor(Date.now() / 1000) + expiresInSeconds,
    }),
  );
  return `${header}.${payload}.mock-signature`;
}

const SEED: Omit<Incident, 'id' | 'created_at' | 'updated_at'>[] = [
  {
    title: 'Encoded PowerShell spawned by WINWORD.EXE on FIN-WS-042',
    description:
      'EDR alert: winword.exe launched powershell.exe -enc <base64>. Decoded payload downloads a second stage from a newly registered domain. Host isolated pending triage.',
    severity: 'critical',
    status: 'triage',
    mitre_technique: 'T1059.001',
    owner: 'bob',
  },
  {
    title: 'Impossible travel: j.patel sign-ins from London and Lagos within 20 min',
    description: 'Entra ID risky sign-in. Second session used legacy IMAP auth. MFA not prompted.',
    severity: 'high',
    status: 'open',
    mitre_technique: 'T1078.004',
    owner: 'alice',
  },
  {
    title: 'LSASS memory access by unsigned binary on SRV-DC-01',
    description: 'Sysmon event 10 with GrantedAccess 0x1010 from C:\\Users\\Public\\svc.exe.',
    severity: 'critical',
    status: 'contained',
    mitre_technique: 'T1003.001',
    owner: 'alice',
  },
  {
    title: 'Outbound SMB to internet from print server',
    description: 'Firewall logged TCP/445 to 185.x.x.x. Blocked at perimeter. Checking for NTLM hash leak.',
    severity: 'medium',
    status: 'triage',
    mitre_technique: 'T1187',
    owner: 'bob',
  },
  {
    title: 'Phishing report: fake DocuSign link to 14 finance users',
    description:
      'User-reported via the phish button. URL rewritten by mail gateway; 2 clicks, no credential submission seen.',
    severity: 'medium',
    status: 'open',
    mitre_technique: 'T1566.002',
    owner: 'bob',
  },
  {
    title: 'Scheduled task created for persistence on HR-LT-117',
    description: 'schtasks /create /sc onlogon /tn "OneDrive Update" pointing at %APPDATA%\\upd.exe.',
    severity: 'high',
    status: 'open',
    mitre_technique: 'T1053.005',
    owner: 'alice',
  },
  {
    title: 'Port scan from guest Wi-Fi against core switch management VLAN',
    description: 'IDS signature ET SCAN Nmap. Source DHCP lease belongs to a visitor device.',
    severity: 'low',
    status: 'closed',
    mitre_technique: 'T1046',
    owner: 'bob',
  },
  {
    title: 'Disabled Defender real-time protection via registry',
    description: 'DisableRealtimeMonitoring set to 1 by a script run from a USB drive.',
    severity: 'high',
    status: 'triage',
    mitre_technique: 'T1562.001',
    owner: 'bob',
  },
  {
    title: 'Mass file rename with .lockd extension on shared drive',
    description: 'File server audit shows 3,200 renames in 4 minutes by svc_backup. Share taken offline.',
    severity: 'critical',
    status: 'open',
    mitre_technique: 'T1486',
    owner: 'alice',
  },
  {
    title: 'Expired TLS certificate on intranet wiki',
    description: 'Not an attack. Raised so the platform team renews it; users are clicking through warnings.',
    severity: 'low',
    status: 'open',
    mitre_technique: null,
    owner: 'bob',
  },
  {
    title: 'DNS tunnelling pattern to long random subdomains',
    description: 'High-entropy TXT queries every 30 s from DEV-VM-09 to a single parent domain.',
    severity: 'high',
    status: 'contained',
    mitre_technique: 'T1071.004',
    owner: 'alice',
  },
  {
    title: 'New local admin account created outside change window',
    description: 'net user helpdesk2 /add followed by net localgroup administrators helpdesk2 /add.',
    severity: 'medium',
    status: 'closed',
    mitre_technique: 'T1136.001',
    owner: 'bob',
  },
];

export interface MockDb {
  incidents: Incident[];
  audit: AuditEntry[];
  nextId: number;
  failedLogins: Map<string, number>;
}

export function createDb(): MockDb {
  const base = Date.UTC(2026, 10, 28, 8, 0, 0);
  const incidents: Incident[] = SEED.map((seed, i) => {
    const created = new Date(base + i * 47 * 60_000).toISOString().replace('.000Z', '+00:00');
    const updated = new Date(base + i * 47 * 60_000 + 25 * 60_000).toISOString().replace('.000Z', '+00:00');
    return { ...seed, id: i + 1, created_at: created, updated_at: updated };
  }).reverse();
  const audit: AuditEntry[] = [
    { id: 4, at: '2026-11-28T16:41:09+00:00', actor: 'bob', action: 'incident.update', target: '8:status' },
    { id: 3, at: '2026-11-28T16:02:55+00:00', actor: 'mallory', action: 'login.fail', target: '10.0.4.77' },
    { id: 2, at: '2026-11-28T15:58:12+00:00', actor: 'alice', action: 'incident.create', target: '12' },
    { id: 1, at: '2026-11-28T08:00:01+00:00', actor: 'alice', action: 'login.ok', target: '10.0.4.12' },
  ];
  return { incidents, audit, nextId: SEED.length + 1, failedLogins: new Map() };
}
