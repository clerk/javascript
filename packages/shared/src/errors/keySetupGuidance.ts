const existingAppSteps = `To use an existing Clerk app, run:
npx clerk@latest link
npx clerk@latest env pull

For production keys, run:
npx clerk@latest env pull --instance prod`;

const dashboardFallback = `Or copy keys from https://dashboard.clerk.com/~/api-keys into your .env file.`;

const agentSetup = `To add Clerk's agent skills and MCP server to the coding agents on this machine, run:
npx -y plugins add clerk/skills --yes

Or add https://mcp.clerk.com/mcp to your agent as a remote MCP server.`;

export const keySetupGuidance = `To create a new Clerk app, run:
npx clerk@latest init

'npx clerk@latest init' does not need a Clerk account and writes temporary dev keys.

${existingAppSteps}

${dashboardFallback}

${agentSetup}`;

export const existingAppKeyGuidance = `${existingAppSteps}

${dashboardFallback}

${agentSetup}`;
