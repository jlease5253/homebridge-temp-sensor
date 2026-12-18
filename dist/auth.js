import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import axios from 'axios';
export const DEFAULT_AUTH_BASE = 'https://api.sync-sign.com/v2';
const PROVIDER = 'mocreo';
const REFRESH_AT_LIFETIME_RATIO = 0.8;
const FALLBACK_ACCESS_MS = 50 * 60 * 1000;
const AUTH_REQUEST_TIMEOUT_MS = 15_000;
export function authBaseFromApiUrl(apiUrl) {
    const trimmed = apiUrl.trim();
    const match = trimmed.match(/^(https?:\/\/[^/]+\/v2)/i);
    return match ? match[1].replace(/\/$/, '') : DEFAULT_AUTH_BASE;
}
function asExpiryMs(value) {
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
function tokenFields(record) {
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
export function parseAuthPayload(payload, issuedAt) {
    if (payload == null || typeof payload !== 'object' || Array.isArray(payload)) {
        return undefined;
    }
    const root = payload;
    const fromRoot = tokenFields(root);
    if (fromRoot) {
        return { ...fromRoot, issuedAt };
    }
    if (root.data && typeof root.data === 'object' && !Array.isArray(root.data)) {
        const fromData = tokenFields(root.data);
        if (fromData) {
            return { ...fromData, issuedAt };
        }
    }
    return undefined;
}
export function isAccessTokenFresh(tokens, now) {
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
    log;
    username;
    password;
    authBase;
    tokens;
    inFlight;
    filePath;
    userKey;
    constructor(log, storagePath, username, password, authBase) {
        this.log = log;
        this.username = username;
        this.password = password;
        this.authBase = authBase;
        this.userKey = username.trim().toLowerCase();
        this.filePath = join(storagePath, 'homebridge-temp-sensor-auth.json');
        this.tokens = this.readStore()[this.userKey];
    }
    getAccessToken() {
        if (this.inFlight) {
            return this.inFlight;
        }
        this.inFlight = this.resolveToken().finally(() => {
            this.inFlight = undefined;
        });
        return this.inFlight;
    }
    invalidateAndRefresh() {
        this.tokens = this.tokens
            ? { ...this.tokens, issuedAt: 0, accessTokenExpiresAt: 0 }
            : undefined;
        return this.getAccessToken();
    }
    async resolveToken() {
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
    async login() {
        return this.postTokens(`${this.authBase}/oauth/token`, { username: this.username, password: this.password, provider: PROVIDER }, 'login');
    }
    async refresh(refreshToken) {
        return this.postTokens(`${this.authBase}/oauth/token/refresh`, { refreshToken, provider: PROVIDER }, 'refresh');
    }
    async postTokens(url, body, action) {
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
        }
        catch (error) {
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
    persist(tokens) {
        this.tokens = tokens;
        try {
            const store = this.readStore();
            store[this.userKey] = tokens;
            mkdirSync(dirname(this.filePath), { recursive: true });
            writeFileSync(this.filePath, `${JSON.stringify({ byUser: store }, null, 2)}\n`, { mode: 0o600 });
        }
        catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            this.log.warn(`Could not save Mocreo tokens; using them in memory until restart: ${message}`);
        }
    }
    readStore() {
        if (!existsSync(this.filePath)) {
            return {};
        }
        try {
            const parsed = JSON.parse(readFileSync(this.filePath, 'utf8'));
            if (parsed && typeof parsed === 'object' && parsed.byUser && typeof parsed.byUser === 'object') {
                return parsed.byUser;
            }
        }
        catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            this.log.warn(`Could not read saved Mocreo tokens: ${message}`);
        }
        return {};
    }
}
//# sourceMappingURL=auth.js.map