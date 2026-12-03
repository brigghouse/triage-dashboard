import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { setApiStarter } from './api/ready';
import './styles.css';

function start() {
  // Demo builds mock the API in the browser with MSW. In a normal build this
  // branch is removed at compile time and no mock code ships.
  if (import.meta.env.VITE_DEMO_MODE === 'true') {
    setApiStarter(() => import('./mocks/browser').then(({ startDemoWorker }) => startDemoWorker()));
  }
  const root = document.getElementById('root');
  if (!root) throw new Error('missing #root');
  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}

start();
