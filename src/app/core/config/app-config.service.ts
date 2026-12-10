import { Injectable, signal } from '@angular/core';

interface RuntimeConfigWindow extends Window {
  __REQWISE_CONFIG__?: {
    apiUrl?: string;
  };
}

const INSPECT_REPO_STORAGE_KEY = 'reqwise.inspectRepo';

@Injectable({
  providedIn: 'root'
})
export class AppConfigService {
  readonly inspectWorkspaceEnabled = signal<boolean>(this.readInspectRepoFlag());

  getApiUrl(): string {
    if (typeof window !== 'undefined') {
      const runtimeUrl = (window as RuntimeConfigWindow).__REQWISE_CONFIG__?.apiUrl;
      if (typeof runtimeUrl === 'string' && runtimeUrl.trim()) {
        return runtimeUrl.trim();
      }
    }
    return '/api/chat';
  }

  getApiOrigin(): string {
    const endpoint = this.getApiUrl();
    if (typeof window === 'undefined') return 'http://127.0.0.1:3000';
    return new URL(endpoint, window.location.origin).origin;
  }

  resolveApiPath(path: string): string {
    const normalized = path.startsWith('/') ? path : `/${path}`;
    if (typeof window === 'undefined') return normalized;
    return new URL(normalized, this.getApiOrigin()).toString();
  }

  setInspectWorkspace(enabled: boolean): void {
    this.inspectWorkspaceEnabled.set(enabled);
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(INSPECT_REPO_STORAGE_KEY, String(enabled));
    }
  }

  // Compatibility shims so app.ts and settings-drawer keep working without asking for provider keys
  getProvider(): string {
    return 'local';
  }

  setProvider(_provider: string): void {}

  getModel(_provider?: string): string {
    return 'reqwise-agent';
  }

  setModel(_model: string, _provider?: string): void {}

  getApiKey(): string {
    return 'reqwise-agent';
  }

  setApiKey(_key: string): void {}

  clearApiPreferences(): void {}

  hasValidConfiguration(): boolean {
    return true;
  }

  private readInspectRepoFlag(): boolean {
    if (typeof localStorage === 'undefined') return true;
    const saved = localStorage.getItem(INSPECT_REPO_STORAGE_KEY);
    return saved === null ? true : saved === 'true';
  }

  readonly personalApiKey = signal<string>(
  typeof sessionStorage !== 'undefined' ? sessionStorage.getItem('reqwise_personal_api_key') ?? '' : ''
);

setPersonalApiKey(key: string): void {
  const clean = key.trim();
  this.personalApiKey.set(clean);
  if (typeof sessionStorage !== 'undefined') {
    if (clean) sessionStorage.setItem('reqwise_personal_api_key', clean);
    else sessionStorage.removeItem('reqwise_personal_api_key');
  }
}
}