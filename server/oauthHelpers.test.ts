import test from 'node:test';
import assert from 'node:assert/strict';
import {
  consumeOAuthState,
  createOAuthState,
  deleteSessionToken,
  getRedirectUri,
  getSessionToken,
  isAllowedRequestOrigin,
  isValidGitHubBranch,
  isValidGitHubSegment,
  renderOAuthCallbackHtml,
  sanitizeGitHubFilePath,
  saveSessionToken,
} from './oauthHelpers';

test('createOAuthState and consumeOAuthState enforce single-use browser-bound CSRF state', () => {
  const { state, nonce } = createOAuthState();
  assert.ok(state.length >= 32);
  assert.ok(nonce.length >= 32);

  // Wrong nonce fails and still consumes the state so it cannot be brute-forced
  const { state: s2 } = createOAuthState();
  assert.equal(consumeOAuthState(s2, 'wrong-nonce'), false);
  assert.equal(consumeOAuthState(s2, 'wrong-nonce'), false);

  // Correct state + nonce succeeds once, then fails on replay
  assert.equal(consumeOAuthState(state, nonce), true);
  assert.equal(consumeOAuthState(state, nonce), false);
});

test('session store saves, retrieves, and deletes tokens cleanly', () => {
  const sid = 'test-session-id-123';
  saveSessionToken(sid, 'gho_example_token');
  assert.equal(getSessionToken(sid), 'gho_example_token');
  deleteSessionToken(sid);
  assert.equal(getSessionToken(sid), null);
});

test('isAllowedRequestOrigin and getRedirectUri strictly derive from APP_URL', () => {
  const prev = process.env['APP_URL'];
  try {
    process.env['APP_URL'] = 'https://demo-app.run.app/';
    assert.equal(getRedirectUri('/auth/callback'), 'https://demo-app.run.app/auth/callback');
    assert.equal(isAllowedRequestOrigin('https://demo-app.run.app'), true);
    assert.equal(isAllowedRequestOrigin('https://evil.run.app'), false);
    assert.equal(isAllowedRequestOrigin(undefined), false);
  } finally {
    if (prev === undefined) delete process.env['APP_URL'];
    else process.env['APP_URL'] = prev;
  }
});

test('renderOAuthCallbackHtml escapes script tags in error messages', () => {
  const html = renderOAuthCallbackHtml(false, '</script><script>alert(1)</script>');
  assert.ok(!html.includes('</script><script>alert(1)'));
  assert.ok(html.includes('\\u003c/script>'));
  assert.ok(html.includes('OAUTH_AUTH_ERROR'));

  const okHtml = renderOAuthCallbackHtml(true);
  assert.ok(okHtml.includes('OAUTH_AUTH_SUCCESS'));
  assert.ok(okHtml.includes('window.location.origin'));
});

test('GitHub owner/repo/branch/filePath validators block traversal and invalid chars', () => {
  assert.equal(isValidGitHubSegment('mizaniyati-backup'), true);
  assert.equal(isValidGitHubSegment('fahd.user_1'), true);
  assert.equal(isValidGitHubSegment('../etc'), false);
  assert.equal(isValidGitHubSegment('owner/repo'), false);

  assert.equal(isValidGitHubBranch('main'), true);
  assert.equal(isValidGitHubBranch('backup/2026'), true);
  assert.equal(isValidGitHubBranch('../main'), false);
  assert.equal(isValidGitHubBranch('/main'), false);

  assert.equal(sanitizeGitHubFilePath('mizaniyati-backup.json'), 'mizaniyati-backup.json');
  assert.equal(sanitizeGitHubFilePath('backups/2026/data.json'), 'backups/2026/data.json');
  assert.equal(sanitizeGitHubFilePath('../secret.json'), null);
  assert.equal(sanitizeGitHubFilePath('a//b.json'), null);
  assert.equal(sanitizeGitHubFilePath('foo?bar=1'), null);
});
