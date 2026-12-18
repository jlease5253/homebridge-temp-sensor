/**
 * Pull a Celsius reading from a Mocreo payload.
 * Supports `{ temperature }`, `{ data: { temperature } }`, `{ data: [{ temperature }] }`,
 * and `{ data: { samples: [{ temperature }] } }`.
 */
export declare function extractTemperature(payload: unknown): number | undefined;
export declare function buildPollRequest(apiUrl: string, nodeId: string, limit: number): {
    url: string;
    params: Record<string, string | number>;
};
