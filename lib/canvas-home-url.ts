/** The school's Canvas home page ("https://school.instructure.com"), for Open
 *  Canvas. The origin only: the path and query hold the private token. */
export function canvasHomeUrl(icsUrl: string): string | null {
  try {
    const url = new URL(icsUrl.replace(/^webcal:\/\//i, "https://"));
    return url.protocol === "https:" && url.hostname ? `https://${url.hostname}` : null;
  } catch {
    return null;
  }
}
