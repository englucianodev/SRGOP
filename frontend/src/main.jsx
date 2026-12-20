import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { AppProvider } from './context/AppContext';
import ErrorBoundary from './components/ErrorBoundary';
import App from './App';
import AppInstallation from './components/AppInstallation';
import { registerAndroidBackButton } from './services/androidBackButton';
import './styles.css';
import 'leaflet/dist/leaflet.css';
import './situation-room.css';
import './theme.css';

registerAndroidBackButton().catch(() => {
  // Without the plugin the Android default (close the app) still applies.
});
createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ErrorBoundary>
      <AppInstallation />
      <BrowserRouter>
        <AppProvider>
          <App />
        </AppProvider>
      </BrowserRouter>
    </ErrorBoundary>
  </React.StrictMode>,
);
