// Layout audit run inside the page. Returns a list of issues: [kind, selector, amount].
() => {
  const W = document.documentElement.clientWidth, H = innerHeight, issues = [];
  const cs = (e) => getComputedStyle(e);
  const vis = (el) => {
    const s = cs(el);
    if (s.display === "none" || s.visibility === "hidden" || Number(s.opacity) === 0) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  };
  const name = (el) => {
    if (!el) return "";
    let s = el.tagName.toLowerCase();
    if (el.id) s += "#" + el.id;
    const cl = [...el.classList].filter((c) => !/^(active|open|reveal|in|page-in|visible|show)$/.test(c)).slice(0, 2);
    if (cl.length) s += "." + cl.join(".");
    return s;
  };
  const sel = (el) => {
    const p = el.parentElement, g = p && p.parentElement;
    return (g && g !== document.body ? name(g) + " > " : "") + (p && p !== document.body ? name(p) + " > " : "") + name(el);
  };
  const srOnly = (a) => {
    const s = getComputedStyle(a);
    return s.position === "absolute" && (s.clip !== "auto" && s.clip !== "" || s.clipPath.startsWith("inset(50%") || (parseFloat(s.width) <= 1 && parseFloat(s.height) <= 1));
  };
  const hiddenAncestor = (el) => {
    for (let a = el; a; a = a.parentElement) if (a.hidden || a.getAttribute("aria-hidden") === "true" || srOnly(a)) return true;
    return false;
  };
  const scrollerX = (el) => {
    for (let a = el.parentElement; a && a !== document.body; a = a.parentElement) {
      const o = cs(a).overflowX;
      if (o !== "visible") return a;
    }
    return null;
  };
  const sw = document.documentElement.scrollWidth;
  if (sw > W + 1) issues.push(["doc-overflow-x", "document", sw - W]);
  // with a dialog open, only the dialog is checked (the page behind is covered by the backdrop)
  const root = document.querySelector("#modal:not([hidden])") || document.body;
  const all = [...root.querySelectorAll("*")].filter(
    (e) => !["SCRIPT", "STYLE", "OPTION", "BR", "NOSCRIPT", "TEMPLATE"].includes(e.tagName) && !e.closest("svg") && !hiddenAncestor(e),
  );
  for (const el of all) {
    if (!vis(el)) continue;
    const r = el.getBoundingClientRect(), s = cs(el);
    if (s.position === "fixed" && (r.right <= 0 || r.left >= W)) continue; // off-canvas drawers
    if (r.right > W + 1 || r.left < -1) {
      const c = scrollerX(el);
      if (!c) issues.push(["offscreen-x", sel(el), Math.round(Math.max(r.right - W, -r.left))]);
    }
    const p = el.parentElement;
    // (a deliberate small shift with transform, e.g. the highlighted "next departure" row, is not a layout overflow)
    const shifted = s.transform !== "none" && Math.max(r.right - p?.getBoundingClientRect().right, 0) <= 6;
    if (p && p !== document.body && !shifted && !["absolute", "fixed"].includes(s.position) && !el.matches(".sr-only,.visually-hidden")) {
      const pr = p.getBoundingClientRect(), ps = cs(p);
      const out = Math.max(r.right - pr.right, pr.left - r.left);
      if (out > 2 && ps.overflowX === "visible" && ps.display !== "contents" && pr.width > 0) issues.push(["sticks-out", sel(el), Math.round(out)]);
    }
    const tag = el.tagName;
    if (!["INPUT", "SELECT", "TEXTAREA", "IMG", "VIDEO", "CANVAS", "IFRAME"].includes(tag)) {
      if (s.webkitLineClamp && s.webkitLineClamp !== "none" && el.scrollHeight > el.clientHeight + 2) issues.push(["line-clamped", sel(el), 0]);
    }
    // fixed / sticky panels taller than the screen that cannot scroll: their end is unreachable
    if (s.position === "fixed" && r.height > 50 && r.bottom > H + 2 && !["auto", "scroll"].includes(s.overflowY) && !el.matches("#modal,.modal-backdrop"))
      issues.push(["fixed-cut", sel(el), Math.round(r.bottom - H)]);
    if (["fixed", "sticky"].includes(s.position) && el.scrollHeight > el.clientHeight + 2 && ["hidden", "clip", "visible"].includes(s.overflowY) && r.height >= H - 2)
      issues.push(["fixed-unscrollable", sel(el), el.scrollHeight - el.clientHeight]);
  }
  // Overlapping text: boxes of different text nodes that cover each other
  const boxes = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode: (n) => (n.nodeValue.trim().length > 1 ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT),
  });
  let n;
  while ((n = walker.nextNode())) {
    const el = n.parentElement;
    if (!el || el.closest("script,style,svg,select,option,textarea") || hiddenAncestor(el) || !vis(el)) continue;
    const det = el.closest("details");
    if (det && !det.open && !el.closest("summary")) continue;
    const range = document.createRange();
    range.selectNodeContents(n);
    for (const r of range.getClientRects()) {
      if (r.width < 3 || r.height < 3) continue;
      // ignore text scrolled away inside a scroll container (it is not visible)
      const inset = r.height * 0.22; // font boxes are taller than the glyphs (Arabic fonts especially)
      boxes.push({ el, fixed: !!el.closest(".sidebar,.topbar,#site-header"), r: { l: r.left, t: r.top + scrollY + inset, rr: r.right, b: r.bottom + scrollY - inset }, raw: r });
    }
  }
  const clipped = (el, r) => {
    for (let a = el.parentElement; a && a !== document.body; a = a.parentElement) {
      const s = cs(a);
      if (s.overflowX !== "visible" || s.overflowY !== "visible") {
        const ar = a.getBoundingClientRect();
        if (r.rr < ar.left || r.l > ar.right || r.b - scrollY < ar.top || r.t - scrollY > ar.bottom) return true;
      }
    }
    return false;
  };
  const vb = boxes.filter((b) => !clipped(b.el, b.r));
  const seen = new Set();
  for (let i = 0; i < vb.length; i++)
    for (let j = i + 1; j < vb.length; j++) {
      const a = vb[i].r, b = vb[j].r;
      const ix = Math.min(a.rr, b.rr) - Math.max(a.l, b.l), iy = Math.min(a.b, b.b) - Math.max(a.t, b.t);
      if (ix > 3 && iy > 4) {
        const ea = vb[i].el, eb = vb[j].el;
        if (vb[i].fixed !== vb[j].fixed) continue; // content scrolling under the fixed bars
        if (ea === eb || ea.contains(eb) || eb.contains(ea)) continue;
        const pa = cs(ea).position, pb = cs(eb).position;
        const key = sel(ea) + " ⟂ " + sel(eb);
        if (seen.has(key)) continue;
        seen.add(key);
        issues.push(["text-overlap", key, Math.round(Math.min(ix, iy))]);
      }
    }
  // text running out of its own link, button, tab or chip sideways (it then touches or covers its neighbour)
  const spillSeen = new Set();
  for (const bx of vb) {
    const box = bx.el.closest("a,button,label,.chip,.nav-link");
    if (!box || !root.contains(box)) continue;
    const s = cs(box);
    if (s.overflowX !== "visible" || s.display === "inline") continue;
    const br = box.getBoundingClientRect(), r = bx.raw;
    const out = Math.max(br.left - r.left, r.right - br.right);
    const key = sel(box);
    if (out > 2 && !spillSeen.has(key)) {
      spillSeen.add(key);
      issues.push(["text-spill", key, Math.round(out)]);
    }
  }
  // text partly cut by an ancestor that hides its overflow (entirely hidden text is a deliberate carousel / collapse)
  const cutSeen = new Set();
  for (const bx of boxes) {
    const r = bx.raw;
    for (let a = bx.el; a && a !== document.body; a = a.parentElement) {
      const s = cs(a);
      if (["auto", "scroll"].includes(s.overflowX) || ["auto", "scroll"].includes(s.overflowY)) break; // reachable by scrolling
      const hx = ["hidden", "clip"].includes(s.overflowX), hy = ["hidden", "clip"].includes(s.overflowY);
      if (!hx && !hy) continue;
      if (s.textOverflow === "ellipsis" && a === bx.el) { if (a.scrollWidth > a.clientWidth + 1) issues.push(["ellipsis", sel(a), a.scrollWidth - a.clientWidth]); break; }
      const ar = a.getBoundingClientRect();
      const inside = r.right > ar.left && r.left < ar.right && r.bottom > ar.top && r.top < ar.bottom;
      const cutX = hx && (r.right > ar.right + 2 || r.left < ar.left - 2);
      const cutY = hy && (r.bottom > ar.bottom + 3 || r.top < ar.top - 3);
      if (inside && (cutX || cutY)) {
        const k = sel(bx.el) + " in " + name(a);
        if (!cutSeen.has(k)) { cutSeen.add(k); issues.push(["text-cut", k, Math.round(Math.max(r.right - ar.right, ar.left - r.left, r.bottom - ar.bottom, ar.top - r.top))]); }
        break;
      }
    }
  }
  // Vertical scroll made of blank space: the page scrolls, yet the page body ends with more empty space than its
  // bottom padding (a stray margin, a fixed min-height...). A page whose content is simply longer scrolls normally.
  const extra = document.documentElement.scrollHeight - H;
  const m = document.querySelector("#main");
  if (extra > 0 && m) {
    const kids = [...m.children].filter((k) => vis(k) && !["absolute", "fixed"].includes(cs(k).position));
    if (kids.length) {
      const contentBottom = Math.max(...kids.map((k) => k.getBoundingClientRect().bottom));
      const blank = m.getBoundingClientRect().bottom - parseFloat(cs(m).paddingBottom) - contentBottom;
      if (blank > 4) issues.push(["blank-vscroll", "main", Math.round(Math.min(extra, blank))]);
    }
  }
  return issues;
};
