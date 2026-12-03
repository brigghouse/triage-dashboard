import { useEffect, useRef, type ReactNode } from 'react';

/**
 * Page title that takes focus when the page mounts, so screen reader and
 * keyboard users land at the top of the new view after client-side navigation.
 */
export function PageHeading({ children, actions }: { children: ReactNode; actions?: ReactNode }) {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    ref.current?.focus();
  }, []);
  return (
    <div className="page-heading">
      <h1 ref={ref} tabIndex={-1}>
        {children}
      </h1>
      {actions ? <div className="page-actions">{actions}</div> : null}
    </div>
  );
}
