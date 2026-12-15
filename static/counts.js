(() => {
  const id = document.querySelector('meta[name="counter-id"]')?.content;
  const nodes = [...document.querySelectorAll("[data-count]")];
  function paint(data) {
    for (const node of nodes) {
      const n = data[node.dataset.count];
      if (Number.isSafeInteger(n) && n >= Number(node.textContent.replaceAll(",","")))
        node.textContent = n.toLocaleString("en-US");
    }
  }
  async function count() {
    const key = "counter-retry:" + id;
    if (!id || localStorage.getItem(id)) return;
    const nonce = localStorage.getItem(key) || crypto.randomUUID();
    localStorage.setItem(key,nonce);
    const res = await fetch("/api/views",{method:"POST",headers:{"Content-Type":"application/json"},
      body:JSON.stringify({id,nonce}),keepalive:true});
    if (!res.ok) return;
    const result = await res.json();
    if (!Number.isSafeInteger(result[id])) return;
    paint(result);
    localStorage.setItem(id,"true");
    localStorage.removeItem(key);
  }
  window.addEventListener("DOMContentLoaded",()=>{
    if (nodes.length) fetch("/api/views").then(r=>r.ok?r.json():{}).then(paint).catch(()=>{});
    if (["www.ljx1.com","localhost","127.0.0.1"].includes(location.hostname))
      count().catch(()=>{});
  });
})();
