import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';

// Without a listener, the Android back button closed the whole app (found in
// the real-device test of 20/12/2026). Going back in the router history keeps
// the officer in the app; on the first screen the app is only minimized, so
// the foreground GPS service and the live connection keep running.

/**
 * @param {{ canGoBack: boolean }} event
 * @param {{ app: { minimizeApp: () => unknown }, history: { back: () => void } }} deps
 */
export function handleBackButton({ canGoBack }, { app, history }) {
  if (canGoBack) {
    history.back();
    return;
  }
  app.minimizeApp();
}

/**
 * Registers the handler only inside the native Android app.
 * @returns {Promise<{ remove: () => unknown } | null>}
 */
export async function registerAndroidBackButton({
  capacitor = Capacitor,
  app = App,
  history = window.history,
} = {}) {
  if (!capacitor.isNativePlatform()) return null;
  return app.addListener('backButton', (event) => handleBackButton(event, { app, history }));
}
