import assert from 'node:assert/strict';
import { extractTemperature, buildPollRequest } from '../dist/temperature.js';

assert.equal(extractTemperature({ temperature: 21.5 }), 21.5);
assert.equal(extractTemperature({ data: { temperature: '18.2' } }), 18.2);
assert.equal(extractTemperature({ data: [{ temperature: 7 }] }), 7);
assert.equal(
  extractTemperature({ code: 0, data: { samples: [{ temperature: 22.1 }] } }),
  22.1,
);
assert.equal(
  extractTemperature({
    code: 200,
    data: { records: [{ time: 1797611573, data: { tm: -2062 } }] },
    requestId: 'r1',
  }),
  -20.62,
);
assert.equal(
  extractTemperature({
    data: {
      records: [
        { time: 100, data: { tm: 2100 } },
        { time: 300, data: { tm: 2350 } },
        { time: 200, data: { hm: 4500 } },
      ],
    },
  }),
  23.5,
);
assert.equal(
  extractTemperature({
    data: {
      records: [
        { time: '2026-12-18T10:00:00Z', data: { tm: 100 } },
        { time: '2026-12-18T12:00:00Z', data: { tm: 300 } },
        { time: '2026-12-18T11:00:00Z', data: { tm: 200 } },
      ],
    },
  }),
  3,
);
assert.equal(extractTemperature({ data: { records: [] } }), undefined);
assert.equal(extractTemperature({ foo: 1 }), undefined);
assert.equal(extractTemperature({ value: 99 }), undefined);
assert.equal(extractTemperature(21.5), undefined);

const v2 = buildPollRequest('https://api.sync-sign.com/v2', 'aa:bb', 1);
assert.equal(v2.url, 'https://api.sync-sign.com/v2/nodes/aa%3Abb/samples');
assert.deepEqual(v2.params, { limit: 1 });

const templated = buildPollRequest(
  'https://api.sync-sign.com/v2/nodes/{nodeId}/samples',
  'n1',
  3,
);
assert.equal(templated.url, 'https://api.sync-sign.com/v2/nodes/n1/samples');
assert.deepEqual(templated.params, { limit: 3 });
