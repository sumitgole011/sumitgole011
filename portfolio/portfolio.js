"use strict";

/* Sumit Gole portfolio — editorial restyle interactions.
   No dependencies. Everything degrades gracefully without JS. */

const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const $ = (s, c) => (c || document).querySelector(s);
const $$ = (s, c) => Array.from((c || document).querySelectorAll(s));

/* ---------- squares helper (seeded, contribution-graph feel) ---------- */
function fillSquares(host, count, dark) {
  if (!host) return;
  const shades = dark
    ? ["#24100F", "#5A0D12", "#9A1218", "#E1141A", "#FF5A5E"]
    : ["var(--sq0)", "var(--sq1)", "var(--sq2)", "var(--sq3)", "var(--sq4)"];
  let seed = 987654321;
  const rand = () => {
    seed = Math.imul(seed ^ (seed >>> 15), 2246822507);
    seed ^= seed >>> 13;
    return ((seed >>> 0) % 1000) / 1000;
  };
  for (let i = 0; i < count; i++) {
    const sq = document.createElement("i");
    const heat = (i % 20) / 19;
    const r = rand();
    let level = 0;
    if (r < heat * 0.7) level = 1 + Math.floor(rand() * 4);
    else if (r < 0.14) level = 1;
    sq.style.background = shades[level];
    if (!reducedMotion.matches && host.id === "loader-squares") {
      sq.style.animationDelay = ((i % 5) + Math.floor(i / 5)) * 0.07 + "s";
    }
    host.appendChild(sq);
  }
}
fillSquares($("#loader-squares"), 25, true);
fillSquares($("#ability-squares"), 60, false);
fillSquares($("#footer-squares"), 48, true);

/* ---------- loader: 000 -> 100, fast, skippable ---------- */
(function loader() {
  const el = $("#loader");
  if (!el) return;
  const count = $("#loader-count");
  const bar = $("#loader-bar");
  let done = false;
  function finish() {
    if (done) return;
    done = true;
    el.classList.add("done");
    setTimeout(() => el.remove(), 600);
  }
  el.addEventListener("click", finish);
  if (reducedMotion.matches || window.location.hash) { finish(); return; }
  const t0 = performance.now(), dur = 650;
  (function tick(now) {
    if (done) return;
    const p = Math.min((now - t0) / dur, 1);
    const eased = 1 - Math.pow(1 - p, 2);
    if (count) count.textContent = String(Math.round(eased * 100)).padStart(3, "0");
    if (bar) bar.style.width = eased * 100 + "%";
    if (p < 1) requestAnimationFrame(tick);
    else setTimeout(finish, 120);
  })(t0);
  setTimeout(finish, 2500); /* safety */
})();

/* ---------- theme: pull-cord toggle, persisted ---------- */
(function theme() {
  const toggle = $("#theme-toggle");
  if (!toggle) return;
  function reflect() {
    const dark = document.documentElement.dataset.theme === "dark";
    toggle.setAttribute("aria-pressed", String(dark));
    toggle.setAttribute("aria-label", dark ? "Switch to light theme" : "Switch to dark theme");
    toggle.title = dark ? "Pull for light mode" : "Pull for dark mode";
  }
  toggle.addEventListener("click", () => {
    const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem("theme", next); } catch (e) { /* ignore */ }
    toggle.classList.add("pulled");
    setTimeout(() => toggle.classList.remove("pulled"), 380);
    reflect();
  });
  const osTheme = window.matchMedia("(prefers-color-scheme: dark)");
  if (osTheme.addEventListener) osTheme.addEventListener("change", (event) => {
    let saved = null;
    try { saved = localStorage.getItem("theme"); } catch (e) { /* ignore */ }
    if (!saved) {
      document.documentElement.dataset.theme = event.matches ? "dark" : "light";
      reflect();
    }
  });
  reflect();
})();

/* ---------- local time (Asia/Kolkata) ---------- */
(function clock() {
  const targets = [$("#local-time"), $("#menu-time"), $("#footer-time")].filter(Boolean);
  if (!targets.length) return;
  const fmt = new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23"
  });
  function tick() {
    if (document.hidden) return;
    const text = fmt.format(new Date()) + " IST";
    targets.forEach((el) => { el.textContent = text; });
  }
  tick();
  setInterval(tick, 1000);
})();

/* ---------- overlays: menu + ability card ---------- */
function overlay(openBtn, panel, closeSelector) {
  if (!panel) return;
  let lastFocus = null;
  function open() {
    lastFocus = document.activeElement;
    panel.hidden = false;
    if (openBtn) openBtn.setAttribute("aria-expanded", "true");
    document.body.style.overflow = "hidden";
    $$("main, .chrome, .pull-cord, .to-top").forEach((el) => { el.inert = true; });
    const first = $(closeSelector, panel) || $("a, button", panel);
    if (first) first.focus();
  }
  function close(restoreFocus) {
    if (panel.hidden) return;
    panel.hidden = true;
    document.body.style.overflow = "";
    $$("main, .chrome, .pull-cord, .to-top").forEach((el) => { el.inert = false; });
    if (openBtn) openBtn.setAttribute("aria-expanded", "false");
    if (restoreFocus !== false && lastFocus && lastFocus.focus) lastFocus.focus();
  }
  if (openBtn) openBtn.addEventListener("click", open);
  $$(closeSelector, panel).forEach((b) => b.addEventListener("click", close));
  $$("a[href^='#']", panel).forEach((a) => a.addEventListener("click", () => close(false)));
  panel.addEventListener("click", (e) => { if (e.target === panel) close(); });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !panel.hidden) close();
    if (e.key === "Tab" && !panel.hidden) {
      const focusables = $$("a[href], button:not([hidden])", panel)
        .filter((el) => el.getClientRects().length > 0);
      if (!focusables.length) return;
      const first = focusables[0], last = focusables[focusables.length - 1];
      if (!panel.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
      else if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  }, true);
}
overlay($("#menu-open"), $("#menu-overlay"), "[data-close-menu]");
overlay($("#ability-open"), $("#ability-overlay"), "[data-close-ability]");

/* ---------- flipping roles ---------- */
(function roles() {
  const el = $("#role-flip");
  if (!el || reducedMotion.matches) return;
  const roles = ["RAG developer", "Python backend developer", "LangGraph builder", "Data storyteller"];
  let i = 0;
  setInterval(() => {
    if (document.hidden) return;
    el.classList.add("out");
    setTimeout(() => {
      i = (i + 1) % roles.length;
      el.textContent = roles[i];
      el.classList.remove("out");
    }, 300);
  }, 2600);
})();

/* ---------- scroll reveal + count-up ---------- */
(function reveal() {
  const items = $$(".reveal");
  if (!("IntersectionObserver" in window) || reducedMotion.matches) {
    items.forEach((el) => el.classList.add("in"));
    return;
  }
  const io = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) { entry.target.classList.add("in"); io.unobserve(entry.target); }
    });
  }, { threshold: 0.12 });
  items.forEach((el) => io.observe(el));
})();

(function countUp() {
  const values = $$("[data-count]");
  if (reducedMotion.matches || !("IntersectionObserver" in window)) return;
  values.forEach((el) => { el.textContent = "0"; });
  const io = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      io.unobserve(entry.target);
      const target = Number(entry.target.dataset.count) || 0;
      const t0 = performance.now(), dur = 1100;
      (function tick(now) {
        const p = Math.min((now - t0) / dur, 1);
        entry.target.textContent = String(Math.round(target * (1 - Math.pow(1 - p, 3))));
        if (p < 1) requestAnimationFrame(tick);
      })(t0);
    });
  }, { threshold: 0.4 });
  values.forEach((el) => io.observe(el));
})();

/* ---------- project doors / filter ---------- */
(function projectFilter() {
  const buttons = $$(".door[data-filter]");
  const cards = $$(".project-card");
  const count = $("#project-count");
  if (!buttons.length || !cards.length) return;
  buttons.forEach((button) => {
    button.addEventListener("click", () => {
      const filter = button.dataset.filter;
      buttons.forEach((b) => b.setAttribute("aria-pressed", String(b === button)));
      let shown = 0;
      cards.forEach((card) => {
        const match = filter === "all" || card.dataset.category === filter;
        card.hidden = !match;
        if (match) shown++;
      });
      if (count) count.textContent = shown + (shown === 1 ? " project" : " projects");
    });
  });
})();

/* ---------- chatbot walkthrough scenarios ---------- */
(function trace() {
  const buttons = $$("[data-scenario]");
  if (!buttons.length || !$("#trace-question")) return;
  const question = $("#trace-question"), title = $("#trace-result-title");
  const text = $("#trace-result-text"), source = $("#trace-result-source");
  const SCENARIOS = {
    booklet: {
      question: "What kind of setting is suggested for practising relaxation?",
      title: "Verified source quote",
      text: "“Choose a quiet place where you will not be interrupted”",
      source: "The Little Book of Mental Health"
    },
    outside: {
      question: "What is the weather like on Mars today?",
      title: "Outside the documents — honest fallback",
      text: "“I don’t have information about that in my documents, so I can’t answer from a verified source.”",
      source: "No passage retrieved — the chatbot admits it instead of guessing"
    }
  };
  buttons.forEach((button) => {
    button.addEventListener("click", () => {
      const scenario = SCENARIOS[button.dataset.scenario];
      if (!scenario) return;
      buttons.forEach((b) => b.setAttribute("aria-pressed", String(b === button)));
      question.textContent = scenario.question;
      title.textContent = scenario.title;
      text.textContent = scenario.text;
      source.textContent = scenario.source;
    });
  });
})();

/* ---------- story: rolling year + active entry ---------- */
(function story() {
  const entries = $$(".story-entry");
  const strips = $$(".digit-strip");
  const indexEl = $("#story-index");
  const bar = $("#story-bar");
  if (!entries.length) return;
  function setYear(year) {
    String(year).split("").forEach((digit, i) => {
      if (strips[i]) strips[i].style.transform = "translateY(-" + digit + "em)";
    });
  }
  function activate(entry, idx) {
    entries.forEach((e) => e.classList.toggle("active", e === entry));
    setYear(entry.dataset.year || "2026");
    if (indexEl) indexEl.textContent = String(idx + 1).padStart(2, "0");
    if (bar) bar.style.width = ((idx + 1) / entries.length) * 100 + "%";
  }
  activate(entries[0], 0);
  if (!("IntersectionObserver" in window)) {
    entries.forEach((e) => e.classList.add("active"));
    return;
  }
  const io = new IntersectionObserver((entriesObs) => {
    entriesObs.forEach((obs) => {
      if (obs.isIntersecting) activate(obs.target, entries.indexOf(obs.target));
    });
  }, { rootMargin: "-42% 0px -42% 0px" });
  entries.forEach((e) => io.observe(e));
})();

/* ---------- back to top + progress ring ---------- */
(function toTop() {
  const btn = $("#to-top");
  const ring = $("#ring-progress");
  if (!btn) return;
  const CIRC = 132;
  function onScroll() {
    const max = document.documentElement.scrollHeight - window.innerHeight;
    const p = max > 0 ? Math.min(window.scrollY / max, 1) : 0;
    btn.classList.toggle("show", window.scrollY > window.innerHeight * 0.85);
    if (ring) ring.style.strokeDashoffset = String(CIRC * (1 - p));
  }
  let ticking = false;
  window.addEventListener("scroll", () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => { onScroll(); ticking = false; });
  }, { passive: true });
  onScroll();
  btn.addEventListener("click", () => {
    window.scrollTo({ top: 0, behavior: reducedMotion.matches ? "auto" : "smooth" });
  });
})();

/* ---------- copy email + year ---------- */
(function misc() {
  const copyButton = $("#copy-email");
  const feedback = $("#email-feedback");
  if (copyButton) {
    copyButton.hidden = false;
    copyButton.addEventListener("click", async () => {
      const email = "sumitgole011@gmail.com";
      let copied = false;
      try {
        if (navigator.clipboard && window.isSecureContext) {
          await navigator.clipboard.writeText(email);
          copied = true;
        }
      } catch (e) { /* fall through to legacy path */ }
      if (!copied) {
        const ta = document.createElement("textarea");
        ta.value = email;
        ta.setAttribute("readonly", "");
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        try { copied = document.execCommand("copy"); } catch (e) { copied = false; }
        ta.remove();
      }
      if (feedback) feedback.textContent = copied
        ? "Email copied: " + email
        : "Copy failed — email is " + email;
    });
  }
  const year = $("#year");
  if (year) year.textContent = String(new Date().getFullYear());
})();
