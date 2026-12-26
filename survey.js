// Public survey. No account, no name, no tracking ids. One answer is sent only when Submit is pressed.
(function () {
  "use strict";
  var CFG = window.SURVEY_CONFIG || {};
  var DONE_KEY = "gbg-learning-2027-done";
  var DRAFT_KEY = "gbg-learning-2027-draft";

  var TOPICS = [
    { key: "data", label: "Data and analytics" },
    { key: "cloud", label: "Cloud and IT systems" },
    { key: "ai", label: "Artificial intelligence" },
    { key: "cyber", label: "Cybersecurity" },
    { key: "software", label: "Software development and design" },
    { key: "pmba", label: "Project management and business analysis" },
    { key: "bizdev", label: "Business development and sales" },
    { key: "leadership", label: "Leadership and people skills" },
    { key: "other", label: "Something else", other: "Please name it" }
  ];

  var QUESTIONS = [
    { id: "team", type: "single", required: true, text: "Which team are you in?",
      options: [
        { key: "ssrd", label: "S&S R&D" },
        { key: "hub", label: "Innovation Hub & SoftHouse" },
        { key: "pm", label: "Project Management" },
        { key: "ms", label: "Managed Services" },
        { key: "other", label: "Another team", other: "Please name it" }
      ] },
    { id: "q2", type: "single", required: true, text: "Which topic would help your work most in 2027?", options: TOPICS },
    { id: "q3", type: "single", required: true, text: "How would you rate your level in that topic today?",
      options: [
        { key: "new", label: "New to it" }, { key: "basic", label: "Basic" },
        { key: "confident", label: "Confident" }, { key: "advanced", label: "Advanced" }
      ] },
    { id: "q4", type: "multi", max: 2, required: false, text: "Which other topics interest you?", options: TOPICS },
    { id: "q5", type: "single", required: true, text: "What would help you most by the end of 2027?",
      options: [
        { key: "a", label: "Passing an official certification exam, such as a Microsoft or AWS exam" },
        { key: "b", label: "Earning a certificate from a university or a well-known company" },
        { key: "c", label: "Being much better at a tool I already use at work" },
        { key: "d", label: "Learning a new field step by step, starting from the basics" },
        { key: "e", label: "Staying up to date in what I already do" }
      ] },
    { id: "q6", type: "single", required: true, text: "If you had ten free hours to learn, how would you spend them?",
      options: [
        { key: "a", label: "Several short courses, each on a different need" },
        { key: "b", label: "One longer programme on one subject" },
        { key: "c", label: "No preference" }
      ] },
    { id: "q7", type: "multi", max: 2, required: true, text: "Which ways of learning work best for you?",
      options: [
        { key: "a", label: "Practice exams and quizzes" },
        { key: "b", label: "A set order of courses with graded assignments" },
        { key: "c", label: "Short lessons I can look up when I need them" },
        { key: "d", label: "Guided projects and hands-on labs" },
        { key: "e", label: "Choosing between many courses to find a teacher who suits me" },
        { key: "f", label: "Live sessions with an instructor or colleagues" }
      ] },
    { id: "q8", type: "text", required: false, max: 120, text: "If you have a certification or certificate in mind for 2027, which one?" },
    { id: "q9", type: "single", required: true, text: "How much time could you realistically give to online courses each month in 2027?",
      options: [
        { key: "none", label: "None" }, { key: "lt1", label: "Less than 1 hour" }, { key: "1to2", label: "1 to 2 hours" },
        { key: "3to5", label: "3 to 5 hours" }, { key: "6plus", label: "6 hours or more" }
      ] },
    { id: "q10", type: "single", required: true, text: "What was the main thing that held back your online learning in 2026?",
      options: [
        { key: "nothing", label: "Nothing, I learned online most months" },
        { key: "time", label: "Not enough time" },
        { key: "access", label: "No access to the courses I needed" },
        { key: "find", label: "I could not find the right course" },
        { key: "practical", label: "The courses were not practical enough for my job" },
        { key: "language", label: "The courses were not in the language I prefer" },
        { key: "noneed", label: "I did not need any online learning" }
      ] }
  ];

  var sheet = document.getElementById("sheet");
  var progress = document.getElementById("progress");
  var answers = {};        // id -> key | [keys] | text ; id + "_other" -> text
  var step = -1;           // -1 intro, 0..9 questions
  var sending = false;

  // ---------- small helpers ----------
  function el(tag, attrs) {
    var node = document.createElement(tag);
    for (var k in (attrs || {})) {
      if (k === "text") node.textContent = attrs[k];
      else if (k === "html") node.innerHTML = attrs[k];   // only ever used with fixed markup below
      else node.setAttribute(k, attrs[k]);
    }
    for (var i = 2; i < arguments.length; i++) if (arguments[i]) node.appendChild(arguments[i]);
    return node;
  }
  function store(kind, key, value) {
    try {
      var s = kind === "local" ? window.localStorage : window.sessionStorage;
      if (value === undefined) return s.getItem(key);
      if (value === null) s.removeItem(key); else s.setItem(key, value);
    } catch (e) { return null; }
  }
  function configured() { return /^https:\/\//.test(CFG.SUPABASE_URL || "") && (CFG.SUPABASE_KEY || "").length > 20; }
  function closed() { var t = Date.parse(CFG.CLOSES_AT || ""); return !isNaN(t) && Date.now() >= t; }
  function send(table, row) {
    return fetch(CFG.SUPABASE_URL.replace(/\/$/, "") + "/rest/v1/" + table, {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: CFG.SUPABASE_KEY, Authorization: "Bearer " + CFG.SUPABASE_KEY, Prefer: "return=minimal" },
      body: JSON.stringify(row),
      referrerPolicy: "no-referrer"
    });
  }
  // Anonymous counters: at most one "open" and one "start" per browser tab session. Nothing identifies the person.
  function count(kind) {
    if (!configured() || store("session", "gbg-count-" + kind)) return;
    store("session", "gbg-count-" + kind, "1");
    send("events", { kind: kind }).catch(function () {});
  }
  function saveDraft() { store("session", DRAFT_KEY, JSON.stringify({ a: answers, s: step })); }

  // ---------- screens ----------
  function setProgress() {
    var on = step >= 0;
    progress.hidden = !on;
    if (!on) return;
    var pct = Math.round((step / QUESTIONS.length) * 100);
    document.getElementById("progress-text").textContent = "Question " + (step + 1) + " of " + QUESTIONS.length;
    document.getElementById("progress-pct").textContent = pct + "%";
    var bar = document.getElementById("progress-bar");
    bar.setAttribute("aria-valuenow", String(step));
    bar.firstElementChild.style.width = Math.max(pct, 4) + "%";
  }
  function show(node, focusSel) {
    sheet.textContent = "";
    sheet.appendChild(node);
    setProgress();
    window.scrollTo(0, 0);
    var f = node.querySelector(focusSel || "h1, h2");
    if (f) { f.setAttribute("tabindex", "-1"); f.focus({ preventScroll: true }); }
  }

  var ART_DONE = '<svg viewBox="0 0 132 132" aria-hidden="true" class="pop"><circle cx="66" cy="66" r="60" fill="#fff4d6"/><circle cx="66" cy="66" r="42" fill="#ffb81c"/><path d="M47 67l13 13 26-28" fill="none" stroke="#0a1b3d" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/><circle cx="18" cy="28" r="5" fill="#3b6fe0"/><circle cx="116" cy="38" r="4" fill="#0a1b3d"/><circle cx="108" cy="110" r="6" fill="#3b6fe0"/><circle cx="24" cy="104" r="4" fill="#ffb81c"/></svg>';
  var ART_CLOSED = '<svg viewBox="0 0 132 132" aria-hidden="true"><circle cx="66" cy="66" r="60" fill="#f4f6fb"/><rect x="40" y="60" width="52" height="40" rx="8" fill="#0a1b3d"/><path d="M50 60V48a16 16 0 0132 0v12" fill="none" stroke="#0a1b3d" stroke-width="8"/><circle cx="66" cy="80" r="6" fill="#ffb81c"/></svg>';

  function intro() {
    step = -1;
    var start = el("button", { type: "button", class: "btn primary", text: "Start" });
    start.addEventListener("click", function () { count("start"); step = 0; question(); });
    var facts = el("ul", { class: "facts" },
      el("li", { text: "10 questions" }), el("li", { text: "About 3 minutes" }), el("li", { text: "Your team, not your name" }));
    show(el("div", { class: "step" },
      el("h1", { text: "What do you want to learn in 2027?" }),
      el("p", { class: "lede", text: "We are planning learning at GBG for 2027 and want the plan to follow what you need. There are ten questions and they take about three minutes. We ask for your team, not your name, and we look at the answers as a group. There are no right answers, so choose what is true for you today." }),
      facts,
      el("p", { class: "closing", text: "Open until " + (CFG.CLOSES_LABEL || "the closing date") + "." }),
      el("div", { class: "nav" }, start)));
  }

  function thanks() {
    step = -1;
    show(el("div", { class: "step center" },
      el("div", { html: ART_DONE }),
      el("h1", { text: "Thank you!" }),
      el("p", { class: "lede", text: "Your answers are in. They will help shape what GBG offers for learning in 2027. You can close this page now." })));
  }

  function closedScreen() {
    step = -1;
    show(el("div", { class: "step center" },
      el("div", { html: ART_CLOSED }),
      el("h1", { text: "This survey is closed. Thank you." })));
  }

  function setupScreen() {
    show(el("div", { class: "step center" },
      el("h1", { text: "Almost ready" }),
      el("p", { class: "lede", text: "The survey is not connected to its database yet. Add the two values in config.js and publish again." })));
  }

  function hintFor(q) {
    if (q.type === "text") return "Optional. Leave it empty if you have none in mind.";
    if (q.type === "multi") return "Choose up to " + (q.max === 2 ? "two" : q.max) + "." + (q.required ? "" : " Optional.");
    return "Choose one.";
  }

  function optionsFor(q) {
    if (q.id !== "q4") return q.options;
    // "Other topics": leave out the one already chosen as the main topic.
    return q.options.filter(function (o) { return o.key === "other" || o.key !== answers.q2; });
  }

  function valid(q) {
    var v = answers[q.id];
    if (q.type === "text") return true;
    var picked = q.type === "multi" ? (v || []) : (v ? [v] : []);
    if (q.required && picked.length === 0) return false;
    var needsText = optionsFor(q).some(function (o) { return o.other && picked.indexOf(o.key) >= 0; });
    if (needsText && !(answers[q.id + "_other"] || "").trim()) return false;
    return true;
  }

  function question() {
    var q = QUESTIONS[step];
    var last = step === QUESTIONS.length - 1;
    var titleId = "q-title", hintId = "q-hint";
    var wrap = el("div", { class: "step" });
    wrap.appendChild(el("p", { class: "count", text: "Question " + (step + 1) + " of " + QUESTIONS.length }));

    var next = el("button", { type: "button", class: "btn primary", text: last ? "Submit" : "Next" });
    var back = el("button", { type: "button", class: "btn ghost", text: "Back" });
    var msg = el("p", { class: "msg", role: "alert", hidden: "" });
    function refresh() { next.setAttribute("aria-disabled", valid(q) ? "false" : "true"); msg.hidden = true; saveDraft(); }

    if (q.type === "text") {
      wrap.appendChild(el("h2", { id: titleId, text: q.text }));
      wrap.appendChild(el("p", { class: "hint", id: hintId, text: hintFor(q) }));
      var input = el("input", { type: "text", id: "f-" + q.id, maxlength: String(q.max), autocomplete: "off", "aria-labelledby": titleId, "aria-describedby": hintId, placeholder: "Type here" });
      input.value = answers[q.id] || "";
      input.addEventListener("input", function () { answers[q.id] = input.value; refresh(); });
      input.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); next.click(); } });
      wrap.appendChild(el("div", { class: "text" }, input));
    } else {
      var fs = el("fieldset", { "aria-describedby": hintId });
      fs.appendChild(el("legend", {}, el("h2", { id: titleId, text: q.text })));
      fs.appendChild(el("p", { class: "hint", id: hintId, text: hintFor(q) }));
      var list = el("div", { class: "options" });
      var boxes = [];
      optionsFor(q).forEach(function (o) {
        var id = "f-" + q.id + "-" + o.key;
        var inp = el("input", { type: q.type === "multi" ? "checkbox" : "radio", name: q.id, id: id, value: o.key });
        var cur = answers[q.id];
        inp.checked = q.type === "multi" ? (cur || []).indexOf(o.key) >= 0 : cur === o.key;
        var holder = el("div", {}, el("label", { class: "opt", for: id }, inp, el("span", { text: o.label })));
        var extra = null;
        if (o.other) {
          var tid = "f-" + q.id + "-other-text";
          var t = el("input", { type: "text", id: tid, maxlength: "60", autocomplete: "off" });
          t.value = answers[q.id + "_other"] || "";
          t.addEventListener("input", function () { answers[q.id + "_other"] = t.value; refresh(); });
          t.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); next.click(); } });
          extra = el("div", { class: "text" }, el("label", { for: tid, text: o.other }), t);
          extra.hidden = !inp.checked;
          holder.appendChild(extra);
        }
        inp.addEventListener("change", function () {
          if (q.type === "multi") {
            var arr = boxes.filter(function (b) { return b.inp.checked; }).map(function (b) { return b.inp.value; });
            answers[q.id] = arr;
            boxes.forEach(function (b) { b.inp.disabled = arr.length >= q.max && !b.inp.checked; });
          } else {
            answers[q.id] = inp.value;
            if (q.id === "q2" && answers.q4) answers.q4 = answers.q4.filter(function (k) { return k === "other" || k !== inp.value; });
          }
          boxes.forEach(function (b) { if (b.extra) { b.extra.hidden = !b.inp.checked; } });
          if (extra && inp.checked) extra.querySelector("input").focus();
          refresh();
        });
        boxes.push({ inp: inp, extra: extra });
        list.appendChild(holder);
      });
      if (q.type === "multi") {
        var n = (answers[q.id] || []).length;
        boxes.forEach(function (b) { b.inp.disabled = n >= q.max && !b.inp.checked; });
      }
      fs.appendChild(list);
      wrap.appendChild(fs);
    }
    wrap.appendChild(msg);

    back.addEventListener("click", function () { if (sending) return; if (step === 0) intro(); else { step--; question(); } });
    next.addEventListener("click", function () {
      if (sending) return;
      if (!valid(q)) {
        msg.textContent = q.type === "multi" ? "Please choose at least one, and name it if you picked the last option." : "Please choose one, and name it if you picked the last option.";
        msg.hidden = false; return;
      }
      if (!last) { step++; question(); return; }
      submit(next, msg);
    });
    wrap.appendChild(el("div", { class: "nav" }, back, next));
    show(wrap);
    refresh();
  }

  function clean(s) { s = (s || "").trim(); return s ? s : null; }
  function payload() {
    var q4 = answers.q4 || [];
    return {
      team: answers.team, team_other: answers.team === "other" ? clean(answers.team_other) : null,
      q2: answers.q2, q2_other: answers.q2 === "other" ? clean(answers.q2_other) : null,
      q3: answers.q3,
      q4: q4, q4_other: q4.indexOf("other") >= 0 ? clean(answers.q4_other) : null,
      q5: answers.q5, q6: answers.q6, q7: answers.q7 || [],
      q8: clean(answers.q8), q9: answers.q9, q10: answers.q10
    };
  }

  function submit(btn, msg) {
    for (var i = 0; i < QUESTIONS.length; i++) if (!valid(QUESTIONS[i])) { step = i; question(); return; }
    sending = true; btn.textContent = "Sending…"; btn.setAttribute("aria-disabled", "true");
    send("responses", payload()).then(function (res) {
      sending = false;
      if (res.ok) {
        store("local", DONE_KEY, "1"); store("session", DRAFT_KEY, null);
        thanks(); return;
      }
      if (res.status === 401 || res.status === 403) { closedScreen(); return; }
      throw new Error("status " + res.status);
    }).catch(function () {
      sending = false; btn.textContent = "Submit"; btn.setAttribute("aria-disabled", "false");
      msg.textContent = "We could not send your answers. Check your connection and press Submit again.";
      msg.hidden = false;
    });
  }

  // ---------- start ----------
  if (store("local", DONE_KEY)) { thanks(); return; }
  if (closed()) { closedScreen(); return; }
  if (!configured()) { setupScreen(); return; }
  count("open");
  try {
    var d = JSON.parse(store("session", DRAFT_KEY) || "null");
    if (d && d.a && typeof d.s === "number" && d.s >= 0 && d.s < QUESTIONS.length) { answers = d.a; step = d.s; question(); return; }
  } catch (e) {}
  intro();
})();
