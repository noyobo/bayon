import React from 'react';
import ReactDOM from 'react-dom/client';
import './core/logger';
import '@fontsource/jetbrains-mono/400.css';
import '@fontsource/jetbrains-mono/500.css';
import './app/globals.css';
import { App } from './app/App';
import { bootTheme } from './app/bootTheme';

bootTheme();

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
