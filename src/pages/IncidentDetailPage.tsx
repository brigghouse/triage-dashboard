import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState, type SubmitEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { describeError, isApiError } from '../api/errors';
import {
  SEVERITIES,
  STATUSES,
  type Incident,
  type IncidentUpdate,
  type Severity,
  type Status,
} from '../api/types';
import { useSession } from '../auth/session';
import { SeverityBadge, StatusBadge } from '../components/Badges';
import { ErrorBox, Loading } from '../components/Feedback';
import { PageHeading } from '../components/PageHeading';
import { capitalise, formatTimestamp } from '../format';

function updateErrorMessage(error: unknown, incident: Incident): string {
  if (isApiError(error) && error.kind === 'forbidden') {
    return `You cannot change incident #${incident.id}. Only its owner (${incident.owner}) or an admin can update it.`;
  }
  if (isApiError(error) && error.kind === 'validation') {
    const fields = Object.entries(error.fieldErrors).map(([field, msg]) => `${field}: ${msg}`);
    return fields.length ? `The API rejected the change. ${fields.join('; ')}` : describeError(error);
  }
  return describeError(error);
}

function UpdateForm({ incident }: { incident: Incident }) {
  const { api, session } = useSession();
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<Status>(incident.status);
  const [severity, setSeverity] = useState<Severity>(incident.severity);
  const [saved, setSaved] = useState(false);

  const canEdit = session?.role === 'admin' || session?.username === incident.owner;
  const changes: IncidentUpdate = {};
  if (status !== incident.status) changes.status = status;
  if (severity !== incident.severity) changes.severity = severity;
  const dirty = Object.keys(changes).length > 0;

  const key = ['incident', incident.id] as const;
  const mutation = useMutation({
    mutationFn: (body: IncidentUpdate) => api.updateIncident(incident.id, body),
    // Optimistic update: show the new status/severity at once, keep a snapshot,
    // and put the snapshot back if the API refuses (e.g. 403 not the owner).
    onMutate: async (body) => {
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<Incident>(key);
      if (previous) queryClient.setQueryData<Incident>(key, { ...previous, ...body });
      return { previous };
    },
    onError: (_error, _body, context) => {
      if (context?.previous) queryClient.setQueryData(key, context.previous);
      setStatus(context?.previous?.status ?? incident.status);
      setSeverity(context?.previous?.severity ?? incident.severity);
    },
    onSuccess: (updated) => {
      queryClient.setQueryData(key, updated);
      setSaved(true);
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ['incidents'] });
    },
  });

  function onSubmit(event: SubmitEvent) {
    event.preventDefault();
    setSaved(false);
    if (dirty) mutation.mutate(changes);
  }

  return (
    <form className="form panel" onSubmit={onSubmit} aria-labelledby="update-heading">
      <h2 id="update-heading">Update</h2>
      {!canEdit ? (
        <p className="muted" id="owner-note">
          This incident belongs to {incident.owner}. The API only accepts changes from the owner or an admin.
        </p>
      ) : null}
      <div className="field-row">
        <div className="field">
          <label htmlFor="status">Status</label>
          <select
            id="status"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value as Status);
              setSaved(false);
            }}
          >
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {capitalise(s)}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="severity">Severity</label>
          <select
            id="severity"
            value={severity}
            onChange={(e) => {
              setSeverity(e.target.value as Severity);
              setSaved(false);
            }}
          >
            {SEVERITIES.map((s) => (
              <option key={s} value={s}>
                {capitalise(s)}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div className="form-actions">
        <button type="submit" className="btn btn-primary" disabled={!dirty || mutation.isPending}>
          {mutation.isPending ? 'Saving...' : 'Save changes'}
        </button>
      </div>
      {mutation.isError ? (
        <p className="alert alert-error" role="alert">
          {updateErrorMessage(mutation.error, incident)}
        </p>
      ) : null}
      {saved && !mutation.isError ? (
        <p className="alert alert-ok" role="status">
          Saved.
        </p>
      ) : null}
    </form>
  );
}

function DeleteControl({ incident }: { incident: Incident }) {
  const { api } = useSession();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [confirming, setConfirming] = useState(false);
  const cancelRef = useRef<HTMLButtonElement>(null);
  // The "Delete incident" button disappears when confirming; move focus to the
  // safe choice so keyboard users are not dropped at the top of the page.
  useEffect(() => {
    if (confirming) cancelRef.current?.focus();
  }, [confirming]);
  const mutation = useMutation({
    mutationFn: () => api.deleteIncident(incident.id),
    onSuccess: () => {
      queryClient.removeQueries({ queryKey: ['incident', incident.id] });
      void queryClient.invalidateQueries({ queryKey: ['incidents'] });
      void navigate('/incidents');
    },
  });
  return (
    <div className="panel danger-zone">
      <h2>Delete</h2>
      {confirming ? (
        <p>
          Delete incident #{incident.id} permanently?{' '}
          <button
            type="button"
            className="btn btn-danger"
            disabled={mutation.isPending}
            onClick={() => {
              mutation.mutate();
            }}
          >
            Yes, delete
          </button>{' '}
          <button
            ref={cancelRef}
            type="button"
            className="btn"
            onClick={() => {
              setConfirming(false);
            }}
          >
            Cancel
          </button>
        </p>
      ) : (
        <button
          type="button"
          className="btn btn-danger"
          onClick={() => {
            setConfirming(true);
          }}
        >
          Delete incident
        </button>
      )}
      {mutation.isError ? <ErrorBox error={mutation.error} title="Could not delete" /> : null}
    </div>
  );
}

export function IncidentDetailPage() {
  const { id } = useParams();
  const incidentId = Number(id);
  const valid = Number.isInteger(incidentId) && incidentId > 0;
  const { api, session } = useSession();
  const query = useQuery({
    queryKey: ['incident', incidentId],
    queryFn: ({ signal }) => api.getIncident(incidentId, signal),
    enabled: valid,
  });

  if (!valid || (query.isError && isApiError(query.error) && query.error.kind === 'not_found')) {
    return (
      <>
        <PageHeading>Incident not found</PageHeading>
        <p>
          There is no incident with that ID. <Link to="/incidents">Back to the queue</Link>
        </p>
      </>
    );
  }
  if (query.isPending) return <Loading label="Loading incident" />;
  if (query.isError) return <ErrorBox error={query.error} title="Could not load incident" />;

  const incident = query.data;
  return (
    <>
      <p className="breadcrumb">
        <Link to="/incidents">Queue</Link> / <span className="mono">#{incident.id}</span>
      </p>
      <PageHeading>{incident.title}</PageHeading>
      <div className="detail-grid">
        <section className="panel" aria-labelledby="facts-heading">
          <h2 id="facts-heading" className="visually-hidden">
            Details
          </h2>
          <dl className="facts">
            <dt>Severity</dt>
            <dd>
              <SeverityBadge severity={incident.severity} />
            </dd>
            <dt>Status</dt>
            <dd>
              <StatusBadge status={incident.status} />
            </dd>
            <dt>MITRE ATT&amp;CK</dt>
            <dd className="mono">{incident.mitre_technique ?? 'Not set'}</dd>
            <dt>Owner</dt>
            <dd>{incident.owner}</dd>
            <dt>Created</dt>
            <dd>{formatTimestamp(incident.created_at)}</dd>
            <dt>Updated</dt>
            <dd>{formatTimestamp(incident.updated_at)}</dd>
          </dl>
          <h3>Description</h3>
          {/* Rendered as a text node: any HTML in the description is shown literally, never parsed. */}
          <p className="description">{incident.description}</p>
        </section>
        <div className="side">
          <UpdateForm key={incident.id} incident={incident} />
          {session?.role === 'admin' ? <DeleteControl incident={incident} /> : null}
        </div>
      </div>
    </>
  );
}
