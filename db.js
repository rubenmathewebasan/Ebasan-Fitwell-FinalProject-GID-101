/* Data layer: one API, two backends (Supabase or local demo). */
(function () {
  const cfg = window.FITWELL_CONFIG || {};
  const useSB = !!(cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY && window.supabase);

  const SEED = [
    { id: 1, title: "Morning Yoga Basics", category: "Yoga", level: "Beginner", duration_min: 20, calories: 110 },
    { id: 2, title: "Evening Stretch Flow", category: "Yoga", level: "Beginner", duration_min: 15, calories: 70 },
    { id: 3, title: "Power Vinyasa", category: "Yoga", level: "Intermediate", duration_min: 30, calories: 190 },
    { id: 4, title: "HIIT Burn", category: "HIIT", level: "Intermediate", duration_min: 25, calories: 280 },
    { id: 5, title: "Quick HIIT Starter", category: "HIIT", level: "Beginner", duration_min: 15, calories: 150 },
    { id: 6, title: "5K Run Prep", category: "Running", level: "Beginner", duration_min: 25, calories: 250 },
    { id: 7, title: "Tempo Run", category: "Running", level: "Advanced", duration_min: 40, calories: 450 },
    { id: 8, title: "Core Strength", category: "Strength", level: "Intermediate", duration_min: 20, calories: 180 },
    { id: 9, title: "Full Body Strength", category: "Strength", level: "Advanced", duration_min: 35, calories: 360 }
  ];
  const DEFAULT_PROFILE = { full_name: "", fitness_level: "Beginner", daily_goal_min: 30, onboarded: false, weight_start_kg: null, weight_now_kg: null, weight_target_kg: null };

  /* ------------------------------------------------ Supabase backend */
  function makeSB() {
    const sb = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);
    const toUser = (u) => (u ? { id: u.id, email: u.email, name: (u.user_metadata && u.user_metadata.full_name) || "" } : null);
    return {
      async getSession() { const { data } = await sb.auth.getSession(); return toUser(data.session && data.session.user); },
      async signUp({ name, email, password }) {
        const { data, error } = await sb.auth.signUp({ email, password, options: { data: { full_name: name } } });
        if (error) throw error;
        return { user: toUser(data.user), needsConfirm: !data.session };
      },
      async signIn({ email, password }) {
        const { data, error } = await sb.auth.signInWithPassword({ email, password });
        if (error) throw error;
        return toUser(data.user);
      },
      async signOut() { await sb.auth.signOut(); },
      async resetPassword(email) {
        const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname });
        if (error) throw error;
      },
      async oauth(provider) {
        const { error } = await sb.auth.signInWithOAuth({ provider, options: { redirectTo: location.origin + location.pathname } });
        if (error) throw error;
      },
      async getProfile(user) {
        const { data, error } = await sb.from("profiles").select("*").eq("id", user.id).maybeSingle();
        if (error) throw error;
        if (data) return data;
        const row = { id: user.id, full_name: user.name || "" };
        await sb.from("profiles").upsert(row);
        return { ...DEFAULT_PROFILE, ...row };
      },
      async saveProfile(user, patch) {
        const { data, error } = await sb.from("profiles").upsert({ id: user.id, ...patch }).select().single();
        if (error) throw error;
        return data;
      },
      async listWorkouts() {
        const { data, error } = await sb.from("workouts").select("*").order("id");
        if (error || !data || !data.length) return SEED;
        return data;
      },
      async listLogs(user, days) {
        const since = new Date(Date.now() - days * 864e5).toISOString();
        const { data, error } = await sb.from("workout_logs")
          .select("id,workout_id,duration_sec,calories,avg_hr,completed_at,workouts(title,category)")
          .gte("completed_at", since).order("completed_at", { ascending: false });
        if (error) throw error;
        return data.map((r) => ({ id: r.id, workout_id: r.workout_id, title: r.workouts ? r.workouts.title : "Workout", category: r.workouts ? r.workouts.category : "",
          duration_sec: r.duration_sec, calories: r.calories, avg_hr: r.avg_hr, completed_at: r.completed_at }));
      },
      async addLog(user, log) {
        const { error } = await sb.from("workout_logs").insert({ user_id: user.id, workout_id: log.workout_id,
          duration_sec: log.duration_sec, calories: log.calories, avg_hr: log.avg_hr });
        if (error) throw error;
      }
    };
  }

  /* ------------------------------------------------ Local demo backend */
  function makeLocal() {
    const get = (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } };
    const set = (k, v) => localStorage.setItem(k, JSON.stringify(v));
    async function sha(s) {
      const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
      return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
    }
    const key = (u, k) => "fw_" + k + "_" + u.email;
    return {
      async getSession() { return get("fw_session", null); },
      async signUp({ name, email, password }) {
        const users = get("fw_users", {}); const em = email.toLowerCase();
        if (users[em]) throw new Error("An account with this email already exists. Log in instead.");
        users[em] = { pw: await sha(password), name }; set("fw_users", users);
        const user = { id: em, email: em, name }; set("fw_session", user);
        set(key(user, "profile"), { ...DEFAULT_PROFILE, full_name: name });
        return { user, needsConfirm: false };
      },
      async signIn({ email, password }) {
        const users = get("fw_users", {}); const em = email.toLowerCase(); const u = users[em];
        if (!u || u.pw !== (await sha(password))) throw new Error("Email or password is incorrect.");
        const user = { id: em, email: em, name: u.name }; set("fw_session", user); return user;
      },
      async signOut() { localStorage.removeItem("fw_session"); },
      async resetPassword() { /* demo: nothing to send */ },
      async oauth() { throw new Error("Google and Apple sign-in need Supabase. Add your keys in config.js."); },
      async getProfile(user) { return get(key(user, "profile"), { ...DEFAULT_PROFILE, full_name: user.name }); },
      async saveProfile(user, patch) { const p = { ...(await this.getProfile(user)), ...patch }; set(key(user, "profile"), p); return p; },
      async listWorkouts() { return SEED; },
      async listLogs(user, days) {
        const since = Date.now() - days * 864e5;
        return get(key(user, "logs"), []).filter((l) => new Date(l.completed_at).getTime() >= since).sort((a, b) => b.completed_at.localeCompare(a.completed_at));
      },
      async addLog(user, log) {
        const logs = get(key(user, "logs"), []);
        logs.push({ id: Date.now(), ...log, completed_at: new Date().toISOString() }); set(key(user, "logs"), logs);
      },
      async addSamples(user) {
        const logs = get(key(user, "logs"), []);
        [0, 1, 2, 3, 5, 6, 8, 9, 11].forEach((d, i) => {
          const w = SEED[(i * 2) % SEED.length]; const dt = new Date(Date.now() - d * 864e5);
          logs.push({ id: Date.now() + i, workout_id: w.id, title: w.title, category: w.category, duration_sec: w.duration_min * 60,
            calories: w.calories, avg_hr: 118 + (i % 5) * 6, completed_at: dt.toISOString() });
        });
        set(key(user, "logs"), logs);
      }
    };
  }

  window.FitwellDB = Object.assign({ mode: useSB ? "supabase" : "demo", seed: SEED }, useSB ? makeSB() : makeLocal());
})();
