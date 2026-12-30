import crypto from 'node:crypto';
import type { Express, Request, Response } from 'express';
import {
  GitHubSessionUser,
  SESSION_COOKIE_NAME,
  STATE_COOKIE_NAME,
  consumeOAuthState,
  createOAuthState,
  deleteSessionToken,
  getRedirectUri,
  getSessionEntry,
  getSessionToken,
  isAllowedRequestOrigin,
  isValidGitHubBranch,
  isValidGitHubSegment,
  renderOAuthCallbackHtml,
  sanitizeGitHubFilePath,
  saveSessionToken,
  updateSessionUser,
} from './oauthHelpers.js';

const GITHUB_AUTHORIZE_URL = 'https://github.com/login/oauth/authorize';
const GITHUB_TOKEN_URL = 'https://github.com/login/oauth/access_token';
const GITHUB_API_BASE = 'https://api.github.com';
const GITHUB_OAUTH_SCOPE = 'repo read:user';

const BASE_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: true, // Required for SameSite=None
  sameSite: 'none' as const, // Required inside the AI Studio cross-origin iframe
  path: '/',
};

const STATE_COOKIE_BASE = {
  httpOnly: true,
  secure: true,
  sameSite: 'none' as const,
  path: '/auth/callback',
};

function githubHeaders(token: string): Record<string, string> {
  return {
    Authorization: `Bearer ${token}`,
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': 'mizaniyati-budget-app',
  };
}

function encodeGitHubPath(filePath: string): string {
  return filePath
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/');
}

async function fetchGitHubCurrentUser(token: string): Promise<GitHubSessionUser | null> {
  const resp = await fetch(`${GITHUB_API_BASE}/user`, {
    headers: githubHeaders(token),
  });
  if (!resp.ok) return null;
  const raw = (await resp.json()) as {
    id?: number;
    login?: string;
    name?: string | null;
    avatar_url?: string;
    html_url?: string;
  };
  if (!raw?.login) return null;
  return {
    id: Number(raw.id) || 0,
    login: String(raw.login),
    name: String(raw.name || raw.login),
    avatarUrl: typeof raw.avatar_url === 'string' ? raw.avatar_url : '',
    htmlUrl: typeof raw.html_url === 'string' ? raw.html_url : `https://github.com/${raw.login}`,
  };
}

function requireGitHubSession(req: Request, res: Response): string | null {
  const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  const token = getSessionToken(sid);
  if (!token) {
    res.status(401).json({
      error: 'GitHub session expired or not connected. Please reconnect your GitHub account.',
      code: 'GITHUB_UNAUTHORIZED',
    });
    return null;
  }
  return token;
}

function enforceMutationOrigin(req: Request, res: Response): boolean {
  if (!isAllowedRequestOrigin(req.headers.origin)) {
    res.status(403).json({
      error: 'Forbidden origin',
      code: 'FORBIDDEN_ORIGIN',
    });
    return false;
  }
  return true;
}

async function upsertGitHubRepoFile(params: {
  token: string;
  owner: string;
  repo: string;
  branch: string;
  filePath: string;
  contentUtf8: string;
  commitMessage: string;
}): Promise<{
  ok: boolean;
  status: number;
  commitSha?: string;
  commitUrl?: string;
  fileUrl?: string;
  error?: string;
}> {
  const { token, owner, repo, branch, filePath, contentUtf8, commitMessage } = params;
  const encodedPath = encodeGitHubPath(filePath);
  const fileEndpoint = `${GITHUB_API_BASE}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${encodedPath}`;

  // Fetch existing file SHA so GitHub Contents API updates cleanly without conflict
  let existingSha: string | undefined;
  const checkResp = await fetch(`${fileEndpoint}?ref=${encodeURIComponent(branch)}`, {
    headers: githubHeaders(token),
  });
  if (checkResp.ok) {
    const existingData = (await checkResp.json()) as { sha?: string };
    if (typeof existingData?.sha === 'string') {
      existingSha = existingData.sha;
    }
  } else if (checkResp.status !== 404) {
    const errBody = await checkResp.json().catch(() => ({} as { message?: string }));
    return {
      ok: false,
      status: checkResp.status,
      error: errBody?.message || `GitHub read error (${checkResp.status})`,
    };
  }

  const putResp = await fetch(fileEndpoint, {
    method: 'PUT',
    headers: {
      ...githubHeaders(token),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      message: commitMessage.slice(0, 160),
      content: Buffer.from(contentUtf8, 'utf8').toString('base64'),
      branch,
      ...(existingSha ? { sha: existingSha } : {}),
    }),
  });

  const putData = (await putResp.json().catch(() => ({}))) as {
    message?: string;
    commit?: { sha?: string; html_url?: string };
    content?: { html_url?: string; sha?: string };
  };

  if (!putResp.ok) {
    return {
      ok: false,
      status: putResp.status,
      error: putData?.message || `GitHub write error (${putResp.status})`,
    };
  }

  return {
    ok: true,
    status: putResp.status,
    commitSha: putData?.commit?.sha,
    commitUrl: putData?.commit?.html_url,
    fileUrl: putData?.content?.html_url,
  };
}

export function registerGitHubOAuthRoutes(app: Express): void {
  // 1. Return GitHub OAuth authorization URL and set browser-bound state nonce cookie
  app.get('/api/auth/url', (_req, res) => {
    const clientId = process.env['GITHUB_CLIENT_ID'];
    const clientSecret = process.env['GITHUB_CLIENT_SECRET'];
    if (!clientId || !clientSecret) {
      res.status(500).json({
        code: 'GITHUB_OAUTH_NOT_CONFIGURED',
        error:
          'GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET must be configured in Settings > Secrets.',
        callbackUrl: getRedirectUri('/auth/callback'),
      });
      return;
    }

    const { state, nonce } = createOAuthState();
    res.cookie(STATE_COOKIE_NAME, nonce, {
      ...STATE_COOKIE_BASE,
      maxAge: 10 * 60 * 1000,
    });

    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: getRedirectUri('/auth/callback'),
      response_type: 'code',
      scope: GITHUB_OAUTH_SCOPE,
      state,
    });

    res.json({
      url: `${GITHUB_AUTHORIZE_URL}?${params.toString()}`,
      callbackUrl: getRedirectUri('/auth/callback'),
    });
  });

  // 2. Callback handler - register BOTH with and without trailing slash
  app.get(['/auth/callback', '/auth/callback/'], async (req, res) => {
    const error = typeof req.query['error'] === 'string' ? req.query['error'] : undefined;
    const errorDesc =
      typeof req.query['error_description'] === 'string'
        ? req.query['error_description']
        : undefined;
    const code = typeof req.query['code'] === 'string' ? req.query['code'] : undefined;
    const state = typeof req.query['state'] === 'string' ? req.query['state'] : undefined;
    const stateNonce = req.cookies?.[STATE_COOKIE_NAME] as string | undefined;

    res.clearCookie(STATE_COOKIE_NAME, STATE_COOKIE_BASE);

    if (error || !code || !consumeOAuthState(state, stateNonce)) {
      res
        .status(400)
        .type('html')
        .send(renderOAuthCallbackHtml(false, errorDesc || error || 'Invalid OAuth state'));
      return;
    }

    const clientId = process.env['GITHUB_CLIENT_ID'] || '';
    const clientSecret = process.env['GITHUB_CLIENT_SECRET'] || '';
    if (!clientId || !clientSecret) {
      res
        .status(500)
        .type('html')
        .send(renderOAuthCallbackHtml(false, 'GitHub OAuth credentials missing on server'));
      return;
    }

    try {
      const tokenResp = await fetch(GITHUB_TOKEN_URL, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams({
          grant_type: 'authorization_code',
          client_id: clientId,
          client_secret: clientSecret,
          code,
          redirect_uri: getRedirectUri('/auth/callback'),
        }),
      });

      const tokenData = (await tokenResp.json().catch(() => ({}))) as {
        access_token?: string;
        error?: string;
        error_description?: string;
      };

      if (!tokenResp.ok || !tokenData.access_token) {
        throw new Error(tokenData.error_description || tokenData.error || 'Token exchange failed');
      }

      const user = (await fetchGitHubCurrentUser(tokenData.access_token).catch(() => null)) || undefined;
      const sessionId = crypto.randomBytes(32).toString('hex');
      saveSessionToken(sessionId, tokenData.access_token, user);

      res.cookie(SESSION_COOKIE_NAME, sessionId, {
        ...BASE_COOKIE_OPTIONS,
        maxAge: 7 * 24 * 60 * 60 * 1000,
      });
      res.type('html').send(renderOAuthCallbackHtml(true));
    } catch (err) {
      console.error('GitHub OAuth callback error:', err);
      // Avoid 502/503/504: AI Studio's Nginx proxy intercepts them with warmup.html.
      res.status(500).type('html').send(renderOAuthCallbackHtml(false, 'Token exchange failed'));
    }
  });

  // 3. Session status & user metadata (never leaks token or secrets)
  app.get('/api/auth/status', async (req, res) => {
    const configured = Boolean(
      process.env['GITHUB_CLIENT_ID'] && process.env['GITHUB_CLIENT_SECRET']
    );
    const callbackUrl = getRedirectUri('/auth/callback');
    const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
    const entry = getSessionEntry(sid);

    if (!entry || !sid) {
      res.json({
        configured,
        connected: false,
        user: null,
        callbackUrl,
      });
      return;
    }

    let user = entry.user || null;
    if (!user) {
      try {
        const fetched = await fetchGitHubCurrentUser(entry.accessToken);
        if (fetched) {
          user = fetched;
          updateSessionUser(sid, fetched);
        } else {
          deleteSessionToken(sid);
          res.clearCookie(SESSION_COOKIE_NAME, BASE_COOKIE_OPTIONS);
          res.json({
            configured,
            connected: false,
            user: null,
            callbackUrl,
          });
          return;
        }
      } catch {
        // Keep session active on transient GitHub network failure
      }
    }

    res.json({
      configured,
      connected: true,
      user,
      callbackUrl,
    });
  });

  // 4. Logout (CSRF-protected by exact Origin header validation)
  app.post('/api/auth/logout', (req, res) => {
    if (!enforceMutationOrigin(req, res)) return;
    const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
    deleteSessionToken(sid);
    res.clearCookie(SESSION_COOKIE_NAME, BASE_COOKIE_OPTIONS);
    res.json({ ok: true });
  });

  // 5. List authenticated user's GitHub repositories
  app.get('/api/github/repos', async (req, res) => {
    const token = requireGitHubSession(req, res);
    if (!token) return;

    try {
      const resp = await fetch(
        `${GITHUB_API_BASE}/user/repos?sort=updated&per_page=50&affiliation=owner,collaborator`,
        {
          headers: githubHeaders(token),
        }
      );
      if (resp.status === 401) {
        const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
        deleteSessionToken(sid);
        res.clearCookie(SESSION_COOKIE_NAME, BASE_COOKIE_OPTIONS);
        res.status(401).json({ error: 'GitHub token revoked or expired', code: 'GITHUB_UNAUTHORIZED' });
        return;
      }
      if (!resp.ok) {
        const errBody = await resp.json().catch(() => ({} as { message?: string }));
        res.status(resp.status).json({ error: errBody?.message || 'Failed to load repositories' });
        return;
      }

      const rawRepos = (await resp.json()) as Array<{
        id: number;
        name: string;
        full_name: string;
        private: boolean;
        default_branch: string;
        html_url: string;
        updated_at: string;
        owner?: { login?: string };
        permissions?: { push?: boolean };
      }>;

      const repos = rawRepos
        .filter((r) => !r.permissions || r.permissions.push !== false)
        .map((r) => ({
          id: r.id,
          name: r.name,
          fullName: r.full_name,
          owner: r.owner?.login || r.full_name.split('/')[0] || '',
          isPrivate: Boolean(r.private),
          defaultBranch: r.default_branch || 'main',
          htmlUrl: r.html_url,
          updatedAt: r.updated_at,
        }));

      res.json({ repos });
    } catch (err) {
      console.error('GitHub repos list error:', err);
      res.status(500).json({ error: 'Unable to reach GitHub API right now.' });
    }
  });

  // 6. Create a new private GitHub backup repository
  app.post('/api/github/repos', async (req, res) => {
    if (!enforceMutationOrigin(req, res)) return;
    const token = requireGitHubSession(req, res);
    if (!token) return;

    const rawName = typeof req.body?.name === 'string' ? req.body.name.trim() : 'mizaniyati-budget-backup';
    const rawDesc =
      typeof req.body?.description === 'string'
        ? req.body.description.trim().slice(0, 200)
        : 'Mizaniyati personal budget automatic backup repository';
    const isPrivate = req.body?.isPrivate !== false; // Private by default for financial data

    if (!isValidGitHubSegment(rawName)) {
      res.status(400).json({
        error: 'Invalid repository name. Use letters, numbers, hyphens, underscores, or dots.',
      });
      return;
    }

    try {
      const resp = await fetch(`${GITHUB_API_BASE}/user/repos`, {
        method: 'POST',
        headers: {
          ...githubHeaders(token),
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          name: rawName,
          description: rawDesc,
          private: isPrivate,
          auto_init: true,
        }),
      });

      const data = (await resp.json().catch(() => ({}))) as {
        id?: number;
        name?: string;
        full_name?: string;
        private?: boolean;
        default_branch?: string;
        html_url?: string;
        updated_at?: string;
        owner?: { login?: string };
        message?: string;
      };

      if (!resp.ok || !data.full_name) {
        res.status(resp.status >= 400 && resp.status < 500 ? resp.status : 500).json({
          error: data?.message || 'Failed to create GitHub repository.',
        });
        return;
      }

      res.status(201).json({
        repo: {
          id: Number(data.id) || 0,
          name: data.name || rawName,
          fullName: data.full_name,
          owner: data.owner?.login || data.full_name.split('/')[0] || '',
          isPrivate: Boolean(data.private),
          defaultBranch: data.default_branch || 'main',
          htmlUrl: data.html_url || `https://github.com/${data.full_name}`,
          updatedAt: data.updated_at || new Date().toISOString(),
        },
      });
    } catch (err) {
      console.error('GitHub create repo error:', err);
      res.status(500).json({ error: 'Unable to create GitHub repository.' });
    }
  });

  // 7. Push / commit complete backup JSON (+ optional readable README.md summary) to GitHub
  app.post('/api/github/sync', async (req, res) => {
    if (!enforceMutationOrigin(req, res)) return;
    const token = requireGitHubSession(req, res);
    if (!token) return;

    const { owner, repo, branch = 'main', filePath = 'mizaniyati-backup.json', payload, readmeContent, commitMessage } =
      req.body || {};

    if (!isValidGitHubSegment(owner) || !isValidGitHubSegment(repo)) {
      res.status(400).json({ error: 'Invalid GitHub repository owner or name.' });
      return;
    }
    if (!isValidGitHubBranch(branch)) {
      res.status(400).json({ error: 'Invalid GitHub branch name.' });
      return;
    }
    const cleanFilePath = sanitizeGitHubFilePath(filePath);
    if (!cleanFilePath || !cleanFilePath.endsWith('.json')) {
      res.status(400).json({ error: 'Backup file path must be a safe relative .json file path.' });
      return;
    }
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      res.status(400).json({ error: 'Missing or invalid backup payload.' });
      return;
    }

    const serializedJson = JSON.stringify(payload, null, 2);
    if (serializedJson.length > 10 * 1024 * 1024) {
      res.status(413).json({ error: 'Backup payload exceeds 10MB limit.' });
      return;
    }

    const safeMessage =
      typeof commitMessage === 'string' && commitMessage.trim()
        ? commitMessage.trim().slice(0, 160)
        : `Mizaniyati backup update (${new Date().toISOString()})`;

    try {
      const mainRes = await upsertGitHubRepoFile({
        token,
        owner,
        repo,
        branch,
        filePath: cleanFilePath,
        contentUtf8: serializedJson,
        commitMessage: safeMessage,
      });

      if (!mainRes.ok) {
        res.status(mainRes.status === 401 ? 401 : mainRes.status >= 400 && mainRes.status < 500 ? mainRes.status : 500).json({
          error: mainRes.error || 'Failed to push backup to GitHub.',
        });
        return;
      }

      // Best-effort update of README.md summary in the repo root (non-fatal if skipped)
      if (typeof readmeContent === 'string' && readmeContent.trim().length > 0 && readmeContent.length < 250000) {
        await upsertGitHubRepoFile({
          token,
          owner,
          repo,
          branch,
          filePath: 'README.md',
          contentUtf8: readmeContent,
          commitMessage: `Update Mizaniyati summary (${new Date().toISOString().slice(0, 10)})`,
        }).catch(() => {});
      }

      res.json({
        ok: true,
        commitSha: mainRes.commitSha,
        commitUrl: mainRes.commitUrl,
        fileUrl: mainRes.fileUrl,
        filePath: cleanFilePath,
        updatedAt: new Date().toISOString(),
      });
    } catch (err) {
      console.error('GitHub sync push error:', err);
      res.status(500).json({ error: 'Unexpected error while saving backup to GitHub.' });
    }
  });

  // 8. Fetch / restore latest backup JSON from GitHub repository
  app.get('/api/github/backup', async (req, res) => {
    const token = requireGitHubSession(req, res);
    if (!token) return;

    const owner = typeof req.query['owner'] === 'string' ? req.query['owner'].trim() : '';
    const repo = typeof req.query['repo'] === 'string' ? req.query['repo'].trim() : '';
    const branch = typeof req.query['branch'] === 'string' ? req.query['branch'].trim() : 'main';
    const cleanFilePath = sanitizeGitHubFilePath(
      typeof req.query['filePath'] === 'string' ? req.query['filePath'] : 'mizaniyati-backup.json'
    );

    if (!isValidGitHubSegment(owner) || !isValidGitHubSegment(repo) || !isValidGitHubBranch(branch) || !cleanFilePath) {
      res.status(400).json({ error: 'Invalid GitHub repository or file path parameters.' });
      return;
    }

    try {
      const encodedPath = encodeGitHubPath(cleanFilePath);
      const endpoint = `${GITHUB_API_BASE}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${encodedPath}?ref=${encodeURIComponent(branch)}`;
      const resp = await fetch(endpoint, { headers: githubHeaders(token) });

      if (resp.status === 404) {
        res.status(404).json({
          code: 'BACKUP_NOT_FOUND',
          error: `File "${cleanFilePath}" was not found in ${owner}/${repo}.`,
        });
        return;
      }
      if (!resp.ok) {
        const errBody = await resp.json().catch(() => ({} as { message?: string }));
        res.status(resp.status >= 400 && resp.status < 500 ? resp.status : 500).json({
          error: errBody?.message || 'Failed to read backup from GitHub.',
        });
        return;
      }

      const fileData = (await resp.json()) as {
        content?: string;
        encoding?: string;
        sha?: string;
        html_url?: string;
      };

      let rawJsonStr = '';
      if (fileData.content && fileData.encoding === 'base64') {
        rawJsonStr = Buffer.from(fileData.content.replace(/\n/g, ''), 'base64').toString('utf8');
      } else if (fileData.sha) {
        // Fallback for files >1MB via Git Blobs API
        const blobResp = await fetch(
          `${GITHUB_API_BASE}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/git/blobs/${encodeURIComponent(fileData.sha)}`,
          { headers: githubHeaders(token) }
        );
        if (!blobResp.ok) {
          res.status(500).json({ error: 'Failed to download large backup blob from GitHub.' });
          return;
        }
        const blobData = (await blobResp.json()) as { content?: string; encoding?: string };
        if (blobData.content && blobData.encoding === 'base64') {
          rawJsonStr = Buffer.from(blobData.content.replace(/\n/g, ''), 'base64').toString('utf8');
        }
      }

      if (!rawJsonStr) {
        res.status(422).json({ error: 'GitHub backup file is empty or unreadable.' });
        return;
      }

      const parsed = JSON.parse(rawJsonStr) as Record<string, unknown>;
      res.json({
        ok: true,
        payload: parsed,
        sha: fileData.sha,
        htmlUrl: fileData.html_url,
        exportedAt: typeof parsed['exportedAt'] === 'string' ? parsed['exportedAt'] : undefined,
      });
    } catch (err) {
      console.error('GitHub backup read error:', err);
      res.status(500).json({ error: 'Failed to parse or read backup from GitHub.' });
    }
  });

  // 9. List recent backup commits for version history
  app.get('/api/github/commits', async (req, res) => {
    const token = requireGitHubSession(req, res);
    if (!token) return;

    const owner = typeof req.query['owner'] === 'string' ? req.query['owner'].trim() : '';
    const repo = typeof req.query['repo'] === 'string' ? req.query['repo'].trim() : '';
    const branch = typeof req.query['branch'] === 'string' ? req.query['branch'].trim() : 'main';
    const cleanFilePath = sanitizeGitHubFilePath(
      typeof req.query['filePath'] === 'string' ? req.query['filePath'] : 'mizaniyati-backup.json'
    );

    if (!isValidGitHubSegment(owner) || !isValidGitHubSegment(repo) || !isValidGitHubBranch(branch) || !cleanFilePath) {
      res.status(400).json({ error: 'Invalid parameters for commit history.' });
      return;
    }

    try {
      const url = `${GITHUB_API_BASE}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/commits?sha=${encodeURIComponent(branch)}&path=${encodeURIComponent(cleanFilePath)}&per_page=6`;
      const resp = await fetch(url, { headers: githubHeaders(token) });
      if (resp.status === 404 || resp.status === 409) {
        res.json({ commits: [] });
        return;
      }
      if (!resp.ok) {
        res.status(resp.status >= 400 && resp.status < 500 ? resp.status : 500).json({
          error: 'Could not load commit history from GitHub.',
        });
        return;
      }

      const raw = (await resp.json()) as Array<{
        sha: string;
        html_url: string;
        commit?: {
          message?: string;
          author?: { name?: string; date?: string };
        };
      }>;

      const commits = raw.map((c) => ({
        sha: c.sha,
        shortSha: c.sha.slice(0, 7),
        message: c.commit?.message || '',
        date: c.commit?.author?.date || '',
        author: c.commit?.author?.name || '',
        htmlUrl: c.html_url,
      }));

      res.json({ commits });
    } catch (err) {
      console.error('GitHub commits error:', err);
      res.status(500).json({ error: 'Failed to load GitHub commit history.' });
    }
  });
}
