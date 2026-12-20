import { describe, expect, it, vi } from 'vitest';
import { handleBackButton, registerAndroidBackButton } from '../services/androidBackButton';

const fakeApp = () => {
  let listener;
  return {
    addListener: vi.fn(async (event, cb) => {
      listener = cb;
      return { remove: vi.fn() };
    }),
    minimizeApp: vi.fn(),
    press: (canGoBack) => listener({ canGoBack }),
  };
};

describe('handleBackButton', () => {
  it('goes back to the previous screen when there is history', () => {
    const app = fakeApp();
    const history = { back: vi.fn() };
    handleBackButton({ canGoBack: true }, { app, history });
    expect(history.back).toHaveBeenCalledTimes(1);
    expect(app.minimizeApp).not.toHaveBeenCalled();
  });

  it('minimizes instead of closing on the first screen, keeping the GPS service alive', () => {
    const app = fakeApp();
    const history = { back: vi.fn() };
    handleBackButton({ canGoBack: false }, { app, history });
    expect(app.minimizeApp).toHaveBeenCalledTimes(1);
    expect(history.back).not.toHaveBeenCalled();
  });
});

describe('registerAndroidBackButton', () => {
  const capacitor = (native) => ({ isNativePlatform: () => native });

  it('does nothing in the browser', async () => {
    const app = fakeApp();
    expect(await registerAndroidBackButton({ capacitor: capacitor(false), app })).toBeNull();
    expect(app.addListener).not.toHaveBeenCalled();
  });

  it('listens to the Android back button inside the app', async () => {
    const app = fakeApp();
    const history = { back: vi.fn() };
    const handle = await registerAndroidBackButton({ capacitor: capacitor(true), app, history });
    expect(app.addListener).toHaveBeenCalledWith('backButton', expect.any(Function));
    app.press(true);
    expect(history.back).toHaveBeenCalledTimes(1);
    expect(handle).toHaveProperty('remove');
  });
});
