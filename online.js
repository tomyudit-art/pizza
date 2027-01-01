// Online layer of the game: shared leaderboard, who is playing now, chat, and installing as an app.
// Uses the owner's Firebase (anonymous sign-in + Realtime Database). Everything lives under /pizza.
// The key below is not a secret: what protects the data is database.rules.json.
(function () {
  const cfg = {
    apiKey: "AIzaSyBIYWuDTOdPgqxMzEejl_81vDoejR1E-nQ",
    authDomain: "dores-batur.firebaseapp.com",
    databaseURL: "https://dores-batur-default-rtdb.europe-west1.firebasedatabase.app",
    projectId: "dores-batur",
    appId: "1:298670082682:web:135d5715060222c3eb49c3"
  };
  const base = "https://www.gstatic.com/firebasejs/10.12.2/", ROOT = "pizza/";
  const load = (src) => new Promise((ok, bad) => { const s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = () => bad(Error("load")); document.head.appendChild(s); });

  let ctx = null;
  const start = () => ctx || (ctx = (async () => {
    if (!self.firebase) for (const f of ["app", "auth", "database"]) await load(base + "firebase-" + f + "-compat.js");
    firebase.initializeApp(cfg);
    const c = await firebase.auth().signInAnonymously();
    return { uid: c.user.uid, db: firebase.database(), now: firebase.database.ServerValue.TIMESTAMP };
  })().catch((e) => { ctx = null; throw e; }));
  const vals = (snap) => { const a = []; snap.forEach((c) => { a.push({ id: c.key, ...c.val() }); }); return a; };

  // Personal details and links never leave the device, bad words are starred out.
  const BAD = ["(^|[^ת])זונה", "שרמוט", "כוס ?אמ(?![א-ת]{2})", "כוס ?אמא", "כוס ?אחו", "בן ?זונ", "בני ?זונ", "בת ?זונ", "מניאק", "מזדיינ", "מזדיין", "(^|[^א-ת])זין(?![א-ת])", "לזיין", "תזדיין", "קיבינימט", "קקה", "מפגר", "נאצי", "fuck", "shit", "bitch", "porn", "(^|[^a-z])sex", "nigg", "cunt", "(^|[^a-z])dick"].map((w) => new RegExp(w, "gi"));
  const clean = (t) => { let s = String(t).replace(/\s+/g, " ").trim().slice(0, 120); for (const w of BAD) s = s.replace(w, (m, p) => { const k = typeof p === "string" ? p : ""; return k + "*".repeat(m.length - k.length); }); return s; };
  // the same words with dots, spaces or stretched letters inside them
  const HID = /שרמוט|כוסאמ|כוסאחות|בןזונ|בניזונ|מזדיין|מזדיינ|תזדיין|מניאק|קיבינימט|fuck|bitch|motherf/i;
  const dirty = (t) => { const s = String(t || ""), j = s.toLowerCase().replace(/[^א-תa-z]/g, ""); return clean(s) !== s.replace(/\s+/g, " ").trim().slice(0, 120) || HID.test(j) || HID.test(j.replace(/(.)\1+/g, "$1")); };
  // the AI sits on the game's own server; no answer in time means null, and the word list alone decides
  const ask = async (p, b, ms) => { const c = new AbortController(), k = setTimeout(() => c.abort(), ms); try { const r = await fetch("https://pizza-boeret.pages.dev/api/" + p, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b), signal: c.signal }); if (!r.ok) return null; const v = await r.json(); return typeof v.ok === "boolean" ? v : null; } catch (e) { return null; } finally { clearTimeout(k); } };
  const personal = (t) => /(https?:|www\.|\.com|\.co\.|\.il|@)/i.test(t) || String(t).replace(/[\s().+\-_/]/g, "").match(/\d{7}/);

  // In the open chat children do not swap contact details or ask for them.
  const social = (t) => /(דיסקורד|אינסטה|אינסטגרם|טלגרם|סנאפ|ווטסאפ|וואטסאפ|וואצאפ|טיקטוק|פייסבוק|discord|insta|telegram|snap|whats|tiktok|facebook|איפה את[הי]? גר|בן כמה|בת כמה|הכתובת שלי|המספר שלי|מה המספר|בית ספר|תמונה שלך|אני גר ב|ניפגש)/i.test(t);
  const nkey = (n) => String(n).toLowerCase().replace(/[.#$\[\]\/\s\u0000-\u001f]/g, "") || "x";

  const numOf = (id) => { let h = 2166136261; for (const c of String(id)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); h ^= h >>> 15; h = Math.imul(h, 2246822507); h ^= h >>> 13; return String(100000 + (h >>> 0) % 900000); };

  // write a message and the sender's "last" stamp together: the rules allow one every 1.5 seconds
  async function post(path, msg) {
    const x = await start(), id = x.db.ref(ROOT + path).push().key;
    await x.db.ref(ROOT.slice(0, -1)).update({ [path + "/" + id]: { ...msg, u: x.uid, t: x.now }, ["last/" + x.uid]: x.now });
  }
  async function watch(path, n, cb, err, days = 1) {
    const x = await start(), q = x.db.ref(ROOT + path).orderByChild("t").limitToLast(n), f = (s) => cb(vals(s), x.uid);
    q.on("value", f, err);
    // messages in the open chat are kept for one day, private ones for a week
    x.db.ref(ROOT + path).orderByChild("t").endAt(Date.now() - 864e5 * days).limitToFirst(20).get().then((s) => s.forEach((c) => { const v = /^:v([A-Za-z]{10}):/.exec((c.val() || {}).x || ""); if (v) x.db.ref(ROOT + path.replace(/msgs$/, "voice/") + v[1]).remove().catch(() => {}); c.ref.remove().catch(() => {}); })).catch(() => {});
    return () => q.off("value", f);
  }
  const AL = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz", rid = () => [...crypto.getRandomValues(new Uint32Array(10))].map((v) => AL[v % 49]).join("");
  let vq = Promise.resolve(), vt = 0;
  // notifications: the browser gives an address, the game's server seals it, and each of this player's rooms keeps the sealed form
  const API = "https://pizza-boeret.pages.dev/api/", PK = "BAOZ_on5qhHqfFn-AwMYC5jPDQAX7vMGYLd_j0_S1Qg_caKLXxzZ6heTB3WNLHd5ofDNJyawwW7hphTGKv4f5FU";
  const api = async (p, b) => { const r = await fetch(API + p, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b) }); if (!r.ok) throw Error("api"); return r.json(); };
  const place = (c, id) => { let a = 5381, b = 52711; for (const h of c + "|" + id) { a = Math.imul(a, 33) ^ h.charCodeAt(0); b = Math.imul(b, 31) + h.charCodeAt(0) | 0; } let s = ""; for (let i = 0; i < 10; i++) { const v = (i < 5 ? a : b) >>> 0; s += AL[Math.floor(v / 49 ** (i % 5)) % 49]; } return s; };
  async function here(path, val) {
    const x = await start(), ref = x.db.ref(ROOT + path + "/" + x.uid), f = (s) => { if (s.val()) { ref.onDisconnect().remove(); ref.set(val(x)).catch(() => {}); } }, c = x.db.ref(".info/connected");
    c.on("value", f); return () => { c.off("value", f); ref.onDisconnect().cancel(); ref.remove().catch(() => {}); };
  }

  self.PIZZA_NET = {
    start, clean, personal, social, dirty, numOf,
    async byNum(n) {
      const x = await start(), all = (await x.db.ref(ROOT + "names").get()).val() || {}, ids = new Map();
      for (const k in all) if (numOf(all[k]) === n) ids.set(all[k], k);
      if (!ids.size) for (const q of (await self.PIZZA_NET.top()).rows) if (numOf(q.id) === n) ids.set(q.id, q.name);
      return Promise.all([...ids].map(async ([id, k]) => ({ id, me: id === x.uid, n: (await x.db.ref(ROOT + "scores/" + id + "/name").get()).val() || k })));
    },
    check: (t, k) => ask("check", { t, k }, 5000), checkVoice: (d) => ask("voice", { d }, 12000),
    async save(row) { const x = await start(); await x.db.ref(ROOT + "scores/" + x.uid).set({ ...row, at: x.now }); return x.uid; },
    async mine() { const x = await start(); return (await x.db.ref(ROOT + "scores/" + x.uid).get()).val(); },
    async top() { const x = await start(), m = {}; for (const f of ["money", "k", "boss"]) for (const r of vals(await x.db.ref(ROOT + "scores").orderByChild(f).limitToLast(50).get())) m[r.id] = r; return { uid: x.uid, rows: Object.values(m) }; },
    async players() { const x = await start(); return { uid: x.uid, rows: vals(await x.db.ref(ROOT + "scores").orderByChild("money").limitToLast(1000).get()).reverse() }; },
    async online(cb) { const x = await start(); await here("on", (y) => y.now); x.db.ref(ROOT + "on").limitToLast(500).on("value", (s) => cb(s.numChildren()), () => {}); },
    // the first player with a name keeps it, the next one gets a number
    async claim(n) {
      const x = await start(), base = clean(n).slice(0, 14).trim() || "שליח", root = base.replace(/ \d+$/, ""), all = (await x.db.ref(ROOT + "names").get()).val() || {}, mine = Object.keys(all).filter((k) => all[k] === x.uid);
      for (let i = 1; i < 200; i++) {
        const t = i === 1 ? base : root.slice(0, 13 - String(i).length).trim() + " " + i, k = nkey(t);
        if (all[k] && all[k] !== x.uid) continue;
        if (!all[k]) try { await x.db.ref(ROOT + "names/" + k).set(x.uid); } catch (e) { if ((await x.db.ref(ROOT + "names/" + k).get()).val()) continue; return base; }
        for (const m of mine) if (m !== k) x.db.ref(ROOT + "names/" + m).remove().catch(() => {});
        return t;
      }
      return base;
    },
    async renamed() { const x = await start(); return (await x.db.ref(ROOT + "rename/" + x.uid).get()).val() || ""; },
    async renameDone() { const x = await start(); await x.db.ref(ROOT + "rename/" + x.uid).remove().catch(() => {}); },
    async onRename(cb) { const x = await start(); x.db.ref(ROOT + "rename/" + x.uid).on("value", (s) => { if (s.val()) cb(); }, () => {}); },
    all: {
      send: (n, x) => post("all", { n, x }),
      async watch(cb, fl, err) { const x = await start(), off = await watch("all", 60, cb, err), q = x.db.ref(ROOT + "flag"), f = (s) => fl(s.val()); q.on("value", f, () => {}); return () => { off(); q.off("value", f); }; }
    },
    // a request holds only a name and a room code; the other side decides
    async ask(id, m) { const x = await start(); await x.db.ref(ROOT + "req/" + id + "/" + x.uid).set({ ...m, t: x.now }); },
    async unask(id) { const x = await start(); await x.db.ref(ROOT + "req/" + id + "/" + x.uid).remove().catch(() => {}); },
    async asks(cb) { const x = await start(); x.db.ref(ROOT + "req/" + x.uid).limitToLast(20).on("value", (s) => cb(vals(s)), () => {}); },
    async askDone(id) { const x = await start(); await x.db.ref(ROOT + "req/" + x.uid + "/" + id).remove().catch(() => {}); },
    async flag(id) { const x = await start(); await x.db.ref(ROOT + "flag/" + id + "/" + x.uid).set(true).catch(() => {}); },
    room: {
      code() { const a = "ABCDEFGHJKMNPQRSTUVWXYZ23456789", r = crypto.getRandomValues(new Uint32Array(6)); return [...r].map((v) => a[v % a.length]).join(""); },
      send: (c, n, x) => post("rooms/" + c + "/msgs", { n, x }),
      watch: (c, cb, err) => watch("rooms/" + c + "/msgs", 60, cb, err, 7),
      async name(c) { const x = await start(); return (await x.db.ref(ROOT + "rooms/" + c + "/name").get()).val(); },
      // recordings sit apart from the messages and load only when someone presses play
      voice: {
        // the same place also carries the short technical notes of a live call and the sealed address for notifications
        put: (c, d, id = rid()) => (vq = vq.catch(() => {}).then(async () => {
          const x = await start(), w = vt + 3200 - Date.now(); if (w > 0) await new Promise((f) => setTimeout(f, w));
          const ref = x.db.ref(ROOT + "rooms/" + c + "/voice/" + id), up = () => { vt = Date.now(); return x.db.ref(ROOT.slice(0, -1)).update({ ["rooms/" + c + "/voice/" + id]: { u: x.uid, d, t: x.now }, ["vlast/" + x.uid]: x.now }); };
          await ref.remove().catch(() => {}); try { await up(); } catch (e) { await new Promise((f) => setTimeout(f, 3300)); await up(); } return id;
        })),
        note: (o) => "data:audio/x-note;base64," + btoa(unescape(encodeURIComponent(JSON.stringify(o)))),
        read: (d) => { try { return JSON.parse(decodeURIComponent(escape(atob(/^data:audio\/x-note;base64,(.+)$/.exec(d)[1])))); } catch (e) { return null; } },
        async del(c, id) { const x = await start(); await x.db.ref(ROOT + "rooms/" + c + "/voice/" + id).remove().catch(() => {}); },
        async get(c, id) { const x = await start(); return ((await x.db.ref(ROOT + "rooms/" + c + "/voice/" + id).get()).val() || {}).d; }
      },
      grp: {
        ref: async (c, p) => (await start()).db.ref(ROOT + "rooms/" + c + (p ? "/" + p : "")),
        async make(c, n, me) { const x = await start(); await x.db.ref(ROOT + "rooms/" + c).update({ name: n, own: x.uid, ["mem/" + x.uid]: me }); },
        async join(c, me) { const x = await start(); await x.db.ref(ROOT + "rooms/" + c + "/mem/" + x.uid).set(me).catch(() => {}); },
        async quit(c) { const x = await start(); await x.db.ref(ROOT + "rooms/" + c + "/mem/" + x.uid).remove().catch(() => {}); },
        async gone(c) { const x = await start(); return !!(await x.db.ref(ROOT + "rooms/" + c + "/out/" + x.uid).get()).val(); },
        async watch(c, cb) {
          const x = await start(), offs = [], on = (p, k) => { const q = x.db.ref(ROOT + "rooms/" + c + "/" + p), f = (s) => cb(k, s.val()); q.on("value", f, () => {}); offs.push(() => q.off("value", f)); };
          on("out/" + x.uid, "gone"); for (const k of ["own", "adm", "set", "mem", "out", "name"]) on(k, k);
          return () => offs.forEach((f) => f());
        },
        async set(c, k, v) { await (await this.ref(c, "set/" + k)).set(v); },
        async name(c, n) { await (await this.ref(c, "name")).set(n); },
        async own(c, id) { await (await this.ref(c, "own")).set(id); },
        async adm(c, id, on) { await (await this.ref(c, "adm/" + id)).set(on ? true : null); },
        async out(c, id, n) { const r = await this.ref(c); if ((await (await this.ref(c, "adm/" + id)).get()).val()) await this.adm(c, id, false); await r.update({ ["out/" + id]: n, ["mem/" + id]: null, ["who/" + id]: null }); },
        async back(c, id) { await (await this.ref(c, "out/" + id)).remove(); },
        async del(c, id) { await (await this.ref(c, "msgs/" + id)).remove(); }
      },
      async who(c, n, cb) { const off = await here("rooms/" + c + "/who", (y) => ({ n, t: y.now })), x = await start(), q = x.db.ref(ROOT + "rooms/" + c + "/who"), f = (s) => cb(vals(s)); q.on("value", f, () => {}); return () => { q.off("value", f); off(); }; }
    },
    push: {
      can: () => "serviceWorker" in navigator && "PushManager" in self && "Notification" in self,
      async on() {
        const g = await navigator.serviceWorker.ready; let s = await g.pushManager.getSubscription(); const k = Uint8Array.from(atob(PK.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
        if (s && s.options && s.options.applicationServerKey && btoa(String.fromCharCode(...new Uint8Array(s.options.applicationServerKey))) !== btoa(String.fromCharCode(...k))) { await s.unsubscribe(); s = null; }
        return (s || await g.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: k })).toJSON();
      },
      async off() { const g = await navigator.serviceWorker.ready, s = await g.pushManager.getSubscription(); if (s) await s.unsubscribe(); },
      seal: async (s, r) => (await api("seal", { s: { endpoint: s.endpoint, keys: s.keys }, r })).b,
      async keep(c, b) { const x = await start(); await self.PIZZA_NET.room.voice.put(c, self.PIZZA_NET.room.voice.note({ b }), place(c, x.uid)); },
      async drop(c) { const x = await start(); await self.PIZZA_NET.room.voice.del(c, place(c, x.uid)); },
      async find(c, id) { const o = self.PIZZA_NET.room.voice.read(await self.PIZZA_NET.room.voice.get(c, place(c, id))); return o && typeof o.b === "string" ? o.b : ""; },
      send: (b, k) => api("push", { b, k })
    },
    async clock() { const x = await start(); return (await x.db.ref(".info/serverTimeOffset").get().catch(() => null))?.val() || 0; },
    async report(m, where) { const x = await start(); await x.db.ref(ROOT + "reports").push({ by: x.uid, u: m.u, n: String(m.n || "").slice(0, 14), x: String(m.x || "").slice(0, 120), w: where, t: x.now }); }
  };

  // The owner signs in with Google in a second, separate connection, so the player identity stays as it was.
  // Being shown the admin screen proves nothing: every action below is allowed or refused by the database rules.
  let A = null;
  const second = async () => { if (A) return A; await start(); const a = firebase.initializeApp(cfg, "admin"); return (A = { auth: a.auth(), db: a.database() }); };
  const FLAG = "pizzaAdmin", mem = (v) => { try { if (v === undefined) return localStorage.getItem(FLAG); v ? localStorage.setItem(FLAG, "1") : localStorage.removeItem(FLAG); } catch (e) { return null; } };
  const isOwner = async () => { try { await A.db.ref(ROOT + "reports").limitToFirst(1).get(); return true; } catch (e) { return false; } };
  const aref = (p) => A.db.ref(ROOT + p);
  const freeNames = async (id) => { const all = (await aref("names").get()).val() || {}; for (const k in all) if (all[k] === id) await aref("names/" + k).remove(); };
  self.PIZZA_NET.news = async (cb) => { const x = await start(); x.db.ref(ROOT + "news").on("value", (s) => cb(s.val()), () => {}); };
  // Gifts wait on the server. Taking one is a transaction, so two open tabs cannot both cash it.
  self.PIZZA_NET.gifts = async (take) => { const x = await start(); x.db.ref(ROOT + "gifts/" + x.uid).on("child_added", async (s) => { const g = s.val(); if (!g || take(0) === false) return; try { const r = await s.ref.transaction((v) => (v === null ? undefined : null)); if (r.committed) take(g.m); } catch (e) {} }, () => {}); };
  self.PIZZA_NET.admin = {
    ready: second,
    async resume() { if (!mem()) return ""; await second(); const u = await new Promise((ok) => { const off = A.auth.onAuthStateChanged((v) => { off(); ok(v); }); }); return u && await isOwner() ? u.email : ""; },
    signIn() { const p = new firebase.auth.GoogleAuthProvider(); p.setCustomParameters({ prompt: "select_account" }); return A.auth.signInWithPopup(p).then(async (r) => { if (await isOwner()) { mem(1); return r.user.email; } await A.auth.signOut(); return ""; }); },
    async signOut() { mem(null); await A.auth.signOut(); },
    say: (t) => aref("news").set(t ? { x: t, t: firebase.database.ServerValue.TIMESTAMP } : null),
    reports: async () => vals(await aref("reports").limitToLast(50).get()).reverse(),
    delReport: (id) => aref("reports/" + id).remove(),
    async delScore(id) { await aref("scores/" + id).remove(); await freeNames(id); },
    async rename(id, n) { await aref("rename/" + id).set(n); await aref("scores/" + id + "/name").set(n); },
    delMsg: (id) => aref("all/" + id).remove(),
    async ban(id, n) { await aref("ban/" + id).set(String(n || "שליח").slice(0, 14)); await aref("scores/" + id).remove(); await freeNames(id); },
    give: (id, m) => aref("gifts/" + id).push({ m, t: firebase.database.ServerValue.TIMESTAMP }),
    unban: (id) => aref("ban/" + id).remove(),
    bans: async () => { const a = []; (await aref("ban").get()).forEach((c) => { a.push({ id: c.key, n: c.val() }); }); return a; },
    async clearChat() { const a = []; for (const p of ["quick", "all", "flag"]) (await aref(p).get()).forEach((c) => { a.push(c.ref.remove()); }); await Promise.all(a); }
  };

  // installing
  const standalone = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
  const inst = (self.PIZZA_INSTALL = { ev: null, done: standalone(), change: null, ios: /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1), android: /Android/.test(navigator.userAgent) });
  addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); inst.ev = e; inst.change && inst.change(); });
  addEventListener("appinstalled", () => { inst.done = true; inst.ev = null; inst.change && inst.change(); });
  if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) navigator.serviceWorker.register("sw.js").catch(() => {});
})();
