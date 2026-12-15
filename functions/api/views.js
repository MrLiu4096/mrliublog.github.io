// Only public counters are returned. A receipt is unique per browser and page.
export async function onRequest({request,env,waitUntil}) {
  const url = new URL(request.url);
  const db = env.VIEWS_DB;
  if (!db) return new Response(null,{status:503});
  if (request.method === "GET") {
    const key = new Request(url.origin + "/api/views?revision=wp-complete");
    const cache = caches.default;
    const hit = await cache.match(key);
    if (hit) return hit;
    const {results} = await db.prepare("SELECT id,previous+visits AS n FROM counts").all();
    const res = Response.json(Object.fromEntries(results.map(r=>[r.id,r.n])), {
      headers:{"Cache-Control":"public,max-age=0,s-maxage=30","X-Content-Type-Options":"nosniff"}
    });
    waitUntil(cache.put(key,res.clone()));
    return res;
  }
  if (request.method !== "POST") return new Response(null,{status:405});
  if (request.headers.get("Origin") !== url.origin ||
      request.headers.get("Content-Type") !== "application/json" ||
      Number(request.headers.get("Content-Length") || 0)>1024)
    return new Response(null,{status:403});
  const {id,nonce} = await request.json().catch(()=>null) || {};
  if (typeof id !== "string" || id.length>220 || !id.startsWith("views_") ||
      typeof nonce !== "string" || !/^[a-f0-9-]{36}$/.test(nonce))
    return new Response(null,{status:400});
  // Check the published page itself before admitting a brand new counter.
  if (!await db.prepare("SELECT 1 FROM counts WHERE id=?").bind(id).first()) {
    const ref = request.headers.get("Referer");
    if (!ref || !ref.startsWith(url.origin + "/")) return new Response(null,{status:403});
    const page = new URL(ref);
    if (page.pathname.startsWith("/api/")) return new Response(null,{status:403});
    const html = await env.ASSETS.fetch(url.origin + page.pathname);
    if (!html.ok || !html.headers.get("content-type")?.includes("text/html") ||
        (await html.text()).match(/<meta name="?counter-id"? content="?([^" >]+)/)?.[1] !== id)
      return new Response(null,{status:404});
  }
  const [,read] = await db.batch([
    db.prepare("INSERT OR IGNORE INTO receipts(id,nonce) VALUES(?,?)").bind(id,nonce),
    db.prepare("SELECT previous+visits AS n FROM counts WHERE id=?").bind(id)
  ]);
  return Response.json({[id]:read.results[0].n},{headers:{"Cache-Control":"no-store"}});
}
