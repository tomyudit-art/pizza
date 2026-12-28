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
  const BAD = ["זונה", "שרמוט", "כוס אמ", "כוסאמ", "כוסית", "בן זונ", "מניאק", "מזדיינ", "זין", "לזיין", "קקה", "מפגר", "הומו", "נאצי", "fuck", "shit", "bitch", "porn", "sex", "nigg", "cunt", "dick"];
  const clean = (t) => { let s = String(t).replace(/\s+/g, " ").trim().slice(0, 120); for (const w of BAD) s = s.replace(new RegExp(w === "זין" ? "(^|[^א-ת])זין(?![א-ת])" : w, "gi"), (m) => "*".repeat(m.length)); return s; };
  const personal = (t) => /(https?:|www\.|\.com|\.co\.|\.il|@)/i.test(t) || String(t).replace(/[\s().+\-_/]/g, "").match(/\d{7}/);

  // write a message and the sender's "last" stamp together: the rules allow one every 1.5 seconds
  async function post(path, msg) {
    const x = await start(), id = x.db.ref(ROOT + path).push().key;
    await x.db.ref(ROOT.slice(0, -1)).update({ [path + "/" + id]: { ...msg, u: x.uid, t: x.now }, ["last/" + x.uid]: x.now });
  }
  async function watch(path, n, cb, err) {
    const x = await start(), q = x.db.ref(ROOT + path).orderByChild("t").limitToLast(n), f = (s) => cb(vals(s), x.uid);
    q.on("value", f, err);
    // messages are kept for one day
    x.db.ref(ROOT + path).orderByChild("t").endAt(Date.now() - 864e5).limitToFirst(20).get().then((s) => s.forEach((c) => { c.ref.remove().catch(() => {}); })).catch(() => {});
    return () => q.off("value", f);
  }
  async function here(path, val) {
    const x = await start(), ref = x.db.ref(ROOT + path + "/" + x.uid), f = (s) => { if (s.val()) { ref.onDisconnect().remove(); ref.set(val(x)).catch(() => {}); } }, c = x.db.ref(".info/connected");
    c.on("value", f); return () => { c.off("value", f); ref.onDisconnect().cancel(); ref.remove().catch(() => {}); };
  }

  self.PIZZA_NET = {
    start, clean, personal,
    async save(row) { const x = await start(); await x.db.ref(ROOT + "scores/" + x.uid).set({ ...row, at: x.now }); return x.uid; },
    async mine() { const x = await start(); return (await x.db.ref(ROOT + "scores/" + x.uid).get()).val(); },
    async top() { const x = await start(), m = {}; for (const f of ["money", "k", "boss"]) for (const r of vals(await x.db.ref(ROOT + "scores").orderByChild(f).limitToLast(50).get())) m[r.id] = r; return { uid: x.uid, rows: Object.values(m) }; },
    async online(cb) { const x = await start(); await here("on", (y) => y.now); x.db.ref(ROOT + "on").limitToLast(500).on("value", (s) => cb(s.numChildren()), () => {}); },
    quick: { send: (n, q) => post("quick", { n, q }), watch: (cb, err) => watch("quick", 40, cb, err) },
    room: {
      code() { const a = "ABCDEFGHJKMNPQRSTUVWXYZ23456789", r = crypto.getRandomValues(new Uint32Array(6)); return [...r].map((v) => a[v % a.length]).join(""); },
      send: (c, n, x) => post("rooms/" + c + "/msgs", { n, x }),
      watch: (c, cb, err) => watch("rooms/" + c + "/msgs", 60, cb, err),
      async who(c, n, cb) { const off = await here("rooms/" + c + "/who", (y) => ({ n, t: y.now })), x = await start(), q = x.db.ref(ROOT + "rooms/" + c + "/who"), f = (s) => cb(vals(s)); q.on("value", f, () => {}); return () => { q.off("value", f); off(); }; }
    },
    async report(m, where) { const x = await start(); await x.db.ref(ROOT + "reports").push({ by: x.uid, u: m.u, n: String(m.n || "").slice(0, 14), x: String(m.x || "").slice(0, 120), w: where, t: x.now }); }
  };

  // installing
  const standalone = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
  const inst = (self.PIZZA_INSTALL = { ev: null, done: standalone(), change: null, ios: /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1), android: /Android/.test(navigator.userAgent) });
  addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); inst.ev = e; inst.change && inst.change(); });
  addEventListener("appinstalled", () => { inst.done = true; inst.ev = null; inst.change && inst.change(); });
  if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) navigator.serviceWorker.register("sw.js").catch(() => {});
})();
