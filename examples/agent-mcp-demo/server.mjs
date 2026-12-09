import { createClerkClient } from '../../packages/backend/dist/index.mjs';
import {
  authorizationServerMetadataHandler,
  isClerkAuthInfo,
  mcpAuth,
  protectedResourceMetadataHandler,
  streamableHttpHandler,
} from '@clerk/mcp-tools/hono';
import { serve } from '@hono/node-server';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { z } from 'zod';

const port = Number(process.env.PORT ?? 3100);
const resourceUrl = process.env.MCP_RESOURCE_URL ?? `http://localhost:${port}/mcp`;
const publishableKey = process.env.CLERK_PUBLISHABLE_KEY;
const secretKey = process.env.CLERK_SECRET_KEY;
const apiUrl = process.env.CLERK_API_URL ?? 'https://api.lclclerk.com';

if (!publishableKey || !secretKey) {
  throw new Error('CLERK_PUBLISHABLE_KEY and CLERK_SECRET_KEY are required');
}

const clerkClient = createClerkClient({
  publishableKey,
  secretKey,
  apiUrl,
});

const notesByOrg = new Map();

function getOrgNotes(orgId) {
  if (!notesByOrg.has(orgId)) {
    notesByOrg.set(orgId, [
      {
        id: 'note_1',
        orgId,
        title: 'Q4 Platform Roadmap',
        body: 'Ship organization agents authorized via standard MCP OAuth consent.',
        createdBy: 'system',
        createdByAgent: false,
        createdAt: new Date().toISOString(),
      },
      {
        id: 'note_2',
        orgId,
        title: 'Incident Triage Runbook',
        body: 'Verify health endpoints before escalating on-call alerts.',
        createdBy: 'system',
        createdByAgent: false,
        createdAt: new Date().toISOString(),
      },
    ]);
  }
  return notesByOrg.get(orgId);
}

function getCallerFromAuthInfo(authInfo) {
  const subject = authInfo.extra.userId;
  const auth = authInfo.extra.auth;
  const orgId =
    auth && typeof auth === 'object' && 'orgId' in auth && typeof auth.orgId === 'string' ? auth.orgId : null;
  const scopes = Array.isArray(authInfo.scopes) ? authInfo.scopes : [];
  return {
    subject,
    isAgent: typeof subject === 'string' && subject.startsWith('agt_'),
    orgId,
    clientId: authInfo.clientId,
    scopes,
    tokenType: auth && typeof auth === 'object' && 'tokenType' in auth ? auth.tokenType : null,
  };
}

const mcpAuthOptions = {
  clerkClient,
  resourceUrl,
  requiredScopes: ['profile'],
};

function createMcpServer() {
  const server = new McpServer({
    name: 'sample-org-notes-mcp',
    version: '1.0.0',
  });

  server.registerTool(
    'whoami',
    {
      description: 'Return the authenticated Clerk subject (user or agent), organization, and OAuth scopes.',
    },
    async ({ authInfo }) => {
      if (!isClerkAuthInfo(authInfo)) {
        return { content: [{ type: 'text', text: 'Not signed in with Clerk.' }], isError: true };
      }

      const caller = getCallerFromAuthInfo(authInfo);
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(caller, null, 2),
          },
        ],
      };
    },
  );

  server.registerTool(
    'list_org_notes',
    {
      description: 'List notes belonging to the organization (requires notes:read scope).',
    },
    async ({ authInfo }) => {
      if (!isClerkAuthInfo(authInfo)) {
        return { content: [{ type: 'text', text: 'Not signed in with Clerk.' }], isError: true };
      }

      const caller = getCallerFromAuthInfo(authInfo);
      if (!caller.orgId || !caller.scopes.includes('notes:read')) {
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(
                {
                  error: 'insufficient_scope',
                  message: 'Requires notes:read scope and an organization-scoped token.',
                  caller,
                },
                null,
                2,
              ),
            },
          ],
          isError: true,
        };
      }

      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(
              {
                caller,
                notes: getOrgNotes(caller.orgId),
              },
              null,
              2,
            ),
          },
        ],
      };
    },
  );

  server.registerTool(
    'create_org_note',
    {
      description: 'Create a new organization note (requires notes:write scope).',
      inputSchema: {
        title: z.string().min(1),
        body: z.string().min(1),
      },
    },
    async ({ title, body }, { authInfo }) => {
      if (!isClerkAuthInfo(authInfo)) {
        return { content: [{ type: 'text', text: 'Not signed in with Clerk.' }], isError: true };
      }

      const caller = getCallerFromAuthInfo(authInfo);
      if (!caller.orgId || !caller.scopes.includes('notes:write')) {
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(
                {
                  error: 'insufficient_scope',
                  message: 'Permission denied: requires notes:write scope.',
                  caller,
                },
                null,
                2,
              ),
            },
          ],
          isError: true,
        };
      }

      const notes = getOrgNotes(caller.orgId);
      const note = {
        id: `note_${notes.length + 1}`,
        orgId: caller.orgId,
        title,
        body,
        createdBy: caller.subject,
        createdByAgent: caller.isAgent,
        createdAt: new Date().toISOString(),
      };
      notes.push(note);

      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify({ created: note, caller }, null, 2),
          },
        ],
      };
    },
  );

  return server;
}

const app = new Hono();

app.use(
  '*',
  cors({
    origin: '*',
    exposeHeaders: ['WWW-Authenticate', 'Mcp-Session-Id'],
  }),
);

app.get('/health', c => c.json({ ok: true, resourceUrl }));

app.get('/api/notes', async c => {
  const requestState = await clerkClient.authenticateRequest(c.req.raw, {
    acceptsToken: ['session_token', 'oauth_token'],
  });
  if (!requestState.isAuthenticated) {
    return c.json({ error: 'unauthorized', reason: requestState.reason }, 401);
  }
  const auth = requestState.toAuth();
  const orgId = 'orgId' in auth && typeof auth.orgId === 'string' ? auth.orgId : null;
  const subject = 'userId' in auth && typeof auth.userId === 'string' ? auth.userId : null;
  const scopes = 'scopes' in auth && Array.isArray(auth.scopes) ? auth.scopes : [];
  if (!subject || !orgId || (auth.tokenType === 'oauth_token' && !scopes.includes('notes:read'))) {
    return c.json({ error: 'forbidden', subject, orgId, scopes }, 403);
  }

  return c.json({
    tokenType: auth.tokenType,
    subject,
    isAgent: subject.startsWith('agt_'),
    orgId,
    scopes,
    notes: getOrgNotes(orgId),
  });
});

app.post('/api/notes', async c => {
  const requestState = await clerkClient.authenticateRequest(c.req.raw, {
    acceptsToken: ['session_token', 'oauth_token'],
  });
  if (!requestState.isAuthenticated) {
    return c.json({ error: 'unauthorized', reason: requestState.reason }, 401);
  }
  const auth = requestState.toAuth();
  const orgId = 'orgId' in auth && typeof auth.orgId === 'string' ? auth.orgId : null;
  const subject = 'userId' in auth && typeof auth.userId === 'string' ? auth.userId : null;
  const scopes = 'scopes' in auth && Array.isArray(auth.scopes) ? auth.scopes : [];
  if (!subject || !orgId || (auth.tokenType === 'oauth_token' && !scopes.includes('notes:write'))) {
    return c.json({ error: 'forbidden', message: 'Requires notes:write scope', subject, orgId, scopes }, 403);
  }

  const body = await c.req.json();
  const notes = getOrgNotes(orgId);
  const note = {
    id: `note_${notes.length + 1}`,
    orgId,
    title: String(body.title ?? 'Untitled'),
    body: String(body.body ?? ''),
    createdBy: subject,
    createdByAgent: subject.startsWith('agt_'),
    createdAt: new Date().toISOString(),
  };
  notes.push(note);

  return c.json({ tokenType: auth.tokenType, created: note, subject, orgId, scopes }, 201);
});

app.all('/.well-known/oauth-protected-resource/mcp', protectedResourceMetadataHandler(mcpAuthOptions));
app.all('/.well-known/oauth-authorization-server', authorizationServerMetadataHandler());
app.all(
  '/mcp',
  mcpAuth(mcpAuthOptions),
  streamableHttpHandler(createMcpServer, WebStandardStreamableHTTPServerTransport),
);

serve({ fetch: app.fetch, port }, info => {
  console.log(`Sample API & MCP server listening on http://localhost:${info.port}`);
  console.log(`  REST API: http://localhost:${info.port}/api/notes`);
  console.log(`  MCP:      ${resourceUrl}`);
});
