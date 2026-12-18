function asNumber(value) {
    if (typeof value === 'number' && Number.isFinite(value)) {
        return value;
    }
    if (typeof value === 'string' && value.trim() !== '') {
        const parsed = Number(value);
        if (Number.isFinite(parsed)) {
            return parsed;
        }
    }
    return undefined;
}
function temperatureFromRecord(record) {
    return asNumber(record.temperature);
}
function temperatureFromList(items) {
    const first = items[0];
    if (first && typeof first === 'object' && !Array.isArray(first)) {
        return temperatureFromRecord(first);
    }
    return undefined;
}
/**
 * Pull a Celsius reading from a Mocreo payload.
 * Supports `{ temperature }`, `{ data: { temperature } }`, `{ data: [{ temperature }] }`,
 * and `{ data: { samples: [{ temperature }] } }`.
 */
export function extractTemperature(payload) {
    if (payload == null || typeof payload !== 'object' || Array.isArray(payload)) {
        return undefined;
    }
    const root = payload;
    const fromRoot = temperatureFromRecord(root);
    if (fromRoot !== undefined) {
        return fromRoot;
    }
    const data = root.data;
    if (Array.isArray(data)) {
        return temperatureFromList(data);
    }
    if (data && typeof data === 'object') {
        const dataRecord = data;
        const fromData = temperatureFromRecord(dataRecord);
        if (fromData !== undefined) {
            return fromData;
        }
        if (Array.isArray(dataRecord.samples)) {
            return temperatureFromList(dataRecord.samples);
        }
    }
    return undefined;
}
export function buildPollRequest(apiUrl, nodeId, limit) {
    const trimmed = apiUrl.trim();
    const encodedNodeId = encodeURIComponent(nodeId);
    if (trimmed.includes('{nodeId}')) {
        return {
            url: trimmed.replaceAll('{nodeId}', encodedNodeId),
            params: { limit },
        };
    }
    if (/\/nodes\/[^/]+\/samples\/?$/i.test(trimmed)) {
        return { url: trimmed, params: { limit } };
    }
    if (/\/v2\/?$/i.test(trimmed)) {
        const base = trimmed.replace(/\/$/, '');
        return {
            url: `${base}/nodes/${encodedNodeId}/samples`,
            params: { limit },
        };
    }
    return {
        url: trimmed,
        params: {
            node_id: nodeId,
            limit,
        },
    };
}
//# sourceMappingURL=temperature.js.map