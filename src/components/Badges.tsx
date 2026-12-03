import type { Severity, Status } from '../api/types';
import { capitalise } from '../format';

// Severity is shown as text plus a glyph whose shape differs per level, so
// the badge still reads correctly without colour (WCAG 1.4.1).
const SEVERITY_GLYPH: Record<Severity, string> = {
  low: '▽', // white down-pointing triangle
  medium: '◆', // black diamond
  high: '▲', // black up-pointing triangle
  critical: '■', // black square
};

export function SeverityBadge({ severity }: { severity: Severity }) {
  return (
    <span className={`badge sev sev-${severity}`}>
      <span aria-hidden="true" className="glyph">
        {SEVERITY_GLYPH[severity]}
      </span>
      {capitalise(severity)}
    </span>
  );
}

export function StatusBadge({ status }: { status: Status }) {
  return <span className={`badge status status-${status}`}>{capitalise(status)}</span>;
}
