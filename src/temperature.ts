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

function temperatureFromRecord(record: Record<string, unknown>): number | undefined {
  return asNumber(record.temperature);
}

function temperatureFromList(items: unknown[]): number | undefined {
  const first = items[0];
  if (first && typeof first === 'object' && !Array.isArray(first)) {
    return temperatureFromRecord(first as Record<string, unknown>);
  }

  return undefined;
}

/** Epoch number, numeric string, or ISO date string; `-Infinity` when unreadable. */
function recordTime(value: unknown): number {
  const numeric = asNumber(value);
  if (numeric !== undefined) {
    return numeric;
  }

  if (typeof value === 'string') {
    const parsed = Date.parse(value);
    if (Number.isFinite(parsed)) {
      return parsed;
    }
  }

  return -Infinity;
}

/**
 * Read the newest entry of a Mocreo v2 samples list:
 * `[{ time, data: { tm } }]`, where `tm` is hundredths of a degree Celsius.
 */
function temperatureFromRecords(records: unknown[]): number | undefined {
  let newestTime = -Infinity;
  let newest: number | undefined;

  for (const record of records) {
    if (!record || typeof record !== 'object' || Array.isArray(record)) {
      continue;
    }

    const entry = record as Record<string, unknown>;
    const sample = entry.data;
    if (!sample || typeof sample !== 'object' || Array.isArray(sample)) {
      continue;
    }

    const hundredths = asNumber((sample as Record<string, unknown>).tm);
    if (hundredths === undefined) {
      continue;
    }

    const time = recordTime(entry.time);
    if (newest === undefined || time > newestTime) {
      newestTime = time;
      newest = hundredths / 100;
    }
  }

  return newest;
}

/**
 * Pull a Celsius reading from a Mocreo payload.
 * Supports `{ temperature }`, `{ data: { temperature } }`, `{ data: [{ temperature }] }`,
 * `{ data: { samples: [{ temperature }] } }`,
 * and `{ data: { records: [{ time, data: { tm } }] } }` (`tm` in hundredths of a degree).
 */
export function extractTemperature(payload: unknown): number | undefined {
  if (payload == null || typeof payload !== 'object' || Array.isArray(payload)) {
    return undefined;
  }

  const root = payload as Record<string, unknown>;
  const fromRoot = temperatureFromRecord(root);
  if (fromRoot !== undefined) {
    return fromRoot;
  }

  const data = root.data;
  if (Array.isArray(data)) {
    return temperatureFromList(data);
  }

  if (data && typeof data === 'object') {
    const dataRecord = data as Record<string, unknown>;
    const fromData = temperatureFromRecord(dataRecord);
    if (fromData !== undefined) {
      return fromData;
    }

    if (Array.isArray(dataRecord.samples)) {
      return temperatureFromList(dataRecord.samples);
    }

    if (Array.isArray(dataRecord.records)) {
      return temperatureFromRecords(dataRecord.records);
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
