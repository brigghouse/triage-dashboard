import { useQuery } from '@tanstack/react-query';
import { useSession } from '../auth/session';
import { ErrorBox, Loading } from '../components/Feedback';
import { PageHeading } from '../components/PageHeading';
import { formatTimestamp } from '../format';

export function AuditPage() {
  const { api } = useSession();
  const query = useQuery({ queryKey: ['audit'], queryFn: ({ signal }) => api.listAudit(100, signal) });

  return (
    <>
      <PageHeading>Audit log</PageHeading>
      <p className="muted">Latest 100 writes and sign-in attempts recorded by the API, newest first.</p>
      {query.isPending ? <Loading label="Loading audit log" /> : null}
      {query.isError ? <ErrorBox error={query.error} title="Could not load the audit log" /> : null}
      {query.isSuccess && query.data.length === 0 ? <p className="empty">No audit entries yet.</p> : null}
      {query.isSuccess && query.data.length > 0 ? (
        <div className="table-wrap">
          <table className="table">
            <caption className="visually-hidden">Audit log entries</caption>
            <thead>
              <tr>
                <th scope="col">Time</th>
                <th scope="col">Actor</th>
                <th scope="col">Action</th>
                <th scope="col">Target</th>
              </tr>
            </thead>
            <tbody>
              {query.data.map((entry) => (
                <tr key={entry.id} className={entry.action === 'login.fail' ? 'row-warn' : undefined}>
                  <td className="nowrap muted">{formatTimestamp(entry.at)}</td>
                  <td>{entry.actor}</td>
                  <td className="mono">{entry.action}</td>
                  <td className="mono">{entry.target}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </>
  );
}
