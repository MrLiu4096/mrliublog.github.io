// Older WebViews keep the solid navigation backdrop. Hide each line before it enters the bar.
if (!CSS.supports("(animation-timeline:view()) and (animation-range:exit-crossing 0px)") && "IntersectionObserver" in window) {
  const visibleLines = new IntersectionObserver(entries => {
    for (const entry of entries) entry.target.style.opacity = entry.boundingClientRect.top < 64 ? "0" : "1";
  }, {rootMargin:"-64px 0px 0px",threshold:1});
  document.querySelectorAll(".lh-banner h1, .lh-banner p").forEach(line => visibleLines.observe(line));
}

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
  const details = card.querySelector("details");
  const clock = card.querySelector("time");
  const periods = Object.values({
morning:['08:16','早上好，今天玩点什么？','先看看窗外的光，再想想桌上那台路由器还能怎么玩。','day'],
day:['15:20','下午好，坐会儿吧。','窗外的风景，留在相机里。\n桌上的折腾，记在博客里。','day'],
evening:['18:40','傍晚好，开灯啦。','天色刚好，适合出去拍两张。\n回来再接着折腾。','evening'],
night:['22:10','晚上好，来逛逛？','从路由器到无线电，这张桌子上总有东西等着拆。','night'],
late:['01:42','这么晚，还在折腾？','我把踩过的坑写在这儿了。\n能帮你早点收工，就值了。','night']});
  let manual = -1;
  function greet() {
    const now = new Date();
    const hour = now.getHours();
    const period = hour < 5 || hour >= 23 ? 4 : hour < 12 ? 0 : hour < 17 ? 1 : hour < 20 ? 2 : 3;
    const [sample, title, message, scene] = periods[manual < 0 ? period : manual];
    const stamp = now.toTimeString().slice(0,5);
    clock.textContent = manual < 0 ? stamp : sample;
    clock.title = manual < 0 ? "当地时间" : "时段预览";
    if (!card.classList.contains(scene) || card.querySelector("h2").textContent !== title) {
      card.classList.remove("day","evening","night");
      card.classList.add(scene);
      card.querySelector("h2").textContent = title;
      card.querySelector(".words p").textContent = message;
    }
  }
  card.querySelector(".period").onclick = () => {
    manual = manual === periods.length - 1 ? -1 : manual + 1;
    greet();
  };
  greet();
  setInterval(greet, 15000);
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
      const toggle = card.querySelector(".ip button");
      const mask = ip.includes(":") ? ip.split(":").slice(0,2).join(":") + ":••••"
        : ip.split(".").slice(0,2).join(".") + ".*.*";
      function reveal(show) {
        address.textContent = show ? ip : mask;
        toggle.setAttribute("aria-label", show ? "隐藏 IP" : "显示 IP");
        toggle.setAttribute("aria-pressed", String(show));
      }
      reveal(false);
      toggle.hidden = false;
      toggle.onclick = () => reveal(toggle.getAttribute("aria-pressed") !== "true");
      details.addEventListener("toggle", () => { if (!details.open) reveal(false); });
      window.addEventListener("pagehide", () => reveal(false));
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
  let queried = false;
  details.addEventListener("toggle", () => {
    details.querySelector(".toggle span").textContent = details.open ? "收起" : "连接详情";
    if (!details.open || queried) return;
    queried = true;
    identify().then(display).catch(() => { queried = false; display({}); });
  });
})();

// Keep the original Hugo order so "最新" also restores ties and pinned posts.
(() => {
  const posts = document.querySelector(".lh-posts");
  const tools = document.querySelector(".lh-tools");
  const status = document.getElementById("lh-order");
  if (!posts || !tools) return;
  const recent = [...posts.children];
  const counter = post => post.querySelector("[data-count]");
  const views = post => Number(counter(post)?.textContent.replaceAll(",", "") || 0);
  let sort = "recent";
  function render() {
    const items = recent.slice();
    if (sort === "popular") items.sort((a, b) => views(b) - views(a));
    if (sort === "random" && items.length > 1) {
      for (let i = items.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [items[i], items[j]] = [items[j], items[i]];
      }
      if (items[0] === posts.firstElementChild) items.push(items.shift());
    }
    items.forEach((item, i) => {
      if (posts.children[i] !== item) posts.insertBefore(item, posts.children[i]);
    });
    if (items.length) status.textContent = "首篇文章为" + items[0].querySelector("h2").textContent;
  }
  const observer = new MutationObserver(() => { if (sort === "popular") render(); });
  for (const post of recent) {
    if (counter(post)) observer.observe(counter(post), {childList:true, characterData:true, subtree:true});
  }
  for (const key of ["sort", "layout"]) {
    const group = tools.querySelectorAll("[data-" + key + "]");
    for (const button of group) button.addEventListener("click", () => {
      for (const other of group) other.setAttribute("aria-pressed", String(other === button));
      if (key === "sort") {
        sort = button.dataset.sort;
        render();
      } else {
        posts.classList.toggle("cards", button.dataset.layout === "cards");
      }
    });
  }
  tools.hidden = false;
})();

(() => {
  const scene = document.querySelector(".lh-scenery");
  const controls = document.querySelector(".lh-photo-controls");
  const viewer = document.querySelector(".lh-viewer");
  if (!scene || !controls || !viewer || scene.children.length !== 2) return;
  const root = document.documentElement;
  let dark = root.classList.contains("dark");
  function update() {
    const photo = scene.children[Number(dark !== scene.classList.contains("swapped"))];
    const {full, caption} = photo.dataset;
    controls.querySelector("span").textContent = caption;
    if (!viewer.open) return;
    const image = viewer.querySelector("img");
    image.alt = caption;
    image.src = full;
    viewer.querySelector("span").textContent = caption;
  }
  for (const button of document.querySelectorAll(".lh-change")) {
    button.addEventListener("click", () => {
      scene.classList.toggle("swapped");
      update();
    });
  }
  new MutationObserver(() => {
    if (dark === root.classList.contains("dark")) return;
    dark = !dark;
    scene.classList.remove("swapped");
    update();
  }).observe(root, {attributes:true, attributeFilter:["class"]});
  controls.querySelector(".lh-open").addEventListener("click", () => {
    viewer.showModal();
    update();
  });
  viewer.addEventListener("click", event => {
    if (event.target === viewer) viewer.close();
  });
  update();
  controls.hidden = false;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  function move() {
    scene.style.transform = reduced.matches ? "" : "translateY(" + Math.max(0, scrollY) * .14 + "px)";
  }
  if ("IntersectionObserver" in window) {
    new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        move();
        window.addEventListener("scroll", move, {passive:true});
      } else window.removeEventListener("scroll", move);
    }).observe(scene.parentElement);
    reduced.addEventListener("change", move);
  }
})();

// Load the existing game only on demand. The link works without a dialog too.
(() => {
  const link = document.querySelector(".lh-corner .wuyi");
  const dialog = document.getElementById("playRoom");
  if (!link || !dialog?.showModal) return;
  const frame = dialog.querySelector("iframe");
  const close = () => dialog.close();
  dialog.querySelector("button").addEventListener("click", close);
  dialog.addEventListener("click", event => { if (event.target === dialog) close(); });
  dialog.addEventListener("close", () => {
    frame.removeAttribute("src");
    link.focus({preventScroll:true});
  });
  frame.addEventListener("load", () => {
    if (!dialog.open) return;
    const game = frame.contentDocument;
    if (!game) return;
    game.querySelectorAll("a.brand, a[href$='/games/']").forEach(anchor => {
      anchor.addEventListener("click", event => { event.preventDefault(); close(); });
    });
  });
  link.addEventListener("click", event => {
    if (event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    frame.src = link.href;
    dialog.showModal();
    frame.focus();
  });
})();
