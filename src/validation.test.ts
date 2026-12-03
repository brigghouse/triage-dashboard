import { describe, expect, it } from 'vitest';
import { MITRE_PATTERN, toIncidentCreate, validateIncident, type IncidentFormValues } from './validation';

const valid: IncidentFormValues = {
  title: 'Suspicious PowerShell',
  description: 'Encoded command from Word',
  severity: 'high',
  mitre_technique: 'T1059.001',
};

describe('validateIncident', () => {
  it('accepts a valid incident', () => {
    expect(validateIncident(valid)).toEqual({});
  });

  it('applies the API title limits after trimming', () => {
    expect(validateIncident({ ...valid, title: '  ab  ' }).title).toMatch(/at least 3/);
    expect(validateIncident({ ...valid, title: 'abc' }).title).toBeUndefined();
    expect(validateIncident({ ...valid, title: 'x'.repeat(121) }).title).toMatch(/at most 120/);
    expect(validateIncident({ ...valid, title: 'x'.repeat(120) }).title).toBeUndefined();
  });

  it('applies the description limits', () => {
    expect(validateIncident({ ...valid, description: '   ' }).description).toMatch(/required/);
    expect(validateIncident({ ...valid, description: 'x'.repeat(4001) }).description).toMatch(/4000/);
  });

  it('requires a known severity', () => {
    expect(validateIncident({ ...valid, severity: '' }).severity).toBeDefined();
    expect(validateIncident({ ...valid, severity: 'urgent' }).severity).toBeDefined();
  });

  it.each(['T1059', 'T1059.001'])('accepts MITRE ID %s', (id) => {
    expect(MITRE_PATTERN.test(id)).toBe(true);
  });

  it.each(['t1059', 'T105', 'T1059.1', 'T1059.0011', 'TA0001', 'T1059.001<script>'])(
    'rejects MITRE ID %s',
    (id) => {
      expect(validateIncident({ ...valid, mitre_technique: id }).mitre_technique).toBeDefined();
    },
  );

  it('treats an empty MITRE field as not set', () => {
    expect(validateIncident({ ...valid, mitre_technique: ' ' })).toEqual({});
    expect(toIncidentCreate({ ...valid, mitre_technique: '' }).mitre_technique).toBeNull();
  });

  it('builds a trimmed request body', () => {
    expect(toIncidentCreate({ ...valid, title: '  Suspicious PowerShell ' })).toEqual({
      title: 'Suspicious PowerShell',
      description: 'Encoded command from Word',
      severity: 'high',
      mitre_technique: 'T1059.001',
    });
  });
});
