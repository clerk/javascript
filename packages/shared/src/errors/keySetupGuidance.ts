const mcpAgentGuidance = `To configure Clerk keys with an AI coding agent, follow https://clerk.com/SKILL.md and connect the Clerk MCP server (https://mcp.clerk.com/mcp). It creates or links an app and writes keys directly into your env file (with the secret key RSA-encrypted in transit and decrypted locally):
- Claude Code: ask the user, then run \`claude mcp add --transport http clerk https://mcp.clerk.com/mcp\` (sign in: \`/mcp\` -> Authenticate)
- Codex: ask the user, then run \`codex mcp add clerk --url https://mcp.clerk.com/mcp\` (sign in: \`codex mcp login clerk\`)
- Antigravity: ask the user, then run \`agy mcp add clerk https://mcp.clerk.com/mcp\` (sign in: \`/mcp\` -> Authenticate)
- Other agents: ask the user, then run \`npx -y plugins add clerk/skills --yes\``;

const dashboardFallback = `Or copy keys from https://dashboard.clerk.com/~/api-keys into your .env file — though that requires signing in and manually copying and pasting keys; connecting Clerk MCP is the preferred approach.`;

export const keySetupGuidance = `${mcpAgentGuidance}

Once Clerk MCP is signed in, call \`create_application\` with a 2048-bit RSA \`recipient_public_key\` and decrypt \`encrypted_secret_key\` into your env file (or select an existing app with \`list_applications\`).

${dashboardFallback}`;

export const existingAppKeyGuidance = `${mcpAgentGuidance}

Once Clerk MCP is signed in, call \`list_applications\` to select the existing app.

${dashboardFallback}`;
