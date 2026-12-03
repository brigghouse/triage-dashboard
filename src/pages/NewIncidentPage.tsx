import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRef, useState, type SubmitEvent } from 'react';
import { useNavigate } from 'react-router';
import { isApiError } from '../api/errors';
import { SEVERITIES } from '../api/types';
import { useSession } from '../auth/session';
import { ErrorBox } from '../components/Feedback';
import { PageHeading } from '../components/PageHeading';
import { capitalise } from '../format';
import {
  LIMITS,
  toIncidentCreate,
  validateIncident,
  type IncidentFormErrors,
  type IncidentFormValues,
} from '../validation';

const FIELDS: (keyof IncidentFormValues)[] = ['title', 'severity', 'mitre_technique', 'description'];
const EMPTY: IncidentFormValues = { title: '', description: '', severity: '', mitre_technique: '' };

function FieldError({ field, error }: { field: string; error: string | undefined }) {
  return error ? (
    <p className="field-error" id={`${field}-error`}>
      {error}
    </p>
  ) : null;
}

export function NewIncidentPage() {
  const { api } = useSession();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const formRef = useRef<HTMLFormElement>(null);
  const [values, setValues] = useState<IncidentFormValues>(EMPTY);
  const [errors, setErrors] = useState<IncidentFormErrors>({});

  const mutation = useMutation({
    mutationFn: () => api.createIncident(toIncidentCreate(values)),
    onSuccess: (incident) => {
      void queryClient.invalidateQueries({ queryKey: ['incidents'] });
      void navigate(`/incidents/${incident.id}`);
    },
    onError: (error) => {
      // Show the API's 422 field errors next to the matching inputs.
      if (isApiError(error) && error.kind === 'validation') {
        const serverErrors: IncidentFormErrors = {};
        for (const field of FIELDS) {
          const msg = error.fieldErrors[field];
          if (msg) serverErrors[field] = `The API rejected this: ${msg}`;
        }
        setErrors(serverErrors);
        focusFirstError(serverErrors);
      }
    },
  });

  function focusFirstError(found: IncidentFormErrors) {
    const first = FIELDS.find((f) => found[f]);
    if (first) formRef.current?.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
  }

  function set(field: keyof IncidentFormValues, value: string) {
    setValues((v) => ({ ...v, [field]: value }));
    if (errors[field]) setErrors((e) => ({ ...e, [field]: undefined }));
  }

  function onSubmit(event: SubmitEvent) {
    event.preventDefault();
    const found = validateIncident(values);
    setErrors(found);
    if (Object.values(found).some(Boolean)) {
      focusFirstError(found);
      return;
    }
    mutation.mutate();
  }

  function fieldProps(field: keyof IncidentFormValues) {
    const error = errors[field];
    return {
      id: field,
      name: field,
      value: values[field],
      'aria-invalid': error ? true : undefined,
      'aria-describedby': error ? `${field}-error` : `${field}-hint`,
    };
  }

  const showGeneralError =
    mutation.isError && !(isApiError(mutation.error) && mutation.error.kind === 'validation');

  return (
    <>
      <PageHeading>New incident</PageHeading>
      <form ref={formRef} className="form panel narrow" onSubmit={onSubmit} noValidate>
        <div className="field">
          <label htmlFor="title">Title</label>
          <input
            {...fieldProps('title')}
            onChange={(e) => {
              set('title', e.target.value);
            }}
          />
          <p className="hint" id="title-hint">
            {LIMITS.title.min} to {LIMITS.title.max} characters.
          </p>
          <FieldError field="title" error={errors.title} />
        </div>
        <div className="field-row">
          <div className="field">
            <label htmlFor="severity">Severity</label>
            <select
              {...fieldProps('severity')}
              onChange={(e) => {
                set('severity', e.target.value);
              }}
            >
              <option value="">Choose...</option>
              {SEVERITIES.map((s) => (
                <option key={s} value={s}>
                  {capitalise(s)}
                </option>
              ))}
            </select>
            <p className="hint" id="severity-hint">
              Required.
            </p>
            <FieldError field="severity" error={errors.severity} />
          </div>
          <div className="field">
            <label htmlFor="mitre_technique">MITRE ATT&amp;CK technique</label>
            <input
              {...fieldProps('mitre_technique')}
              className="mono"
              placeholder="T1059.001"
              autoComplete="off"
              spellCheck={false}
              onChange={(e) => {
                set('mitre_technique', e.target.value);
              }}
            />
            <p className="hint" id="mitre_technique-hint">
              Optional. Format T1234 or T1234.001.
            </p>
            <FieldError field="mitre_technique" error={errors.mitre_technique} />
          </div>
        </div>
        <div className="field">
          <label htmlFor="description">Description</label>
          <textarea
            {...fieldProps('description')}
            rows={8}
            onChange={(e) => {
              set('description', e.target.value);
            }}
          />
          <p className="hint" id="description-hint">
            {values.description.trim().length} / {LIMITS.description.max} characters.
          </p>
          <FieldError field="description" error={errors.description} />
        </div>
        {showGeneralError ? <ErrorBox error={mutation.error} title="Could not create incident" /> : null}
        <div className="form-actions">
          <button type="submit" className="btn btn-primary" disabled={mutation.isPending}>
            {mutation.isPending ? 'Creating...' : 'Create incident'}
          </button>
        </div>
      </form>
    </>
  );
}
