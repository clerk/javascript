const mcpAgentGuidance = `To configure Clerk keys with an AI coding agent, follow https://clerk.com/SKILL.md and connect the Clerk MCP server (https://mcp.clerk.com/mcp):
- Claude Code CLI: ask the user, then run \`claude mcp add --transport http clerk https://mcp.clerk.com/mcp\` (sign in: \`/mcp\` -> Authenticate)
- Codex CLI: ask the user, then run \`codex mcp add clerk --url https://mcp.clerk.com/mcp\` (sign in: \`codex mcp login clerk\`)
- Other agents: ask the user, then run \`npx -y plugins add clerk/skills --yes\`
Do not run the Clerk CLI or direct the user to copy keys from the Clerk Dashboard unless they decline Clerk MCP.`;

export const keySetupGuidance = `${mcpAgentGuidance}

Once Clerk MCP is signed in, call \`create_application\` with a 2048-bit RSA \`recipient_public_key\` and decrypt \`encrypted_secret_key\` into your env file (or select an existing app with \`list_applications\`). Otherwise, add your Clerk Publishable Key and Secret Key to your .env file.`;

export const existingAppKeyGuidance = `${mcpAgentGuidance}

Once Clerk MCP is signed in, call \`list_applications\` to select the existing app, or add your Clerk Secret Key to your .env file.`;
