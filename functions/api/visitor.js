// Per-request only. Never share a cached response between visitors.
export function onRequestGet({request}) {
  const cf = request.cf || {};
  // The inactive transport may report zero instead of being absent.
  const rtt = cf.httpProtocol === "HTTP/3" ? cf.clientQuicRtt : cf.clientTcpRtt;
  const ip = request.headers.get("CF-Connecting-IPv6") ||
             request.headers.get("CF-Connecting-IP");
  return Response.json({
    ip,
    country: cf.country,
    network: cf.asOrganization || null,
    asn: cf.asn,
    colo: cf.colo,
    protocol: cf.httpProtocol,
    // Use the edge's transport measurement, excluding application processing.
    rtt: Number.isFinite(rtt) && rtt > 0 ? rtt : null
  }, {headers: {
    "Cache-Control": "private, no-store",
    "Cloudflare-CDN-Cache-Control": "no-store",
    "Cross-Origin-Resource-Policy": "same-origin",
    "X-Content-Type-Options": "nosniff"
  }});
}
