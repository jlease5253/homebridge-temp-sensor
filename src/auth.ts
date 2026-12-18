import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import axios from 'axios';
import { Logging } from 'homebridge';

export const DEFAULT_AUTH_BASE = 'https://api.sync-sign.com/v2';
const PROVIDER = 'mocreo';
const REFRESH_AT_LIFETIME_RATIO = 0.8;
const FALLBACK_ACCESS_MS = 50 * 60 * 1000;
const AUTH_REQUEST_TIMEOUT_MS = 15_000;

export interface MocreoTokens {
  accessToken: string;
  refreshToken: string;
  accessTokenExpiresAt?: number;
  refreshTokenExpiresAt?: number;
  issuedAt: number;
}

export interface AuthFile {
  byUser: Record<string, MocreoTokens>;
}

export function authBaseFromApiUrl(apiUrl: string): string {
  const trimmed = apiUrl.trim();
  const match = trimmed.match(/^(https?:\/\/[^/]+\/v2)/i);
  return match ? match[1].replace(/\/$/, '') : DEFAULT_AUTH_BASE;
}

function asExpiryMs(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value < 1e12 ? value * 1000 : value;
  }

  if (typeof value === 'string' && value.trim() !== '') {
    const parsedDate = Date.parse(value);
    if (!Number.isNaN(parsedDate)) {
      return parsedDate;
    }

    const parsedNumber = Number(value);
    if (Number.isFinite(parsedNumber)) {
      return parsedNumber < 1e12 ? parsedNumber * 1000 : parsedNumber;
    }
  }

  return undefined;
}

function tokenFields(record: Record<string, unknown>): Omit<MocreoTokens, 'issuedAt'> | undefined {
  const accessToken = typeof record.accessToken === 'string' ? record.accessToken : undefined;
  const refreshToken = typeof record.refreshToken === 'string' ? record.refreshToken : undefined;
  if (!accessToken || !refreshToken) {
    return undefined;
  }

  return {
    accessToken,
    refreshToken,
    accessTokenExpiresAt: asExpiryMs(record.accessTokenExpiresAt),
    refreshTokenExpiresAt: asExpiryMs(record.refreshTokenExpiresAt),
  };
}

/** Parse a Mocreo login/refresh JSON body. Never returns the input object as-is. */
export function parseAuthPayload(payload: unknown, issuedAt: number): MocreoTokens | undefined {
  if (payload == null || typeof payload !== 'object' || Array.isArray(payload)) {
    return undefined;
  }

  const root = payload as Record<string, unknown>;
  const fromRoot = tokenFields(root);
  if (fromRoot) {
    return { ...fromRoot, issuedAt };
  }

  if (root.data && typeof root.data === 'object' && !Array.isArray(root.data)) {
    const fromData = tokenFields(root.data as Record<string, unknown>);
    if (fromData) {
      return { ...fromData, issuedAt };
    }
  }

  return undefined;
}

export function isAccessTokenFresh(tokens: MocreoTokens, now: number): boolean {
  if (tokens.accessTokenExpiresAt != null) {
    const lifetime = tokens.accessTokenExpiresAt - tokens.issuedAt;
    if (lifetime <= 0) {
      return now < tokens.accessTokenExpiresAt;
    }

    return now < tokens.issuedAt + lifetime * REFRESH_AT_LIFETIME_RATIO;
  }

  return now - tokens.issuedAt < FALLBACK_ACCESS_MS;
}

export class MocreoAuth {
  private tokens?: MocreoTokens;
  private inFlight?: Promise<string | undefined>;
  private readonly filePath: string;
  private readonly userKey: string;

  constructor(
    private readonly log: Logging,
    storagePath: string,
    private readonly username: string,
    private readonly password: string,
    private readonly authBase: string,
  ) {
    this.userKey = username.trim().toLowerCase();
    this.filePath = join(storagePath, 'homebridge-temp-sensor-auth.json');
    this.tokens = this.readStore()[this.userKey];
  }

  getAccessToken(): Promise<string | undefined> {
    if (this.inFlight) {
      return this.inFlight;
    }

    this.inFlight = this.resolveToken().finally(() => {
      this.inFlight = undefined;
    });
    return this.inFlight;
  }

  invalidateAndRefresh(): Promise<string | undefined> {
    this.tokens = this.tokens
      ? { ...this.tokens, issuedAt: 0, accessTokenExpiresAt: 0 }
      : undefined;
    return this.getAccessToken();
  }

  private async resolveToken(): Promise<string | undefined> {
    const now = Date.now();
    if (this.tokens && isAccessTokenFresh(this.tokens, now)) {
      return this.tokens.accessToken;
    }

    if (this.tokens?.refreshToken) {
      const refreshed = await this.refresh(this.tokens.refreshToken);
      if (refreshed) {
        return refreshed.accessToken;
      }
    }

    if (!this.username || !this.password) {
      this.log.error('Missing Mocreo username or password; cannot refresh the API token.');
      return undefined;
    }

    const loggedIn = await this.login();
    return loggedIn?.accessToken;
  }

  private async login(): Promise<MocreoTokens | undefined> {
    return this.postTokens(
      `${this.authBase}/oauth/token`,
      { username: this.username, password: this.password, provider: PROVIDER },
      'login',
    );
  }

  private async refresh(refreshToken: string): Promise<MocreoTokens | undefined> {
    return this.postTokens(
      `${this.authBase}/oauth/token/refresh`,
      { refreshToken, provider: PROVIDER },
      'refresh',
    );
  }

  private async postTokens(
    url: string,
    body: Record<string, string>,
    action: 'login' | 'refresh',
  ): Promise<MocreoTokens | undefined> {
    try {
      const response = await axios.post(url, body, { timeout: AUTH_REQUEST_TIMEOUT_MS });
      const tokens = parseAuthPayload(response.data, Date.now());
      if (!tokens) {
        this.log.error(`Mocreo ${action} returned no accessToken/refreshToken`);
        return undefined;
      }

      this.persist(tokens);
      this.log.info(`Mocreo token ${action} succeeded`);
      return tokens;
    } catch (error) {
      if (axios.isAxiosError(error)) {
        const status = error.response?.status ?? 'no status';
        this.log.error(`Mocreo ${action} failed: ${error.message} (${status})`);
        return undefined;
      }

      const message = error instanceof Error ? error.message : String(error);
      this.log.error(`Mocreo ${action} failed: ${message}`);
      return undefined;
    }
  }

  private persist(tokens: MocreoTokens): void {
    this.tokens = tokens;
    try {
      const store = this.readStore();
      store[this.userKey] = tokens;
      mkdirSync(dirname(this.filePath), { recursive: true });
      writeFileSync(this.filePath, `${JSON.stringify({ byUser: store }, null, 2)}\n`, { mode: 0o600 });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.log.warn(`Could not save Mocreo tokens; using them in memory until restart: ${message}`);
    }
  }

  private readStore(): Record<string, MocreoTokens> {
    if (!existsSync(this.filePath)) {
      return {};
    }

    try {
      const parsed = JSON.parse(readFileSync(this.filePath, 'utf8')) as AuthFile;
      if (parsed && typeof parsed === 'object' && parsed.byUser && typeof parsed.byUser === 'object') {
        return parsed.byUser;
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.log.warn(`Could not read saved Mocreo tokens: ${message}`);
    }

    return {};
  }
}
