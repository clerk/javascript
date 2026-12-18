export function isolateFapiTraffic(
  fetchFromPage: typeof fetch,
  { domain, origin, currentHost }: { domain: string; origin: string; currentHost: () => string },
): typeof fetch {
  async function inRun<T>(operation: Promise<T>, host: string): Promise<T> {
    try {
      const value = await operation;
      return host === currentHost() ? value : new Promise<T>(() => undefined);
    } catch (error) {
      if (host === currentHost()) {
        throw error;
      }
      return new Promise<T>(() => undefined);
    }
  }

  return async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : input, origin);
    if (!url.host.endsWith(`.${domain}`)) {
      return fetchFromPage(input, init);
    }
    const host = currentHost();
    if (url.host !== host) {
      return new Promise<Response>(() => undefined);
    }
    const response = await inRun(fetchFromPage(input, init), host);
    const json = response.json.bind(response);
    const text = response.text.bind(response);
    response.json = () => inRun(json(), host);
    response.text = () => inRun(text(), host);
    return response;
  };
}
