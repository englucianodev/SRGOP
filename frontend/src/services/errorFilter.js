// Requests that send credentials: their 401 is an answer to the user, never a stale session.
const CREDENTIAL_PATHS = ['/auth/login', '/auth/register'];

const isCredentialRequest = (url = '') => {
  const path = url.split('?')[0];
  return CREDENTIAL_PATHS.some((p) => path.endsWith(p));
};

/**
 * After logout, requests still in flight from the old session come back 401; those are hidden.
 * A refused login or registration is not one of them and must reach the screen.
 * @param {{ status?: number, url?: string }} detail
 * @param {boolean} loggedOut
 * @returns {boolean}
 */
export const isStaleSessionError = (detail, loggedOut) =>
  detail?.status === 401 && loggedOut && !isCredentialRequest(detail.url);
