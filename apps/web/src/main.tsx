import { MotionConfig } from 'framer-motion';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './index.css';
import { unlock } from './lib/sound';

addEventListener('pointerdown', unlock, { passive: true });
addEventListener('keydown', unlock);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <MotionConfig reducedMotion="user">
      <App />
    </MotionConfig>
  </StrictMode>,
);

// The service worker makes the installed app open without a connection.
if (__ONLINE__ && import.meta.env.PROD) void import('./pwa').then((m) => m.register());
