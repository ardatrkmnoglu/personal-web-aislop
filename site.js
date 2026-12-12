/* ardatrkmnoglu.com — alternate edition. No dependencies. */
(() => {
  "use strict";

  const body = document.body;
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));

  /* ---------- Light / dark ------------------------------------------- */

  const root = document.documentElement;
  const modeBtn = document.querySelector(".mode");
  const themeMeta = document.querySelector('meta[name="theme-color"]');
  const systemDark = matchMedia("(prefers-color-scheme: dark)");

  const syncThemeColor = () => {
    if (themeMeta) themeMeta.content = getComputedStyle(body).getPropertyValue("--bg").trim();
  };

  function setMode(mode, remember) {
    root.dataset.mode = mode;
    if (remember) { try { localStorage.setItem("mode", mode); } catch (e) {} }
    if (modeBtn) {
      const dark = mode === "dark";
      modeBtn.setAttribute("aria-pressed", String(dark));
      modeBtn.querySelector("span").textContent = dark ? "Light" : "Dark";
    }
    syncThemeColor();
  }

  setMode(root.dataset.mode || "light", false);
  if (modeBtn) {
    modeBtn.addEventListener("click", () => setMode(root.dataset.mode === "dark" ? "light" : "dark", true));
  }
  // Follow the system setting until the visitor picks one themselves.
  systemDark.addEventListener("change", (e) => {
    let saved = null;
    try { saved = localStorage.getItem("mode"); } catch (err) {}
    if (!saved) setMode(e.matches ? "dark" : "light", false);
  });

  /* ---------- Page colour follows the section in the middle of the screen */

  const scenes = [...document.querySelectorAll(".scene[data-theme]")];
  const where = document.querySelector(".where");
  const whereText = where && where.querySelector("span");
  let current = null;

  function enter(scene) {
    if (scene === current) return;
    current = scene;
    body.dataset.theme = scene.dataset.theme;
    syncThemeColor();
    if (whereText && scene.dataset.label) {
      where.classList.add("is-changing");
      requestAnimationFrame(() => requestAnimationFrame(() => {
        whereText.textContent = scene.dataset.label;
        where.classList.remove("is-changing");
      }));
    }
  }

  if (scenes.length) {
    enter(scenes[0]);
    const themeIO = new IntersectionObserver(
      (entries) => entries.forEach((e) => e.isIntersecting && enter(e.target)),
      { rootMargin: "-42% 0px -57% 0px" }
    );
    scenes.forEach((s) => themeIO.observe(s));
  }

  /* ---------- Text splitting ------------------------------------------ */

  // Wrap every word in a span, keeping inline markup (<em>, <a>, …) intact.
  function eachWord(el, make) {
    let i = 0;
    const walk = (node) => {
      [...node.childNodes].forEach((child) => {
        if (child.nodeType === 3) {
          const frag = document.createDocumentFragment();
          child.textContent.split(/(\s+)/).forEach((part) => {
            if (!part) return;
            if (/^\s+$/.test(part)) frag.appendChild(document.createTextNode(part));
            else frag.appendChild(make(part, i++));
          });
          child.replaceWith(frag);
        } else if (child.nodeType === 1) {
          walk(child);
        }
      });
    };
    walk(el);
    return i;
  }

  document.querySelectorAll(".split").forEach((el) => {
    eachWord(el, (word, i) => {
      const m = document.createElement("span");
      m.className = "m";
      const s = document.createElement("span");
      s.textContent = word;
      s.style.setProperty("--i", i);
      m.appendChild(s);
      return m;
    });
  });

  const fills = [...document.querySelectorAll(".fill")].map((el) => {
    eachWord(el, (word) => {
      const s = document.createElement("span");
      s.className = "w";
      s.textContent = word;
      return s;
    });
    return { el, words: [...el.querySelectorAll(".w")], lit: -1 };
  });

  /* ---------- Reveal on enter ----------------------------------------- */

  const revealIO = new IntersectionObserver(
    (entries) => entries.forEach((e) => {
      if (!e.isIntersecting) return;
      e.target.classList.add("in");
      revealIO.unobserve(e.target);
    }),
    { threshold: 0.12, rootMargin: "0px 0px -8% 0px" }
  );
  document.querySelectorAll(".rv, .split").forEach((el) => revealIO.observe(el));

  /* ---------- Scroll-linked bits -------------------------------------- */

  const bar = document.querySelector(".bar");
  const rays = document.querySelector(".rays");
  const strips = [...document.querySelectorAll(".strip__track")];
  const quoteImg = document.querySelector(".quote__img");
  const route = document.querySelector(".stops");

  function onScroll() {
    const y = scrollY;
    const vh = innerHeight;

    if (bar) bar.classList.toggle("is-scrolled", y > 8);
    if (rays) rays.style.setProperty("--spin", (y * 0.05).toFixed(2));

    fills.forEach((f) => {
      const r = f.el.getBoundingClientRect();
      const start = vh * 0.88, end = vh * 0.38;
      const p = clamp((start - r.top) / (start - end + r.height * 0.85));
      const lit = Math.round(p * f.words.length);
      if (lit === f.lit) return;
      f.words.forEach((w, i) => w.classList.toggle("on", i < lit));
      f.lit = lit;
    });

    strips.forEach((t) => {
      const r = t.getBoundingClientRect();
      t.style.setProperty("--x", `${((r.top - vh) * 0.45).toFixed(1)}px`);
    });

    if (quoteImg) {
      const r = quoteImg.getBoundingClientRect();
      quoteImg.style.setProperty("--q", clamp((vh - r.top) / (vh + r.height)).toFixed(3));
    }

    if (route) {
      const r = route.getBoundingClientRect();
      route.style.setProperty("--p", clamp((vh * 0.9 - r.top) / (vh * 0.5)).toFixed(3));
    }

    if (pfd) pfd.scrollP = clamp((vh - pfd.host.getBoundingClientRect().top) / (vh + pfd.host.getBoundingClientRect().height));
  }

  let queued = false;
  const queue = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; onScroll(); });
  };

  /* ---------- Primary flight display (apps.html) ---------------------- */

  const pfd = (() => {
    const host = document.querySelector("#pfd");
    if (!host) return null;
    const $ = (id) => host.querySelector(id);
    const horizon = $("#horizon"), rollPtr = $("#roll-ptr");
    const spdTape = $("#spd-tape"), altTape = $("#alt-tape"), hdgTape = $("#hdg-tape");
    const spdVal = $("#spd-val"), altVal = $("#alt-val"), hdgVal = $("#hdg-val");
    const PX_DEG = 4;            // pitch ladder scale
    const PX_KT = 2.2;           // speed tape scale
    const PX_FT = 0.18;          // altitude tape scale
    const PX_HDG = 5;            // heading tape scale

    const ladder = $("#ladder");
    let lad = "";
    for (let d = -30; d <= 30; d += 2.5) {
      if (d === 0) continue;
      const y = -d * PX_DEG;
      const major = d % 10 === 0, mid = d % 5 === 0;
      const w = major ? 30 : mid ? 16 : 7;
      lad += `<line class="tk" x1="${-w}" x2="${w}" y1="${y}" y2="${y}"/>`;
      if (major) {
        lad += `<text class="wt" x="${-w - 5}" y="${y + 4}" font-size="11" text-anchor="end">${Math.abs(d)}</text>`;
        lad += `<text class="wt" x="${w + 5}" y="${y + 4}" font-size="11">${Math.abs(d)}</text>`;
      }
    }
    ladder.innerHTML = lad;

    function tapeV(value, step, labelEvery, pxPer, x0, x1, labelX, anchor, cy) {
      let s = "";
      const span = 110 / pxPer;
      const first = Math.ceil((value - span) / step) * step;
      for (let v = first; v <= value + span; v += step) {
        if (v < 0) continue;
        const y = cy - (v - value) * pxPer;
        const isLabel = v % labelEvery === 0;
        s += `<line class="tk" x1="${x0}" x2="${isLabel ? x1 : (x0 + x1) / 2 + (x1 - x0) / 4}" y1="${y}" y2="${y}"/>`;
        if (isLabel) s += `<text class="wt" x="${labelX}" y="${y + 4}" font-size="11" text-anchor="${anchor}">${v}</text>`;
      }
      return s;
    }

    function tapeH(hdg) {
      let s = "";
      const cx = 240;
      for (let d = Math.floor((hdg - 20) / 5) * 5; d <= hdg + 20; d += 5) {
        const x = cx + (d - hdg) * PX_HDG;
        const n = ((d % 360) + 360) % 360;
        const major = n % 10 === 0;
        s += `<line class="tk" x1="${x}" x2="${x}" y1="244" y2="${major ? 252 : 248}"/>`;
        if (major) {
          const lbl = { 0: "N", 90: "E", 180: "S", 270: "W" }[n] ?? String(n / 10);
          s += `<text class="wt" x="${x}" y="264" font-size="10" text-anchor="middle">${lbl}</text>`;
        }
      }
      return s;
    }

    const state = { host, scrollP: 0, mx: 0, my: 0 };
    let t0 = performance.now(), visible = false, raf = 0;

    host.addEventListener("pointermove", (e) => {
      const r = host.getBoundingClientRect();
      state.mx = ((e.clientX - r.left) / r.width - 0.5) * 2;
      state.my = ((e.clientY - r.top) / r.height - 0.5) * 2;
    });
    host.addEventListener("pointerleave", () => { state.mx = 0; state.my = 0; });

    let roll = 0, pitch = 0;
    function frame(now) {
      const t = (now - t0) / 1000;
      const p = state.scrollP;
      const idle = reduce ? 0 : 1;
      const targetRoll = Math.sin(p * Math.PI * 3) * 24 + state.mx * 18 + Math.sin(t * 0.7) * 1.4 * idle;
      const targetPitch = Math.sin(p * Math.PI * 2 + 0.6) * 7 - state.my * 8 + Math.sin(t * 0.5) * 0.8 * idle;
      roll += (targetRoll - roll) * 0.08;
      pitch += (targetPitch - pitch) * 0.08;
      const spd = Math.round(232 + p * 58 + Math.sin(t * 0.4) * 1.5 * idle);
      const alt = Math.round((9200 + p * 5600) / 20) * 20;
      const hdg = (((95 + p * 140 + roll * 0.4) % 360) + 360) % 360;

      horizon.setAttribute("transform", `translate(240 136) rotate(${(-roll).toFixed(2)}) translate(0 ${(pitch * PX_DEG).toFixed(2)})`);
      rollPtr.setAttribute("transform", `rotate(${(-roll).toFixed(2)} 240 136)`);
      spdTape.innerHTML = tapeV(spd, 10, 20, PX_KT, 116, 106, 100, "end", 136);
      altTape.innerHTML = tapeV(alt, 100, 200, PX_FT, 362, 372, 378, "start", 136);
      hdgTape.innerHTML = tapeH(hdg);
      spdVal.textContent = spd;
      altVal.textContent = alt;
      hdgVal.textContent = String(Math.round(hdg) % 360).padStart(3, "0");

      if (visible && !reduce) raf = requestAnimationFrame(frame);
    }

    new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      cancelAnimationFrame(raf);
      if (visible) raf = requestAnimationFrame(frame);
    }).observe(host);

    if (reduce) addEventListener("scroll", () => requestAnimationFrame(frame), { passive: true });
    frame(performance.now());
    return state;
  })();

  addEventListener("scroll", queue, { passive: true });
  addEventListener("resize", queue);
  onScroll();

  /* ---------- Passkey QR (decorative, not a real code) ----------------- */

  const qr = document.querySelector("#qr");
  if (qr) {
    const N = 25;
    let seed = 20261208;
    const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
    const finder = (x, y) => {
      const inBox = (ox, oy) => x >= ox && x < ox + 7 && y >= oy && y < oy + 7;
      for (const [ox, oy] of [[0, 0], [N - 7, 0], [0, N - 7]]) {
        if (inBox(ox, oy)) {
          const dx = x - ox, dy = y - oy;
          const ring = Math.min(dx, dy, 6 - dx, 6 - dy);
          return ring === 0 || ring >= 2 ? 1 : 0;
        }
        if (x >= ox - 1 && x <= ox + 7 && y >= oy - 1 && y <= oy + 7) return 0;
      }
      return null;
    };
    let s = "";
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        const f = finder(x, y);
        const on = f === null ? rnd() > 0.52 : f === 1;
        if (!on) continue;
        const n = f === null ? Math.floor(rnd() * 900) : 0;
        s += `<rect class="${f === null ? "mod" : ""}" style="--n:${n}" x="${x}" y="${y}" width="1" height="1"/>`;
      }
    }
    qr.innerHTML = s;
  }

  /* ---------- ardonium/OS screen: type it out once --------------------- */

  const crt = document.querySelector(".crt");
  if (crt) {
    const lines = [...crt.querySelectorAll("p")];
    const texts = lines.map((p) => p.textContent);
    const cursor = document.createElement("span");
    cursor.className = "cursor";
    if (!reduce) {
      lines.forEach((p) => (p.textContent = ""));
      lines[0].appendChild(cursor);
      new IntersectionObserver(([e], obs) => {
        if (!e.isIntersecting) return;
        obs.disconnect();
        let li = 0, ci = 0;
        const tick = () => {
          if (li >= lines.length) return;
          const txt = texts[li];
          lines[li].textContent = txt.slice(0, ++ci);
          lines[li].appendChild(cursor);
          if (ci >= txt.length) { li++; ci = 0; setTimeout(tick, 380); }
          else setTimeout(tick, 34 + Math.random() * 40);
        };
        setTimeout(tick, 500);
      }, { threshold: 0.5 }).observe(crt);
    } else {
      lines[lines.length - 1].appendChild(cursor);
    }
  }

  /* ---------- About page ---------------------------------------------- */

  const age = document.querySelector("[data-age]");
  if (age) {
    const [by, bm, bd] = age.dataset.age.split("-").map(Number);
    const now = new Date();
    let a = now.getFullYear() - by;
    if (now.getMonth() + 1 < bm || (now.getMonth() + 1 === bm && now.getDate() < bd)) a--;
    age.textContent = a;
  }

  const photo = document.querySelector(".photo");
  if (photo) {
    photo.addEventListener("click", () => {
      photo.setAttribute("aria-pressed", photo.getAttribute("aria-pressed") === "true" ? "false" : "true");
    });
  }

  /* ---------- Email: assembled on demand, never in the markup ---------- */

  document.querySelectorAll(".mail").forEach((btn) => {
    btn.addEventListener("click", () => {
      const addr = ["me", "ardatrkmnoglu.com"].join("@");
      const a = document.createElement("a");
      a.href = "mailto:" + addr;
      a.className = "mail";
      a.textContent = addr;
      btn.replaceWith(a);
      a.focus();
    }, { once: true });
  });
})();
