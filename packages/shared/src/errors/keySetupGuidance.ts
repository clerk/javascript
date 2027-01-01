const existingAppSteps = `To use an existing Clerk app, run:
npx clerk@latest link
npx clerk@latest env pull

For production keys, run:
npx clerk@latest env pull --instance prod`;

const dashboardFallback = `Or copy keys from https://dashboard.clerk.com/~/api-keys into your .env file.`;

export const keySetupGuidance = `Clerk's MCP server can create a Clerk app and return its keys.
Add the Clerk plugin to your coding agent. It includes Clerk's MCP server and Clerk Skills.
- Claude Code: claude mcp add --transport http clerk https://mcp.clerk.com/mcp, then claude mcp login clerk
- Codex: codex plugin marketplace add clerk/skills, then codex plugin add clerk@clerk, then codex mcp login clerk
- Other agents: npx -y plugins add clerk/skills --yes
Or add Clerk from the Claude directory (https://claude.com/marketplace/connectors/clerk) or the Codex plugin directory (https://chatgpt.com/codex/plugins/plugin_asdk_app_6ae4e34683b08191933207035aa0d3ac).
Full steps for coding agents: https://clerk.com/docs/guides/ai/mcp/clerk-mcp-server.md

${dashboardFallback}`;

export const existingAppKeyGuidance = `${existingAppSteps}

${dashboardFallback}`;
