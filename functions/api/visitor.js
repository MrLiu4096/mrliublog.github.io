// Per-request only. Never share a cached response between visitors.
export function onRequestGet({request}) {
  const cf = request.cf || {};
  const ip = request.headers.get("CF-Connecting-IPv6") ||
             request.headers.get("CF-Connecting-IP");
  return Response.json({
    ip,
    country: cf.country,
    network: cf.asOrganization || (cf.asn ? "AS" + cf.asn : null)
  }, {headers: {
    "Cache-Control": "private, no-store",
    "Cloudflare-CDN-Cache-Control": "no-store",
    "Cross-Origin-Resource-Policy": "same-origin",
    "X-Content-Type-Options": "nosniff"
  }});
}
