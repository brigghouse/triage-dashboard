import { describeError } from '../api/errors';

export function Loading({ label = 'Loading' }: { label?: string }) {
  return (
    <p className="muted" role="status">
      {label}...
    </p>
  );
}

export function ErrorBox({ error, title = 'Something went wrong' }: { error: unknown; title?: string }) {
  return (
    <div className="alert alert-error" role="alert">
      <strong>{title}.</strong> {describeError(error)}
    </div>
  );
}
