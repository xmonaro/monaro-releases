// The cabinet in Telegram: a customer's licenses and support; the owner also gets Сегодня, Биты, Договоры, Лицензии.
// Everything shown comes from the Worker (worker/src/app.ts), which checks Telegram's signature on the
// launch data with each request. Text goes into the page only through textContent.
(function () {
  "use strict";
  var API = "https://license.monaro.workers.dev";
  var tg = window.Telegram && window.Telegram.WebApp;
  var view = document.getElementById("view");
  var tabsEl = document.getElementById("tabs");
  var langButton = document.getElementById("lang");
  var state = { me: null, tab: "products", lang: "ru", back: null, expired: false, started: false, current: null, counts: null };

  var TEXT = {
    ru: {
      products: "Продукты", support: "Поддержка", beats: "Биты", today: "Сегодня", contracts: "Договоры", licenses: "Лицензии", loading: "Загрузка…", failed: "Не удалось загрузить. Закройте и откройте приложение ещё раз.", onlyTelegram: "Приложение открывается из бота в Telegram.",
      active: "Лицензия активна, навсегда", revoked: "Лицензия отозвана", licensedTo: "Лицензия на имя", change: "Изменить", computers: "Компьютеры", none: "Не активирована", since: "Куплена", installer: "Установщик и руководство",
      installNote: "Если система блокирует установщик. macOS: Системные настройки > Конфиденциальность и безопасность > «Всё равно открыть». Windows: в окне SmartScreen «Подробнее» > «Выполнить в любом случае».",
      keyNote: "Ключ показывается один раз, в сообщении о покупке в чате с ботом. Если ключ потерян, напишите в поддержку.",
      empty: "На этом аккаунте пока нет продуктов. Ключ придёт в чат с ботом сразу после оплаты.", buy: "Купить", haveKey: "Уже есть ключ", keyLabel: "Ключ лицензии", add: "Добавить", badKey: "Такой ключ не подходит. Если он точно верный, напишите в поддержку.",
      nameLabel: "Имя в плагине", nameNote: "Плагин покажет новое имя при следующем обновлении лицензии.", save: "Сохранить", cancel: "Отмена", saveFailed: "Не удалось сохранить.",
      questions: "Вопросы по покупке, ключу или активации", write: "Написать в поддержку", bug: "Что-то работает неправильно", bugText: "Бот попросит описание в чате. Туда же можно приложить скриншот, видео или аудио.", report: "Сообщить об ошибке", reportFailed: "Сначала нажмите Start в чате с ботом.",
    },
    en: {
      products: "Products", support: "Support", beats: "Beats", today: "Today", contracts: "Contracts", licenses: "Licenses", loading: "Loading…", failed: "Could not load. Close your account and open it again.", onlyTelegram: "Your account opens from the bot in Telegram.",
      active: "License active, for life", revoked: "License revoked", licensedTo: "Licensed to", change: "Change", computers: "Computers", none: "Not activated", since: "Purchased", installer: "Installer and manual",
      installNote: "If the system blocks the installer. macOS: System Settings > Privacy & Security > Open Anyway. Windows: in the SmartScreen window, More info > Run anyway.",
      keyNote: "The key is shown only once, in your purchase message in the chat with the bot. Lost it? Write to support.",
      empty: "There are no products on this account yet. The key arrives in the chat with the bot right after payment.", buy: "Buy", haveKey: "Already have a key", keyLabel: "License key", add: "Add", badKey: "That key does not fit. If you are sure it is right, write to support.",
      nameLabel: "Name in the plug-in", nameNote: "The plug-in shows the new name at its next license refresh.", save: "Save", cancel: "Cancel", saveFailed: "Could not save.",
      questions: "Questions about a purchase, key or activation", write: "Write to support", bug: "Something not working right", bugText: "The bot asks for a description in the chat. Attach a screenshot, video or audio there too.", report: "Report a bug", reportFailed: "Press Start in the chat with the bot first.",
    },
  };
  function t(key) { return TEXT[state.lang][key]; }

  function h(tag, props) {
    var el = document.createElement(tag);
    Object.keys(props || {}).forEach(function (k) {
      if (k === "text") el.textContent = props[k];
      else if (k === "onclick") el.addEventListener("click", props[k]);
      else if (k === "className") el.className = props[k];
      else el.setAttribute(k, props[k]);
    });
    for (var i = 2; i < arguments.length; i++) if (arguments[i]) el.appendChild(arguments[i]);
    return el;
  }
  // Once the launch data has expired nothing may replace the expired screen.
  function show() { if (!state.expired) draw(Array.prototype.slice.call(arguments)); }
  function draw(nodes) {
    view.textContent = "";
    for (var i = 0; i < nodes.length; i++) if (nodes[i]) view.appendChild(nodes[i]);
    window.scrollTo(0, 0);
  }
  function button(text, onclick, className) { return h("button", { type: "button", className: "button " + (className || ""), text: text, onclick: onclick }); }
  function row(name, value) { return h("div", { className: "row" }, h("span", { text: name }), typeof value === "string" ? h("span", { text: value }) : value); }
  // A section: title (and one short line) on the left, everything else on the right (DESIGN_RULES 2). Stacked on a phone.
  function sec(left, right) {
    var l = h("div", { className: "sec-l" }), r = h("div", { className: "sec-r" });
    left.forEach(function (n) { if (n) l.appendChild(n); });
    right.forEach(function (n) { if (n) r.appendChild(n); });
    return h("section", { className: "sec" }, l, r);
  }
  function date(seconds) { return new Date(seconds * 1000).toLocaleDateString(state.lang === "ru" ? "ru-RU" : "en-GB", { year: "numeric", month: "short", day: "numeric" }); }
  function haptic(kind) { if (tg && tg.HapticFeedback) tg.HapticFeedback.notificationOccurred(kind); }

  // Launch data is valid for an hour and Telegram does not renew it while the app is open: a 401 asks to reopen it.
  // A request that hangs for 20 s is aborted and reaches the callers as a network error.
  function api(method, path, body) {
    var ctl = new AbortController();
    var timer = setTimeout(function () { ctl.abort(); }, 20000);
    return fetch(API + path, {
      method: method,
      headers: { authorization: "tma " + tg.initData, "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: ctl.signal,
    }).then(function (response) {
      if (response.status === 401) {
        // The owner's changes need a session under 15 minutes old: that is not a dead session, the screen and the draft stay.
        return response.json().catch(function () { return {}; }).then(function (data) {
          if (data.error === "auth_expired") { var error = new Error("auth_expired"); error.code = "auth_expired"; error.status = 401; throw error; }
          renderExpired();
          throw new Error("expired");
        });
      }
      return response.json().then(function (data) {
        if (!response.ok) { var error = new Error(data.error || "error"); error.code = data.error; error.field = data.field; error.status = response.status; throw error; }
        return data;
      });
    }).then(function (data) { clearTimeout(timer); return data; }, function (e) { clearTimeout(timer); throw e; });
  }

  function renderExpired() {
    state.expired = true;
    setBack(null); setMain(null); closeConfirm(false);
    draw([h("p", { text: state.lang === "ru" ? "Сессия устарела. Закройте приложение и откройте его снова." : "This session has expired. Close the app and open it again." }),
      button(state.lang === "ru" ? "Закрыть" : "Close", function () { tg.close(); })]);
  }

  function authExpiredNote() {
    return h("div", null, h("p", { className: "error", text: "Сессия устарела для изменений: закройте и снова откройте приложение" }),
      tg.close ? button("Закрыть", function () { tg.close(); }) : h("span"));
  }

  function open(url) {
    if (!/^https:\/\//i.test(url || "")) return;
    if (url.indexOf("https://t.me/") === 0) tg.openTelegramLink(url); else tg.openLink(url);
  }
  function supportUrl() { return "https://t.me/" + encodeURIComponent(state.me.support.replace(/^@/, "")); }

  // Back: the header's own button in Telegram, for screens opened from a list.
  function setBack(fn) {
    if (state.back) tg.BackButton.offClick(state.back);
    state.back = fn;
    if (fn) { tg.BackButton.onClick(fn); tg.BackButton.show(); } else tg.BackButton.hide();
  }

  // -------------------------------------------------------------------------
  // Products

  function renderProducts() {
    setBack(null);
    var me = state.me;
    if (!me.licenses.length) return renderEmpty();
    var parts = [];
    me.licenses.forEach(function (l) {
      var machines = l.machines.length ? l.machines.map(function (m) { return m.label || "?"; }).join(", ") + " (" + l.machines.length + "/" + l.max_machines + ")" : t("none") + " (0/" + l.max_machines + ")";
      var name = h("button", { type: "button", className: "link", text: l.customer_name, onclick: function () { renderName(l); } });
      var right = [row(t("licensedTo"), name), row(t("computers"), machines), row(t("since"), date(l.created_at))];
      if (l.download) {
        right.push(button(t("installer"), function () { open(l.download); }));
        right.push(h("p", { className: "note", text: t("installNote") }));
      }
      parts.push(sec([h("div", { className: "product-name", text: l.product_name }),
        h("div", { className: "status" + (l.status === "active" ? "" : " revoked"), text: t(l.status === "active" ? "active" : "revoked") })], right));
    });
    parts.push(sec([], [h("p", { className: "note", text: t("keyNote") })]));
    show.apply(null, parts);
  }

  function renderEmpty() {
    var input = h("input", { placeholder: "XXXX-XXXX-XXXX-XXXX", autocapitalize: "characters", autocomplete: "off", spellcheck: "false", id: "key" });
    var error = h("p", { className: "error" }); error.hidden = true;
    var add = button(t("add"), function () {
      add.disabled = true; error.hidden = true;
      api("POST", "/app/claim", { key: input.value }).then(function () { haptic("success"); return load(); }).catch(function () {
        haptic("error"); error.textContent = t("badKey"); error.hidden = false; add.disabled = false;
      });
    });
    var buys = state.me.buy.map(function (b) { return button(t("buy") + ": " + b.name, function () { open(b.url); }, "primary"); });
    show(sec([h("p", { text: t("empty") })], buys), sec([h("h2", { text: t("haveKey") })], [h("label", { for: "key", text: t("keyLabel") }), input, add, error]));
  }

  function renderName(l) {
    setBack(function () { renderProducts(); });
    var input = h("input", { id: "name", maxlength: "80", value: l.customer_name, autocomplete: "off" });
    var error = h("p", { className: "error", text: t("saveFailed") }); error.hidden = true;
    var save = button(t("save"), function () {
      save.disabled = true; error.hidden = true;
      api("POST", "/app/licenses/" + l.id + "/name", { name: input.value }).then(function () { haptic("success"); return load(); }).catch(function () {
        haptic("error"); error.hidden = false; save.disabled = false;
      });
    }, "primary");
    show(sec([h("h2", { text: l.product_name })], [h("label", { for: "name", text: t("nameLabel") }), input, h("p", { className: "note", text: t("nameNote") }), save, error]));
  }

  // -------------------------------------------------------------------------
  // Support

  function renderSupport() {
    setBack(null);
    var error = h("p", { className: "error", text: t("reportFailed") }); error.hidden = true;
    var report = button(t("report"), function () {
      report.disabled = true; error.hidden = true;
      api("POST", "/app/report").then(function (r) {
        if (r.sent) { tg.close(); return; }
        error.hidden = false; report.disabled = false;
      }).catch(function () { error.hidden = false; report.disabled = false; });
    });
    show(sec([h("h2", { text: t("questions") })], [button(t("write"), function () { open(supportUrl()); })]),
      sec([h("h2", { text: t("bug") }), h("p", { className: "dim small", text: t("bugText") })], [report, error]));
  }

  function debounce(fn, ms) { var timer; return function () { clearTimeout(timer); timer = setTimeout(fn, ms); }; }
  // -------------------------------------------------------------------------
  // The owner's side: Russian only, the owner's own tool. The Worker checks the owner on every call.
  // Tabs Сегодня · Биты · Договоры · Лицензии. The list tabs are cached "screens" (list + detail pane): switching tabs or
  // coming Back keeps the search, the filter, the scroll and an open contract draft. From 760 px list and detail sit side by side.

  var OFFERS_TAB = false; // stage C: the «Офферы» tab goes between Сегодня and Договоры once the Worker has the routes
  var screens = {};
  var mq = window.matchMedia("(min-width: 760px)");
  function narrow() { return !mq.matches; }
  function atLeast(v) { return !!(tg && tg.isVersionAtLeast && tg.isVersionAtLeast(v)); }

  // The main action of a screen: Telegram's MainButton (6.1) on a phone, the in-page button everywhere else.
  // `action()` returns both: `el` is the in-page button (hidden by CSS while the MainButton shows).
  var mainSpec = null, mainFn = null;
  function hasMain() { return !!(tg && tg.MainButton) && atLeast("6.1"); }
  function applyMain() {
    var use = !!mainSpec && hasMain() && narrow();
    document.body.classList.toggle("mainbtn", use);
    if (!hasMain()) return;
    if (mainFn) { tg.MainButton.offClick(mainFn); mainFn = null; }
    if (!use) { tg.MainButton.hide(); return; }
    tg.MainButton.setParams({ text: mainSpec.text, color: "#efedf3", text_color: "#121013", is_active: mainSpec.active, is_visible: true });
    if (mainSpec.progress) tg.MainButton.showProgress(false); else tg.MainButton.hideProgress();
    mainFn = function () { if (mainSpec && mainSpec.active) mainSpec.fn(); };
    tg.MainButton.onClick(mainFn);
  }
  function setMain(spec) { mainSpec = spec; applyMain(); }
  function action(text, fn) {
    var a = { text: text, fn: fn, active: true, progress: false };
    a.el = button(text, function () { if (a.active) a.fn(); }, "primary inline-main");
    a.update = function (p) {
      Object.keys(p).forEach(function (k) { a[k] = p[k]; });
      a.el.textContent = a.text; a.el.disabled = !a.active;
      if (mainSpec === a) applyMain();
    };
    return a;
  }
  if (mq.addEventListener) mq.addEventListener("change", applyMain);

  function closeConfirm(on) {
    if (!atLeast("6.2")) return;
    if (on) tg.enableClosingConfirmation(); else tg.disableClosingConfirmation();
  }

  // States of a list: loading, empty, error with a retry button.
  function boxLoading(box) { box.textContent = ""; box.appendChild(h("p", { className: "dim small", text: "Загрузка…" })); }
  function boxEmpty(box, text) { box.textContent = ""; box.appendChild(h("p", { className: "dim small", text: text })); }
  function boxError(box, text, retry) {
    box.textContent = "";
    box.appendChild(h("p", { className: "error", text: text }));
    box.appendChild(button("Повторить", retry));
  }

  // A list pane and a detail pane. On a phone one of them is shown (class `detail`), on a wide window both.
  function split(hint) {
    var s = { scroll: 0, listScroll: 0, back: null, action: null, newAction: null, dirty: false };
    s.list = h("div", { className: "pane-list" });
    s.detail = h("div", { className: "pane-detail", "data-empty": hint });
    s.root = h("div", { className: "split" }, s.list, s.detail);
    s.isOpen = function () { return s.root.classList.contains("detail"); };
    s.mark = function (id) {
      s.selected = id;
      Array.prototype.forEach.call(s.list.querySelectorAll(".list-item[data-id]"), function (b) { b.classList.toggle("on", !!id && b.getAttribute("data-id") === id); });
    };
    s.fill = function (nodes) { s.detail.textContent = ""; nodes.forEach(function (n) { if (n) s.detail.appendChild(n); }); };
    s.setBack = function (fn) { s.back = fn; setBack(fn); };
    s.setAction = function (a) { s.action = a; setMain(a); };
    s.open = function (id, nodes) {
      if (!s.isOpen()) s.listScroll = window.scrollY;
      s.root.classList.add("detail"); s.mark(id); s.fill(nodes);
      if (narrow()) window.scrollTo(0, 0);
      s.setBack(s.close); s.setAction(null);
    };
    s.close = function () {
      s.root.classList.remove("detail"); s.detail.textContent = ""; s.mark(null); s.dirty = false; closeConfirm(false);
      s.setBack(null); s.setAction(s.newAction);
      window.scrollTo(0, s.listScroll);
    };
    s.mount = function () {
      view.textContent = ""; view.appendChild(s.root);
      setBack(s.isOpen() ? s.back : null); setMain(s.action); closeConfirm(s.dirty && s.isOpen());
      window.scrollTo(0, s.scroll);
    };
    return s;
  }

  // Copying can be refused (no permission, no clipboard API): the text is selected for a manual copy instead.
  function copyText(text, node, e, done) {
    var btn = e.target;
    function manual() {
      btn.textContent = "Скопируй вручную";
      var range = document.createRange(), sel = window.getSelection();
      range.selectNodeContents(node); sel.removeAllRanges(); sel.addRange(range);
    }
    if (!navigator.clipboard) { manual(); return; }
    navigator.clipboard.writeText(text).then(function () { btn.textContent = done; }).catch(manual);
  }

  function keyBlock(key, email) {
    var copied = h("p", { className: "note", text: "Показан один раз. Лицензия на " + email + "; отправь ключ покупателю сам." });
    var code = h("code", { className: "key", text: key });
    return h("div", { className: "well", style: "margin-top:12px" }, h("span", { className: "engraved", text: "Ключ" }), code,
      button("Скопировать", function (e) { copyText(key, code, e, "Скопирован"); }), copied);
  }

  // ---- Сегодня: what waits for the owner, from the contracts and orders lists the panel already uses.

  var todaySeq = 0;
  function renderToday() {
    var box = h("div");
    show(box);
    var mine = ++todaySeq;
    function go() {
      boxLoading(box);
      var failed = false;
      function safe(promise) { return promise.catch(function (e) { if (e.message !== "expired") failed = true; return null; }); }
      Promise.all([safe(api("GET", "/app/admin/contracts?q=")), safe(api("GET", "/app/admin/orders"))]).then(function (r) {
        if (mine !== todaySeq || state.tab !== "today" || state.expired) return;
        var contracts = r[0] ? r[0].contracts : [], orders = r[1] ? r[1].orders : [];
        var sign = contracts.filter(function (c) { return c.status === "sent" || c.status === "sending"; }).length;
        var bad = contracts.filter(function (c) { return c.status === "failed" || c.status === "rejected"; }).length;
        if (r[0]) { state.counts = { contracts: sign + bad }; renderTabs(); }
        box.textContent = "";
        var left = h("div"), right = h("div");
        box.appendChild(h("div", { className: "cols" }, left, right));
        if (failed) { var warn = h("div"); boxError(warn, "Часть данных не загрузилась.", go); left.appendChild(warn); }
        if (!failed && !sign && !bad && !orders.length) left.appendChild(h("p", { className: "dim", text: "Всё сделано." }));
        if (r[0]) {
          left.appendChild(todo("Договоры на подписи", sign, function () { goContracts("sent"); }));
          left.appendChild(todo("Ошибка отправки или отказ", bad, function () { goContracts("failed"); }));
        }
        if (r[1]) left.appendChild(todo("Заказы без ключа", orders.length, function () { state.tab = "licenses"; render(); }));
        if (r[0] && contracts.length) {
          right.appendChild(h("h2", { text: "Недавнее" }));
          contracts.slice(0, 5).forEach(function (c) { right.appendChild(contractRow(c, function () { goContracts("all", c.id); })); });
        }
      });
    }
    go();
  }
  function todo(label, n, fn) {
    return h("button", { type: "button", className: "todo", onclick: fn }, h("span", { text: label }), h("span", { className: "count" + (n ? " hot" : ""), text: String(n) }));
  }
  function goContracts(filter, id) {
    state.tab = "contracts"; render();
    var s = screens.contracts;
    s.setFilter(filter);
    if (id) openContract(s, id);
  }

  // ---- Договоры

  var STATUS_RU = { draft: "Черновик (PDF)", sending: "Отправляется", sent: "На подписи в Documenso", signed: "Подписан", failed: "Ошибка отправки", rejected: "Отклонён клиентом", cancelled: "Отменён" };
  var STATUS_OK = { draft: true, sending: true, sent: true, signed: true };
  var FILTERS = [["all", "Все"], ["draft", "Черновики"], ["sent", "На подписи"], ["failed", "Ошибка"], ["signed", "Подписаны"]];
  function inFilter(f, c) {
    if (f === "sent") return c.status === "sent" || c.status === "sending";
    if (f === "failed") return c.status === "failed" || c.status === "rejected";
    if (f === "signed") return c.status === "signed";
    if (f === "draft") return c.status === "draft";
    return true;
  }
  function contractRow(c, onclick) {
    return h("button", { type: "button", className: "list-item", "data-id": c.id, onclick: onclick },
      document.createTextNode(c.number + " · " + c.beat_name),
      h("span", { className: STATUS_OK[c.status] ? "" : "revoked", text: c.client_name + " · " + c.amount + " грн · " + STATUS_RU[c.status] }));
  }

  function contractsScreen() {
    if (screens.contracts) return screens.contracts;
    var s = split("Выберите договор"); screens.contracts = s;
    var items = [], filter = "all", loaded = false, seq = 0;
    var query = h("input", { placeholder: "Номер, бит, клиент или email", autocomplete: "off", "data-search": "1", "aria-label": "Поиск договоров" });
    var box = h("div"), filters = h("div", { className: "filters" });
    s.newAction = action("Новый договор", function () { openForm(s); });
    s.action = s.newAction;
    s.items = function () { return items; };

    function paintFilters() {
      filters.textContent = "";
      FILTERS.forEach(function (f) { filters.appendChild(h("button", { type: "button", "aria-pressed": String(filter === f[0]), text: f[1], onclick: function () { s.setFilter(f[0]); } })); });
    }
    function paint() {
      var shown = items.filter(function (c) { return inFilter(filter, c); });
      if (!shown.length) { boxEmpty(box, query.value || filter !== "all" ? "Ничего не найдено." : "Договоров пока нет."); return; }
      box.textContent = "";
      shown.forEach(function (c) { var b = contractRow(c, function () { openContract(s, c.id); }); if (s.selected === c.id) b.classList.add("on"); box.appendChild(b); });
    }
    s.setFilter = function (f) { filter = f; paintFilters(); if (loaded) paint(); };
    s.load = function () {
      var mine = ++seq;
      if (!loaded) boxLoading(box);
      api("GET", "/app/admin/contracts?q=" + encodeURIComponent(query.value)).then(function (r) {
        if (mine !== seq) return;
        items = r.contracts; loaded = true; paint();
      }).catch(function (e) { if (mine === seq && e.message !== "expired" && !loaded) boxError(box, "Договоры не загрузились.", s.load); });
    };
    s.refresh = s.load;
    query.addEventListener("input", debounce(function () { loaded = false; s.load(); }, 300));
    paintFilters();
    s.list.appendChild(s.newAction.el); s.list.appendChild(h("div", { style: "height:12px" }));
    s.list.appendChild(query); s.list.appendChild(filters); s.list.appendChild(box);
    s.load();
    return s;
  }

  // The owner's signing page in Documenso, asked for at the tap (the link signs without a sign-in, so it is not kept here)
  function signButton(id, say) {
    var b = button("Подписать", function () {
      b.disabled = true;
      api("POST", "/app/admin/contracts/" + id + "/sign-link").then(function (r) {
        b.disabled = false;
        if (r.url) { haptic("success"); tg.openLink(r.url); } else { b.hidden = true; say("Ваша подпись уже стоит. Ждём клиента.", false); }
      }).catch(function (e) { b.disabled = false; haptic("error"); say("Не получилось открыть подпись. Ссылка есть и в письме от Documenso.", true, e); });
    }, "primary");
    return b;
  }

  function openContract(s, id) {
    s.open(id, [h("p", { className: "dim small", text: "Загрузка…" })]);
    var mine = s.cardSeq = (s.cardSeq || 0) + 1;
    api("GET", "/app/admin/contracts?q=" + encodeURIComponent(id)).then(function (r) {
      if (mine !== s.cardSeq) return;
      var c = r.contracts.filter(function (x) { return x.id === id; })[0];
      if (!c) { s.fill([h("p", { text: "Договор не найден." })]); return; }
      var out = h("div");
      function say(text, bad, e) {
        out.textContent = "";
        out.appendChild(e && e.code === "auth_expired" ? authExpiredNote() : h("p", { className: bad ? "error" : "note", text: text }));
      }
      function post(action) { return api("POST", "/app/admin/contracts/" + id + "/" + action); }
      function again() { openContract(s, id); s.refresh(); }
      var parts = [
        h("div", { className: "well" }, h("div", { className: "product-name", text: "№ " + c.number }),
          h("div", { className: "status" + (STATUS_OK[c.status] ? "" : " revoked"), text: STATUS_RU[c.status] })),
        row("Бит", c.beat_name), row("Клиент", c.client_name), row("Email", c.client_email), row("Сумма", c.amount + " грн"), row("Создан", date(c.created_at)),
      ];
      if (c.signed_at) parts.push(row("Подписан", date(c.signed_at)));
      if (c.error) parts.push(h("p", { className: "error", text: c.error }));
      if (c.status === "sent") {
        parts.push(signButton(id, say));
        parts.push(button("Проверить статус", function () {
          post("refresh").then(function () { haptic("success"); again(); }).catch(function (e) { haptic("error"); say("Не получилось проверить.", true, e); });
        }));
      }
      if (c.status === "draft") {
        parts.push(h("p", { className: "note", text: "Договор не отправлялся в Documenso. Подпишите PDF другим способом, например КЭП, или отправьте на подписание." }));
        parts.push(button("Отправить на подписание", function () {
          tg.showConfirm("Отправить договор № " + c.number + " на подписание в Documenso? Клиенту придёт письмо.", function (yes) {
            if (yes) post("send").then(function () { haptic("success"); again(); }).catch(function (e) { haptic("error"); say("Не отправлен.", true, e); });
          });
        }, "primary"));
      }
      if (c.status !== "cancelled") {
        parts.push(button(c.status === "signed" ? "Прислать подписанный PDF в чат" : "Прислать PDF в чат", function () {
          post("pdf").then(function () { haptic("success"); say("PDF в чате с ботом.", false); }).catch(function (e) { haptic("error"); say("Не получилось прислать PDF.", true, e); });
        }));
      }
      if (c.status === "failed") {
        parts.push(button("Отправить снова", function () {
          post("send").then(function () { haptic("success"); again(); }).catch(function (e) { haptic("error"); say("Не отправлен.", true, e); });
        }));
      }
      if (c.status === "sent" || c.status === "failed" || c.status === "draft") {
        parts.push(button("Отменить", function () {
          tg.showConfirm(c.status === "draft" ? "Отменить черновик договора № " + c.number + "?" : "Отменить договор? В Documenso он тоже отменится.", function (yes) {
            if (yes) post("cancel").then(function () { haptic("success"); again(); }).catch(function (e) { haptic("error"); say("Не отменён.", true, e); });
          });
        }, "danger"));
      }
      parts.push(h("p", { className: "mono", style: "margin-top:12px", text: c.id }));
      parts.push(out);
      s.fill(parts);
    }).catch(function (e) {
      if (mine !== s.cardSeq || e.message === "expired") return;
      s.fill([h("p", { className: "error", text: "Не удалось открыть." }), button("Повторить", function () { openContract(s, id); })]);
    });
  }

  // The form: three steps (beat and amount, client, check), the main action moves on. The draft stays in sessionStorage
  // until the contract is sent or the owner clears it. A lease is signed in Documenso (the owner first, then the client gets an email).
  var FIELD_LABELS = {
    date: "Дата", beat_name: "Название бита", wav_sha256: "SHA-256 WAV", stems_sha256: "SHA-256 трекаут", artist_name: "Имя артиста", client_name_ru: "ФИО клиента (рус.)", client_name_ua: "ФИО клиента (укр.)",
    citizenship: "Гражданство укр.", citizenship_ru: "Гражданство рус.", client_inn: "РНОКПП / ИНН", client_address_ua: "Адрес (укр.)", client_address_ru: "Адрес (рус.)",
    client_email: "Email", client_telegram: "Telegram клиента", amount_num: "Сумма", template: "Тип договора", beat_message_id: "Бит из канала",
  };
  // [key, label, input type, only for the UA + RU template, step]
  var FORM_FIELDS = [
    ["beat_name", "Название бита", "", false, 1], ["date", "Дата", "date", false, 1], ["amount_num", "Сумма, грн", "numeric", false, 1],
    ["artist_name", "Имя артиста", "", false, 1], ["wav_sha256", "SHA-256 WAV", "", false, 1], ["stems_sha256", "SHA-256 трекаут", "", false, 1],
    ["client_email", "Email (на него придёт договор)", "email", false, 2], ["client_telegram", "Telegram клиента", "", false, 2],
    ["client_name_ru", "ФИО клиента (рус.)", "", true, 2], ["client_name_ua", "ФИО клиента (укр.)", "", false, 2],
    ["citizenship", "Гражданство укр. (напр. «України»)", "", true, 2], ["citizenship_ru", "Гражданство рус. (напр. «Украины»)", "", true, 2],
    ["client_inn", "РНОКПП / ИНН", "", false, 2], ["client_address_ua", "Адрес (укр.)", "", false, 2], ["client_address_ru", "Адрес (рус.)", "", true, 2],
  ];
  var STEP_TITLES = ["Бит и сумма", "Клиент", "Проверка"];

  function kyivToday() {
    try { return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Kyiv", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date()); }
    catch (e) { return new Date().toISOString().slice(0, 10); }
  }
  function clearDraft() { try { sessionStorage.removeItem("contractDraft"); } catch (e) { /* nothing to clear */ } }

  // One id per rendered form: a retry after a lost answer sends the same id, so the Worker returns the contract it already made.
  function newRequestId() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    var b = new Uint8Array(16);
    crypto.getRandomValues(b);
    b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128;
    var x = Array.prototype.map.call(b, function (v) { return ("0" + v.toString(16)).slice(-2); }).join("");
    return x.slice(0, 8) + "-" + x.slice(8, 12) + "-" + x.slice(12, 16) + "-" + x.slice(16, 20) + "-" + x.slice(20);
  }

  function openForm(s) {
    var requestId = newRequestId();
    var draft = {};
    try { draft = JSON.parse(sessionStorage.getItem("contractDraft") || "{}") || {}; } catch (e) { draft = {}; }
    var template = /^LW?-(UA|RU)$/.test(draft.template) ? draft.template : "L-UA"; // L- Unlimited, LW- WAV
    function isWav() { return template.indexOf("LW-") === 0; }
    function isRu() { return /-RU$/.test(template); }
    // the fields not asked: the Russian column without it, the trackout's hash in a WAV licence, both hashes of a beat
    // picked from the channel (the Worker takes them from its files)
    function unused(f) { return (f[3] && !isRu()) || (f[0] === "stems_sha256" && isWav()) || (/_sha256$/.test(f[0]) && beatId !== null); }
    function showFields() { FORM_FIELDS.forEach(function (f) { wraps[f[0]].hidden = unused(f); }); }
    var beatId = typeof draft.beat_message_id === "number" ? draft.beat_message_id : null;
    var inputs = {}, wraps = {}, step = 1;
    var panes = [h("div"), h("div"), h("div")];

    function touched() { s.dirty = true; closeConfirm(true); saveDraft(); }
    function saveDraft() {
      var d = { template: template, beat_message_id: beatId };
      FORM_FIELDS.forEach(function (f) { d[f[0]] = inputs[f[0]].value; });
      try { sessionStorage.setItem("contractDraft", JSON.stringify(d)); } catch (e) { /* the draft is a convenience */ }
    }

    var tUnl = button("Unlimited", function () { setTemplate(false, isRu()); touched(); });
    var tWav = button("WAV", function () { setTemplate(true, isRu()); touched(); });
    var tUA = button("UA", function () { setTemplate(isWav(), false); touched(); });
    var tRU = button("UA + RU", function () { setTemplate(isWav(), true); touched(); });
    function setTemplate(wav, ru) {
      template = (wav ? "LW-" : "L-") + (ru ? "RU" : "UA");
      [[tUnl, !wav], [tWav, wav], [tUA, !ru], [tRU, ru]].forEach(function (t) { t[0].classList.toggle("primary", t[1]); t[0].setAttribute("aria-pressed", String(t[1])); });
      showFields();
    }

    var beatQuery = h("input", { placeholder: "Поиск по названию", autocomplete: "off", id: "cf-beat-search", "data-search": "1" });
    var beatList = h("div");
    var beatSeq = 0;
    function searchBeats() {
      var mine = ++beatSeq;
      if (!beatQuery.value.trim()) { beatList.textContent = ""; return; }
      boxLoading(beatList);
      api("GET", "/app/admin/beats?q=" + encodeURIComponent(beatQuery.value)).then(function (r) {
        if (mine !== beatSeq) return;
        if (!r.beats.length) { boxEmpty(beatList, "Ничего не найдено."); return; }
        beatList.textContent = "";
        r.beats.forEach(function (b) {
          var meta = [b.bpm ? b.bpm + " BPM" : "", b.musical_key || ""].filter(Boolean).join(" ");
          beatList.appendChild(h("button", { type: "button", className: "list-item", onclick: function () {
            inputs.beat_name.value = b.name; beatId = b.message_id; showFields(); beatList.textContent = "";
            beatList.appendChild(h("p", { className: "note", text: "Выбран бит из канала: " + b.name + ". Хэши файлов подставятся сами." }));
            touched();
          } }, document.createTextNode(b.name + (meta ? " · " + meta : ""))));
        });
      }).catch(function (e) { if (mine === beatSeq && e.message !== "expired") boxError(beatList, "Поиск не сработал.", searchBeats); });
    }
    beatQuery.addEventListener("input", debounce(searchBeats, 300));

    panes[0].appendChild(h("label", { text: "Лицензия" }));
    panes[0].appendChild(h("div", { className: "buttons" }, tUnl, tWav));
    panes[0].appendChild(h("label", { text: "Язык договора" }));
    panes[0].appendChild(h("div", { className: "buttons" }, tUA, tRU));
    panes[0].appendChild(h("label", { for: "cf-beat-search", text: "Бит из канала" }));
    panes[0].appendChild(beatQuery); panes[0].appendChild(beatList);

    FORM_FIELDS.forEach(function (f) {
      var input = h("input", { id: "cf-" + f[0], type: f[2] === "date" ? "date" : f[2] === "email" ? "email" : "text", autocomplete: "off", autocapitalize: "none" });
      if (f[2] === "numeric") input.setAttribute("inputmode", "numeric");
      if (f[2] === "date") input.max = kyivToday();
      input.value = typeof draft[f[0]] === "string" ? draft[f[0]] : f[0] === "date" ? kyivToday() : "";
      input.addEventListener("input", touched);
      inputs[f[0]] = input;
      var wrap = h("div", null, h("label", { for: "cf-" + f[0], text: f[1] }), input);
      wraps[f[0]] = wrap;
      panes[f[4] - 1].appendChild(wrap);
    });
    inputs.beat_name.addEventListener("input", function () { beatId = null; showFields(); });

    // Earlier clients: the list API returns only the short name and the email, so only the email is taken over.
    var known = [], seen = {};
    s.items().forEach(function (c) { if (c.client_email && !seen[c.client_email] && known.length < 3) { seen[c.client_email] = 1; known.push(c); } });
    if (known.length) {
      var earlier = h("div", null, h("label", { text: "Прошлые клиенты" }));
      known.forEach(function (c) {
        earlier.appendChild(h("button", { type: "button", className: "list-item", onclick: function () { inputs.client_email.value = c.client_email; touched(); inputs.client_name_ru.focus(); } },
          document.createTextNode(c.client_name), h("span", { text: c.client_email + " · договор " + c.number })));
      });
      panes[1].insertBefore(earlier, panes[1].firstChild);
    }

    // The UA name is suggested from the RU one; a value typed by hand is never replaced.
    var uaNote = h("p", { className: "note" }); uaNote.hidden = true;
    inputs.client_name_ua.parentNode.appendChild(uaNote);
    var autoUa = "", uaSeq = 0;
    inputs.client_name_ru.addEventListener("change", function () {
      var ru = inputs.client_name_ru.value.trim(), seq = ++uaSeq;
      if (!ru || (inputs.client_name_ua.value.trim() && inputs.client_name_ua.value !== autoUa)) return;
      api("GET", "/app/admin/name-ua?ru=" + encodeURIComponent(ru)).then(function (r) {
        if (seq !== uaSeq || (inputs.client_name_ua.value.trim() && inputs.client_name_ua.value !== autoUa)) return;
        autoUa = inputs.client_name_ua.value = r.ua;
        uaNote.textContent = r.transcribed.length ? "Проверь: " + r.transcribed.join(", ") : "";
        uaNote.hidden = !r.transcribed.length;
        saveDraft();
      }).catch(function () {});
    });

    var summary = h("div");
    panes[2].appendChild(summary);
    panes[2].appendChild(h("p", { className: "note", text: "Подпись в Documenso: сначала вы, потом клиент. Подписать можно сразу после отправки, здесь или по письму." }));
    panes[2].appendChild(h("p", { className: "note", text: "«Сохранить PDF»: договор получит номер, бот пришлёт PDF в чат, в Documenso ничего не уйдёт. Так можно подписать КЭП." }));
    var error = h("p", { className: "error" }); error.hidden = true;
    var clear = h("button", { type: "button", className: "link", style: "margin-top:24px", text: "Очистить черновик", onclick: function () { clearDraft(); openForm(s); } });

    function fail(text) { haptic("error"); error.textContent = text; error.hidden = false; }
    function paintSummary() {
      summary.textContent = "";
      FORM_FIELDS.slice().sort(function (a, b) { return a[4] - b[4]; }).forEach(function (f) {
        if (unused(f)) return;
        var v = inputs[f[0]].value.trim();
        summary.appendChild(row(f[1].replace(/ \(.*$/, ""), v || h("span", { className: "dim", text: "—" })));
      });
      summary.appendChild(row("Тип договора", (isWav() ? "WAV" : "Unlimited") + ", " + (isRu() ? "UA + RU" : "UA")));
    }
    var steps = h("div", { className: "steps" }, h("i"), h("i"), h("i"));
    var stepTitle = h("span", { className: "engraved" });
    var next = action("Дальше", function () { advance(); });
    var savePdf = button("Сохранить PDF", function () { if (!busy) send("pdf"); });
    var busy = false;
    var form = h("div", null, h("h2", { text: "Новый договор" }), steps, stepTitle, h("div", { style: "height:8px" }), panes[0], panes[1], panes[2], error, next.el, savePdf, clear);

    function setStep(n) {
      step = n; error.hidden = true;
      panes.forEach(function (p, i) { p.hidden = i !== n - 1; });
      Array.prototype.forEach.call(steps.children, function (b, i) { b.classList.toggle("on", i < n); });
      stepTitle.textContent = "Шаг " + n + " из 3 · " + STEP_TITLES[n - 1];
      clear.hidden = n !== 1;
      savePdf.hidden = n !== 3;
      if (n === 3) paintSummary();
      next.update({ text: n === 3 ? "Отправить на подпись" : "Дальше", active: true, progress: false });
      s.setAction(next);
      s.setBack(n > 1 ? function () { setStep(n - 1); } : s.close);
      window.scrollTo(0, 0);
    }
    function advance() {
      if (step === 1 && (!inputs.beat_name.value.trim() || !inputs.amount_num.value.trim())) { fail("Укажи название бита и сумму."); return; }
      if (step === 2 && (!/@/.test(inputs.client_email.value) || !inputs.client_name_ua.value.trim())) { fail("Укажи email и ФИО клиента (укр.)."); return; }
      if (step < 3) { setStep(step + 1); return; }
      send("documenso");
    }
    function send(delivery) {
      error.hidden = true;
      var body = { template: template, request_id: requestId, delivery: delivery };
      if (beatId !== null) body.beat_message_id = beatId;
      FORM_FIELDS.forEach(function (f) { body[f[0]] = unused(f) ? "" : inputs[f[0]].value.trim(); }); // a value left in a hidden field is not sent
      body.amount_num = body.amount_num.replace(/\s/g, "");
      busy = true; savePdf.disabled = true;
      next.update({ active: false, progress: true });
      api("POST", "/app/admin/contracts", body).then(function (r) {
        haptic("success"); busy = false; savePdf.disabled = false;
        clearDraft(); requestId = newRequestId(); s.dirty = false; closeConfirm(false);
        s.refresh();
        var draft = r.status === "draft", toSign = r.status === "sent" && r.id, signOut = h("div");
        s.fill([h("h2", { text: draft ? "Договор сохранён" : r.status === "failed" ? "Договор создан, но не отправился" : "Договор отправлен на подпись" }), row("Номер", r.number), row("Клиент", r.client_email),
          draft ? h("p", { className: r.pdf_sent ? "note" : "error", text: r.pdf_sent ? "PDF в чате с ботом. В Documenso договор не отправлялся." : "PDF не дошёл в чат. Откройте договор и нажмите «Прислать PDF в чат»." })
            : r.status === "failed" ? h("p", { className: "error", text: r.error || "" }) : h("p", { className: "note", text: "Сначала ваша подпись, потом Documenso отправит письмо клиенту." }),
          toSign ? signButton(r.id, function (text, bad, e) { signOut.textContent = ""; signOut.appendChild(e && e.code === "auth_expired" ? authExpiredNote() : h("p", { className: bad ? "error" : "note", text: text })); }) : null, signOut,
          r.id ? button("Открыть договор", function () { openContract(s, r.id); }, toSign ? "" : "primary") : null,
          button("К договорам", function () { s.close(); })]);
        s.setBack(s.close); s.setAction(null);
      }).catch(function (e) {
        busy = false; savePdf.disabled = false;
        next.update({ active: true, progress: false });
        if (e.message === "expired") return;
        if (e.code === "auth_expired") { haptic("error"); error.textContent = ""; error.appendChild(authExpiredNote()); error.hidden = false; return; }
        if (e.code === "bad_request") {
          var field = FORM_FIELDS.filter(function (f) { return f[0] === e.field; })[0];
          if (field) setStep(field[4]);
          fail("Проверь поле: " + (FIELD_LABELS[e.field] || e.field || "?") + ".");
        } else fail("Не отправлен. Проверь сеть и повтори.");
      });
    }

    s.open("", [form]);
    setTemplate(isWav(), isRu());
    setStep(1);
    if (beatId !== null) beatList.appendChild(h("p", { className: "note", text: "Выбран бит из канала." }));
  }

  // ---- Биты: the owner's list of beats with status and hold; the hold (бронь) is set until a day and a time in Kyiv.
  // The Worker accepts a hold up to `hold_max_until` (set by the server) and takes the time as unix seconds.

  var KYIV = "Europe/Kyiv";
  try { new Intl.DateTimeFormat("ru-RU", { timeZone: KYIV }); } catch (e) { KYIV = "Europe/Kiev"; }
  var clockShift = 0; // the Worker's clock minus this device's, in seconds
  function serverNow() { return Math.floor(Date.now() / 1000) + clockShift; }
  function kyivParts(sec) {
    var p = {};
    new Intl.DateTimeFormat("en-GB", { timeZone: KYIV, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(new Date(sec * 1000)).forEach(function (x) { p[x.type] = x.value; });
    return p;
  }
  function kyivFields(sec) { var p = kyivParts(sec); return { date: p.year + "-" + p.month + "-" + p.day, time: p.hour + ":" + p.minute }; }
  // Kyiv wall clock ("2026-12-12", "18:00") to unix seconds; null for an empty or broken field.
  function kyivToUnix(day, time) {
    var d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day || ""), t = /^(\d{2}):(\d{2})$/.exec(time || "");
    if (!d || !t) return null;
    var wall = Date.UTC(+d[1], +d[2] - 1, +d[3], +t[1], +t[2]) / 1000;
    function offset(sec) { var p = kyivParts(sec); return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute) / 1000 - Math.floor(sec / 60) * 60; }
    return wall - offset(wall - offset(wall - 3 * 3600));
  }
  // "2026-12-12" to "12.12.2026": the locale never picks the format
  function dmy(iso) { var d = iso.split("-"); return d[2] + "." + d[1] + "." + d[0]; }
  // "до 12.12.2026, 18:00"
  function holdText(sec) {
    var at = new Date(sec * 1000);
    return "до " + dmy(kyivFields(sec).date) + ", " + new Intl.DateTimeFormat("ru-RU", { timeZone: KYIV, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(at);
  }
  function usd(cents) { return "$" + (cents % 100 ? (cents / 100).toFixed(2) : String(cents / 100)); }
  function priceLine(b) {
    var p = b.prices, out = [];
    if (p.wav) out.push("WAV " + usd(p.wav.usd));
    if (p.stems) out.push("Unlimited " + usd(p.stems.usd));
    if (p.exclusive) out.push("Эксклюзив " + usd(p.exclusive.usd));
    return out.join(" · ");
  }
  function holdOn(b) { return (b.exclusive_hold_until || 0) > serverNow(); }
  // the one status of a beat: [text, is it live]
  function beatStatus(b) {
    if (b.sold_at) return ["Продан", false];
    if (b.is_beat === false) return ["Не бит", false];
    if (b.hidden) return ["Скрыт", false];
    if (holdOn(b)) return ["Бронь " + holdText(b.exclusive_hold_until), true];
    return ["В продаже", false];
  }
  var BEAT_FILTERS = [["visible", "В продаже"], ["hidden", "Скрыты"], ["sold", "Проданы"], ["all", "Все"]];

  function beatRow(b, onclick) {
    var st = beatStatus(b), meta = [b.bpm ? b.bpm + " BPM" : "", b.musical_key || ""].filter(Boolean).join(" ");
    var line = h("span", { text: [meta, priceLine(b)].filter(Boolean).join(" · ") || "без цены" });
    var status = h("span", { className: st[1] ? "live" : "", text: st[0] });
    return h("button", { type: "button", className: "list-item", "data-id": String(b.message_id), onclick: onclick }, document.createTextNode(b.name), line, status);
  }

  function beatsScreen() {
    if (screens.beats) return screens.beats;
    var s = split("Выберите бит"); screens.beats = s;
    var items = [], total = 0, show = "visible", loaded = false, seq = 0, holdMax = 0;
    var query = h("input", { placeholder: "Название бита", autocomplete: "off", "data-search": "1", "aria-label": "Поиск битов" });
    var box = h("div"), filters = h("div", { className: "filters" }), more = h("div");
    s.holdMax = function () { return holdMax; };

    function paintFilters() {
      filters.textContent = "";
      BEAT_FILTERS.forEach(function (f) { filters.appendChild(h("button", { type: "button", "aria-pressed": String(show === f[0]), text: f[1], onclick: function () { s.setShow(f[0]); } })); });
    }
    function paint() {
      more.textContent = "";
      if (!items.length) { boxEmpty(box, query.value || show !== "visible" ? "Ничего не найдено." : "Битов пока нет."); return; }
      box.textContent = "";
      items.forEach(function (b) { var row = beatRow(b, function () { openBeat(s, b.message_id); }); if (s.selected === String(b.message_id)) row.classList.add("on"); box.appendChild(row); });
      if (items.length < total) more.appendChild(button("Ещё", function () { s.load(true); }));
    }
    s.item = function (id) { return items.filter(function (b) { return b.message_id === id; })[0] || null; };
    s.paint = paint;
    s.setShow = function (f) { show = f; paintFilters(); loaded = false; s.load(); };
    s.load = function (append) {
      var mine = ++seq, offset = append ? items.length : 0;
      if (!loaded) boxLoading(box);
      api("GET", "/app/admin/beats/list?show=" + show + "&offset=" + offset + "&q=" + encodeURIComponent(query.value)).then(function (r) {
        if (mine !== seq) return;
        clockShift = r.now - Math.floor(Date.now() / 1000); holdMax = r.hold_max_until; total = r.total;
        items = append ? items.concat(r.beats) : r.beats; loaded = true; paint();
      }).catch(function (e) { if (mine === seq && e.message !== "expired" && !loaded) boxError(box, "Биты не загрузились.", function () { s.load(); }); });
    };
    s.refresh = function () { s.load(); };
    query.addEventListener("input", debounce(function () { loaded = false; s.load(); }, 300));
    paintFilters();
    s.list.appendChild(query); s.list.appendChild(filters); s.list.appendChild(box); s.list.appendChild(more);
    s.load();
    return s;
  }

  function openBeat(s, id) {
    var b = s.item(id);
    if (!b) return;
    var mine = s.cardSeq = (s.cardSeq || 0) + 1;
    s.open(String(id), []);
    var status = h("div", { className: "status" }), out = h("div");
    function say(text, bad, e) {
      out.textContent = "";
      out.appendChild(e && e.code === "auth_expired" ? authExpiredNote() : h("p", { className: bad ? "error" : "note", text: text }));
    }
    var holdBox = h("div");
    var parts = [
      h("div", { className: "well" }, h("div", { className: "product-name", text: b.name }), status),
      row("BPM", b.bpm ? String(b.bpm) : "—"), row("Тональность", b.musical_key || "—"),
    ];
    if (b.collab) parts.push(row("Соавтор", b.collab));
    ["wav", "stems", "exclusive"].forEach(function (k, i) { parts.push(row(["WAV", "Unlimited", "Эксклюзив"][i], b.prices[k] ? usd(b.prices[k].usd) : "не продаётся")); });
    if (b.posted_at) parts.push(row("Выложен", date(b.posted_at)));
    parts.push(holdBox);

    function repaint() {
      var cur = s.item(id), st = beatStatus(b);
      if (cur && cur !== b) { cur.exclusive_hold_until = b.exclusive_hold_until; cur.hidden = b.hidden; }
      status.textContent = st[0]; status.classList.toggle("revoked", !!(b.hidden && !b.sold_at));
      s.paint(); s.mark(String(id));
    }
    function post(path, body) { return api("POST", "/app/admin/beats/" + id + path, body); }

    // the hold
    function paintHold() {
      holdBox.textContent = "";
      if (b.is_beat === false || b.sold_at) { s.setAction(null); return; }
      var on = holdOn(b);
      var fields = kyivFields(on ? b.exclusive_hold_until : serverNow() + 2 * 3600);
      var st = { date: fields.date, hh: fields.time.slice(0, 2), mm: ("0" + Math.floor(+fields.time.slice(3) / 15) * 15).slice(-2) };
      var WD = ["Вс", "Пн", "Вт", "Ср", "Чт", "Пт", "Сб"];
      var today = kyivParts(serverNow()), lastDay = kyivFields(s.holdMax()).date, chips = [];
      var dayRow = h("div", { className: "chips", role: "group", "aria-label": "День" });
      for (var i = 0; i < 8; i++) {
        var dt = new Date(Date.UTC(+today.year, +today.month - 1, +today.day + i)), iso = dt.toISOString().slice(0, 10);
        if (iso > lastDay) break;
        (function (iso, dt) {
          var chip = h("button", { type: "button", className: "chip", "data-date": iso, text: WD[dt.getUTCDay()] + " " + dmy(iso).slice(0, 5), onclick: function () { st.date = iso; paint(); check(); } });
          chips.push(chip); dayRow.appendChild(chip);
        })(iso, dt);
      }
      function pick(id, label, values, key) {
        var sel = h("select", { id: id, "aria-label": label });
        values.forEach(function (v) { sel.appendChild(h("option", { value: v, text: v })); });
        sel.addEventListener("change", function () { st[key] = sel.value; paint(); check(); });
        return sel;
      }
      var hours = [], mins = ["00", "15", "30", "45"];
      for (var k = 0; k < 24; k++) hours.push(("0" + k).slice(-2));
      var hh = pick("hold-hh", "Часы", hours, "hh"), mm = pick("hold-mm", "Минуты", mins, "mm");
      var sum = h("p", { className: "when-sum" });
      function paint() {
        chips.forEach(function (c) { c.setAttribute("aria-pressed", c.getAttribute("data-date") === st.date ? "true" : "false"); });
        hh.value = st.hh; mm.value = st.mm;
      }
      var problem = h("p", { className: "error" }); problem.hidden = true;
      var set = action("Поставить бронь", function () { apply(); });
      var presets = h("div", { className: "filters presets" });
      [1, 2, 4, 8].forEach(function (n) {
        presets.appendChild(h("button", { type: "button", text: "+" + n + " ч", onclick: function () {
          var f = kyivFields(Math.min(serverNow() + n * 3600, s.holdMax() - 30)); st.date = f.date; st.hh = f.time.slice(0, 2); st.mm = ("0" + Math.floor(+f.time.slice(3) / 15) * 15).slice(-2); paint(); check();
        } }));
      });
      function chosen() { return kyivToUnix(st.date, st.hh + ":" + st.mm); }
      function check() {
        var at = chosen(), text = "", ok = false;
        if (at === null) text = "Выберите день и время.";
        else if (at <= serverNow()) text = "Это время уже прошло.";
        else if (at > s.holdMax()) text = "Дальше всего можно " + holdText(s.holdMax()) + ".";
        else ok = true;
        sum.textContent = at === null ? "" : holdText(at) + " (Киев)";
        problem.textContent = text; problem.hidden = ok || !text;
        set.update({ text: ok ? "Бронь " + holdText(at) : "Поставить бронь", active: ok });
      }
      function apply() {
        var at = chosen();
        if (at === null) return;
        set.update({ active: false, progress: true });
        post("/hold", { until: at }).then(function (r) {
          haptic("success"); b.exclusive_hold_until = r.exclusive_hold_until; paintHold(); repaint();
        }).catch(function (e) {
          haptic("error"); set.update({ progress: false }); check();
          if (e.message === "expired") return;
          say(e.code === "bad_request" ? "Сервер не принял это время. Выберите другое." : e.code === "not_found" ? "Бит не найден." : "Не получилось. Проверьте сеть и повторите.", true, e);
        });
      }
      holdBox.appendChild(h("h2", { text: "Бронь эксклюзива" }));
      holdBox.appendChild(h("p", { className: on ? "live" : "dim", text: on ? "Бронь стоит " + holdText(b.exclusive_hold_until) + ". Время Киева." : "Брони нет. Время Киева." }));
      holdBox.appendChild(h("p", { className: "dim small", text: "Пока бронь стоит, эксклюзив нельзя предложить и купить на сайте. WAV и Unlimited продаются." }));
      holdBox.appendChild(h("div", { className: "when" },
        h("span", { className: "when-l", text: "День" }), dayRow,
        h("span", { className: "when-l", text: "Время" }), h("div", { className: "clock" }, hh, h("span", { text: ":" }), mm)));
      holdBox.appendChild(sum);
      holdBox.appendChild(presets);
      holdBox.appendChild(problem);
      holdBox.appendChild(set.el);
      if (on) {
        holdBox.appendChild(button("Снять бронь", function () {
          post("/hold", { until: null }).then(function () { haptic("success"); b.exclusive_hold_until = null; paintHold(); repaint(); say("Бронь снята.", false); })
            .catch(function (e) { haptic("error"); say("Не получилось снять.", true, e); });
        }));
      }
      s.setAction(set);
      paint();
      check();
    }

    // hide / show on the site
    function paintVisibility() {
      if (b.is_beat === false || b.sold_at) return null;
      var toggle = button(b.hidden ? "Показать на сайте" : "Скрыть с сайта", function () {
        function go() {
          post("", { hidden: !b.hidden }).then(function () { haptic("success"); b.hidden = !b.hidden; toggle.textContent = b.hidden ? "Показать на сайте" : "Скрыть с сайта"; repaint(); say(b.hidden ? "Бит скрыт." : "Бит снова на сайте.", false); })
            .catch(function (e) { haptic("error"); say("Не получилось.", true, e); });
        }
        if (b.hidden) go(); else tg.showConfirm("Скрыть бит «" + b.name + "» с сайта?", function (yes) { if (yes) go(); });
      });
      return toggle;
    }
    // sold by hand (an exclusive sold in direct messages): the beat leaves the site; a contract's mark is not taken off here
    function paintSold() {
      if (b.is_beat === false) return null;
      function apply(sold) {
        post("", { sold: sold }).then(function () {
          haptic("success");
          var at = sold ? serverNow() : null, cur = s.item(id);
          b.sold_at = at; if (cur) cur.sold_at = at;
          s.paint(); openBeat(s, id);
        }).catch(function (e) {
          haptic("error");
          say(e.code === "sold_by_contract" ? "Бит продан по договору. Эту отметку здесь не снять." : e.code === "not_found" ? "Бит не найден." : "Не получилось. Проверьте сеть и повторите.", true, e);
        });
      }
      if (b.sold_at) return button("Снять отметку «Продан»", function () {
        tg.showConfirm("Вернуть бит «" + b.name + "» в продажу?", function (yes) { if (yes) apply(false); });
      });
      return button("Отметить проданным", function () {
        tg.showConfirm("Отметить бит «" + b.name + "» проданным? Он пропадёт с сайта.", function (yes) { if (yes) apply(true); });
      });
    }
    parts.push(paintVisibility());
    parts.push(paintSold());
    parts.push(out);
    parts.push(h("p", { className: "mono", style: "margin-top:12px", text: "post " + id }));
    s.fill(parts);
    repaint();
    paintHold();
  }

  // ---- Лицензии

  function licensesScreen() {
    if (screens.licenses) return screens.licenses;
    var s = split("Выберите лицензию"); screens.licenses = s;
    var query = h("input", { id: "query", placeholder: "Почта, имя или id", autocomplete: "off", "data-search": "1", "aria-label": "Поиск лицензий" });
    var found = h("div"), orders = h("div"), ordersTitle = h("h2", { text: "Заказы без ключа" });
    var findSeq = 0, foundOnce = false;

    function find() {
      var mine = ++findSeq;
      if (!foundOnce) boxLoading(found);
      api("GET", "/app/admin/licenses?q=" + encodeURIComponent(query.value)).then(function (r) {
        if (mine !== findSeq) return;
        foundOnce = true;
        if (!r.licenses.length) { boxEmpty(found, "Ничего не найдено."); return; }
        found.textContent = "";
        r.licenses.forEach(function (l) {
          var b = h("button", { type: "button", className: "list-item" + (s.selected === l.id ? " on" : ""), "data-id": l.id, onclick: function () { openLicense(s, l.id); } },
            document.createTextNode(l.customer_name),
            h("span", { className: l.status === "active" ? "" : "revoked", text: (l.email || "без почты") + (l.status === "active" ? "" : ", отозвана") }));
          found.appendChild(b);
        });
      }).catch(function (e) { if (mine === findSeq && e.message !== "expired" && !foundOnce) boxError(found, "Поиск не сработал.", find); });
    }
    s.find = find;
    query.addEventListener("input", debounce(function () { foundOnce = false; find(); }, 300));

    function loadOrders() {
      if (!orders.firstChild) boxLoading(orders);
      api("GET", "/app/admin/orders").then(function (r) {
        orders.textContent = "";
        ordersTitle.textContent = "Заказы без ключа" + (r.orders.length ? " · " + r.orders.length : "");
        if (!r.orders.length) { orders.appendChild(h("p", { className: "dim small", text: "Все оплаченные ключи выданы." })); return; }
        r.orders.forEach(function (o) {
          var who = o.telegram_username ? "@" + o.telegram_username : o.telegram_id ? "ID " + o.telegram_id : "без Telegram ID";
          orders.appendChild(h("div", { className: "row" }, h("span", { text: o.purchase_id + ", " + date(o.created_at) }), h("span", { text: who })));
          if (!o.telegram_id) {
            var input = h("input", { inputmode: "numeric", placeholder: "Telegram ID покупателя", style: "margin-top:12px", "aria-label": "Telegram ID покупателя" });
            orders.appendChild(input);
            orders.appendChild(button("Назначить покупателя", function () {
              api("POST", "/app/admin/orders/" + o.purchase_id + "/assign", { telegram_id: Number(input.value) }).then(function () { haptic("success"); loadOrders(); }).catch(function (e) {
                haptic("error");
                if (e.code === "auth_expired") orders.appendChild(authExpiredNote());
              });
            }));
          }
        });
      }).catch(function (e) { if (e.message !== "expired" && !orders.firstChild) boxError(orders, "Заказы не загрузились.", loadOrders); });
    }
    s.refresh = function () { find(); loadOrders(); };

    // A new license opens on demand: it is rare next to searching.
    var email = h("input", { id: "email", type: "email", placeholder: "buyer@example.com", autocapitalize: "none", autocomplete: "off" });
    var name = h("input", { id: "owner-name", placeholder: "Иван Петров", autocomplete: "off" });
    var result = h("div");
    var create = button("Создать лицензию", function () {
      create.disabled = true; result.textContent = "";
      api("POST", "/app/admin/licenses", { email: email.value, name: name.value }).then(function (r) {
        haptic("success"); email.value = ""; name.value = ""; create.disabled = false;
        result.appendChild(keyBlock(r.key, r.email));
      }).catch(function (e) {
        haptic("error"); create.disabled = false;
        if (e.code === "auth_expired") { result.appendChild(authExpiredNote()); return; }
        result.appendChild(h("p", { className: "error", text: "Не создана: проверь почту." }));
      });
    }, "primary");
    var fresh = h("div", null, h("label", { for: "email", text: "Почта" }), email, h("label", { for: "owner-name", text: "Имя, необязательно" }), name, create, result);
    fresh.hidden = true;
    var toggle = h("button", { type: "button", className: "link", style: "margin-top:16px", "aria-expanded": "false", text: "Новая лицензия", onclick: function () {
      fresh.hidden = !fresh.hidden; toggle.setAttribute("aria-expanded", String(!fresh.hidden));
      if (!fresh.hidden) email.focus();
    } });

    s.list.appendChild(query); s.list.appendChild(found); s.list.appendChild(toggle); s.list.appendChild(fresh);
    s.list.appendChild(ordersTitle); s.list.appendChild(orders);
    s.refresh();
    return s;
  }

  function openLicense(s, id) {
    s.open(id, [h("p", { className: "dim small", text: "Загрузка…" })]);
    var mine = s.cardSeq = (s.cardSeq || 0) + 1;
    api("GET", "/app/admin/licenses?q=" + encodeURIComponent(id)).then(function (r) {
      if (mine !== s.cardSeq) return;
      var l = r.licenses[0];
      if (!l) { s.fill([h("p", { text: "Лицензия не найдена." })]); return; }
      var out = h("div");
      function act(action, done) {
        return api("POST", "/app/admin/licenses/" + id + "/" + action).then(function () { haptic("success"); done && done(); openLicense(s, id); s.find(); }).catch(function (e) {
          haptic("error");
          if (e.code === "auth_expired") { out.textContent = ""; out.appendChild(authExpiredNote()); }
        });
      }
      var revoke = l.status === "active"
        ? button("Отозвать", function () { tg.showConfirm("Отозвать лицензию? Новая активация сразу перестанет работать, установленный плагин отключится при следующем обновлении токена.", function (yes) { if (yes) act("revoke"); }); }, "danger")
        : button("Вернуть", function () { act("unrevoke"); });
      s.fill([h("div", { className: "well" }, h("div", { className: "product-name", text: l.product }),
          h("div", { className: "status" + (l.status === "active" ? "" : " revoked"), text: l.status === "active" ? "Активна" : "Отозвана" })),
        row("Имя", l.customer_name), row("Почта", l.email || "нет"), row("Компьютеры", l.activations + "/" + l.max_machines), row("Создана", date(l.created_at)),
        h("p", { className: "mono", style: "margin-top:12px", text: l.id }),
        button("Отвязать компьютеры", function () { act("reset"); }), revoke, out]);
    }).catch(function (e) {
      if (mine !== s.cardSeq || e.message === "expired") return;
      s.fill([h("p", { className: "error", text: "Не удалось открыть." }), button("Повторить", function () { openLicense(s, id); })]);
    });
  }

  // -------------------------------------------------------------------------

  function ownerTabs() { return ["today", "beats", "contracts", "licenses", "products", "support"]; } // + "offers" after "today" when OFFERS_TAB
  function renderTabs() {
    tabsEl.textContent = "";
    var owner = !!(state.me && state.me.is_owner);
    var tabs = owner ? ownerTabs() : ["products", "support"];
    tabs.forEach(function (id) {
      var n = id === "contracts" && state.counts ? state.counts.contracts : 0;
      tabsEl.appendChild(h("button", { type: "button", role: "tab", "aria-selected": String(state.tab === id), text: t(id), onclick: function () { if (state.expired) return; state.tab = id; render(); } },
        n ? h("span", { className: "n", text: String(n) }) : null));
    });
    langButton.textContent = state.lang === "ru" ? "English" : "Русский";
    document.documentElement.lang = state.lang;
  }

  function render() {
    renderTabs();
    if (state.expired) { renderExpired(); return; }
    if (!state.me) return;
    if (state.current) state.current.scroll = window.scrollY;
    state.current = null;
    closeConfirm(false); setMain(null); setBack(null);
    document.body.classList.toggle("owner", !!state.me.is_owner);
    var s;
    if (state.tab === "support") renderSupport();
    else if (state.tab === "today" && state.me.is_owner) renderToday();
    else if ((state.tab === "beats" || state.tab === "contracts" || state.tab === "licenses") && state.me.is_owner) {
      s = state.tab === "beats" ? beatsScreen() : state.tab === "contracts" ? contractsScreen() : licensesScreen();
      s.mount(); state.current = s;
      if (s.loadedOnce) s.refresh();
      s.loadedOnce = true;
    } else renderProducts();
  }

  function load() {
    return api("GET", "/app/me").then(function (me) {
      state.me = me;
      state.lang = /^(ru|uk|be)/.test(me.language || "") ? "ru" : "en";
      if (me.is_owner && !state.started) { state.tab = "today"; initOwner(); }
      state.started = true;
      render();
    });
  }

  // ---- Desktop: full screen (Bot API 8.0), keys. Only the owner's side uses them.

  var fullButton = document.getElementById("full");
  function initOwner() {
    if (atLeast("7.7") && tg.disableVerticalSwipes) tg.disableVerticalSwipes();
    var phone = /^(ios|android|android_x)$/.test(tg.platform || "");
    if (atLeast("8.0") && tg.requestFullscreen && !phone) {
      fullButton.hidden = false;
      fullButton.addEventListener("click", function () {
        try { if (tg.isFullscreen) tg.exitFullscreen(); else tg.requestFullscreen(); } catch (e) { /* the client refused */ }
      });
      tg.onEvent("fullscreenChanged", paintFull);
      paintFull();
    }
  }
  function paintFull() {
    document.body.classList.toggle("full", !!tg.isFullscreen);
    fullButton.textContent = tg.isFullscreen ? "Свернуть" : "На весь экран";
  }

  // "/" searches, Esc goes back, arrows walk a list (Enter opens: the rows are buttons).
  document.addEventListener("keydown", function (e) {
    if (!state.me || !state.me.is_owner || state.expired || e.metaKey || e.ctrlKey || e.altKey) return;
    var el = document.activeElement, typing = !!el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA");
    if (e.key === "Escape") {
      if (typing) el.blur(); else if (state.back) state.back();
      return;
    }
    if (e.key === "/" && !typing) {
      var search = view.querySelector("[data-search]");
      if (search && search.offsetParent) { e.preventDefault(); search.focus(); }
      return;
    }
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    var onItem = !!el && el.classList.contains("list-item"), onSearch = !!el && el.hasAttribute("data-search");
    if (!onItem && !onSearch) return;
    var scope = el.closest(".pane-list, .pane-detail") || view;
    var items = Array.prototype.filter.call(scope.querySelectorAll(".list-item"), function (b) { return b.offsetParent; });
    var at = items.indexOf(el), to = e.key === "ArrowDown" ? at + 1 : at - 1;
    e.preventDefault();
    if (to >= items.length) return;
    if (to < 0) { var back = scope.querySelector("[data-search]"); if (back) back.focus(); return; }
    items[to].focus();
  });

  langButton.addEventListener("click", function () {
    state.lang = state.lang === "ru" ? "en" : "ru";
    render();
    api("POST", "/app/language", { language: state.lang }).catch(function () { haptic("error"); });
  });

  // Always the site's dark room, whatever Telegram's colour scheme (app.css).
  function applyTheme() {
    var ground = "#0d0c10";
    tg.setHeaderColor(ground);
    tg.setBackgroundColor(ground);
    if (tg.setBottomBarColor) tg.setBottomBarColor(ground);
  }

  if (!tg || !tg.initData) {
    tabsEl.hidden = true; langButton.hidden = true;
    var ru = /^(ru|uk|be)/.test(navigator.language || "");
    show(h("p", { text: TEXT[ru ? "ru" : "en"].onlyTelegram }));
    return;
  }
  state.lang = /^(ru|uk|be)/.test((tg.initDataUnsafe.user && tg.initDataUnsafe.user.language_code) || "") ? "ru" : "en";
  applyTheme();
  tg.onEvent("themeChanged", applyTheme);
  tg.ready();
  tg.expand();
  renderTabs();
  show(h("p", { className: "dim", text: t("loading") }));
  load().catch(function () { show(h("p", { className: "error", text: t("failed") })); });
})();
