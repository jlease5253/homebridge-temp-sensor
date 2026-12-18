import assert from 'node:assert/strict';
import {
  authBaseFromApiUrl,
  isAccessTokenFresh,
  parseAuthPayload,
} from '../dist/auth.js';

const issuedAt = 1_700_000_000_000;

const nested = parseAuthPayload({
  code: 0,
  data: {
    accessToken: 'a',
    refreshToken: 'r',
    accessTokenExpiresAt: issuedAt + 3_600_000,
  },
}, issuedAt);
assert.equal(nested?.accessToken, 'a');
assert.equal(nested?.refreshToken, 'r');
assert.equal(nested?.accessTokenExpiresAt, issuedAt + 3_600_000);

const flat = parseAuthPayload({
  accessToken: 'a2',
  refreshToken: 'r2',
  accessTokenExpiresAt: '1700003600',
}, issuedAt);
assert.equal(flat?.accessToken, 'a2');
assert.equal(flat?.accessTokenExpiresAt, 1_700_003_600_000);

assert.equal(parseAuthPayload({ code: 0, data: {} }, issuedAt), undefined);

const tokens = {
  accessToken: 'a',
  refreshToken: 'r',
  issuedAt,
  accessTokenExpiresAt: issuedAt + 3_600_000,
};
assert.equal(isAccessTokenFresh(tokens, issuedAt + 10_000), true);
assert.equal(isAccessTokenFresh(tokens, issuedAt + 2_900_000), false);

assert.equal(authBaseFromApiUrl('https://api.sync-sign.com/v2'), 'https://api.sync-sign.com/v2');
assert.equal(
  authBaseFromApiUrl('https://api.sync-sign.com/v2/nodes/x/samples'),
  'https://api.sync-sign.com/v2',
);
assert.equal(authBaseFromApiUrl('https://example.com/custom'), 'https://api.sync-sign.com/v2');
