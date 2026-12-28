import { createRoot } from 'react-dom/client';
import '@retroprism/launcher-core/styles.css';
import '@retroprism/launcher-core/desktop.css';
import './app.css';
import { App } from './App';

createRoot(document.getElementById('root')!).render(<App />);
