import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router';
import { STATUSES, type Status } from '../api/types';
import { useSession } from '../auth/session';
import { SeverityBadge, StatusBadge } from '../components/Badges';
import { ErrorBox, Loading } from '../components/Feedback';
import { PageHeading } from '../components/PageHeading';
import { capitalise, formatTimestamp } from '../format';

export const PAGE_SIZE = 20;

function parseStatus(value: string | null): Status | undefined {
  return (STATUSES as readonly string[]).includes(value ?? '') ? (value as Status) : undefined;
}

function parsePage(value: string | null): number {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : 1;
}

export function QueuePage() {
  const { api } = useSession();
  const [params, setParams] = useSearchParams();
  const status = parseStatus(params.get('status'));
  const page = parsePage(params.get('page'));

  // The API has no total count, so ask for one extra row to know whether a
  // next page exists.
  const query = useQuery({
    queryKey: ['incidents', { status, page }],
    // TanStack passes an AbortSignal; when the filter or page changes the
    // previous request is aborted instead of racing the new one.
    queryFn: ({ signal }) =>
      api.listIncidents({ status, limit: PAGE_SIZE + 1, offset: (page - 1) * PAGE_SIZE }, signal),
    placeholderData: keepPreviousData,
  });

  const rows = query.data?.slice(0, PAGE_SIZE) ?? [];
  const hasNext = (query.data?.length ?? 0) > PAGE_SIZE;

  function update(next: { status?: Status | undefined; page?: number }) {
    const p = new URLSearchParams();
    const s = 'status' in next ? next.status : status;
    if (s) p.set('status', s);
    const pg = next.page ?? 1;
    if (pg > 1) p.set('page', String(pg));
    setParams(p);
  }

  return (
    <>
      <PageHeading
        actions={
          <Link className="btn btn-primary" to="/incidents/new">
            New incident
          </Link>
        }
      >
        Incident queue
      </PageHeading>

      <div className="toolbar">
        <label htmlFor="status-filter">Status</label>
        <select
          id="status-filter"
          value={status ?? ''}
          onChange={(e) => {
            update({ status: parseStatus(e.target.value), page: 1 });
          }}
        >
          <option value="">All statuses</option>
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {capitalise(s)}
            </option>
          ))}
        </select>
        {query.isFetching && !query.isPending ? (
          <span className="muted" role="status">
            Refreshing...
          </span>
        ) : null}
      </div>

      {query.isPending ? <Loading label="Loading incidents" /> : null}
      {query.isError ? <ErrorBox error={query.error} title="Could not load incidents" /> : null}

      {query.isSuccess && rows.length === 0 ? (
        <div className="empty">
          <p>{status ? `No incidents with status "${capitalise(status)}".` : 'No incidents yet.'}</p>
          {page > 1 ? (
            <button
              type="button"
              className="btn"
              onClick={() => {
                update({ page: 1 });
              }}
            >
              Back to first page
            </button>
          ) : null}
        </div>
      ) : null}

      {rows.length > 0 ? (
        <div className="table-wrap">
          <table className="table">
            <caption className="visually-hidden">
              Incidents{status ? ` with status ${status}` : ''}, page {page}, newest first
            </caption>
            <thead>
              <tr>
                <th scope="col">ID</th>
                <th scope="col">Severity</th>
                <th scope="col">Title</th>
                <th scope="col">Status</th>
                <th scope="col">MITRE</th>
                <th scope="col">Owner</th>
                <th scope="col">Updated</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((incident) => (
                <tr key={incident.id}>
                  <td className="mono">#{incident.id}</td>
                  <td>
                    <SeverityBadge severity={incident.severity} />
                  </td>
                  <td className="title-cell">
                    <Link to={`/incidents/${incident.id}`}>{incident.title}</Link>
                  </td>
                  <td>
                    <StatusBadge status={incident.status} />
                  </td>
                  <td className="mono">{incident.mitre_technique ?? '—'}</td>
                  <td>{incident.owner}</td>
                  <td className="nowrap muted">{formatTimestamp(incident.updated_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      {query.isSuccess && (page > 1 || hasNext) ? (
        <nav className="pager" aria-label="Pagination">
          <button
            type="button"
            className="btn"
            disabled={page <= 1}
            onClick={() => {
              update({ page: page - 1 });
            }}
          >
            Previous
          </button>
          <span aria-live="polite">Page {page}</span>
          <button
            type="button"
            className="btn"
            disabled={!hasNext}
            onClick={() => {
              update({ page: page + 1 });
            }}
          >
            Next
          </button>
        </nav>
      ) : null}
    </>
  );
}
