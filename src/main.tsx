import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './platform/App';
import { initAudio } from './platform/audio';
import { startPwa } from './platform/pwa';
import './styles.css';

startPwa();
initAudio();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
