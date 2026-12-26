// Admin dashboard. This file only draws what the server sends back.
// Every number, verdict and sentence is worked out in the database, for the signed-in admin only.
(function () {
  "use strict";
  var CFG = window.SURVEY_CONFIG || {};
  var $ = function (id) { return document.getElementById(id); };
  var loginView = $("login"), appView = $("app");

  function el(tag, attrs) {
    var node = document.createElement(tag);
    for (var k in (attrs || {})) { if (k === "text") node.textContent = attrs[k]; else node.setAttribute(k, attrs[k]); }
    for (var i = 2; i < arguments.length; i++) if (arguments[i]) node.appendChild(arguments[i]);
    return node;
  }
  function fill(node, children) { node.textContent = ""; children.forEach(function (c) { if (c) node.appendChild(c); }); }
  function pct(part, total) { return total > 0 ? Math.round((part / total) * 100) : 0; }
  function tone(t) { return "t-" + (t === "pos" || t === "neg" || t === "either" ? t : "muted"); }

  if (!/^https:\/\//.test(CFG.SUPABASE_URL || "") || !window.supabase) {
    loginView.hidden = false;
    $("login-msg").textContent = "The dashboard is not connected yet. Add the two values in config.js and publish again.";
    $("login-msg").hidden = false; $("login-btn").disabled = true;
    return;
  }
  var sb = window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_KEY);
  var channel = null, poll = null, lastJson = "", loading = false, again = false;

  // ---------- sign in / out ----------
  function showLogin(message) {
    stopLive();
    appView.hidden = true; loginView.hidden = false;
    var m = $("login-msg"); m.hidden = !message; m.textContent = message || "";
    $("login-btn").disabled = false; $("login-btn").textContent = "Sign in";
  }
  $("login-form").addEventListener("submit", function (e) {
    e.preventDefault();
    var btn = $("login-btn"); btn.disabled = true; btn.textContent = "Signing in…";
    sb.auth.signInWithPassword({ email: $("email").value.trim(), password: $("password").value }).then(function (r) {
      if (r.error) { showLogin("That email or password is not right."); return; }
      $("password").value = "";
      enter();
    });
  });
  $("logout").addEventListener("click", function () { sb.auth.signOut().then(function () { showLogin(""); }); });

  function enter() {
    // The report call is the real gate: the database refuses it for anyone who is not the admin.
    sb.rpc("admin_report").then(function (r) {
      if (r.error) { sb.auth.signOut().then(function () { showLogin("This account does not have access to the results."); }); return; }
      loginView.hidden = true; appView.hidden = false;
      draw(r.data); startLive();
    });
  }

  // ---------- live updates ----------
  function refresh() {
    if (loading) { again = true; return; }
    loading = true;
    sb.rpc("admin_report").then(function (r) {
      loading = false;
      if (r.error) { setLive(false, "Could not refresh"); if (/JWT|401|not allowed/i.test(r.error.message || "")) showLogin("Please sign in again."); }
      else draw(r.data);
      if (again) { again = false; refresh(); }
    });
  }
  function setLive(on, text) { $("live").classList.toggle("on", on); $("live-text").textContent = text; }
  function startLive() {
    stopLive();
    channel = sb.channel("survey-live")
      .on("postgres_changes", { event: "*", schema: "public", table: "responses" }, refresh)
      .on("postgres_changes", { event: "*", schema: "public", table: "events" }, refresh)
      .subscribe();
    poll = setInterval(refresh, window.__POLL_MS || 15000);   // safety net if the live channel drops
    document.addEventListener("visibilitychange", onVisible);
  }
  function stopLive() {
    if (channel) { sb.removeChannel(channel); channel = null; }
    if (poll) { clearInterval(poll); poll = null; }
    document.removeEventListener("visibilitychange", onVisible);
  }
  function onVisible() { if (!document.hidden) refresh(); }

  // ---------- drawing ----------
  function stack(parts, big) {
    var s = el("div", { class: "stack" + (big ? " big" : ""), role: "img" });
    var total = parts.reduce(function (a, p) { return a + p.n; }, 0);
    s.setAttribute("aria-label", parts.map(function (p) { return p.label + ": " + p.n; }).join(", "));
    parts.forEach(function (p) { if (p.n > 0) { var seg = el("span", { class: tone(p.tone), title: p.label + ": " + p.n }); seg.style.flex = p.n + " 1 0"; s.appendChild(seg); } });
    if (total === 0) s.appendChild(el("span", { class: "t-muted", style: "flex:1" }));
    return s;
  }
  function hbar(n, max) { var b = el("div", { class: "hbar" }, el("span")); b.firstChild.style.width = (max > 0 ? Math.max((n / max) * 100, n > 0 ? 3 : 0) : 0) + "%"; return b; }
  function when(iso) {
    if (!iso) return "No answers yet";
    var d = new Date(iso);
    return d.toLocaleDateString("en-GB", { day: "numeric", month: "short" }) + ", " + d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
  }

  function draw(rep) {
    var json = JSON.stringify(rep);
    var changed = lastJson && json !== lastJson;
    setLive(true, "Live · updated " + new Date().toLocaleTimeString("en-GB"));
    if (json === lastJson) return;
    lastJson = json;
    var names = rep.names, n = rep.n, tr = rep.tracking;

    fill($("tiles"), [
      ["Survey opens", tr.opens], ["Started", tr.starts], ["Completed", tr.completed],
      ["Completion rate", tr.rate === null ? "–" : tr.rate + "%"], ["Last answer", when(tr.last_at), true]
    ].map(function (t) { return el("div", { class: "tile" }, el("b", { class: t[2] ? "smalltext" : "", text: String(t[1]) }), el("span", { text: t[0] })); }));

    var maxDay = tr.per_day.reduce(function (a, d) { return Math.max(a, d.n); }, 0);
    fill($("perday"), [tr.per_day.length === 0 ? el("p", { class: "empty", text: "No answers yet." }) :
      (function () {
        var box = el("div", { class: "days" });
        tr.per_day.forEach(function (d) {
          var bar = el("div", {}, el("em", { text: String(d.n) })); bar.style.height = Math.max((d.n / maxDay) * 100, 5) + "%";
          var label = new Date(d.day + "T12:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "short" });
          box.appendChild(el("div", { class: "day", title: label + ": " + d.n }, bar, el("span", { text: label })));
        });
        return box;
      })()]);

    $("headline-title").textContent = rep.headline.title;
    $("headline-expl").textContent = rep.headline.explanation;

    var legend = el("div", { class: "legend" });
    rep.shares.forEach(function (s) {
      legend.appendChild(el("div", {}, el("b", { text: pct(s.n, n) + "%" }), el("span", { class: "dot " + tone(s.tone) }), document.createTextNode(s.label + " (" + s.n + ")")));
    });
    fill($("shares"), [stack(rep.shares, true), legend]);

    fill($("why"), rep.why.map(function (w) {
      return el("article", { class: "why" },
        el("h3", { text: w.title }),
        el("div", {}, el("span", { class: "pill " + tone(w.tone), text: w.points_to })),
        stack([{ n: w.pos, tone: "pos", label: names.pos }, { n: w.neutral, tone: "either", label: names.either }, { n: w.neg, tone: "neg", label: names.neg }]),
        el("p", { text: w.sentence }));
    }));

    var teamRows = el("div", { class: "rows" });
    rep.teams.rows.forEach(function (t) {
      var head = el("div", { class: "row-head" }, el("span", { text: t.team }), el("span", { class: "pill " + tone(t.tone), text: t.status }));
      if (t.hidden) { teamRows.appendChild(el("div", { class: "row" }, head)); return; }
      head.firstChild.appendChild(el("small", { text: "  " + t.n + " answers" }));
      teamRows.appendChild(el("div", { class: "row" }, head,
        stack([{ n: t.pos, tone: "pos", label: names.pos }, { n: t.either, tone: "either", label: names.either }, { n: t.neg, tone: "neg", label: names.neg }])));
    });
    fill($("teams"), [rep.teams.rows.length ? teamRows : el("p", { class: "empty", text: "No answers yet." }),
      rep.teams.note ? el("p", { class: "note", text: rep.teams.note }) : null,
      el("p", { class: "small", text: "Teams with fewer than 5 answers are hidden. Under 10 answers is only an early sign." })]);

    var need = el("div", { class: "need" });
    rep.need.rows.forEach(function (r) {
      need.appendChild(el("div", {}, el("span", { text: r.name }), el("b", { text: r.low === r.high ? String(r.low) : r.low + " to " + r.high }), el("span", { class: "muted", text: rep.need.unit })));
    });
    $("h-need").textContent = rep.need.title;
    fill($("need"), [rep.need.rows.length ? need : null,
      rep.need.note ? el("p", { class: "note", text: rep.need.note }) : null,
      el("p", { class: "small", text: rep.need.rule })]);

    var maxTopic = rep.topics.reduce(function (a, t) { return Math.max(a, t.n); }, 0);
    var topicRows = el("div", { class: "rows" });
    rep.topics.forEach(function (t) {
      var levels = el("div", { class: "levels" });
      t.levels.forEach(function (l) { if (l.n > 0) levels.appendChild(el("span", { class: "chip" }, el("b", { text: l.n + " " }), document.createTextNode(l.label))); });
      if (t.also > 0) levels.appendChild(el("span", { class: "chip" }, el("b", { text: "+" + t.also + " " }), document.createTextNode("also interested")));
      topicRows.appendChild(el("div", { class: "row" },
        el("div", { class: "row-head" }, el("span", { text: t.label }), el("small", { text: t.n + (t.n === 1 ? " person" : " people") })), hbar(t.n, maxTopic), levels));
    });
    var named = el("div", { class: "chips" });
    rep.topics_named.forEach(function (x) { named.appendChild(el("span", { class: "chip", text: x.name + (x.n > 1 ? " ×" + x.n : "") })); });
    fill($("topics"), [topicRows, rep.topics_named.length ? el("p", { class: "small", text: "Named under “Something else”:" }) : null, rep.topics_named.length ? named : null]);

    var maxBar = rep.barriers.reduce(function (a, b) { return Math.max(a, b.n); }, 0);
    var bars = el("div", { class: "rows" });
    rep.barriers.forEach(function (b) { bars.appendChild(el("div", { class: "row" }, el("div", { class: "row-head" }, el("span", { text: b.label }), el("small", { text: String(b.n) })), hbar(b.n, maxBar))); });
    fill($("barriers"), [bars]);

    var certs = el("div", { class: "chips" });
    rep.certs.forEach(function (x) { certs.appendChild(el("span", { class: "chip", text: x.name + (x.n > 1 ? " ×" + x.n : "") })); });
    fill($("certs"), [rep.certs.length ? certs : el("p", { class: "empty", text: "Nobody has named one yet." })]);

    if (changed) { var h = document.querySelector(".headline"); h.classList.remove("flash"); void h.offsetWidth; h.classList.add("flash"); }
  }

  // ---------- export and delete ----------
  function cell(v) {
    v = v === null || v === undefined ? "" : String(v);
    if (/^[=+\-@\t\r]/.test(v) && isNaN(Number(v))) v = "'" + v;     // stop spreadsheet formulas typed into free-text answers
    return '"' + v.replace(/"/g, '""') + '"';
  }
  $("export").addEventListener("click", function () {
    $("data-msg").textContent = "Preparing the file…";
    sb.rpc("admin_export").then(function (r) {
      if (r.error) { $("data-msg").textContent = "Could not export. Please try again."; return; }
      var cols = r.data.columns, rows = r.data.rows;
      var lines = [cols.join(",")].concat(rows.map(function (row) { return cols.map(function (c) { return cell(row[c]); }).join(","); }));
      var blob = new Blob(["\ufeff" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" });
      download(blob, "learning-2027-answers.csv");
      $("data-msg").textContent = rows.length + " answers exported.";
    });
  });
  function download(blob, name) {
    var a = el("a", { href: URL.createObjectURL(blob), download: name });
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
  }

  var modal = $("modal"), mInput = $("modal-input"), mOk = $("modal-ok");
  function closeModal() { modal.hidden = true; mInput.value = ""; mOk.disabled = true; $("delete").focus(); }
  $("delete").addEventListener("click", function () { modal.hidden = false; mInput.focus(); });
  $("modal-cancel").addEventListener("click", closeModal);
  modal.addEventListener("keydown", function (e) { if (e.key === "Escape") closeModal(); });
  mInput.addEventListener("input", function () { mOk.disabled = mInput.value.trim() !== "DELETE"; });
  mOk.addEventListener("click", function () {
    mOk.disabled = true;
    sb.rpc("admin_delete_all").then(function (r) {
      closeModal();
      $("data-msg").textContent = r.error ? "Could not delete. Please try again." : "All answers and counters were deleted.";
      refresh();
    });
  });

  // ---------- tabs and QR ----------
  var qrDrawn = false;
  Array.prototype.forEach.call(document.querySelectorAll(".tab"), function (tab) {
    tab.addEventListener("click", function () {
      var which = tab.getAttribute("data-tab");
      Array.prototype.forEach.call(document.querySelectorAll(".tab"), function (t) { if (t === tab) t.setAttribute("aria-current", "page"); else t.removeAttribute("aria-current"); });
      $("page-dash").hidden = which !== "dash"; $("page-qr").hidden = which !== "qr";
      if (which === "qr" && !qrDrawn) { drawQr(); qrDrawn = true; }
    });
  });
  function surveyUrl() { return CFG.SURVEY_URL || new URL("./", window.location.href).href; }
  function drawQr() {
    var url = surveyUrl();
    $("qr-link").value = url;
    var qr = window.qrcode(0, "M"); qr.addData(url); qr.make();
    var count = qr.getModuleCount(), quiet = 4, canvas = $("qr-canvas"), ctx = canvas.getContext("2d");
    var size = Math.floor(canvas.width / (count + quiet * 2)), offset = Math.floor((canvas.width - size * count) / 2);
    ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#0a1b3d";
    for (var r = 0; r < count; r++) for (var c = 0; c < count; c++) if (qr.isDark(r, c)) ctx.fillRect(offset + c * size, offset + r * size, size, size);
  }
  $("qr-download").addEventListener("click", function () { $("qr-canvas").toBlob(function (b) { download(b, "learning-2027-survey-qr.png"); $("qr-msg").textContent = "Saved as a 1200 × 1200 PNG."; }, "image/png"); });
  $("qr-copy").addEventListener("click", function () {
    var done = function () { $("qr-msg").textContent = "Link copied."; };
    if (navigator.clipboard) navigator.clipboard.writeText($("qr-link").value).then(done, function () { $("qr-link").select(); });
    else { $("qr-link").select(); document.execCommand("copy"); done(); }
  });

  // ---------- start ----------
  sb.auth.getSession().then(function (r) { if (r.data && r.data.session) enter(); else showLogin(""); });
})();
