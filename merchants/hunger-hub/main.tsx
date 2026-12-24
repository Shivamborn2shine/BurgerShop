import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { MotionConfig } from 'framer-motion';
import App from './app/App';
import { I18nProvider } from './i18n/I18n';
import { TrayProvider } from './lib/tray';
import './styles/index.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <BrowserRouter>
      <MotionConfig reducedMotion="user">
        <I18nProvider>
          <TrayProvider>
            <App />
          </TrayProvider>
        </I18nProvider>
      </MotionConfig>
    </BrowserRouter>
  </React.StrictMode>,
);
