/**
 * Staging protection for non-production hostnames.
 *
 * On any hostname other than the production domain (e.g. *.pages.dev preview
 * and staging URLs), every response gets "X-Robots-Tag: noindex, nofollow" and
 * /robots.txt disallows all crawling. On vitalfunginutrition.com.au (and www)
 * requests pass through unchanged, so launch SEO needs no code change.
 */
const PRODUCTION_HOSTS = new Set(['vitalfunginutrition.com.au', 'www.vitalfunginutrition.com.au']);

export async function onRequest(context) {
  const { request, next } = context;
  const url = new URL(request.url);

  if (PRODUCTION_HOSTS.has(url.hostname.toLowerCase())) {
    return next();
  }

  if (url.pathname === '/robots.txt') {
    return new Response('User-agent: *\nDisallow: /\n', {
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'X-Robots-Tag': 'noindex, nofollow',
        'Cache-Control': 'no-store',
      },
    });
  }

  const response = await next();
  const out = new Response(response.body, response);
  out.headers.set('X-Robots-Tag', 'noindex, nofollow');
  return out;
}
