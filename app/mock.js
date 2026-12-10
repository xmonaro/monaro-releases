// Local preview only: on 127.0.0.1 / localhost with ?mock=1 it stands in for Telegram and the Worker (owner role).
// On any other host it does nothing.
(function () {
  "use strict";
  if (!/^(localhost|127\.0\.0\.1)$/.test(location.hostname) || !/[?&]mock=1/.test(location.search)) return;
  var now = Math.floor(Date.now() / 1000), day = 86400;
  var contracts = [
    { id: "11111111-1111-4111-8111-111111111101", number: "L-0031", beat_name: "Night Drive", client_name: "Петров І.", client_email: "ivan@example.com", amount: 8000, status: "sent", created_at: now - day },
    { id: "11111111-1111-4111-8111-111111111102", number: "L-0030", beat_name: "Glass Room", client_name: "Коваль О.", client_email: "oksana@example.com", amount: 6500, status: "failed", error: "Documenso: 502", created_at: now - 3 * day },
    { id: "11111111-1111-4111-8111-111111111103", number: "L-0029", beat_name: "Low Tide", client_name: "Мельник Д.", client_email: "dmytro@example.com", amount: 7000, status: "signed", created_at: now - 9 * day, signed_at: now - 8 * day },
    { id: "11111111-1111-4111-8111-111111111104", number: "L-0028", beat_name: "Amber", client_name: "Петров І.", client_email: "ivan@example.com", amount: 5000, status: "signed", created_at: now - 20 * day, signed_at: now - 19 * day },
    { id: "11111111-1111-4111-8111-111111111105", number: "L-0027", beat_name: "Neon Sleep", client_name: "Шевчук А.", client_email: "anna@example.com", amount: 9000, status: "cancelled", created_at: now - 30 * day },
  ];
  var licenses = [
    { id: "22222222-2222-4222-8222-222222222201", product: "Surface", customer_name: "Ivan Petrov", email: "ivan@example.com", status: "active", activations: 1, max_machines: 1, created_at: now - 40 * day },
    { id: "22222222-2222-4222-8222-222222222202", product: "Surface", customer_name: "Oksana Koval", email: "oksana@example.com", status: "revoked", activations: 0, max_machines: 1, created_at: now - 60 * day },
    { id: "22222222-2222-4222-8222-222222222203", product: "Surface", customer_name: "Anna Shevchuk", email: "anna@example.com", status: "active", activations: 0, max_machines: 1, created_at: now - 5 * day },
  ];
  var orders = [{ purchase_id: "48211", purchase_no: 48211, amount: 49, currency: "USD", telegram_id: null, telegram_username: null, created_at: now - 2 * day }];
  var P = function (w, st, ex) { return { wav: w ? { usd: w, eur: w } : null, stems: st ? { usd: st, eur: st } : null, exclusive: ex ? { usd: ex, eur: ex } : null }; };
  var beats = [
    { message_id: 501, name: "Night Drive", bpm: 142, musical_key: "Fm", posted_at: now - 2 * day, hidden: false, is_beat: true, sold_at: null, collab: null, prices: P(2999, 5999, 29900), exclusive_hold_until: now + 3 * 3600, stems: null, wav: null },
    { message_id: 502, name: "Night Shift", bpm: 128, musical_key: "Am", posted_at: now - 5 * day, hidden: false, is_beat: true, sold_at: null, collab: "QUANTLAY", prices: P(2999, 5999, 24900), exclusive_hold_until: null, stems: null, wav: null },
    { message_id: 503, name: "Glass Room", bpm: 90, musical_key: "C♯m", posted_at: now - 9 * day, hidden: true, is_beat: true, sold_at: null, collab: null, prices: P(2999, null, null), exclusive_hold_until: null, stems: null, wav: null },
    { message_id: 504, name: "Neon Sleep", bpm: 150, musical_key: "Gm", posted_at: now - 30 * day, hidden: false, is_beat: true, sold_at: now - 20 * day, collab: null, prices: P(2999, 5999, 39900), exclusive_hold_until: null, stems: null, wav: null },
  ];
  var fullscreen = false, handlers = {}, bar;
  function emit(name) { (handlers[name] || []).forEach(function (f) { f(); }); }
  var main = { isVisible: false, onClickFn: null, setParams: function (p) { Object.keys(p).forEach(function (k) { if (k === "is_visible") main.isVisible = p[k]; if (k === "text") main.text = p[k]; if (k === "is_active") main.active = p[k]; }); main.paint(); },
    show: function () { main.isVisible = true; main.paint(); }, hide: function () { main.isVisible = false; main.paint(); },
    showProgress: function () {}, hideProgress: function () {}, onClick: function (f) { main.onClickFn = f; }, offClick: function () { main.onClickFn = null; },
    paint: function () {
      if (!bar) { bar = document.createElement("button"); bar.id = "mock-main"; bar.style.cssText = "position:fixed;left:0;right:0;bottom:0;height:52px;border:0;background:#efedf3;color:#121013;font:600 15px Archivo,sans-serif;z-index:9"; bar.onclick = function () { if (main.onClickFn) main.onClickFn(); }; document.body.appendChild(bar); }
      bar.hidden = !main.isVisible; bar.textContent = main.text || ""; bar.style.opacity = main.active === false ? ".4" : "1";
    } };
  var back = { fn: null, onClick: function (f) { back.fn = f; }, offClick: function () { back.fn = null; }, show: function () {}, hide: function () {} };
  var wa = {
    initData: "mock", initDataUnsafe: { user: { language_code: "ru" } }, platform: "macos", version: "9.0",
    isVersionAtLeast: function () { return true; },
    get isFullscreen() { return fullscreen; },
    requestFullscreen: function () { fullscreen = true; emit("fullscreenChanged"); }, exitFullscreen: function () { fullscreen = false; emit("fullscreenChanged"); },
    ready: function () {}, expand: function () {}, close: function () {}, setHeaderColor: function () {}, setBackgroundColor: function () {}, setBottomBarColor: function () {},
    disableVerticalSwipes: function () {}, enableClosingConfirmation: function () {}, disableClosingConfirmation: function () {},
    onEvent: function (n, f) { (handlers[n] = handlers[n] || []).push(f); }, offEvent: function () {},
    showConfirm: function (_t, cb) { cb(true); }, openLink: function () {}, openTelegramLink: function () {},
    HapticFeedback: { notificationOccurred: function () {} }, MainButton: main, BackButton: back,
  };
  window.Telegram = { WebApp: wa };
  window.__mock = { back: function () { if (back.fn) back.fn(); } };
  var realFetch = window.fetch;
  function reply(data, status) { return Promise.resolve(new Response(JSON.stringify(data), { status: status || 200, headers: { "content-type": "application/json" } })); }
  window.fetch = function (url, init) {
    if (String(url).indexOf("license.monaro.workers.dev") < 0) return realFetch.apply(this, arguments);
    var u = new URL(url), q = (u.searchParams.get("q") || "").toLowerCase(), method = (init && init.method) || "GET", p = u.pathname;
    function has(o) { return JSON.stringify(o).toLowerCase().indexOf(q) >= 0; }
    if (p === "/app/me") return reply({ is_owner: true, language: "ru", licenses: [{ id: "33333333-3333-4333-8333-333333333301", product_name: "Surface", customer_name: "MONARO", status: "active", max_machines: 1, machines: [{ label: "MacBook" }], created_at: now - 100 * day, download: "https://example.com/s.dmg" }], buy: [], support: "@monaro_support" });
    if (p === "/app/admin/contracts" && method === "GET") return reply({ contracts: contracts.filter(has), total: contracts.length });
    if (p === "/app/admin/contracts" && method === "POST") {
      var made = JSON.parse(init.body), draft = made.delivery === "pdf";
      return reply({ id: "11111111-1111-4111-8111-111111111199", number: "L-0032", client_email: made.client_email, status: draft ? "draft" : "sent", pdf_sent: draft || undefined }, 201);
    }
    if (p === "/app/admin/licenses" && method === "GET") return reply({ licenses: licenses.filter(has) });
    if (p === "/app/admin/orders") return reply({ orders: orders });
    if (p === "/app/admin/beats") return reply({ beats: beats.filter(has) });
    if (p === "/app/admin/beats/list") {
      var show = u.searchParams.get("show") || "visible";
      var shown = beats.filter(function (b) { return has(b.name) && (show === "all" || (show === "visible" ? !b.hidden && !b.sold_at : show === "hidden" ? b.hidden && !b.sold_at : !!b.sold_at)); });
      return reply({ beats: shown, total: shown.length, now: Math.floor(Date.now() / 1000), hold_max_until: Math.floor(Date.now() / 1000) + 7 * 24 * 3600 });
    }
    var beatPost = p.match(/^\/app\/admin\/beats\/(\d+)(\/hold)?$/);
    if (beatPost && method === "POST") {
      var beat = beats.filter(function (b) { return String(b.message_id) === beatPost[1]; })[0], body = JSON.parse(init.body || "{}"), t = Math.floor(Date.now() / 1000);
      if (!beat) return reply({ error: "not_found" }, 404);
      if (beatPost[2]) {
        if (body.until !== null && (typeof body.until !== "number" || body.until <= t || body.until > t + 7 * 24 * 3600)) return reply({ error: "bad_request" }, 400);
        beat.exclusive_hold_until = body.until;
        return reply({ ok: true, exclusive_hold_until: body.until });
      }
      if (typeof body.hidden === "boolean") beat.hidden = body.hidden;
      if (typeof body.sold === "boolean") beat.sold_at = body.sold ? (beat.sold_at || t) : null;
      return reply({ ok: true });
    }
    if (p === "/app/admin/name-ua") return reply({ ua: "Петров Іван Іванович", transcribed: ["Іванович"] });
    return reply({ ok: true });
  };
})();
