import axios, { AxiosInstance } from 'axios';
import { getAPIBaseURL, isLegacyBackendEnabled } from './config';

class RPApi {
  private client: AxiosInstance;

  constructor() {
    this.client = axios.create({
      withCredentials: true,
      headers: {
        'Content-Type': 'application/json',
      },
    });
  }

  private getBaseURL() {
    return getAPIBaseURL();
  }

  private getCachedUser() {
    if (typeof window === 'undefined') return null;
    try {
      const isLoggedOut = localStorage.getItem('isLougOutManual') === 'true';
      const token = localStorage.getItem('token');
      if (!token || isLoggedOut) return null;
      const raw = localStorage.getItem('user');
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return parsed && parsed.id ? parsed : null;
    } catch {
      return null;
    }
  }

  async getCurrentUser() {
    if (typeof window !== 'undefined') {
      const isLoggedOut = localStorage.getItem('isLougOutManual') === 'true';
      const token = localStorage.getItem('token');
      if (!token || isLoggedOut) {
        return null;
      }
      if (!isLegacyBackendEnabled() || token.startsWith('hs_')) {
        return this.getCachedUser();
      }
    }

    try {
      const response = await this.client.get(
        `${this.getBaseURL()}/api/v1/auth/me`
      );
      // Validate response has expected user data structure
      if (response.data && response.data.id) {
        return response.data;
      }
      // If response doesn't look like user data (e.g., {"Message": null} from cold start)
      return this.getCachedUser();
    } catch (error: any) {
      if (error.response?.status === 401) {
        return null;
      }
      // For 404/5xx errors or network errors when standalone backend is unavailable, fall back cleanly
      if (
        error.response?.status === 404 ||
        error.response?.status >= 500 ||
        error.code === 'ECONNREFUSED' ||
        error.code === 'ERR_NETWORK'
      ) {
        return this.getCachedUser();
      }
      throw new Error(
        error.response?.data?.detail || 'Failed to get user info'
      );
    }
  }

  async login() {
    try {
      const response = await this.client.get(
        `${this.getBaseURL()}/api/v1/auth/login`
      );
      // The backend will redirect to OIDC provider
      // SSO will work via cookies automatically
      window.location.href = response.data.redirect_url;
    } catch (error: any) {
      throw new Error(
        error.response?.data?.detail || 'Failed to initiate login'
      );
    }
  }

  async logout() {
    try {
      const response = await this.client.get(
        `${this.getBaseURL()}/api/v1/auth/logout`
      );
      // The backend will redirect to OIDC provider logout
      window.location.href = response.data.redirect_url;
    } catch (error: any) {
      throw new Error(error.response?.data?.detail || 'Failed to logout');
    }
  }
}

export const authApi = new RPApi();