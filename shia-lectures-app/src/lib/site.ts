export const SITE = 'https://shialectures.org';
export const WP = `${SITE}/wp-json/wp/v2`;
/** The companion WordPress plugin. Everything it powers is hidden until it is installed. */
export const PLUGIN = `${SITE}/wp-json/shia-lectures/v1`;

export async function request(url: string, init: RequestInit = {}, timeoutMs = 20_000): Promise<Response> {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: abort.signal });
  } finally {
    clearTimeout(timer);
  }
}
