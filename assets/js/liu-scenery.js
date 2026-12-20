// Runs inline immediately after the banner markup. Only the active mode draws.
(() => {
  const scene = document.querySelector(".lh-scenery");
  const root = document.documentElement;
  const mode = () => root.classList.contains("dark") ? "dark" : "light";
  const groups = {};
  let active = mode();
  let current, viewer, pending;

  // Rejection sampling keeps each Fisher-Yates swap equally likely.
  function randomIndex(count) {
    const value = new Uint32Array(1);
    const limit = 2 ** 32 - (2 ** 32 % count);
    do { crypto.getRandomValues(value); } while (value[0] >= limit);
    return value[0] % count;
  }

  function shuffle(ids) {
    const deck = ids.slice();
    for (let i = deck.length - 1; i > 0; i--) {
      const j = randomIndex(i + 1);
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    return deck;
  }

  function groupFor(name) {
    if (!groups[name]) {
      const photos = new Map([...scene.querySelectorAll(".lh-" + name)].map(p => [p.dataset.id, p]));
      const ids = [...photos.keys()];
      groups[name] = {photos, ids, key:"liu:shuffle:" + name, signature:ids.join(","), memory:null};
    }
    return groups[name];
  }

  function draw(group) {
    let state = group.memory;
    if (!group.volatile) try {
      const stored = localStorage.getItem(group.key);
      state = stored ? JSON.parse(stored) : {last:localStorage.getItem("liu:photo:" + active)};
    } catch { /* Storage may be disabled. Keep drawing in memory. */ }
    const last = state?.last;
    let deck = state?.remaining;
    if (state?.signature !== group.signature || !Array.isArray(deck) || !deck.length ||
        new Set(deck).size !== deck.length || deck.some(id => !group.photos.has(id) || id === last)) {
      deck = shuffle(group.ids);
    } else {
      deck = deck.slice();
    }
    // A restored history entry or another tab can differ from the last persisted draw.
    const avoid = group.photos.has(current?.dataset.id) ? current.dataset.id : last;
    if (deck.length === 1 && deck[0] === avoid) deck = shuffle(group.ids);
    if (deck.length > 1 && deck[0] === avoid) {
      const j = 1 + randomIndex(deck.length - 1);
      [deck[0], deck[j]] = [deck[j], deck[0]];
    }
    return deck;
  }

  function updateViewer() {
    if (viewer?.open) viewer.querySelector("img").src = current.dataset.full;
  }

  function show(group, id, remaining) {
    if (remaining) {
      group.memory = {signature:group.signature, last:id, remaining};
      try { localStorage.setItem(group.key, JSON.stringify(group.memory)); }
      catch { group.volatile = true; }
    }
    current?.removeAttribute("data-current");
    current = group.photos.get(id);
    current.setAttribute("data-current", "");
    const accent = current.dataset.accent;
    if (accent) root.style.setProperty("--photo-" + active, accent);
    else root.style.removeProperty("--photo-" + active);
    try {
      history.replaceState({...history.state, liuPhoto:id}, "");
    } catch {}
    updateViewer();
  }

  function enter(restored) {
    const group = groupFor(active);
    if (group.photos.has(restored)) return show(group, restored);
    const [id, ...remaining] = draw(group);
    show(group, id, remaining);
  }

  const back = performance.getEntriesByType("navigation")[0]?.type === "back_forward";
  enter(back && history.state?.liuPhoto);
  new MutationObserver(() => {
    if (mode() === active) return;
    pending = null;
    active = mode();
    enter();
  }).observe(root, {attributes:true, attributeFilter:["class"]});

  document.addEventListener("DOMContentLoaded", () => {
    const controls = document.querySelector(".lh-photo-controls");
    viewer = document.querySelector(".lh-viewer");
    if (!controls || !viewer) return;
    async function next() {
      if (pending) return;
      const group = groupFor(active);
      const deck = draw(group);
      const size = matchMedia("(min-width:1200px)").matches ? "lg" :
        matchMedia("(min-width:600px)").matches ? "md" : "sm";
      // Commit only a decoded photo. Retry failed photos later in this round.
      for (let i = 0; i < deck.length; i++) {
        const preview = pending = new Image();
        preview.src = group.photos.get(deck[i]).dataset[size];
        try { await preview.decode(); } catch {
          if (pending !== preview) return;
          continue;
        }
        if (pending !== preview) return;
        pending = null;
        controls.removeAttribute("title");
        const [id] = deck.splice(i, 1);
        show(group, id, deck);
        return;
      }
      pending = null;
      controls.title = "照片加载失败，请再换一张";
    }
    for (const button of document.querySelectorAll(".lh-change")) button.addEventListener("click", next);
    controls.querySelector(".lh-open").addEventListener("click", () => {
      viewer.showModal();
      updateViewer();
    });
    viewer.addEventListener("click", event => {
      if (event.target === viewer) viewer.close();
    });
    controls.hidden = false;
  });
})();
