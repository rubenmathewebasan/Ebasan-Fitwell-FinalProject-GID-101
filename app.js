(function () {
  "use strict";
  window.FITWELL_APP_LOADED = true;
  const db = window.FitwellDB, cfg = window.FITWELL_CONFIG || {};
  const $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const TABS = ["home", "workouts", "progress", "community", "profile"], PROTECTED = TABS.concat(["fitness", "workout", "complete"]);
  const speedParam = parseFloat(new URLSearchParams(location.search).get("speed")), SPEED = speedParam > 0 ? speedParam : cfg.TIMER_SPEED || 1;
  const CAT = { Yoga: { emoji: "🧘", big: "🧘‍♂️", color: "#14735a", tag: "🧘 Calm", steps: 30, feat: "Power Vinyasa" }, HIIT: { emoji: "⚡", big: "🤸", color: "#ff6b4a", tag: "🔥 Hot", steps: 120, feat: "Quick HIIT Starter" },
    Running: { emoji: "🏃", big: "🏃", color: "#12302a", tag: "🏃 Quick", steps: 160, feat: "5K Run Prep" }, Strength: { emoji: "💪", big: "🏋️", color: "#14735a", tag: "💪 Strong", steps: 50, feat: "" } };
  const LEVELS = [{ id: "Beginner", icon: "sprout", text: "I’m new to fitness or getting back into a routine." }, { id: "Intermediate", icon: "dumbbell", text: "I exercise regularly and feel confident with the basics." }, { id: "Advanced", icon: "flame", text: "I train consistently and love a new challenge." }];
  const EX = {
    Yoga: [["Downward Dog", 45, "Keep your back straight"], ["Child’s Pose", 30, "Breathe deeply into your back"], ["Cobra Pose", 40, "Lift your chest, relax your shoulders"], ["Warrior II", 45, "Sink into your front knee"], ["Tree Pose", 30, "Fix your eyes on one point"], ["Cat-Cow", 40, "Move with your breath"], ["Corpse Pose", 60, "Let your whole body go heavy"]],
    HIIT: [["Jumping Jacks", 40, "Land softly on the balls of your feet"], ["Rest", 20, "Shake it out and breathe"], ["Mountain Climbers", 40, "Keep your hips low"], ["Rest", 20, "Slow, deep breaths"], ["Squat Jumps", 40, "Chest up, push through your heels"], ["Rest", 20, "Sip some water"], ["Burpees", 40, "Move fast, stay in control"], ["Rest", 20, "You’re doing great"]],
    Running: [["Warm-up Walk", 120, "Loosen your shoulders"], ["Steady Run", 300, "Keep a pace you can talk at"], ["Sprint", 60, "Drive your arms"], ["Recovery Jog", 120, "Slow your breathing"]],
    Strength: [["Push-ups", 45, "Keep your body in one line"], ["Plank", 40, "Squeeze your core"], ["Lunges", 45, "Knee over ankle"], ["Squats", 45, "Sit back into your heels"], ["Glute Bridge", 40, "Drive through your heels"], ["Rest", 20, "Shake out your arms"]]
  };
  const BADGES = [{ id: "first", ico: "👣", t: "First Step" }, { id: "warrior", ico: "🔥", t: "5-Day Warrior" }, { id: "century", ico: "🏆", t: "Century Club" }, { id: "marathon", ico: "🏃", t: "Marathon Mind" }];
  const state = { user: null, profile: null, workouts: [], logs: [], level: "Beginner", filter: "All", alt: 0, run: null, last: null, badgesBefore: null };

  /* ---------- helpers ---------- */
  const dayKey = (d) => { const x = new Date(d); return x.getFullYear() + "-" + String(x.getMonth() + 1).padStart(2, "0") + "-" + String(x.getDate()).padStart(2, "0"); };
  const mmss = (s) => String(Math.floor(s / 60)).padStart(2, "0") + ":" + String(Math.floor(s % 60)).padStart(2, "0");
  const sum = (a, f) => a.reduce((t, x) => t + f(x), 0), fmt = (n) => Number(n).toLocaleString("en-US");
  const firstName = () => ((state.profile && state.profile.full_name) || (state.user && state.user.name) || "").trim().split(/\s+/)[0] || "there";
  const cat = (c) => CAT[c] || CAT.Strength;
  const mins = (l) => l.duration_sec / 60;
  const kmOf = (logs) => sum(logs.filter((l) => l.category === "Running"), mins) / 6;      // estimate: 10 km/h
  const stepsOf = (logs) => Math.round(sum(logs, (l) => mins(l) * cat(l.category).steps));  // estimate from activity type
  let toastT;
  function toast(m) { const t = $("#toast"); t.textContent = m; t.classList.add("show"); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove("show"), 2400); }
  const setError = (id, m) => { const e = $(id); e.textContent = m || ""; e.hidden = !m; };
  const busy = (b, on, label) => { b.disabled = on; if (label) b.textContent = on ? "Please wait…" : label; };
  const icon = (n, cls) => `<svg class="${cls || ""}" aria-hidden="true"><use href="#i-${n}"/></svg>`;
  const byDay = (logs) => { const m = {}; logs.forEach((l) => { (m[dayKey(l.completed_at)] = m[dayKey(l.completed_at)] || []).push(l); }); return m; };
  const todayLogs = () => state.logs.filter((l) => dayKey(l.completed_at) === dayKey(new Date()));
  function streaks(logs) {
    const days = Array.from(new Set(logs.map((l) => dayKey(l.completed_at)))).sort(); let best = 0, run = 0, prev = null, fiveOn = null;
    days.forEach((d) => { const t = new Date(d + "T00:00:00").getTime(); run = prev !== null && Math.round((t - prev) / 864e5) === 1 ? run + 1 : 1; if (run === 5 && !fiveOn) fiveOn = d; best = Math.max(best, run); prev = t; });
    let cur = 0; const set = new Set(days), c = new Date(); if (!set.has(dayKey(c))) c.setDate(c.getDate() - 1); while (set.has(dayKey(c))) { cur++; c.setDate(c.getDate() - 1); }
    return { current: cur, best, fiveOn };
  }
  function badgeStatus(logs) {
    const asc = logs.slice().sort((a, b) => a.completed_at.localeCompare(b.completed_at)), st = streaks(logs), out = {};
    out.first = { ok: asc.length >= 1, date: asc[0] && asc[0].completed_at, prog: "" };
    out.warrior = { ok: st.best >= 5, date: st.fiveOn, prog: Math.min(5, st.best) + " / 5 days" };
    out.century = { ok: asc.length >= 100, date: asc[99] && asc[99].completed_at, prog: asc.length + " / 100 workouts" };
    let km = 0, when = null; asc.forEach((l) => { if (l.category === "Running") { km += mins(l) / 6; if (km >= 50 && !when) when = l.completed_at; } });
    out.marathon = { ok: km >= 50, date: when, prog: Math.round(km) + " / 50 km run" };
    return out;
  }
  function ago(d) { const n = Math.floor((Date.now() - new Date(d).getTime()) / 864e5); if (n < 1) return "today"; if (n === 1) return "yesterday"; if (n < 14) return n + " days ago"; if (n < 60) return Math.floor(n / 7) + " weeks ago"; return Math.floor(n / 30) + " months ago"; }
  async function refresh() {
    if (!state.user) return;
    const [p, w, l] = await Promise.all([db.getProfile(state.user), db.listWorkouts(), db.listLogs(state.user, 365)]);
    state.profile = p; state.workouts = w; state.logs = l; state.level = p.fitness_level || "Beginner";
  }
  function recommended(skipId, offset) {
    const done = new Set(todayLogs().map((l) => l.workout_id)), pool = state.workouts.filter((w) => w.id !== skipId);
    const pref = pool.filter((w) => w.level === state.level && !done.has(w.id)), rest = pool.filter((w) => !done.has(w.id)), list = pref.concat(rest.filter((w) => !pref.includes(w)));
    return (list.length ? list : pool)[(offset || 0) % Math.max(1, (list.length ? list : pool).length)];
  }
  function weekData() {
    const now = new Date(), dow = (now.getDay() + 6) % 7, mon = new Date(now.getFullYear(), now.getMonth(), now.getDate() - dow), m = byDay(state.logs);
    const vals = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((n, i) => { const d = new Date(mon); d.setDate(mon.getDate() + i); return { n, min: Math.round(sum(m[dayKey(d)] || [], mins)) }; });
    return { vals, total: sum(vals, (v) => v.min) };
  }
  function weekChart() {
    const { vals } = weekData(), top = Math.max(40, Math.ceil(Math.max(...vals.map((v) => v.min)) / 20) * 20);
    return `<div class="chart"><div class="yax"><span>${top}m</span><span>${top / 2}m</span><span>0</span></div><div class="bars">${vals.map((v) => `<div class="dcol"><div class="hold"><i class="${v.min ? "" : "z"}" style="height:${v.min ? Math.max(3, (v.min / top) * 80) : 3}px" title="${v.min} min"></i></div><span>${v.n}</span></div>`).join("")}</div></div>`;
  }

  /* ---------- router ---------- */
  const routes = {};
  function go(name, param) { const h = "#/" + name + (param ? "/" + param : ""); if (location.hash === h) render(); else location.hash = h; }
  async function render() {
    const parts = (location.hash.replace(/^#\/?/, "") || "").split("/"); let name = parts[0] || "loading"; const param = parts[1];
    if (state.run && name !== "workout") stopRun();
    if (!state.user && PROTECTED.includes(name)) { name = "login"; history.replaceState(null, "", "#/login"); }
    $$(".screen").forEach((s) => s.classList.remove("active"));
    const el = $("#s-" + name); if (!el) return go("welcome");
    el.classList.add("active"); el.scrollTop = 0;
    const tab = name === "workout" ? "workouts" : name;
    $("#tabbar").classList.toggle("show", TABS.includes(name) || name === "workout");
    $$("#tabbar button").forEach((b) => (b.dataset.tab === tab ? b.setAttribute("aria-current", "page") : b.removeAttribute("aria-current")));
    try { if (routes[name]) await routes[name](param); } catch (e) { console.error(e); toast("Something went wrong. Check your connection and try again."); }
  }

  /* ---------- loading / welcome ---------- */
  routes.loading = async () => {
    const fill = $("#loadFill"), bar = $(".ld-bar"); let p = 0; fill.style.width = "0%";
    const t = setInterval(() => { p = Math.min(60, p + 6); fill.style.width = p + "%"; bar.setAttribute("aria-valuenow", p); }, 160);
    state.user = await db.getSession(); await new Promise((r) => setTimeout(r, 1900)); clearInterval(t); fill.style.width = "100%";
    if (state.user) { await refresh(); go(state.profile.onboarded ? "home" : "fitness"); } else go("welcome");
  };
  routes.welcome = () => {};

  /* ---------- log in / sign up ---------- */
  routes.login = () => setError("#loginError", ""); routes.signup = () => setError("#signupError", "");
  const validEmail = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
  $("#loginForm").addEventListener("submit", async (e) => {
    e.preventDefault(); const email = $("#loginEmail").value.trim(), pw = $("#loginPass").value, btn = $("#loginBtn");
    if (!validEmail(email)) return setError("#loginError", "Enter a valid email address."); if (!pw) return setError("#loginError", "Enter your password.");
    setError("#loginError", ""); busy(btn, true, "Log In");
    try { state.user = await db.signIn({ email, password: pw }); await refresh(); $("#loginPass").value = ""; go(state.profile.onboarded ? "home" : "fitness"); }
    catch (err) { setError("#loginError", err.message || "Could not log in."); } finally { busy(btn, false, "Log In"); }
  });
  $("#signupForm").addEventListener("submit", async (e) => {
    e.preventDefault(); const name = $("#suName").value.trim(), email = $("#suEmail").value.trim(), pw = $("#suPass").value, btn = $("#signupBtn");
    if (name.length < 2) return setError("#signupError", "Enter your full name."); if (!validEmail(email)) return setError("#signupError", "Enter a valid email address.");
    if (pw.length < 8) return setError("#signupError", "Use a password with at least 8 characters."); if (!$("#suTerms").checked) return setError("#signupError", "Agree to the Terms & Privacy Policy to continue.");
    setError("#signupError", ""); busy(btn, true, "Sign Up");
    try { const r = await db.signUp({ name, email, password: pw });
      if (r.needsConfirm) { toast("Check your email to confirm your account, then log in."); $("#loginEmail").value = email; go("login"); return; }
      state.user = r.user; await refresh(); $("#suPass").value = ""; go("fitness"); }
    catch (err) { setError("#signupError", err.message || "Could not create your account."); } finally { busy(btn, false, "Sign Up"); }
  });
  $("#forgotBtn").addEventListener("click", async () => { const em = $("#loginEmail").value.trim(); if (!validEmail(em)) return setError("#loginError", "Enter your email above, then tap Forgot password?");
    try { await db.resetPassword(em); setError("#loginError", ""); toast(db.mode === "supabase" ? "Reset link sent. Check your email." : "Demo mode: no email is sent."); } catch (err) { setError("#loginError", err.message); } });
  $$("[data-oauth]").forEach((b) => b.addEventListener("click", async () => { try { await db.oauth(b.dataset.oauth); } catch (err) { toast(err.message); } }));
  $$("[data-toggle]").forEach((b) => b.addEventListener("click", () => { const i = $("#" + b.dataset.toggle), show = i.type === "password"; i.type = show ? "text" : "password"; b.textContent = show ? "Hide" : "Show"; }));

  /* ---------- fitness level block (onboarding screen and Home) ---------- */
  function assessHtml() {
    return `<div class="prog"><div class="prog-l"><b>FITNESS LEVEL</b><span>Step 1 of 4</span></div><div class="prog-t"><i class="on"></i><i></i><i></i><i></i></div></div>
      <div class="intro"><h2>What’s your<br>fitness level?</h2><p>We’ll tailor your workouts to you. Choose the level that feels right today.</p></div>
      <div class="levels" role="radiogroup" aria-label="Fitness level">${LEVELS.map((l) => `<button class="lvl" role="radio" aria-checked="${l.id === state.level}" data-level="${l.id}"><span class="sym">${icon(l.icon)}</span><span class="det"><b>${l.id}</b><span>${esc(l.text)}</span></span><span class="sel">${icon("check")}</span></button>`).join("")}</div>
      <div class="reassure">${icon("sparkles")}<span>Every starting point is a good one.</span></div>`;
  }
  routes.fitness = () => { $("#fitAssess").innerHTML = assessHtml(); };
  document.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-level]"); if (!b) return; state.level = b.dataset.level;
    if ($("#s-home").classList.contains("active")) { try { state.profile = await db.saveProfile(state.user, { fitness_level: state.level }); } catch (err) { toast("Could not save your level."); } routes.home(true); }
    else routes.fitness();
  });
  $("#levelContinue").addEventListener("click", async () => { const btn = $("#levelContinue"); busy(btn, true, "Continue");
    try { state.profile = await db.saveProfile(state.user, { full_name: state.profile.full_name || state.user.name, fitness_level: state.level, daily_goal_min: state.profile.daily_goal_min || 30, onboarded: true }); go("home"); }
    catch (err) { toast("Could not save your level. Try again."); } finally { busy(btn, false, "Continue"); } });

  /* ---------- home ---------- */
  const FEED = [["S", "#14735a", "Sarah completed Yoga Basics"], ["M", "#12302a", "Mike reached a 5-day streak 🔥"], ["L", "#ff6b4a", "Lisa unlocked the 'Consistency' badge"]];
  const feedRows = () => `<div class="acts">${FEED.map((f) => `<div class="act"><div class="av" style="background:${f[1]}">${f[0]}</div><span>${esc(f[2])}</span></div>`).join("")}</div>`;
  routes.home = async (soft) => {
    if (soft !== true) await refresh();
    const today = todayLogs(), tm = Math.round(sum(today, mins)), goal = state.profile.daily_goal_min || 30, pct = Math.min(100, Math.round((tm / goal) * 100));
    const kcal = sum(today, (l) => l.calories), steps = stepsOf(today), wkCount = (() => { const { vals } = weekData(); return sum(state.logs.filter((l) => { const d = new Date(l.completed_at), n = new Date(), dow = (n.getDay() + 6) % 7, mon = new Date(n.getFullYear(), n.getMonth(), n.getDate() - dow); return d >= mon; }), () => 1); })();
    $("#hiName").textContent = "Hi, " + firstName() + "! 👋"; $("#hiAvatar").textContent = firstName().charAt(0).toUpperCase();
    $("#homeAssess").innerHTML = assessHtml();
    const w = recommended(null, state.alt), wk = weekData(), C = 226.19;
    const tiles = ["HIIT", "Yoga", "Running"].map((c) => { const f = state.workouts.find((x) => x.title === CAT[c].feat) || state.workouts.find((x) => x.category === c); return `<button class="tile" data-cat="${c}"><div class="th" style="background:${CAT[c].color}">${CAT[c].emoji}</div><b>${c}</b><span>${f ? f.duration_min : 20} min</span><em>${CAT[c].tag}</em></button>`; }).join("");
    $("#homeContent").innerHTML = `
      <div class="card goal"><div class="ringw"><svg viewBox="0 0 80 80"><circle class="bg" cx="40" cy="40" r="36"/><circle class="fg" cx="40" cy="40" r="36" style="stroke-dashoffset:${C * (1 - pct / 100)}"/></svg><b>${pct}%</b></div>
        <div class="ginfo"><span class="a">Today’s Goal</span><span class="b">${goal} min Workout</span><span class="c">${tm} of ${goal} min done</span><button class="pill" data-go="progress">View Plan</button></div></div>
      <div class="qstats">
        <div class="qs"><span class="e">🔥</span><b>${fmt(kcal)}</b><span>cal</span><div class="tr"><i style="width:${Math.min(100, (kcal / 500) * 100)}%"></i></div></div>
        <div class="qs"><span class="e">🚶</span><b>${fmt(steps)}</b><span>steps</span><div class="tr"><i style="width:${Math.min(100, (steps / 10000) * 100)}%"></i></div></div>
        <div class="qs"><span class="e">💪</span><b>${wkCount}</b><span>this week</span><div class="tr"><i style="width:${Math.min(100, (wkCount / 5) * 100)}%"></i></div></div></div>
      ${w ? `<div class="card"><h2>Today’s Workout</h2><div class="wimg"><span class="big">${cat(w.category).big}</span><b>${esc(w.title)}</b><span>${w.duration_min} min · ${esc(w.level)}</span></div><button class="btn-start" data-start="${w.id}">Start Workout</button><button class="alt" id="altBtn">View Alternative</button></div>` : ""}
      <div class="card"><h2>This Week</h2>${weekChart()}<div class="cap"><span>${wk.total} minutes this week</span><button data-go="progress">View Details</button></div></div>
      <div class="card"><h2>Browse Workouts</h2><div class="tiles">${tiles}</div><button class="center12" data-go="workouts">View All</button></div>
      <div class="card"><h2>Friends Activity</h2>${feedRows()}<div class="links2"><button id="viewAllF">View All</button><button id="addF">Add Friends</button></div></div>`;
  };
  document.addEventListener("click", (e) => {
    const s = e.target.closest("[data-start]"); if (s) return go("workout", s.dataset.start);
    const c = e.target.closest("[data-cat]"); if (c) { state.filter = c.dataset.cat; return go("workouts"); }
    if (e.target.closest("#altBtn")) { state.alt++; return routes.home(true); }
    if (e.target.closest("#viewAllF")) return go("community"); if (e.target.closest("#addF")) return toast("Friend invites are coming soon.");
  });
  $("#bellBtn").addEventListener("click", () => toast("You’re all caught up."));

  /* ---------- workouts list ---------- */
  routes.workouts = async () => {
    if (!state.workouts.length) await refresh();
    const cats = ["All"].concat(Array.from(new Set(state.workouts.map((w) => w.category))));
    $("#chips").innerHTML = cats.map((c) => `<button class="chip2" role="tab" aria-selected="${c === state.filter}" data-chip="${c}">${c}</button>`).join("");
    $("#workoutList").innerHTML = state.workouts.filter((w) => state.filter === "All" || w.category === state.filter).map((w) => `<button class="witem" data-start="${w.id}"><span class="ico">${cat(w.category).emoji}</span><span><b>${esc(w.title)}</b><span>${w.duration_min} min · ${esc(w.level)} · ${w.calories} kcal</span></span><span class="go">Start</span></button>`).join("");
  };
  $("#chips").addEventListener("click", (e) => { const b = e.target.closest("[data-chip]"); if (b) { state.filter = b.dataset.chip; routes.workouts(); } });

  /* ---------- progress ---------- */
  routes.progress = async () => {
    await refresh(); const L = state.logs, m = L.filter((l) => Date.now() - new Date(l.completed_at).getTime() <= 30 * 864e5), st = streaks(L), wk = weekData();
    // calorie trend: 4 weekly buckets ending today
    const wc = [0, 1, 2, 3].map((i) => sum(L.filter((l) => { const age = (Date.now() - new Date(l.completed_at).getTime()) / 864e5; return age >= (3 - i) * 7 && age < (4 - i) * 7; }), (l) => l.calories));
    const mx = Math.max(...wc), mn = Math.min(...wc); let lo = Math.max(0, Math.floor(mn / 100) * 100), hi = Math.max(lo + 200, Math.ceil(mx / 100) * 100); if (!mx) { lo = 200; hi = 600; }
    const yy = (v) => 89 * (1 - (Math.max(lo, Math.min(hi, v)) - lo) / (hi - lo)), xs = [5, 33.3, 66.6, 95], pts = wc.map((v, i) => [xs[i] * 2.6, yy(v)]);
    const line = pts.map((p, i) => (i ? "L" : "M") + p[0].toFixed(1) + " " + p[1].toFixed(1)).join(" "), area = line + ` L${pts[3][0].toFixed(1)} 90 L${pts[0][0].toFixed(1)} 90 Z`;
    const dots = pts.map((p, i) => `<i style="position:absolute;left:${xs[i]}%;top:${p[1] - 5}px;width:10px;height:10px;margin-left:-5px;border-radius:50%;background:#fff;border:2.5px solid #14735a"></i>`).join("");
    // personal records
    const perDay = Object.values(byDay(L)).reduce((a, d) => Math.max(a, d.length), 0), km = kmOf(L);
    // goals
    const goal = state.profile.daily_goal_min || 30, tm = Math.round(sum(todayLogs(), mins)), dp = Math.min(100, Math.round((tm / goal) * 100)), yr = L.length, p = state.profile;
    let wg;
    if (p.weight_start_kg != null && p.weight_now_kg != null && p.weight_target_kg != null && p.weight_start_kg !== p.weight_target_kg) {
      const delta = p.weight_target_kg - p.weight_start_kg, done = p.weight_now_kg - p.weight_start_kg, frac = Math.max(0, Math.min(1, done / delta)), abs = (n) => +Math.abs(n).toFixed(1);
      wg = { t: (delta < 0 ? "Lose " : "Gain ") + abs(delta) + " kg", p: Math.round(frac * 100), c: abs(done) + " kg " + (delta < 0 ? "lost" : "gained") + ", " + abs(delta - done) + " kg to go" };
    } else wg = { t: "Set a weight goal", p: 0, c: "Add your weights in Profile" };
    const bs = badgeStatus(L);
    const gl = (t, pc, c) => `<div class="gl"><div class="r"><b>${esc(t)}</b><b>${pc}%</b></div><div class="tr" role="progressbar" aria-valuenow="${pc}" aria-valuemin="0" aria-valuemax="100"><i style="width:${pc}%"></i></div><span>${esc(c)}</span></div>`;
    $("#progContent").innerHTML = `
      <div class="pcard"><h2>This Month</h2><div class="mgrid"><div><b>${m.length}</b><span>workouts</span></div><div><b>${fmt(Math.round(sum(m, mins)))}</b><span>minutes</span></div><div><b>${fmt(sum(m, (l) => l.calories))}</b><span>calories burned</span></div><div><b>${st.current}</b><span>day streak</span></div></div></div>
      <div class="pcard"><h2>Weekly Breakdown</h2>${weekChart()}<div class="cap"><span>Average: ${Math.round(wk.total / 7)} min/day</span><button data-go="home" style="color:#14735a">View Details</button></div></div>
      <div class="pcard"><h2>Calorie Burn Trend</h2><div class="chart" style="height:109px"><div class="yax" style="height:90px"><span>${hi}</span><span>${Math.round((hi + lo) / 2)}</span><span>${lo}</span></div>
        <div class="plotwrap"><div class="plot"><div style="position:absolute;left:0;right:0;top:0;height:1px;background:rgba(20,115,90,.12)"></div><div style="position:absolute;left:0;right:0;top:45px;height:1px;background:rgba(20,115,90,.12)"></div><div style="position:absolute;left:0;right:0;top:89px;height:1px;background:rgba(20,115,90,.12)"></div>
        <svg viewBox="0 0 260 90" preserveAspectRatio="none" role="img" aria-label="Calories burned per week for the last four weeks"><defs><linearGradient id="ag" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#14735a" stop-opacity=".25"/><stop offset="1" stop-color="#14735a" stop-opacity="0"/></linearGradient></defs><path d="${area}" fill="url(#ag)"/><path d="${line}" fill="none" stroke="#14735a" stroke-width="3" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/></svg>${dots}</div>
        <div class="wlabels"><span>Week 1</span><span>Week 2</span><span>Week 3</span><span>Week 4</span></div></div></div></div>
      <div class="prec"><h2>Personal Records</h2><p>Longest streak: ${st.best} ${st.best === 1 ? "day" : "days"} 🔥</p><p>Most workouts: ${perDay} in 1 day 💪</p><p>Total distance run: ${km.toFixed(1)} km 🏃</p></div>
      <div class="pcard goals"><h2>Goals</h2>${gl(wg.t, wg.p, wg.c)}${gl(goal + " min daily workout", dp, dp >= 100 ? "Goal reached!" : dp >= 75 ? "Almost there!" : goal - tm + " min to go")}${gl("100 workouts / year", Math.min(100, yr), yr + " / 100 workouts")}</div>
      <div class="pcard"><h2>Achievements</h2><div class="bgrid">${BADGES.map((b) => { const s = bs[b.id]; return s.ok ? `<div class="bdg"><div class="ic">${b.ico}</div><b>${b.t}</b><span>Earned ${s.date ? ago(s.date) : ""} ✓</span></div>` : `<div class="bdg lock"><div class="ic"><em>🔒</em></div><b>${b.t}</b><span>${s.prog}</span></div>`; }).join("")}</div></div>`;
  };

  /* ---------- community / profile ---------- */
  routes.community = () => { $("#commContent").innerHTML = `<div class="card"><h2>Friends Activity</h2>${feedRows()}<div class="links2"><button id="addF2">Add Friends</button></div></div><p class="note">Example activity. Real friend sharing is the next feature to build.</p>`; $("#addF2").onclick = () => toast("Friend invites are coming soon."); };
  routes.profile = async () => {
    await refresh(); const p = state.profile, nv = (v) => (v == null ? "" : v);
    $("#profContent").innerHTML = `<div class="card goal"><div class="c36 pf" style="width:56px;height:56px;border-radius:50%;font-size:22px">${esc(firstName().charAt(0).toUpperCase())}</div><div class="ginfo"><span class="b">${esc(p.full_name || state.user.name || "Your name")}</span><span class="c">${esc(state.user.email)}</span></div></div>
      <label class="pfield"><span>Fitness level</span><select id="pLevel">${LEVELS.map((l) => `<option ${l.id === p.fitness_level ? "selected" : ""}>${l.id}</option>`).join("")}</select></label>
      <label class="pfield"><span>Daily goal (minutes)</span><input id="pGoal" type="number" min="5" max="180" step="5" value="${p.daily_goal_min || 30}"></label>
      <div class="row3"><label class="pfield"><span>Start kg</span><input id="pW0" type="number" step="0.1" min="20" max="400" value="${nv(p.weight_start_kg)}"></label><label class="pfield"><span>Now kg</span><input id="pW1" type="number" step="0.1" min="20" max="400" value="${nv(p.weight_now_kg)}"></label><label class="pfield"><span>Goal kg</span><input id="pW2" type="number" step="0.1" min="20" max="400" value="${nv(p.weight_target_kg)}"></label></div>
      <button class="btn-primary" id="pSave">Save changes</button>
      <p class="note">${db.mode === "supabase" ? "Connected to Supabase. Your data is saved to your account." : "Demo mode: your data is saved in this browser only. Add Supabase keys in config.js to save it online."}</p>
      ${db.mode === "demo" ? `<button class="btn-line" id="sampleBtn">Add sample activity</button>` : ""}<button class="btn-line d" id="logoutBtn">Log out</button>`;
    $("#pSave").onclick = async () => { const g = parseInt($("#pGoal").value, 10); if (!(g >= 5 && g <= 180)) return toast("Daily goal must be between 5 and 180 minutes.");
      const wv = (id) => { const v = parseFloat($(id).value); return isFinite(v) ? v : null; };
      try { state.profile = await db.saveProfile(state.user, { fitness_level: $("#pLevel").value, daily_goal_min: g, weight_start_kg: wv("#pW0"), weight_now_kg: wv("#pW1"), weight_target_kg: wv("#pW2") }); state.level = state.profile.fitness_level; toast("Saved."); } catch (e) { toast("Could not save. Try again."); } };
    if ($("#sampleBtn")) $("#sampleBtn").onclick = async () => { await db.addSamples(state.user); toast("Sample activity added."); };
    $("#logoutBtn").onclick = async () => { await db.signOut(); state.user = null; state.profile = null; state.logs = []; go("welcome"); };
  };

  /* ---------- active workout ---------- */
  const INT = [{ n: "Easy", m: 0.85 }, { n: "Normal", m: 1 }, { n: "Hard", m: 1.2 }];
  function timeline(w) {
    const base = EX[w.category] || EX.Strength, total = w.duration_min * 60, segs = []; let t = 0, i = 0;
    while (t < total) { const [n, s, tip] = base[i % base.length]; const len = Math.min(s, total - t); if (len < 15 && segs.length) { segs[segs.length - 1].s += len; } else segs.push({ n, s: len, tip, start: t }); t += len; i++; }
    let c = 0; segs.forEach((g) => { g.start = c; c += g.s; }); return segs;
  }
  routes.workout = async (id) => {
    if (!state.workouts.length) await refresh();
    const w = state.workouts.find((x) => String(x.id) === String(id)); if (!w) return go("workouts"); stopRun();
    state.badgesBefore = badgeStatus(state.logs);
    const r = state.run = { w, segs: timeline(w), total: w.duration_min * 60, elapsed: 0, paused: false, mi: 1, mute: false, hr: [], timer: null };
    $("#wTitle").textContent = w.title; $("#wEmoji").textContent = cat(w.category).big; $("#s-workout").classList.remove("paused"); setPauseIcons(); paint();
    r.timer = setInterval(() => { if (r.paused) return; r.elapsed = Math.min(r.total, r.elapsed + SPEED); r.hr.push(hrNow()); paint(); if (r.elapsed >= r.total) finish(); }, 1000);
  };
  function stopRun() { if (state.run && state.run.timer) clearInterval(state.run.timer); state.run = null; }
  const segIdx = (r) => { let i = r.segs.length - 1; for (let k = 0; k < r.segs.length; k++) if (r.elapsed < r.segs[k].start + r.segs[k].s) { i = k; break; } return i; };
  const hrNow = () => { const r = state.run, f = Math.min(1, r.elapsed / (r.total * 0.4)); return Math.round(92 + 45 * f * INT[r.mi].m + (Math.random() * 6 - 3)); };
  const calNow = () => { const r = state.run; return Math.round(r.w.calories * (r.elapsed / r.total) * INT[r.mi].m); };
  function setPauseIcons() { const r = state.run, ic = r && r.paused ? "▶️" : "⏸️"; $("#wPause").textContent = ic; $("#wVPause").textContent = ic; $("#wPause").setAttribute("aria-label", r && r.paused ? "Resume" : "Pause"); }
  function paint() {
    const r = state.run; if (!r) return; const i = segIdx(r), g = r.segs[i], left = Math.max(0, Math.ceil(g.start + g.s - r.elapsed)), nx = r.segs[i + 1];
    $("#wExName").textContent = g.n; $("#wExTime").textContent = mmss(left); $("#wTip").textContent = r.paused ? "Paused" : g.tip; $("#wExTitle").textContent = g.n;
    $("#wExLeft").textContent = "⏱️ " + left + " seconds left"; $("#wExBar").style.width = Math.min(100, ((r.elapsed - g.start) / g.s) * 100) + "%";
    $("#wNext").textContent = nx ? "Next up: " + nx.n + " (" + nx.s + " sec)" : "Last exercise. Finish strong!";
    $("#wClock").textContent = mmss(r.elapsed) + " / " + mmss(r.total); $("#wHr").textContent = (r.hr.length ? r.hr[r.hr.length - 1] : "--") + " BPM"; $("#wCal").textContent = calNow() + " kcal";
  }
  const togglePause = (force) => { const r = state.run; if (!r) return; r.paused = force === undefined ? !r.paused : force; $("#s-workout").classList.toggle("paused", r.paused); setPauseIcons(); paint(); };
  $("#wPause").onclick = () => togglePause(); $("#wVPause").onclick = () => togglePause();
  $("#wBreak").onclick = () => { togglePause(true); toast("Take your time. Tap play when you’re ready."); };
  $("#wSkip").onclick = () => { const r = state.run; if (!r) return; if (r.elapsed < 5) return toast("Do a few more seconds first, then tap Next to finish."); finish(); };
  $("#wPrev").onclick = () => { const r = state.run; if (!r) return; const i = segIdx(r); r.elapsed = r.elapsed - r.segs[i].start > 3 || i === 0 ? r.segs[i].start : r.segs[i - 1].start; paint(); };
  $("#wRew").onclick = () => { const r = state.run; if (r) { r.elapsed = Math.max(0, r.elapsed - 10); paint(); } };
  $("#wFwd").onclick = () => { const r = state.run; if (r) { r.elapsed = Math.min(r.total, r.elapsed + 10); paint(); if (r.elapsed >= r.total) finish(); } };
  const toggleAudio = () => { const r = state.run; if (!r) return; r.mute = !r.mute; $("#wAudio").textContent = r.mute ? "🔇 Audio" : "🔊 Audio"; $("#wMute").textContent = r.mute ? "🔇" : "🔊"; $("#wVol").style.width = r.mute ? "0%" : "60%"; };
  $("#wAudio").onclick = toggleAudio; $("#wMute").onclick = toggleAudio;
  const cycleInt = () => { const r = state.run; if (!r) return; r.mi = (r.mi + 1) % INT.length; toast("Intensity: " + INT[r.mi].n); paint(); };
  $("#wMod").onclick = cycleInt; $("#wGear").onclick = cycleInt;
  function leave() { if (state.run && state.run.elapsed > 0 && !confirm("Quit this workout? Your progress won’t be saved.")) return; go("home"); }
  $("#wQuit").onclick = leave; $("#wBack").onclick = leave;
  async function finish() {
    const r = state.run; if (!r) return; const secs = Math.round(r.elapsed), w = r.w, cal = calNow(), avg = r.hr.length ? Math.round(sum(r.hr, (x) => x) / r.hr.length) : 0, before = state.badgesBefore || {}; stopRun();
    if (secs < 5) { toast("Workout was too short to save."); return go("home"); }
    const prevBest = state.logs.reduce((a, l) => Math.max(a, l.duration_sec), 0);
    try { await db.addLog(state.user, { workout_id: w.id, title: w.title, category: w.category, duration_sec: secs, calories: cal, avg_hr: avg }); await refresh(); } catch (e) { toast("Could not save this workout. Check your connection."); }
    const after = badgeStatus(state.logs), fresh = BADGES.find((b) => after[b.id].ok && !(before[b.id] && before[b.id].ok));
    state.last = { w, secs, cal, avg, prevBest, fresh }; go("complete");
  }

  /* ---------- workout complete ---------- */
  routes.complete = () => {
    const l = state.last; if (!l) return go("home"); const st = streaks(state.logs);
    $("#doneTitle").textContent = l.w.title + " · Great job, " + firstName();
    const tm = l.secs < 90 ? l.secs + " seconds" : Math.round(l.secs / 60) + " minutes", gain = Math.round((l.secs - l.prevBest) / 60);
    $("#doneStats").innerHTML = `<div class="r"><span>⏱️ Time</span><b>${tm}</b></div><div class="r"><span>🔥 Calories</span><b>${l.cal} kcal</b></div><div class="r"><span>❤️ Avg HR</span><b>${l.avg || "--"} BPM</b></div>${l.prevBest && gain >= 1 ? `<div class="pr">📈 Personal record! +${gain} min over your previous best</div>` : ""}`;
    const bc = $("#doneBadge"); bc.hidden = !l.fresh; if (l.fresh) bc.innerHTML = `<div class="ic">${l.fresh.ico}</div><div><b>${l.fresh.t}</b><span>New badge unlocked!</span></div>`;
    $("#doneStreak").innerHTML = `<div class="f" aria-hidden="true">${"🔥".repeat(Math.max(1, Math.min(5, st.current)))}</div><b>${st.current >= 3 ? st.current + "-Day Streak! Amazing work!" : st.current === 2 ? "2-Day Streak! Keep it up!" : "Great start! Come back tomorrow for a streak."}</b>`;
    const nx = recommended(l.w.id); $("#doneNext").hidden = !nx; if (nx) $("#doneNext").dataset.start = nx.id;
  };
  $("#logMeal").onclick = () => toast("Meal logging is coming soon.");
  $("#shareBtn").onclick = async () => { const l = state.last; if (!l) return; const text = "I just finished " + l.w.title + " on fitwell: " + l.cal + " kcal burned!";
    try { if (navigator.share) await navigator.share({ title: "fitwell", text }); else { await navigator.clipboard.writeText(text); toast("Copied to your clipboard."); } } catch (e) { /* cancelled */ } };

  /* ---------- navigation ---------- */
  document.addEventListener("click", (e) => { const g = e.target.closest("[data-go]"); if (!g) return;
    if (state.run && state.run.elapsed > 0 && g.dataset.tab && !confirm("Leave this workout? Your progress won’t be saved.")) return; e.preventDefault(); go(g.dataset.go); });
  window.addEventListener("hashchange", render);
  const tpl = $("#t-sbar"); $$(".sbar-slot").forEach((s) => s.appendChild(tpl.content.cloneNode(true)));
  (async function boot() {
    if (!location.hash || location.hash === "#/loading") { if (location.hash !== "#/loading") { location.hash = "#/loading"; return; } render(); return; }
    state.user = await db.getSession(); if (state.user) await refresh(); render();
  })();
})();
