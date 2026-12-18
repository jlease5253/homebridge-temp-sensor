import { Logging } from 'homebridge';
export declare const DEFAULT_AUTH_BASE = "https://api.sync-sign.com/v2";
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
export declare function authBaseFromApiUrl(apiUrl: string): string;
/** Parse a Mocreo login/refresh JSON body. Never returns the input object as-is. */
export declare function parseAuthPayload(payload: unknown, issuedAt: number): MocreoTokens | undefined;
export declare function isAccessTokenFresh(tokens: MocreoTokens, now: number): boolean;
export declare class MocreoAuth {
    private readonly log;
    private readonly username;
    private readonly password;
    private readonly authBase;
    private tokens?;
    private inFlight?;
    private readonly filePath;
    private readonly userKey;
    constructor(log: Logging, storagePath: string, username: string, password: string, authBase: string);
    getAccessToken(): Promise<string | undefined>;
    invalidateAndRefresh(): Promise<string | undefined>;
    private resolveToken;
    private login;
    private refresh;
    private postTokens;
    private persist;
    private readStore;
}
