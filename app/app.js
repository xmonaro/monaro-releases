// The cabinet in Telegram: a customer's licenses and support; the owner also gets the panel.
// Everything shown comes from the Worker (worker/src/app.ts), which checks Telegram's signature on the
// launch data with each request. Text goes into the page only through textContent.
(function () {
  "use strict";
  var API = "https://license.monaro.workers.dev";
  var tg = window.Telegram && window.Telegram.WebApp;
  var view = document.getElementById("view");
  var tabsEl = document.getElementById("tabs");
  var langButton = document.getElementById("lang");
  var state = { me: null, tab: "products", lang: "ru", back: null, expired: false };

  var TEXT = {
    ru: {
      products: "Продукты", support: "Поддержка", panel: "Панель", loading: "Загрузка…", failed: "Не удалось загрузить. Закройте и откройте приложение ещё раз.", onlyTelegram: "Приложение открывается из бота в Telegram.",
      active: "Лицензия активна, навсегда", revoked: "Лицензия отозвана", licensedTo: "Лицензия на имя", change: "Изменить", computers: "Компьютеры", none: "Не активирована", since: "Куплена", installer: "Установщик и руководство",
      installNote: "Если система блокирует установщик. macOS: Системные настройки > Конфиденциальность и безопасность > «Всё равно открыть». Windows: в окне SmartScreen «Подробнее» > «Выполнить в любом случае».",
      keyNote: "Ключ показывается один раз, в сообщении о покупке в чате с ботом. Если ключ потерян, напишите в поддержку.",
      empty: "На этом аккаунте пока нет продуктов. Ключ придёт в чат с ботом сразу после оплаты.", buy: "Купить", haveKey: "Уже есть ключ", keyLabel: "Ключ лицензии", add: "Добавить", badKey: "Такой ключ не подходит. Если он точно верный, напишите в поддержку.",
      nameLabel: "Имя в плагине", nameNote: "Плагин покажет новое имя при следующем обновлении лицензии.", save: "Сохранить", cancel: "Отмена", saveFailed: "Не удалось сохранить.",
      questions: "Вопросы по покупке, ключу или активации", write: "Написать в поддержку", bug: "Что-то работает неправильно", bugText: "Бот попросит описание в чате. Туда же можно приложить скриншот, видео или аудио.", report: "Сообщить об ошибке", reportFailed: "Сначала нажмите Start в чате с ботом.",
    },
    en: {
      products: "Products", support: "Support", panel: "Panel", loading: "Loading…", failed: "Could not load. Close your account and open it again.", onlyTelegram: "Your account opens from the bot in Telegram.",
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
    setBack(null);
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
    me.licenses.forEach(function (l, i) {
      var machines = l.machines.length ? l.machines.map(function (m) { return m.label || "?"; }).join(", ") + " (" + l.machines.length + "/" + l.max_machines + ")" : t("none") + " (0/" + l.max_machines + ")";
      var name = h("button", { type: "button", className: "link", text: l.customer_name, onclick: function () { renderName(l); } });
      if (i) parts.push(h("div", { style: "height:32px" }));
      parts.push(h("div", { className: "well" },
        h("div", { className: "product-name", text: l.product_name }),
        h("div", { className: "status" + (l.status === "active" ? "" : " revoked"), text: t(l.status === "active" ? "active" : "revoked") })));
      parts.push(row(t("licensedTo"), name));
      parts.push(row(t("computers"), machines));
      parts.push(row(t("since"), date(l.created_at)));
      if (l.download) {
        parts.push(button(t("installer"), function () { open(l.download); }));
        parts.push(h("p", { className: "note", text: t("installNote") }));
      }
    });
    parts.push(h("p", { className: "note", text: t("keyNote") }));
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
    show.apply(null, [h("p", { text: t("empty") })].concat(buys, [
      h("h2", { text: t("haveKey") }), h("label", { for: "key", text: t("keyLabel") }), input, add, error,
    ]));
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
    show(h("h2", { text: l.product_name }), h("label", { for: "name", text: t("nameLabel") }), input, h("p", { className: "note", text: t("nameNote") }), save, error);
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
    show(h("h2", { text: t("questions") }), button(t("write"), function () { open(supportUrl()); }),
      h("h2", { text: t("bug") }), h("p", { className: "dim", text: t("bugText") }), report);
  }

  function debounce(fn, ms) { var timer; return function () { clearTimeout(timer); timer = setTimeout(fn, ms); }; }

  // -------------------------------------------------------------------------
  // The owner's panel: Russian only, the owner's own tool. The Worker checks the owner on every call.

  function renderPanel() {
    setBack(null);
    clearDraft(); // the contract draft lives only while the form is open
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

    var query = h("input", { id: "query", placeholder: "Почта, имя или id", autocomplete: "off" });
    var found = h("div");
    var search = button("Найти", function () { find(query.value, found); });

    var orders = h("div", null, h("p", { className: "dim small", text: "Загрузка…" }));
    show(contractsSection(), h("h2", { text: "Новая лицензия" }), h("label", { for: "email", text: "Почта" }), email, h("label", { for: "owner-name", text: "Имя, необязательно" }), name, create, result,
      h("h2", { text: "Найти лицензию" }), query, search, found,
      h("h2", { text: "Заказы без ключа" }), orders);
    loadOrders(orders);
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

  var findSeq = 0;
  function find(q, into) {
    var mine = ++findSeq;
    into.textContent = "";
    api("GET", "/app/admin/licenses?q=" + encodeURIComponent(q)).then(function (r) {
      if (mine !== findSeq) return;
      if (!r.licenses.length) { into.appendChild(h("p", { className: "dim small", style: "margin-top:12px", text: "Ничего не найдено." })); return; }
      r.licenses.forEach(function (l) {
        into.appendChild(h("button", { type: "button", className: "list-item", onclick: function () { renderCard(l.id); } },
          document.createTextNode(l.customer_name),
          h("span", { className: l.status === "active" ? "" : "revoked", text: (l.email || "без почты") + (l.status === "active" ? "" : ", отозвана") })));
      });
    }).catch(function () { if (mine === findSeq) into.appendChild(h("p", { className: "error", text: "Поиск не сработал." })); });
  }

  function renderCard(id) {
    setBack(renderPanel);
    api("GET", "/app/admin/licenses?q=" + encodeURIComponent(id)).then(function (r) {
      var l = r.licenses[0];
      if (!l) { show(h("p", { text: "Лицензия не найдена." })); return; }
      var out = h("div");
      function act(action, done) {
        return api("POST", "/app/admin/licenses/" + id + "/" + action).then(function () { haptic("success"); done && done(); renderCard(id); }).catch(function (e) {
          haptic("error");
          if (e.code === "auth_expired") { out.textContent = ""; out.appendChild(authExpiredNote()); }
        });
      }
      var revoke = l.status === "active"
        ? button("Отозвать", function () { tg.showConfirm("Отозвать лицензию? Новая активация сразу перестанет работать, установленный плагин отключится при следующем обновлении токена.", function (yes) { if (yes) act("revoke"); }); }, "danger")
        : button("Вернуть", function () { act("unrevoke"); });
      show(h("div", { className: "well" }, h("div", { className: "product-name", text: l.product }),
          h("div", { className: "status" + (l.status === "active" ? "" : " revoked"), text: l.status === "active" ? "Активна" : "Отозвана" })),
        row("Имя", l.customer_name), row("Почта", l.email || "нет"), row("Компьютеры", l.activations + "/" + l.max_machines), row("Создана", date(l.created_at)),
        h("p", { className: "mono", style: "margin-top:12px", text: l.id }),
        button("Отвязать компьютеры", function () { act("reset"); }), revoke, out);
    }).catch(function () { show(h("p", { className: "error", text: "Не удалось открыть." })); });
  }

  function loadOrders(into) {
    api("GET", "/app/admin/orders").then(function (r) {
      into.textContent = "";
      if (!r.orders.length) { into.appendChild(h("p", { className: "dim small", text: "Все оплаченные ключи выданы." })); return; }
      r.orders.forEach(function (o) {
        var who = o.telegram_username ? "@" + o.telegram_username : o.telegram_id ? "ID " + o.telegram_id : "без Telegram ID";
        var line = h("div", { className: "row" }, h("span", { text: o.purchase_id + ", " + date(o.created_at) }), h("span", { text: who }));
        into.appendChild(line);
        if (!o.telegram_id) {
          var input = h("input", { inputmode: "numeric", placeholder: "Telegram ID покупателя", style: "margin-top:12px" });
          into.appendChild(input);
          into.appendChild(button("Назначить покупателя", function () {
            api("POST", "/app/admin/orders/" + o.purchase_id + "/assign", { telegram_id: Number(input.value) }).then(function () { haptic("success"); loadOrders(into); }).catch(function (e) {
              haptic("error");
              if (e.code === "auth_expired") into.appendChild(authExpiredNote());
            });
          }));
        }
      });
    }).catch(function () { into.textContent = ""; into.appendChild(h("p", { className: "error", text: "Заказы не загрузились." })); });
  }

  // -------------------------------------------------------------------------
  // The owner's leases (Russian only): list, card with actions, the form. A lease is signed in Documenso (the owner first, then
  // the client gets an email), so the card only follows and withdraws it.

  var STATUS_RU = { sending: "Отправляется", sent: "На подписи в Documenso", signed: "Подписан", failed: "Ошибка отправки", rejected: "Отклонён клиентом", cancelled: "Отменён" };
  var STATUS_OK = { sending: true, sent: true, signed: true };
  var FIELD_LABELS = {
    date: "Дата", beat_name: "Название бита", wav_sha256: "SHA-256 WAV", stems_sha256: "SHA-256 трекаут", artist_name: "Имя артиста", client_name_ru: "ФИО клиента (рус.)", client_name_ua: "ФИО клиента (укр.)",
    citizenship: "Гражданство укр.", citizenship_ru: "Гражданство рус.", client_inn: "РНОКПП / ИНН", client_address_ua: "Адрес (укр.)", client_address_ru: "Адрес (рус.)",
    client_email: "Email", client_telegram: "Telegram клиента", amount_num: "Сумма", template: "Тип договора", beat_message_id: "Бит из канала",
  };
  // [key, label, input type, only for the UA + RU template]
  var FORM_FIELDS = [
    ["date", "Дата", "date"], ["beat_name", "Название бита"],
    ["wav_sha256", "SHA-256 WAV"], ["stems_sha256", "SHA-256 трекаут"], ["artist_name", "Имя артиста"],
    ["client_name_ru", "ФИО клиента (рус.)", "", true], ["client_name_ua", "ФИО клиента (укр.)"],
    ["citizenship", "Гражданство укр. (напр. «України»)", "", true], ["citizenship_ru", "Гражданство рус. (напр. «Украины»)", "", true],
    ["client_inn", "РНОКПП / ИНН"], ["client_address_ua", "Адрес (укр.)"], ["client_address_ru", "Адрес (рус.)", "", true],
    ["client_email", "Email (на него придёт договор)", "email"], ["client_telegram", "Telegram клиента"], ["amount_num", "Сумма, грн", "numeric"],
  ];

  function kyivToday() {
    try { return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Kyiv", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date()); }
    catch (e) { return new Date().toISOString().slice(0, 10); }
  }

  function contractsSection() {
    var found = h("div");
    var query = h("input", { placeholder: "Номер, бит, клиент или email", autocomplete: "off" });
    var seq = 0;
    function load() {
      var mine = ++seq;
      api("GET", "/app/admin/contracts?q=" + encodeURIComponent(query.value)).then(function (r) {
        if (mine !== seq) return;
        found.textContent = "";
        if (!r.contracts.length) { found.appendChild(h("p", { className: "dim small", style: "margin-top:12px", text: "Договоров нет." })); return; }
        r.contracts.forEach(function (c) {
          found.appendChild(h("button", { type: "button", className: "list-item", onclick: function () { adminContractCard(c.id); } },
            document.createTextNode(c.number + " · " + c.beat_name),
            h("span", { className: STATUS_OK[c.status] ? "" : "revoked", text: c.client_name + " · " + c.amount + " грн · " + STATUS_RU[c.status] })));
        });
      }).catch(function () { if (mine !== seq) return; found.textContent = ""; found.appendChild(h("p", { className: "error", text: "Договоры не загрузились." })); });
    }
    query.addEventListener("input", debounce(load, 300));
    load();
    return h("div", null, h("h2", { text: "Договоры" }), button("Новый договор", function () { renderContractForm(); }, "primary"),
      h("div", { style: "height:12px" }), query, found);
  }

  function adminContractCard(id) {
    setBack(renderPanel);
    api("GET", "/app/admin/contracts?q=" + encodeURIComponent(id)).then(function (r) {
      var c = r.contracts.filter(function (x) { return x.id === id; })[0];
      if (!c) { show(h("p", { text: "Договор не найден." })); return; }
      var out = h("div");
      function say(text, bad, e) {
        out.textContent = "";
        out.appendChild(e && e.code === "auth_expired" ? authExpiredNote() : h("p", { className: bad ? "error" : "note", text: text }));
      }
      function post(action) { return api("POST", "/app/admin/contracts/" + id + "/" + action); }
      var parts = [
        h("div", { className: "well" }, h("div", { className: "product-name", text: "№ " + c.number }),
          h("div", { className: "status" + (STATUS_OK[c.status] ? "" : " revoked"), text: STATUS_RU[c.status] })),
        row("Бит", c.beat_name), row("Клиент", c.client_name), row("Email", c.client_email), row("Сумма", c.amount + " грн"), row("Создан", date(c.created_at)),
      ];
      if (c.signed_at) parts.push(row("Подписан", date(c.signed_at)));
      if (c.error) parts.push(h("p", { className: "error", text: c.error }));
      if (c.status === "sent") {
        parts.push(button("Проверить статус", function () {
          post("refresh").then(function () { haptic("success"); adminContractCard(id); }).catch(function (e) { haptic("error"); say("Не получилось проверить.", true, e); });
        }));
      }
      if (c.status === "failed") {
        parts.push(button("Отправить снова", function () {
          post("send").then(function () { haptic("success"); adminContractCard(id); }).catch(function (e) { haptic("error"); say("Не отправлен.", true, e); });
        }));
      }
      if (c.status === "sent" || c.status === "failed") {
        parts.push(button("Отменить", function () {
          tg.showConfirm("Отменить договор? В Documenso он тоже отменится.", function (yes) {
            if (yes) post("cancel").then(function () { haptic("success"); adminContractCard(id); }).catch(function (e) { haptic("error"); say("Не отменён.", true, e); });
          });
        }, "danger"));
      }
      parts.push(h("p", { className: "mono", style: "margin-top:12px", text: c.id }));
      parts.push(out);
      show.apply(null, parts);
    }).catch(function () { show(h("p", { className: "error", text: "Не удалось открыть." })); });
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

  function renderContractForm() {
    setBack(renderPanel);
    var requestId = newRequestId();
    var draft = {};
    try { draft = JSON.parse(sessionStorage.getItem("contractDraft") || "{}") || {}; } catch (e) { draft = {}; }
    var template = draft.template === "L-RU" ? "L-RU" : "L-UA";
    var beatId = typeof draft.beat_message_id === "number" ? draft.beat_message_id : null;
    var inputs = {}, wraps = [];

    function saveDraft() {
      var d = { template: template, beat_message_id: beatId };
      FORM_FIELDS.forEach(function (f) { d[f[0]] = inputs[f[0]].value; });
      try { sessionStorage.setItem("contractDraft", JSON.stringify(d)); } catch (e) { /* the draft is a convenience */ }
    }

    var tUA = button("UA", function () { setTemplate("L-UA"); });
    var tRU = button("UA + RU", function () { setTemplate("L-RU"); });
    function setTemplate(name) {
      template = name;
      tUA.classList.toggle("primary", name === "L-UA"); tRU.classList.toggle("primary", name === "L-RU");
      wraps.forEach(function (w) { w.hidden = name !== "L-RU"; });
      saveDraft();
    }

    var beatQuery = h("input", { placeholder: "Поиск по названию", autocomplete: "off", id: "cf-beat-search" });
    var beatList = h("div");
    var beatSeq = 0;
    function searchBeats() {
      var mine = ++beatSeq;
      api("GET", "/app/admin/beats?q=" + encodeURIComponent(beatQuery.value)).then(function (r) {
        if (mine !== beatSeq) return;
        beatList.textContent = "";
        r.beats.forEach(function (b) {
          var meta = [b.bpm ? b.bpm + " BPM" : "", b.musical_key || ""].filter(Boolean).join(" ");
          beatList.appendChild(h("button", { type: "button", className: "list-item", onclick: function () {
            inputs.beat_name.value = b.name; beatId = b.message_id; beatList.textContent = "";
            beatList.appendChild(h("p", { className: "note", text: "Выбран бит из канала: " + b.name }));
            saveDraft();
          } }, document.createTextNode(b.name + (meta ? " · " + meta : ""))));
        });
      }).catch(function () { if (mine !== beatSeq) return; beatList.textContent = ""; beatList.appendChild(h("p", { className: "error", text: "Поиск не сработал." })); });
    }
    beatQuery.addEventListener("input", debounce(searchBeats, 300));

    var parts = [h("h2", { text: "Новый договор" }), h("div", { className: "buttons" }, tUA, tRU), h("label", { for: "cf-beat-search", text: "Бит из канала" }), beatQuery, beatList];
    FORM_FIELDS.forEach(function (f) {
      var input = h("input", { id: "cf-" + f[0], type: f[2] === "date" ? "date" : f[2] === "email" ? "email" : "text", autocomplete: "off", autocapitalize: "none" });
      if (f[2] === "numeric") input.setAttribute("inputmode", "numeric");
      if (f[2] === "date") input.max = kyivToday();
      input.value = typeof draft[f[0]] === "string" ? draft[f[0]] : f[0] === "date" ? kyivToday() : "";
      input.addEventListener("input", saveDraft);
      inputs[f[0]] = input;
      var wrap = h("div", null, h("label", { for: "cf-" + f[0], text: f[1] }), input);
      if (f[3]) wraps.push(wrap);
      parts.push(wrap);
    });
    inputs.beat_name.addEventListener("input", function () { beatId = null; saveDraft(); });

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

    var note = h("p", { className: "note", text: "Подпись в Documenso: сначала вы, потом клиент. Письмо придёт на ваш email." });
    var error = h("p", { className: "error" }); error.hidden = true;
    function fail(text) { haptic("error"); error.textContent = text; error.hidden = false; create.disabled = false; }
    var create = button("Отправить на подпись", function () {
      error.hidden = true;
      var body = { template: template, request_id: requestId };
      if (beatId !== null) body.beat_message_id = beatId;
      FORM_FIELDS.forEach(function (f) { body[f[0]] = inputs[f[0]].value.trim(); });
      body.amount_num = body.amount_num.replace(/\s/g, "");
      create.disabled = true;
      api("POST", "/app/admin/contracts", body).then(function (r) {
        haptic("success");
        clearDraft(); requestId = newRequestId();
        show(h("h2", { text: r.status === "failed" ? "Договор создан, но не отправился" : "Договор отправлен на подпись" }), row("Номер", r.number), row("Клиент", r.client_email),
          r.status === "failed" ? h("p", { className: "error", text: r.error || "" }) : h("p", { className: "note", text: "Documenso сначала попросит вашу подпись, потом отправит письмо клиенту." }),
          button("К договорам", renderPanel));
      }).catch(function (e) {
        if (e.message === "expired") return;
        if (e.code === "auth_expired") { haptic("error"); create.disabled = false; error.textContent = ""; error.appendChild(authExpiredNote()); error.hidden = false; return; }
        fail(e.code === "bad_request" ? "Проверь поле: " + (FIELD_LABELS[e.field] || e.field || "?") + "." : "Не отправлен. Проверь сеть и повтори.");
      });
    }, "primary");
    parts.push(note, create, error);
    show.apply(null, parts);
    setTemplate(template);
    if (beatId !== null) beatList.appendChild(h("p", { className: "note", text: "Выбран бит из канала." }));
  }

  // -------------------------------------------------------------------------

  function renderTabs() {
    tabsEl.textContent = "";
    var tabs = ["products", "support"];
    if (state.me && state.me.is_owner) tabs.push("panel");
    tabs.forEach(function (id) {
      tabsEl.appendChild(h("button", { type: "button", role: "tab", "aria-selected": String(state.tab === id), text: t(id), onclick: function () { if (state.expired) return; state.tab = id; render(); } }));
    });
    langButton.textContent = state.lang === "ru" ? "English" : "Русский";
    document.documentElement.lang = state.lang;
  }

  function render() {
    renderTabs();
    if (state.expired) { renderExpired(); return; }
    if (!state.me) return;
    clearDraft();
    if (state.tab === "support") renderSupport();
    else if (state.tab === "panel") renderPanel();
    else renderProducts();
  }

  function load() {
    return api("GET", "/app/me").then(function (me) {
      state.me = me;
      state.lang = /^(ru|uk|be)/.test(me.language || "") ? "ru" : "en";
      render();
    });
  }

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
