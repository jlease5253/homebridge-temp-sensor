function asNumber(value: unknown): number | undefined {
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

function fromRecord(record: Record<string, unknown>): number | undefined {
  const keys = ['temperature', 'temp', 'temperatureC', 'currentTemperature', 'value'];
  for (const key of keys) {
    const parsed = asNumber(record[key]);
    if (parsed !== undefined) {
      return parsed;
    }
  }

  return undefined;
}

function fromArray(items: unknown[]): number | undefined {
  const first = items[0];
  if (first && typeof first === 'object' && !Array.isArray(first)) {
    return fromRecord(first as Record<string, unknown>);
  }

  return undefined;
}

/**
 * Pull a Celsius temperature from a Mocreo / generic JSON payload.
 * Handles `{ temperature }`, `{ data: { temperature } }`, and sample lists.
 */
export function extractTemperature(payload: unknown): number | undefined {
  if (payload == null) {
    return undefined;
  }

  const direct = asNumber(payload);
  if (direct !== undefined) {
    return direct;
  }

  if (Array.isArray(payload)) {
    return fromArray(payload);
  }

  if (typeof payload !== 'object') {
    return undefined;
  }

  const root = payload as Record<string, unknown>;
  const fromRoot = fromRecord(root);
  if (fromRoot !== undefined) {
    return fromRoot;
  }

  const data = root.data;
  if (Array.isArray(data)) {
    return fromArray(data);
  }

  if (data && typeof data === 'object') {
    const dataRecord = data as Record<string, unknown>;
    const fromData = fromRecord(dataRecord);
    if (fromData !== undefined) {
      return fromData;
    }

    for (const nestedKey of ['samples', 'list', 'records', 'items']) {
      const nested = dataRecord[nestedKey];
      if (Array.isArray(nested)) {
        const fromNested = fromArray(nested);
        if (fromNested !== undefined) {
          return fromNested;
        }
      }
    }
  }

  return undefined;
}

export function buildPollRequest(
  apiUrl: string,
  nodeId: string,
  limit: number,
): { url: string; params: Record<string, string | number> } {
  const trimmed = apiUrl.trim();
  const encodedNodeId = encodeURIComponent(nodeId);

  if (trimmed.includes('{nodeId}') || trimmed.includes('{node_id}')) {
    return {
      url: trimmed.replaceAll('{nodeId}', encodedNodeId).replaceAll('{node_id}', encodedNodeId),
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
