// Reuse the per-article counters updated by counts.js, including cached values.
(() => {
  const list = document.querySelector(".lh-popular ol");
  const total = document.getElementById("lh-views");
  if (!list || !total) return;
  const items = [...list.children];
  const counter = item => item.querySelector("[data-count]");
  const value = item => Number(counter(item).textContent.replaceAll(",", ""));
  function update() {
    total.textContent = items.reduce((sum, item) => sum + value(item), 0).toLocaleString("en-US");
    items.sort((a, b) => value(b) - value(a));
    items.forEach((item, index) => {
      if (list.children[index] !== item) list.insertBefore(item, list.children[index]);
    });
  }
  const observer = new MutationObserver(update);
  for (const item of items) observer.observe(counter(item), {childList:true, subtree:true, characterData:true});
  update();
})();

// Device labels stay in the browser. Network data is not written to storage.
(() => {
  const card = document.querySelector(".lh-visitor");
  if (!card) return;
  const ua = navigator.userAgent;
  const os = /iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) ? "iPadOS"
    : /iPhone|iPod/.test(ua) ? "iOS" : /Android/.test(ua) ? "Android"
    : /Windows/.test(ua) ? "Windows" : /CrOS/.test(ua) ? "ChromeOS"
    : /Macintosh/.test(ua) ? "macOS" : /Linux/.test(ua) ? "Linux" : "未知";
  const browser = [
    [/MicroMessenger/, "微信"], [/Edg(e|A|iOS)?\//, "Edge"], [/OPR\//, "Opera"],
    [/SamsungBrowser/, "Samsung Internet"], [/Firefox|FxiOS/, "Firefox"],
    [/Chrome|CriOS/, "Chrome"], [/Safari/, "Safari"]
  ].find(([pattern]) => pattern.test(ua));
  const field = name => card.querySelector("#lh-" + name);
  field("os").textContent = os;
  field("browser").textContent = browser ? browser[1] : "未知";
  card.hidden = false;

  async function identify() {
    // Hugo server has no Pages Functions. Query only the blog's own Cloudflare trace.
    const preview = card.hasAttribute("data-preview");
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    try {
      const res = await fetch(preview ? "https://www.ljx1.com/cdn-cgi/trace" : "/api/visitor", {
        signal: controller.signal, cache: "no-store", credentials: "omit",
        redirect: "error", referrerPolicy: "no-referrer"
      });
      if (!res.ok) throw new Error();
      if (!preview) return await res.json();
      const trace = await res.text();
      return {ip: /^ip=(.+)$/m.exec(trace)?.[1], country: /^loc=(.+)$/m.exec(trace)?.[1]};
    } finally {
      clearTimeout(timer);
    }
  }
  function display({ip, country, network}) {
    const address = field("ip");
    address.textContent = "未识别";
    if (ip && /^[a-f0-9:.]{3,45}$/i.test(ip)) {
      const toggle = card.querySelector("button");
      const mask = ip.includes(":") ? ip.split(":").slice(0,2).join(":") + ":••••"
        : ip.split(".").slice(0,2).join(".") + ".*.*";
      function reveal(show) {
        address.textContent = show ? ip : mask;
        toggle.textContent = show ? "隐藏" : "显示";
        toggle.setAttribute("aria-expanded", String(show));
      }
      reveal(false);
      toggle.hidden = false;
      toggle.onclick = () => reveal(toggle.getAttribute("aria-expanded") !== "true");
      document.addEventListener("visibilitychange", () => { if (document.hidden) reveal(false); });
    }
    let region = "未识别";
    if (/^[A-Z]{2}$/.test(country) && country !== "XX") {
      region = country;
      try { region = new Intl.DisplayNames(["zh-CN"], {type:"region"}).of(country); } catch {}
    }
    field("region").textContent = region;
    if (network) {
      field("network").textContent = network;
      field("network").parentElement.hidden = false;
    }
  }
  identify().then(display).catch(() => display({}));
})();
