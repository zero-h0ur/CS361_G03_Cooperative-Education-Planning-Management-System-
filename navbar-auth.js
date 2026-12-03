import { createAmplifyAuthClient } from './src/frontend/auth/amplify-client.js';
import { createSessionClient } from './src/frontend/auth/session-client.js';
import { publishLogout } from './src/frontend/auth/auth-storage.js';
import {
  clearTuAuthStorage,
  getTuAccessToken,
  isTuAuthActive
} from './src/frontend/auth/tu-browser-session.js';
import { createPublicNavbar } from './src/frontend/public-navbar.js';
import { createDirectoryClient } from './src/frontend/directory-client.js';
import { createStudentProfileClient } from './src/frontend/student/profile-client.js';

// Separate, bundled public entry point; public content never requires authentication.
const container = document.querySelector('.auth-buttons');
let directoryAuth = null;
const isTuAuth = () => isTuAuthActive(window);
if (container) {
  try {
    const config = window.CO_ED_CONFIG || {};
    const authClient = createAmplifyAuthClient({ config: config.auth });
    const getAccessToken = async (options) => {
      const tuToken = getTuAccessToken(window);
      if (tuToken) return tuToken;
      return authClient.getAccessToken(options);
    };
    const tuProxyBaseUrl = `${String(config.apiBaseUrl || '').replace(/\/$/, '')}/api/tu-proxy`;
    const baseSessionClient = createSessionClient({ apiBaseUrl: config.apiBaseUrl, getAccessToken });
    const tuSessionClient = createSessionClient({ apiBaseUrl: tuProxyBaseUrl, getAccessToken });
    const sessionClient = {
      loadSession: (options) => (isTuAuth() ? tuSessionClient : baseSessionClient).loadSession(options)
    };
    const baseProfileClient = createStudentProfileClient({ apiBaseUrl: config.apiBaseUrl, getAccessToken });
    const tuProfileClient = createStudentProfileClient({ apiBaseUrl: tuProxyBaseUrl, getAccessToken });
    const profileClient = {
      getOwnProfile: (options) => (isTuAuth() ? tuProfileClient : baseProfileClient).getOwnProfile(options)
    };
    const navbarAuthClient = {
      getAccessToken,
      getDisplayIdentity: () => (isTuAuth() ? null : authClient.getDisplayIdentity?.()),
      invalidateLocalSession: async () => {
        clearTuAuthStorage(window);
        await authClient.invalidateLocalSession?.();
      },
      logout: async () => {
        const wasTu = isTuAuth();
        clearTuAuthStorage(window);
        if (wasTu) {
          publishLogout(window);
          await authClient.invalidateLocalSession?.();
          return { localOnly: true };
        }
        return authClient.logout();
      }
    };
    directoryAuth = navbarAuthClient;
    createPublicNavbar({ container, authClient: navbarAuthClient, sessionClient, profileClient }).start();
  } catch {
    // Missing configuration keeps the anonymous login link, never a mock role.
  }
}
if (window.CO_ED_CONFIG?.apiBaseUrl) {
  window.CO_ED_DIRECTORY_API = createDirectoryClient({
    apiBaseUrl: window.CO_ED_CONFIG.apiBaseUrl,
    getAccessToken: directoryAuth?.getAccessToken,
    isTuAuth
  });
  window.dispatchEvent(new Event('coed:directory-ready'));
}
