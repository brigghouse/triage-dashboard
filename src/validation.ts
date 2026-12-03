import { SEVERITIES, type IncidentCreate, type Severity } from './api/types';

// Same rules as IncidentCreate in the API. The API strips whitespace before
// checking lengths, so the client trims first too. Client checks are for fast
// feedback only; the API re-validates everything.
export const MITRE_PATTERN = /^T\d{4}(\.\d{3})?$/;
export const LIMITS = {
  title: { min: 3, max: 120 },
  description: { min: 1, max: 4000 },
} as const;

export interface IncidentFormValues {
  title: string;
  description: string;
  severity: string;
  mitre_technique: string;
}

export type IncidentFormErrors = Partial<Record<keyof IncidentFormValues, string>>;

function isSeverity(value: string): value is Severity {
  return (SEVERITIES as readonly string[]).includes(value);
}

export function validateIncident(values: IncidentFormValues): IncidentFormErrors {
  const errors: IncidentFormErrors = {};
  const title = values.title.trim();
  const description = values.description.trim();
  const mitre = values.mitre_technique.trim();

  if (title.length < LIMITS.title.min) errors.title = `Title needs at least ${LIMITS.title.min} characters.`;
  else if (title.length > LIMITS.title.max)
    errors.title = `Title can be at most ${LIMITS.title.max} characters.`;

  if (description.length < LIMITS.description.min) errors.description = 'Description is required.';
  else if (description.length > LIMITS.description.max)
    errors.description = `Description can be at most ${LIMITS.description.max} characters.`;

  if (!isSeverity(values.severity)) errors.severity = 'Choose a severity.';

  if (mitre && !MITRE_PATTERN.test(mitre))
    errors.mitre_technique = 'Use a MITRE ATT&CK ID such as T1059 or T1059.001.';

  return errors;
}

/** Only call after validateIncident returned no errors. */
export function toIncidentCreate(values: IncidentFormValues): IncidentCreate {
  const mitre = values.mitre_technique.trim();
  return {
    title: values.title.trim(),
    description: values.description.trim(),
    severity: values.severity as Severity,
    mitre_technique: mitre === '' ? null : mitre,
  };
}
