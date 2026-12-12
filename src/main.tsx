import { createRoot } from 'react-dom/client';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import './index.css';

const rootElement = document.getElementById('root');
if (!rootElement) throw new Error('Application root element #root was not found.');
const appRoot: HTMLElement = rootElement;
const root = createRoot(appRoot);

function renderStartupError(target: HTMLElement, error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  const panel = document.createElement('main');
  panel.style.cssText = 'min-height:100vh;padding:24px;display:flex;align-items:center;justify-content:center;background:#0b1020;color:#f8fafc;font-family:system-ui,sans-serif;';
  const content = document.createElement('section');
  content.style.cssText = 'width:min(100%,720px);padding:24px;border:1px solid #475569;border-radius:16px;background:#111827;';
  const title = document.createElement('h1');
  title.textContent = 'Reality Villa could not start';
  title.style.cssText = 'font-size:22px;font-weight:700;margin:0 0 12px;';
  const detail = document.createElement('pre');
  detail.textContent = message;
  detail.style.cssText = 'white-space:pre-wrap;overflow-wrap:anywhere;font-size:13px;color:#fecaca;margin:0;';
  const reload = document.createElement('button');
  reload.type = 'button';
  reload.textContent = 'Reload';
  reload.style.cssText = 'margin-top:20px;padding:10px 16px;border:0;border-radius:8px;background:#f59e0b;color:#111827;font-weight:700;';
  reload.addEventListener('click', () => window.location.reload());
  content.append(title, detail, reload);
  panel.append(content);
  target.replaceChildren(panel);
  console.error('[Reality Villa startup]', error);
}

window.addEventListener('error', (event) => console.error('[Reality Villa window error]', event.error || event.message));
window.addEventListener('unhandledrejection', (event) => console.error('[Reality Villa unhandled rejection]', event.reason));

async function bootstrap() {
  try {
    const { default: App } = await import('./App.tsx');
    root.render(<ErrorBoundary><App /></ErrorBoundary>);
  } catch (error) {
    renderStartupError(appRoot, error);
  }
}
void bootstrap();
