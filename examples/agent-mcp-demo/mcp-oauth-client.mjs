import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';

const baseUrl = process.env.DEMO_BASE_URL ?? 'http://localhost:3100';
const mcpUrl = `${baseUrl}/mcp`;
const clientId = process.env.OAUTH_CLIENT_ID;
const callbackPort = Number(process.env.OAUTH_CALLBACK_PORT ?? 4321);
const redirectUri = `http://localhost:${callbackPort}/callback`;
const requestedScope = process.env.OAUTH_SCOPE ?? 'openid profile email notes:read notes:write';
const authorizeUrlFile = process.env.AUTHORIZE_URL_FILE ?? '/tmp/mcp-oauth-authorize-url.txt';
const tokenOutputFile = process.env.TOKEN_OUTPUT_FILE ?? '/tmp/mcp-oauth-token.json';

if (!clientId) {
  throw new Error('OAUTH_CLIENT_ID is required');
}

function base64Url(buffer) {
  return buffer.toString('base64').replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

function decodeJwtPart(segment) {
  const normalized = segment.replaceAll('-', '+').replaceAll('_', '/');
  const padded = normalized.padEnd(normalized.length + ((4 - (normalized.length % 4)) % 4), '=');
  return JSON.parse(Buffer.from(padded, 'base64').toString('utf8'));
}

async function discoverOAuthEndpoints() {
  const prmRes = await fetch(`${baseUrl}/.well-known/oauth-protected-resource/mcp`);
  if (!prmRes.ok) {
    throw new Error(`Protected resource metadata discovery failed: ${prmRes.status}`);
  }
  const prm = await prmRes.json();
  const authServer = prm.authorization_servers?.[0];
  if (!authServer) {
    throw new Error('No authorization_servers returned in protected resource metadata');
  }

  const asRes = await fetch(`${authServer.replace(/\/$/, '')}/.well-known/oauth-authorization-server`);
  if (!asRes.ok) {
    throw new Error(`Authorization server metadata discovery failed: ${asRes.status}`);
  }
  const asMeta = await asRes.json();
  return {
    resource: prm.resource ?? mcpUrl,
    authorizationEndpoint: asMeta.authorization_endpoint,
    tokenEndpoint: asMeta.token_endpoint,
  };
}

function waitForCallback(expectedState) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const url = new URL(req.url ?? '/', redirectUri);
      if (url.pathname !== '/callback') {
        res.writeHead(404);
        res.end('Not found');
        return;
      }

      const error = url.searchParams.get('error');
      const code = url.searchParams.get('code');
      const state = url.searchParams.get('state');

      if (error) {
        const description = url.searchParams.get('error_description') ?? '';
        res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(`<h1>Authorization failed</h1><p>${error}: ${description}</p>`);
        server.close();
        reject(new Error(`OAuth error: ${error} (${description})`));
        return;
      }

      if (!code || state !== expectedState) {
        res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end('<h1>Invalid OAuth callback</h1>');
        server.close();
        reject(new Error('Missing authorization code or state mismatch'));
        return;
      }

      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end('<h1>MCP Agent Authorized</h1><p>You can close this tab and return to your terminal.</p>');
      server.close();
      resolve(code);
    });

    server.listen(callbackPort, '127.0.0.1', () => {
      console.log(`Waiting for OAuth callback on ${redirectUri} ...`);
    });
    server.on('error', reject);
  });
}

async function runMcpSession(accessToken) {
  const client = new Client({
    name: 'sample-agent-mcp-client',
    version: '1.0.0',
  });

  const transport = new StreamableHTTPClientTransport(new URL(mcpUrl), {
    requestInit: {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    },
  });

  await client.connect(transport);
  console.log('\nConnected to unmodified @clerk/mcp-tools server via Streamable HTTP.');

  const tools = await client.listTools();
  console.log('Tools:', tools.tools.map(tool => tool.name).join(', '));

  const whoami = await client.callTool({ name: 'whoami', arguments: {} });
  console.log('\n[whoami]\n' + whoami.content.map(item => item.text).join('\n'));

  const listNotes = await client.callTool({ name: 'list_org_notes', arguments: {} });
  console.log('\n[list_org_notes] isError=' + Boolean(listNotes.isError));
  console.log(listNotes.content.map(item => item.text).join('\n'));

  const createNote = await client.callTool({
    name: 'create_org_note',
    arguments: {
      title: 'Agent triage update',
      body: 'Authenticated as an organization agent via standard MCP OAuth consent.',
    },
  });
  console.log('\n[create_org_note] isError=' + Boolean(createNote.isError));
  console.log(createNote.content.map(item => item.text).join('\n'));

  await client.close();
}

const discovery = await discoverOAuthEndpoints();
const codeVerifier = base64Url(crypto.randomBytes(32));
const codeChallenge = base64Url(crypto.createHash('sha256').update(codeVerifier).digest());
const state = base64Url(crypto.randomBytes(16));

const authorizeUrl = new URL(discovery.authorizationEndpoint);
authorizeUrl.searchParams.set('client_id', clientId);
authorizeUrl.searchParams.set('redirect_uri', redirectUri);
authorizeUrl.searchParams.set('response_type', 'code');
authorizeUrl.searchParams.set('scope', requestedScope);
authorizeUrl.searchParams.set('code_challenge', codeChallenge);
authorizeUrl.searchParams.set('code_challenge_method', 'S256');
authorizeUrl.searchParams.set('state', state);
authorizeUrl.searchParams.set('resource', discovery.resource);

const callbackPromise = waitForCallback(state);

fs.writeFileSync(authorizeUrlFile, authorizeUrl.toString(), 'utf8');
console.log('Authorize URL:', authorizeUrl.toString());

const code = await callbackPromise;
console.log('\nReceived authorization code. Exchanging at', discovery.tokenEndpoint);

const tokenRes = await fetch(discovery.tokenEndpoint, {
  method: 'POST',
  headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
  body: new URLSearchParams({
    grant_type: 'authorization_code',
    code,
    client_id: clientId,
    redirect_uri: redirectUri,
    code_verifier: codeVerifier,
    resource: discovery.resource,
  }),
});

const tokenJson = await tokenRes.json();
if (!tokenRes.ok || !tokenJson.access_token) {
  throw new Error(`Token exchange failed (${tokenRes.status}): ${JSON.stringify(tokenJson)}`);
}

const jwtParts = tokenJson.access_token.split('.');
const header = jwtParts.length === 3 ? decodeJwtPart(jwtParts[0]) : null;
const payload = jwtParts.length === 3 ? decodeJwtPart(jwtParts[1]) : null;

fs.writeFileSync(tokenOutputFile, JSON.stringify({ token: tokenJson, header, payload }, null, 2), 'utf8');

console.log('\nEmitted access token JWT header:', JSON.stringify(header));
console.log('Emitted access token JWT claims:', JSON.stringify(payload, null, 2));

await runMcpSession(tokenJson.access_token);
