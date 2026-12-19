/**
 * Vital Fungi — region routing, geo-routing and staging protection.
 *
 * Production hosts:
 *   vitalfunginutrition.com.au (+ www)  region "au"     AUD   Australia & NZ
 *   vitalfunginutrition.com (+ www)     region "global" USD   North America & rest of world
 *
 * 1. ?region=au|global on a GET page request sets the vf_region cookie and
 *    redirects (302) to the same URL without the parameter.
 * 2. Geo-routing (302, path + query preserved), skipped for bots, /api/*,
 *    static assets, robots/sitemap, non-GET requests, and visitors who chose a
 *    region (vf_region cookie):
 *      AU/NZ visitor on .com     -> https://vitalfunginutrition.com.au
 *      other visitor on .com.au  -> https://vitalfunginutrition.com
 * 3. On vitalfunginutrition.com, canonical and og:url are rewritten to that
 *    host so each domain is self-canonical.
 * 4. Non-production hosts (*.pages.dev, localhost) get
 *    "X-Robots-Tag: noindex, nofollow", and /robots.txt disallows crawling.
 *    Both production domains are indexable; /robots.txt points at the
 *    host's own sitemap.
 */
import { isRegion } from '../shared/catalog.js';

const AU_HOSTS = new Set(['vitalfunginutrition.com.au', 'www.vitalfunginutrition.com.au']);
const GLOBAL_HOSTS = new Set(['vitalfunginutrition.com', 'www.vitalfunginutrition.com']);
const AU_ORIGIN = 'https://vitalfunginutrition.com.au';
const GLOBAL_ORIGIN = 'https://vitalfunginutrition.com';

const BOT_RE =
  /bot|crawl|spider|slurp|facebookexternalhit|facebookcatalog|linkedinbot|embedly|quora link preview|pinterest|whatsapp|telegrambot|skypeuripreview|preview|inspectiontool|lighthouse|chrome-lighthouse/i;

const STATIC_RE =
  /\.(?:css|js|mjs|map|png|jpe?g|webp|avif|gif|svg|ico|woff2?|ttf|otf|json|xml|txt|webmanifest|pdf)$/i;

function readCookie(request, name) {
  const cookie = request.headers.get('Cookie') || '';
  const m = cookie.match(new RegExp('(?:^|;\\s*)' + name + '=([^;]*)'));
  return m ? decodeURIComponent(m[1]) : '';
}

function regionCookie(value, secure = true) {
  return `vf_region=${value}; Max-Age=2592000; Path=/; SameSite=Lax${secure ? '; Secure' : ''}`;
}

function isHtmlRequest(request) {
  const accept = request.headers.get('Accept') || '';
  return accept.includes('text/html') || accept === '' || accept.includes('*/*');
}

function isStaticPath(pathname) {
  return (
    pathname.startsWith('/api/') ||
    pathname.startsWith('/assets/') ||
    pathname.startsWith('/static/') ||
    pathname === '/robots.txt' ||
    pathname === '/sitemap.xml' ||
    STATIC_RE.test(pathname)
  );
}

class AttrRewriter {
  constructor(attr, value) {
    this.attr = attr;
    this.value = value;
  }
  element(el) {
    const current = el.getAttribute(this.attr);
    if (current && current.startsWith(AU_ORIGIN)) {
      el.setAttribute(this.attr, GLOBAL_ORIGIN + current.slice(AU_ORIGIN.length));
    }
  }
}

class JsonLdRewriter {
  constructor() {
    this.buffer = '';
  }
  text(chunk) {
    this.buffer += chunk.text;
    if (chunk.lastInTextNode) {
      chunk.replace(this.buffer.split(AU_ORIGIN).join(GLOBAL_ORIGIN), { html: true });
      this.buffer = '';
    } else {
      chunk.remove();
    }
  }
}

export async function onRequest(context) {
  const { request, next } = context;
  const url = new URL(request.url);
  const host = url.hostname.toLowerCase();
  const isAu = AU_HOSTS.has(host);
  const isGlobal = GLOBAL_HOSTS.has(host);
  const isProd = isAu || isGlobal;
  const isGet = request.method === 'GET' || request.method === 'HEAD';

  // ---- Non-production hosts: staging protection -------------------------------
  if (!isProd) {
    if (url.pathname === '/robots.txt') {
      return new Response('User-agent: *\nDisallow: /\n', {
        headers: {
          'Content-Type': 'text/plain; charset=utf-8',
          'X-Robots-Tag': 'noindex, nofollow',
          'Cache-Control': 'no-store',
        },
      });
    }
    let response = await next();
    const q = url.searchParams.get('region');
    if (isGet && isRegion(q) && !isStaticPath(url.pathname) && isHtmlRequest(request)) {
      response = new Response(response.body, response);
      response.headers.append('Set-Cookie', regionCookie(q, url.protocol === 'https:'));
    }
    const out = new Response(response.body, response);
    out.headers.set('X-Robots-Tag', 'noindex, nofollow');
    return out;
  }

  // ---- Production: robots.txt with host-matching sitemap ----------------------
  if (url.pathname === '/robots.txt') {
    const origin = isGlobal ? GLOBAL_ORIGIN : AU_ORIGIN;
    return new Response(
      `User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /success\nDisallow: /cancel\n\nSitemap: ${origin}/sitemap.xml\n`,
      { headers: { 'Content-Type': 'text/plain; charset=utf-8' } },
    );
  }

  // ---- Production: sitemap.xml with host-matching URLs ------------------------
  if (url.pathname === '/sitemap.xml' && isGlobal) {
    const response = await next();
    const xml = (await response.text()).split(AU_ORIGIN).join(GLOBAL_ORIGIN);
    const out = new Response(xml, response);
    return out;
  }

  const routable = isGet && !isStaticPath(url.pathname) && isHtmlRequest(request);

  // ---- 1. Explicit region choice via ?region= ----------------------------------
  if (routable) {
    const q = url.searchParams.get('region');
    if (q !== null) {
      const clean = new URL(url);
      clean.searchParams.delete('region');
      const headers = new Headers({ Location: clean.pathname + clean.search, 'Cache-Control': 'no-store' });
      if (isRegion(q)) headers.append('Set-Cookie', regionCookie(q));
      return new Response(null, { status: 302, headers });
    }
  }

  // ---- 2. Geo-routing ----------------------------------------------------------
  if (routable) {
    const ua = request.headers.get('User-Agent') || '';
    const chosen = readCookie(request, 'vf_region');
    const country = (request.cf && request.cf.country) || '';
    if (!BOT_RE.test(ua) && !isRegion(chosen) && country) {
      const australasia = country === 'AU' || country === 'NZ';
      const suffix = url.pathname + url.search;
      if (isGlobal && australasia) {
        return Response.redirect(AU_ORIGIN + suffix, 302);
      }
      if (isAu && !australasia) {
        return Response.redirect(GLOBAL_ORIGIN + suffix, 302);
      }
    }
  }

  // ---- 3. Serve, rewriting canonical/OG URLs on .com ----------------------------
  const response = await next();
  if (!isGlobal) return response;
  const type = response.headers.get('Content-Type') || '';
  if (!type.includes('text/html')) return response;

  return new HTMLRewriter()
    .on('link[rel="canonical"]', new AttrRewriter('href'))
    .on('meta[property="og:url"]', new AttrRewriter('content'))
    .on('script[type="application/ld+json"]', new JsonLdRewriter())
    .transform(response);
}
