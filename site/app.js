// app.js: shared behaviour for every page.
//   - visitor id + first-touch UTM (kept in localStorage)
//   - funnel events to /api/t, plus Meta Pixel and GA4 when configured
//   - lead forms (form.lead-form) and checkout buttons ([data-offer])

(function () {
  "use strict";

  // ---- visitor + attribution ----
  var store = {
    get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) {} },
  };
  var vid = store.get("wam_vid");
  if (!vid) {
    vid = (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2)).replace(/-/g, "");
    store.set("wam_vid", vid);
  }
  var qs = new URLSearchParams(location.search);
  var utm = {};
  try { utm = JSON.parse(store.get("wam_utm") || "{}"); } catch (e) {}
  if (qs.get("utm_source")) {
    utm = { utm_source: qs.get("utm_source"), utm_campaign: qs.get("utm_campaign") || "", utm_content: qs.get("utm_content") || "" };
    store.set("wam_utm", JSON.stringify(utm));
  }
  var attribution = function (extra) {
    var o = { vid: vid, path: location.pathname };
    for (var k in utm) o[k] = utm[k];
    for (var j in extra || {}) o[j] = extra[j];
    return o;
  };

  // ---- tracking ----
  function beacon(type, detail) {
    var body = JSON.stringify(attribution({ type: type, detail: detail || "", ref: document.referrer || "" }));
    try {
      fetch("/api/t", { method: "POST", headers: { "Content-Type": "application/json" }, body: body, keepalive: true });
    } catch (e) {}
  }
  function ga(name, params) { if (typeof gtag === "function") gtag("event", name, params || {}); }
  function pixel(name, params, eventId) {
    if (typeof fbq === "function") fbq("track", name, params || {}, eventId ? { eventID: eventId } : undefined);
  }

  var cfg = window.WAM || {};
  if (cfg.pixelId) {
    !(function (f, b, e, v, n, t, s) {
      if (f.fbq) return; n = f.fbq = function () { n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments); };
      if (!f._fbq) f._fbq = n; n.push = n; n.loaded = !0; n.version = "2.0"; n.queue = [];
      t = b.createElement(e); t.async = !0; t.src = v; s = b.getElementsByTagName(e)[0]; s.parentNode.insertBefore(t, s);
    })(window, document, "script", "https://connect.facebook.net/en_US/fbevents.js");
    fbq("init", cfg.pixelId);
    fbq("track", "PageView");
  }
  beacon("pageview");

  // ---- toast ----
  var toast = document.getElementById("toast");
  function showToast(message) {
    if (!toast) return;
    toast.textContent = message;
    toast.classList.add("show");
    setTimeout(function () { toast.classList.remove("show"); }, 4000);
  }

  // ---- lead forms ----
  document.querySelectorAll("form.lead-form[data-source]").forEach(function (form) {
    form.addEventListener("submit", async function (event) {
      event.preventDefault();
      var btn = form.querySelector('button[type="submit"]');
      var label = btn ? btn.textContent : "";
      var err = form.querySelector(".form-error");
      if (err) err.textContent = "";
      if (btn) { btn.disabled = true; btn.textContent = "Sending..."; }
      var eventId = "lead_" + vid + "_" + Date.now();
      try {
        var res = await fetch("/api/subscribe", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(attribution({
            email: form.email.value,
            website: form.website ? form.website.value : "",
            source: form.dataset.source || "lead_form",
            event_id: eventId,
          })),
        });
        var data = await res.json().catch(function () { return {}; });
        if (!res.ok) throw new Error(data.error || "Please try again in a moment.");
        pixel("Lead", {}, eventId);
        ga("generate_lead", { form: form.dataset.source || "lead_form" });
        location.href = data.redirect || "/thanks";
      } catch (e) {
        if (err) err.textContent = e.message; else showToast(e.message);
        if (btn) { btn.disabled = false; btn.textContent = label; }
      }
    });
  });

  // ---- checkout buttons ----
  document.querySelectorAll("[data-offer]").forEach(function (button) {
    button.addEventListener("click", async function (event) {
      event.preventDefault();
      var offer = button.dataset.offer;
      var label = button.textContent;
      button.disabled = true;
      button.textContent = "Loading...";
      beacon("cta", offer);
      pixel("InitiateCheckout", { content_ids: [offer] });
      ga("begin_checkout", { offer: offer });
      try {
        var payload = attribution({ offer: offer });
        if (button.dataset.session) payload.session_id = button.dataset.session;
        var res = await fetch("/api/create-checkout-session", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        var data = await res.json().catch(function () { return {}; });
        if (!res.ok || !data.url) throw new Error(data.error || "Checkout could not start. Please try again.");
        location.href = data.url;
      } catch (e) {
        showToast(e.message);
        button.disabled = false;
        button.textContent = label;
      }
    });
  });

  // "Get the free guide" buttons jump to the first lead form on the page.
  document.querySelectorAll("[data-scroll-lead]").forEach(function (el) {
    el.addEventListener("click", function (event) {
      var form = document.querySelector("form.lead-form");
      if (!form) return;
      event.preventDefault();
      form.scrollIntoView({ behavior: "smooth", block: "center" });
      var input = form.querySelector('input[type="email"]');
      if (input) setTimeout(function () { input.focus(); }, 400);
    });
  });

  // ---- nav + scroll polish ----
  var hamburger = document.getElementById("hamburger");
  var navLinks = document.getElementById("navLinks");
  if (hamburger && navLinks) {
    hamburger.addEventListener("click", function () {
      var open = navLinks.classList.toggle("open");
      hamburger.classList.toggle("active");
      hamburger.setAttribute("aria-expanded", open);
    });
    navLinks.querySelectorAll("a").forEach(function (a) {
      a.addEventListener("click", function () {
        navLinks.classList.remove("open");
        hamburger.classList.remove("active");
        hamburger.setAttribute("aria-expanded", "false");
      });
    });
  }
  var floating = document.querySelector(".floating-cta");
  if (floating) {
    var toggle = function () { floating.classList.toggle("show", window.scrollY > 420); };
    window.addEventListener("scroll", toggle, { passive: true });
    toggle();
  }

  window.WAMApp = { vid: vid, beacon: beacon, pixel: pixel, ga: ga, showToast: showToast };
})();
