// In the demo build the mock API (an MSW service worker) is only loaded when
// the first request is made, so the login page paints and becomes interactive
// without parsing the mock code. In a normal build no starter is set.
let starter: (() => Promise<unknown>) | null = null;
let ready: Promise<unknown> | null = null;

export function setApiStarter(start: () => Promise<unknown>): void {
  starter = start;
  ready = null;
}

export function apiReady(): Promise<unknown> {
  ready ??= starter ? starter() : Promise.resolve();
  return ready;
}
