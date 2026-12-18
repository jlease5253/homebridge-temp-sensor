/**
 * Pull a Celsius reading from a Mocreo payload.
 * Supports `{ temperature }`, `{ data: { temperature } }`, `{ data: [{ temperature }] }`,
 * `{ data: { samples: [{ temperature }] } }`,
 * and `{ data: { records: [{ time, data: { tm } }] } }` (`tm` in hundredths of a degree).
 */
export declare function extractTemperature(payload: unknown): number | undefined;
export declare function buildPollRequest(apiUrl: string, nodeId: string, limit: number): {
    url: string;
    params: Record<string, string | number>;
};
