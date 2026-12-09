const existingAppSteps = `To use an existing Clerk app, run:
npx clerk@latest link
npx clerk@latest env pull

For production keys, run:
npx clerk@latest env pull --instance prod`;

const dashboardFallback = `Or copy keys from https://dashboard.clerk.com/~/api-keys into your .env file.`;

export const keySetupGuidance = `Clerk's MCP server can create a Clerk app and return its keys. Add it to your coding agent:
In Claude Code, run: claude mcp add --transport http clerk https://mcp.clerk.com/mcp, then claude mcp login clerk
In Codex, run: codex mcp add clerk --url https://mcp.clerk.com/mcp, then codex mcp login clerk
In other agents, add https://mcp.clerk.com/mcp as a remote MCP server.
Full steps for coding agents: https://clerk.com/docs/guides/ai/mcp/clerk-mcp-server.md

Or install Clerk's plugin, which includes the MCP server:
In Claude Code, type: /plugin install clerk --marketplace clerk/skills, or add Clerk from https://claude.com/marketplace/connectors/clerk
In the Codex app, add Clerk from https://chatgpt.com/codex/plugins/plugin_asdk_app_6ae4e34683b08191933207035aa0d3ac
In other agents, run: npx -y plugins add clerk/skills --yes

${dashboardFallback}`;

export const existingAppKeyGuidance = `${existingAppSteps}

${dashboardFallback}`;
