export const TICKET_PARAM = '__clerk_key_ticket';

// Decode only the field name so unrelated URL bytes survive history cleanup.
export function callbackName(part: string, query: boolean) {
  let name: string;
  try {
    name = decodeURIComponent(part.split('=', 1)[0]);
  } catch {
    return null;
  }
  if (query ? name === TICKET_PARAM : !part.includes('=')) {
    return null;
  }
  return /^__clerk_key_(state|code|error|ticket)$/.test(name) ? name : null;
}
