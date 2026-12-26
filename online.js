/* Paddock — mode en ligne (Supabase). Chargé après l'appli. */
(function () {
  const CFG = window.PADDOCK_CONFIG || {};
  const SB = String(CFG.supabaseUrl || "").replace(/\/+$/, "");
  const KEY = CFG.supabaseKey || "";
  const SKEY = "paddock-session", PKEY = "paddock-prefs";
  let sess = null, syncing = false, lastSync = 0, lastPoll = 0;
  try { sess = JSON.parse(localStorage.getItem(SKEY) || "null"); } catch (e) {}

  const saveSess = () => { try { sess ? localStorage.setItem(SKEY, JSON.stringify(sess)) : localStorage.removeItem(SKEY); } catch (e) {} };
  const setSess = j => { sess = { access_token: j.access_token, refresh_token: j.refresh_token, expires_at: j.expires_at || Math.floor(Date.now() / 1000) + (j.expires_in || 3600) }; saveSess(); };
  const T = s => s ? Date.parse(s) : 0;

  const FR = [
    [/invalid login credentials/i, "E-mail ou mot de passe incorrect."],
    [/user already registered|already been registered/i, "Un compte existe déjà avec cette adresse e-mail."],
    [/email not confirmed/i, "Confirmez votre adresse e-mail (lien reçu par e-mail) avant de vous connecter."],
    [/password should be at least/i, "Le mot de passe doit faire au moins 8 caractères."],
    [/rate limit|too many requests/i, "Trop de tentatives. Réessayez dans quelques minutes."],
    [/unable to validate email|invalid email/i, "Adresse e-mail invalide."],
    [/database error saving new user/i, "Ce pseudo est déjà pris ou invalide."],
    [/failed to fetch|networkerror|load failed/i, "Connexion impossible. Vérifiez votre réseau."]
  ];
  const frMsg = m => { for (const [re, f] of FR) if (re.test(m)) return f; return m; };

  async function http(method, path, body, useSession) {
    const h = { apikey: KEY, "Content-Type": "application/json", Authorization: "Bearer " + (useSession && sess ? sess.access_token : KEY) };
    let r;
    try { r = await fetch(SB + path, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) }); }
    catch (e) { throw new Error(frMsg(String(e.message || e))); }
    const txt = await r.text(); let j = null; try { j = txt ? JSON.parse(txt) : null; } catch (e) {}
    if (!r.ok) { const m = (j && (j.message || j.msg || j.error_description || j.error)) || ("Erreur " + r.status); const err = new Error(frMsg(m)); err.status = r.status; throw err; }
    return j;
  }
  async function refresh() {
    if (!sess) return false;
    if (Date.now() < sess.expires_at * 1000 - 60000) return true;
    try { setSess(await http("POST", "/auth/v1/token?grant_type=refresh_token", { refresh_token: sess.refresh_token })); return true; }
    catch (e) { if (e.status && e.status < 500) { sess = null; saveSess(); } return !!sess; }
  }
  async function rpc(fn, args) {
    await refresh();
    if (!sess) { signedOut(); throw new Error("Session expirée. Reconnectez-vous."); }
    try { return await http("POST", "/rest/v1/rpc/" + fn, args || {}, true); }
    catch (e) { if (e.status === 401 || /jwt/i.test(e.message)) { sess = null; saveSess(); signedOut(); throw new Error("Session expirée. Reconnectez-vous."); } throw e; }
  }
  window.paddockRpc = rpc;

  // ---------- préférences locales (favoris, sons, thème) ----------
  function prefs() { try { return JSON.parse(localStorage.getItem(PKEY) || "{}"); } catch (e) { return {}; } }
  window.save = function () { if (!S) return; try { localStorage.setItem(PKEY, JSON.stringify({ fav: S.fav, wish: S.wish, set: ["sound", "notif", "light", "cback", "ofx", "cb", "wmute", "xmusic", "oled", "proicon", "hd", "lowfx", "retro"].reduce((o, k) => { if (k in S.set) o[k] = S.set[k]; return o; }, {}) })); } catch (e) {} };

  // ---------- simulation locale désactivée ----------
  PLAYERS.length = 0;
  window.ensureMarket = function () {};

  function blank() {
    const p = prefs();
    return { user: null, coins: 0, packs: 0, packTs: now(), proTs: 0, evPackTs: 0, evUntil: 0, col: {}, holo: {}, seen: {}, fav: p.fav || [], wish: p.wish || [],
      show: [null, null, null, null, null, null, null, null, null], stats: {}, claimed: [], offers: [], history: [], listings: [], sales: [], guild: null, friends: [], chats: {}, notifs: [], fc: {},
      set: Object.assign({ sound: true, notif: true, light: false, pub: true }, p.set || {}), acc: {}, ref: { count: 0, draws: 0, wins: 0 }, brandsClaimed: [],
      daily: { last: "", streak: 0 }, week: null, pendIn: 0, v3: true, v4: true };
  }
  function absorb(u) {
    if (!u || !u.u) return u && u.u;
    const a = S.acc[u.u] || (S.acc[u.u] = {});
    a.cert = !!u.cert; a.admin = !!u.admin; a.mod = !!u.mod && !u.admin; a.vip = !!u.pro; a.ac = u.ac;
    if ("ban" in u) a.ban = !!u.ban;
    if ("seen" in u) a.seen = T(u.seen);
    if ("ai" in u) a.ai = u.ai || null;
    if ("lv" in u) a.lv = u.lv;
    if ("pr" in u) a.pr = u.pr || 0;
    if ("pro_perm" in u) { a.vip = !!u.pro_perm; a.proUntil = T(u.pro_until); }
    return u.u;
  }
  function apply(s) {
    const me = s.me, w = s.wallet;
    if (!S || !S.user || S.user.name !== me.name) { S = blank(); }
    S.user = { name: me.name, email: me.email, since: T(me.since), av: me.avatar_img ? { t: "img", d: me.avatar_img } : (me.avatar_card != null ? { t: "card", id: me.avatar_card } : null),
      banner: me.banner_img || null, nameTs: T(me.name_changed_at), invite: me.custom_invite || "", inviteCode: me.invite, guildId: me.guild_id };
    S.acc[me.name] = { cert: me.cert, mod: me.mod, admin: me.admin, vip: me.pro_permanent, proUntil: T(me.pro_until), ac: me.avatar_card };
    S.coins = w.coins; S.packs = w.packs; S.packTs = T(w.pack_ts); S.proTs = T(w.pro_pack_ts); S.evPackTs = T(w.ev_pack_ts);
    S.daily = { last: w.daily_last || "", streak: w.daily_streak };
    S.week = Object.assign({ packs: 0, wins: 0, fus: 0, deals: 0, claimed: [] }, w.week || {});
    S.stats = Object.assign({ packs: 0, trades: 0, wins: 0, battles: 0, auctions: 0, sales: 0, fus: 0 }, w.stats || {});
    S.claimed = w.ach_claimed || []; S.brandsClaimed = w.brands_claimed || [];
    S.ref = { count: w.ref_count, draws: w.ref_draws, wins: w.ref_wins };
    S.col = {}; S.holo = {};
    for (const [id, n, h] of s.inventory || []) { if (!CARS[id]) continue; S.col[id] = n; if (h) S.holo[id] = h; }
    S.notifs = (s.notifs || []).filter(n => T(n.t) >= Date.UTC(2026, 10, 30, 20) && !/^(Incroyable : )?[Vv]ous avez obtenu une carte/.test(n.txt || "")).map(n => ({ t: T(n.t), txt: n.txt, read: n.read }));
    S.evUntil = T(s.event_until);
    const sc = (me.showcase || []).slice(0, 9); while (sc.length < 9) sc.push(null); S.show = sc;
    S.set.pub = me.public; S.pendIn = s.pending_in || 0; S.unreadMsgs = s.unread_msgs || 0;
  }
  async function sync() {
    if (syncing) return; syncing = true;
    try {
      const vis = document.visibilityState !== "hidden";
      const res = await Promise.all([rpc("get_state"), rpc("get_sub").catch(() => null), rpc("get_levels").catch(() => []),
        rpc("get_event").catch(() => null), vis ? rpc("ping").catch(() => null) : null,
        rpc("get_community").catch(() => null), rpc("get_wish").catch(() => null), rpc("get_level").catch(() => null),
        rpc("get_secrets").catch(() => null), rpc("get_poll").catch(() => undefined), rpc("get_extras").catch(() => null), rpc("get_pity").catch(() => null), rpc("get_bonus").catch(() => null), rpc("get_numbered").catch(() => null), rpc("get_social").catch(() => null), rpc("get_ach2").catch(() => null), rpc("get_secrets2").catch(() => null), rpc("get_s2pass").catch(() => null)]);
      applyAll(res, true);
      if (vis) rpc("log_visit", { dev: deviceId() }).catch(() => {});
      if (Object.keys(PV).length) { const p = Object.assign({}, PV); Object.keys(PV).forEach(k => delete PV[k]); rpc("log_pages", { p }).catch(() => {}); }   // compteur de connexions (modération)
      rpc("get_my_ban").then(b => banScreen(b)).catch(() => {});
      if (vis) setTimeout(() => { if (document.querySelector("#layer .overlay")) return; rpc("get_my_msg").then(m => { if (m && m.txt) modal(`<div class="mmsg"><div class="mmic">📩</div><h3>Message de l'équipe Paddock</h3><div class="mmbox">${esc(m.txt)}</div><button class="btn green block" data-act="close">OK</button></div>`, true); }).catch(() => {}); }, 1500);
      if (U.view !== "gchat") gcUnreadCheck();
      if (refOffOn()) rpc("get_ref_offer").then(r => { U.refOff = r; refOffPop(); }).catch(() => refOffPop());
      if (vis) rpc("get_my_warn").then(w => { if (w && w.txt) modal(`<h2><span>⚠️ Avertissement</span><button class="x" data-act="close" aria-label="Fermer">${I.x}</button></h2><div class="stack"><div class="warnbox">${esc(w.txt)}</div><div class="fine">Message de l'équipe de modération${w.n > 1 ? ` · ${w.n}e avertissement` : ""}. Les avertissements répétés peuvent mener à une suspension du compte.</div><button class="btn green block" data-act="close">J'ai compris</button></div>`, true); }).catch(() => {});
      if (S.buyOk !== true) rpc("buy_card_price").then(v => { S.buyOk = v === 2500; }).catch(() => {});   // achat de cartes (caché tant que le serveur ne répond pas)   // offre de fin de Série 01 (rien ne s'affiche tant que le serveur ne répond pas)
      try { localStorage.setItem(OKEY, JSON.stringify({ t: Date.now(), r: res.slice(0, 8) })); } catch (e) {}
      if (window.OFFLINE) { window.OFFLINE = false; setTimeout(() => toast("De retour en ligne."), 200); }
    } finally { syncing = false; }
  }
  // applique les réponses du serveur (ou la dernière copie gardée pour le mode hors ligne)
  function applyAll(res, live) {
    {
      const [st, sub, lv, ev, , cm, wl, lvl, sec, poll, ext, pity, bonus, numb, social, ach2, sec2, s2p] = res;
      apply(st); // crée S (connexion fraîche : S est null) avant d'y écrire quoi que ce soit
      if (ach2 && typeof ach2 === "object") S.ach2 = ach2;
      if (s2p && typeof s2p === "object") { S.s2pass = s2p.pass || []; S.flash = { d: parisDay(now()), n: s2p.flash || 0 }; S.s2ach = s2p.ach || []; S.plateDep = s2p.dep || null; S.vint = s2p.vint || {}; S.advB = !!s2p.advb; S.eve = s2p.eve || null; S.streak = s2p.streak || { cur: 0, best: 0 }; S.launch = s2p.launch || null; S.ed1 = s2p.ed1 || {}; }
      if (sec2 && typeof sec2 === "object") { if (S.sec2) Object.keys(sec2).forEach(k => { if (!S.sec2[k]) sec2Unlocked(k); }); S.sec2 = sec2; }
      if (Array.isArray(numb)) { S.numb = {}; for (const [id, n] of numb) S.numb[id] = n; }
      if (social && typeof social === "object") S.social = social;
      if (bonus && typeof bonus === "object") S.bonus = bonus;
      if (typeof pity === "number") S.pity = pity;
      S.sub = sub || {}; S.evSrv = ev && ev.until ? { t: ev.theme, until: T(ev.until) } : null;
      if (cm) S.comm = cm;
      if (ext) { S.seriesClaimed = ext.series || []; S.adv = ext.advent || null; S.mySeasons = ext.seasons || []; S.cotm = ext.cotm || null; S.hunt = ext.hunt || null; S.me = ext.me || {}; S.loyal = ext.loyalty || null; S.myst = ext.mystery || null; S.combos = ext.combos || []; S.barn = ext.barn || null; S.signed = {}; for (const [id, n] of ext.signed || []) S.signed[id] = n; }
      if (lvl) { const before = S.lvInfo && S.lvInfo.lv; S.lvInfo = lvl; if (before && lvl.lv > before) setTimeout(() => { blip(990, .25); toast(`Niveau ${lvl.lv} atteint ! Récompense dans vos notifications.`); }, 400); }
      if (S.user.av && S.user.av.t === "img" && thumbFor !== S.user.av.d.length) { thumbFor = S.user.av.d.length; makeThumb(S.user.av.d).then(t => rpc("set_avatar_thumb", { val: t })).catch(() => {}); }
      if (wl) { if (!wl.length && S.wish.length && !S.wishUp) { S.wishUp = true; rpc("set_wishes", { ids: S.wish }).catch(() => {}); } else S.wish = wl; } S.lvl = {}; for (const [id, l] of lv || []) S.lvl[id] = l;
      if (live) {
        lastSync = Date.now();
        if (sec) { const prev = S.secrets; S.secrets = prev ? Object.assign({}, prev) : null; if (prev) Object.keys(sec).forEach(k => { if (!prev[k]) secretUnlock(k); }); S.secrets = sec; }
        if (poll !== undefined) S.poll = poll ? Object.assign({}, poll, { end: T(poll.end) }) : null;
      }
    }
  }
  const OKEY = "paddock-offline";
  function offlineBoot() {
    try {
      const o = JSON.parse(localStorage.getItem(OKEY) || "null"); if (!o || !o.r) return false;
      S = null; applyAll(o.r, false); window.OFFLINE = true; return !!(S && S.user);
    } catch (e) { return false; }
  }
  window.addEventListener("online", () => { if (sess) sync().then(() => render(true)).catch(() => {}); });
  window.addEventListener("offline", () => { if (S && S.user) { window.OFFLINE = true; render(true); } });
  window.paddockSync = sync;
  // identifiant de l'appareil (3 comptes maximum par appareil), gardé à deux endroits
  function deviceId() {
    let d = null;
    try { d = localStorage.getItem("paddock-device"); } catch (e) {}
    if (!d) { const m = document.cookie.match(/(?:^|; )pdkdev=([a-z0-9-]{8,64})/); if (m) d = m[1]; }
    if (!d) d = (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + "-" + Math.random().toString(36).slice(2)).toLowerCase();
    try { localStorage.setItem("paddock-device", d); } catch (e) {}
    try { document.cookie = "pdkdev=" + d + "; max-age=315360000; path=/; SameSite=Lax" + (location.protocol === "https:" ? "; Secure" : ""); } catch (e) {}
    return d;
  }
  // miniature 96 px de la photo de profil, pour les classements
  let thumbFor = -1;
  function makeThumb(src) {
    return new Promise((ok, ko) => {
      const im = new Image();
      im.onload = () => {
        const c = document.createElement("canvas"); c.width = c.height = 96; const x = c.getContext("2d");
        const s = Math.min(im.width, im.height); x.drawImage(im, (im.width - s) / 2, (im.height - s) / 2, s, s, 0, 0, 96, 96);
        let d = c.toDataURL("image/webp", .75); if (!/^data:image\/webp/.test(d)) d = c.toDataURL("image/jpeg", .8);
        ok(d);
      };
      im.onerror = ko; im.src = src;
    });
  }

  // ---------- chargement des données par page ----------
  async function loadFor(v) {
    try {
      if (v === "market" || v === "listing") {
        const [l, au] = await Promise.all([rpc("get_market"), rpc("get_auto_bids").catch(() => ({}))]); U.autos = au || {};
        U.prices = Object.assign(U.prices || {}, await rpc("get_prices", { cards: [...new Set(l.map(x => x.card))] }).catch(() => ({})));
        S.listings = l.map(x => ({ id: String(x.id), card: x.card, holo: x.holo, seller: absorb(x.seller), mine: x.mine, start: x.start, end: T(x.end), t: T(x.t), bids: x.bids.map(b => ({ who: b.who, amt: b.amt })) }));
      } else if (v === "trades") {
        const l = await rpc("get_trades");
        const m = l.map(x => ({ id: String(x.id), dir: x.dir, who: absorb(x.who), give: x.give, want: x.want, status: x.status, t: T(x.t) }));
        S.offers = m.filter(x => x.status === "pending"); S.history = m.filter(x => x.status !== "pending");
      } else if (v === "packs") {
        const [fd, gg] = await Promise.all([rpc("get_feed").catch(() => []), rpc("get_garages").catch(() => null)]);
        U.feed = (fd || []).map(f => Object.assign({}, f, { u: absorb(f), t: T(f.t) })); U.garages = gg;
        if (gg) { if (gg.day) absorb(gg.day); if (gg.best) absorb(gg.best); }
      } else if (v === "friends" || v === "battle") {
        S.friends = (await rpc("get_friends")).map(absorb);
        if (v === "friends") { const [lg, fd] = await Promise.all([rpc("get_league").catch(() => []), Promise.resolve([])]); U.league = (lg || []).map(p => ({ u: absorb(p), n: p.n, xp: p.xp, pr: p.pr || 0, pts: p.pts, me: p.me })); U.feed = (fd || []).map(f => Object.assign({}, f, { u: absorb(f), t: T(f.t) })); }
        if (v === "battle") await liveList(true);
        else { const r = await rpc("get_refs").catch(() => null); if (r) { r.parrain = r.parrain ? { n: absorb(r.parrain) } : null; r.kids = (r.kids || []).map(k => ({ n: absorb(k), lv: k.lv, done: k.done })); } window.REFS = r; }
      } else if (v === "messages") {
        const l = await rpc("get_chats"); S.chats = {};
        for (const c of l) { const n = absorb(c); S.chats[n] = { msgs: [{ me: false, txt: c.last }], unread: c.unread > 0 }; }
      } else if (v === "chat") {
        const l = await rpc("get_messages", { name: U.chat });
        S.chats[U.chat] = { msgs: l.map(m => ({ me: m.me, txt: m.txt, t: T(m.t) })), unread: false };
      } else if (v === "shop") {
        U.merch = await rpc("get_merchant");
      } else if (v === "guild") {
        const g = await rpc("get_guild");
        S.guild = g.mine ? { name: g.mine.name, owner: g.mine.owner, members: (g.mine.members || []).map(absorb), goal: g.mine.goal, wk: Object.fromEntries((g.mine.members || []).map(m => [m.u || m.name || absorb(m), m.wk || 0])) } : null;
        U.guildRank = g.ranking || []; U.guildWeek = g.week || []; U.gchamp = g.champ || null;
      } else if (v === "ranking") {
        const [rk, lr, ss, vr] = await Promise.all([rpc("get_ranking"), rpc("get_live_ranking").catch(() => []), rpc("get_season").catch(() => null), rpc("get_value_ranking").catch(() => [])]);
        U.vrank = (vr || []).map(p => ({ u: absorb(p), val: p.val, me: p.me }));
        U.season = ss ? Object.assign({}, ss, { until: T(ss.until), top: (ss.top || []).map(p => ({ u: absorb(p), pts: p.pts, w: p.w, g: p.g, r: p.r, me: p.me })) }) : null;
        U.rank = rk.map(p => { absorb(p); return p; });
        U.lrank = (lr || []).map(p => ({ u: absorb(p), w: p.w, g: p.g, me: p.me }));
      } else if (v === "pantheon") {
        const c = myComp(); U.pantheon = await rpc(c.s1 || c.s2 ? "claim_complete" : "get_pantheon");
      } else if (v === "mod") {
        const [ml, rp, ch] = await Promise.all([rpc("mod_list", { q: "" }), rpc("get_reports").catch(() => []), isAdminMe() ? rpc("cheat_list").catch(() => null) : null]);
        if (ch) U.cheats = ch;
        const ok = p => p.catch(() => null);
        [U.modLvl, U.modTraffic, U.modNew, U.maint, U.modStats, U.modWatch, U.modTeam, U.chatCfg] = await Promise.all([ok(rpc("my_mod_level")), ok(rpc("mod_traffic")), ok(rpc("mod_new_users")), ok(rpc("get_maint")),
          ok(rpc("mod_stats")), ok(rpc("mod_watch")), ok(rpc("mod_team")), ok(rpc("get_chat_cfg"))]);
        U.modRefs = await rpc("mod_referrals").catch(() => null);
        [U.modWatch2, U.modStats2, U.chatReports] = await Promise.all([rpc("mod_watch2").catch(() => null), rpc("mod_stats2").catch(() => null), rpc("mod_chat_reports").catch(() => null)]);
        [U.modAppeals, U.dmReports, U.chatDeleted, U.modStats3, U.commGoal] = await Promise.all(["mod_appeals", "mod_dm_reports", "mod_chat_deleted", "mod_stats3", "mod_comm_get"].map(f => rpc(f).catch(() => null)));
        maintCheck();
        U.modNames = ml.map(absorb); const pl = await rpc("mod_pro_list").catch(() => null); (pl || []).forEach(x => { const a = S.acc[x.u] || (S.acc[x.u] = {}); a.proUntil = x.until ? T(x.until) : 0; if (x.perm) a.vip = true; }); U.reports = (rp || []).map(r => Object.assign({}, r, { t: T(r.t) }));
      } else if (v === "gchat") {
        gcLast = 0; await gchatPoll(true); return;
      } else if (v === "settings") {
        U.blocks = await rpc("get_blocks");
      } else if (v === "wrapped") {
        U.wrap = await rpc("get_wrapped");
        U.wgift = await rpc("wrap_gift_state").catch(() => false);
        if (U.wgift && S.cosm && !S.cosm.w26) { S.cosm.w26 = true; WRAPSEEN(); }
      } else return;
      if (U.view === v || (v === "market" && U.view === "listing")) render(true);
    } catch (e) { toast(e.message); }
  }
  // compteur anonyme : combien de fois chaque écran est ouvert (envoyé groupé, sans identifiant)
  const VC = {};
  window.OVIEW = v => { VC[v] = (VC[v] || 0) + 1; };
  const flushViews = () => { const k = Object.keys(VC); if (!k.length || !S || !S.user) return; const v = {}; k.forEach(x => { v[x] = Math.min(50, VC[x]); delete VC[x]; }); rpc("log_views", { v }).catch(() => {}); };
  setInterval(flushViews, 60000); window.paddockFlushViews = flushViews;
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") flushViews(); });
  // entrée au Panthéon dès que la collection d'une série est complète
  const _compCheck = window.compCheck, pthSent = {};
  window.compCheck = function () { _compCheck(); try { const c = myComp(); ["s1", "s2"].forEach(k => { if (c[k] && !pthSent[k]) { pthSent[k] = 1; rpc("claim_complete").then(p => { U.pantheon = p; }).catch(() => {}); } }); } catch (e) {} };
  window.freqLoad = () => rpc("get_friend_reqs").then(r => { U.freq = r; render(true); }).catch(() => {});
  const _go = window.go;
  const PV = {};
  window.go = function (v) { _go(v); document.body.classList.toggle("ingchat", v === "gchat"); if (S && S.user) loadFor(v); if (typeof v === "string") PV[v] = (PV[v] || 0) + 1; };

  // avatars des autres joueurs (carte légendaire choisie)
  const _avInner = window.avInner;
  window.avInner = function (n) {
    if (S && S.user && n === S.user.name) return _avInner(n);
    const a = S && S.acc && S.acc[n];
    if (a && a.ai) return `<img src="${esc(a.ai)}" alt="">`;
    if (a && a.ac != null && CARS[a.ac]) return cardAv(a.ac);
    return esc(String(n)[0].toUpperCase());
  };

  // ---------- écran de connexion ----------
  const _signup = window.signupHTML;
  window.signupHTML = function () {
    let h = _signup();
    const inv = (() => { try { return sessionStorage.getItem("paddock-invite") || ""; } catch (e) { return ""; } })();
    h = h.replace("Adresse e-mail ou nom d'utilisateur", "Adresse e-mail")
      .replace('<div class="fine" style="margin:0">Démo : votre partie est enregistrée uniquement sur cet appareil.</div>', "")
      .replace('<div class="fine" style="margin:0">Les comptes sont enregistrés sur l\'appareil où ils ont été créés.</div>', "")
      .replace("J'accepte les conditions d'utilisation et les règles de la communauté.", 'J\'accepte les <a href="cgu.html" target="_blank">conditions d\'utilisation</a> et la <a href="confidentialite.html" target="_blank">politique de confidentialité</a>.')
      .replace('<label class="chk"><input type="checkbox" id="sc">', `<div class="field"><label for="si">Code d'invitation (facultatif)</label><input class="input" id="si" maxlength="20" value="${esc(inv)}"></div><label class="chk"><input type="checkbox" id="sc">`);
    return h;
  };
  function signedOut() { try { localStorage.removeItem(OKEY); } catch (e) {} window.OFFLINE = false; S = null; U.view = "packs"; render(); }

  async function afterLogin(msg) {
    await sync(); U.view = "packs"; render(); window.scrollTo(0, 0); if (msg) toast(msg); loadFor("packs"); freqLoad();
    if (window.PLAY) playRestore(); else playInit();
  }

  window.OS = {
    sgf: async e => {
      const u = $("#su").value.trim(), m = $("#se").value.trim(), p = $("#sp").value, c = $("#sc").checked, inv = ($("#si") && $("#si").value.trim()) || "";
      let ok = true; const set = (id, t) => { const el = $("#" + id); if (el) el.textContent = t; if (t) ok = false; };
      set("eu", /^[A-Za-z0-9_.-]{3,20}$/.test(u) ? "" : "3 à 20 caractères : lettres, chiffres, _ . -");
      { const nz = u.toLowerCase().replace(/[._-]/g, "").replace(/0/g, "o").replace(/1/g, "i").replace(/3/g, "e").replace(/4/g, "a").replace(/5/g, "s").replace(/7/g, "t").replace(/(.)\1+/g, "$1");
        if (/(^pute|putes|putain|salope|salaud|conard|conase|encule|enfoire|batard|^fdp|fdp$|^ntm|ntm$|niquetamere|nique|^pd$|^pede|tapete|negre|negro|nig(?:a|er)|nazi|hitler|^bite|bite$|couile|chate(?!au)|^cul$|merde|fuck|shit|bitch|^dick|dick$|^cock|pusy|whore|slut|cunt|fagot|retard|porn|sexe|sexy|violeur|pedo)/.test(nz) || /^(admin|moderat|paddock|fondateur|staff|support)/.test(nz)) set("eu", "Ce pseudo n'est pas autorisé. Choisis-en un autre.");
      }
      set("ee", /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(m) ? "" : "Entrez une adresse e-mail valide.");
      set("ep", p.length >= 8 ? "" : "Le mot de passe doit faire au moins 8 caractères.");
      set("ec", c ? "" : "Cochez la case pour accepter les conditions.");
      if (!ok) return;
      const btn = e.target.querySelector("button[type=submit]"); btn.disabled = true;
      try {
        const free = await http("POST", "/rest/v1/rpc/username_available", { q: u });
        if (!free) { set("eu", "Ce pseudo est déjà pris."); return; }
        const dev = deviceId();
        const okDev = await http("POST", "/rest/v1/rpc/device_ok", { d: dev }).catch(() => true);
        if (okDev === false) { set("ec", "Vous avez déjà créé 3 comptes sur cet appareil : c'est le maximum. Connectez-vous à l'un d'eux."); return; }
        const j = await http("POST", "/auth/v1/signup", { email: m, password: p, data: { username: u, invite: inv, device: dev } });
        try { sessionStorage.removeItem("paddock-invite"); } catch (x) {}
        try { adsSignup(); } catch (x) {}
        if (j && j.access_token) { setSess(j); await afterLogin(inv && refOffOn() ? "Bienvenue au paddock ! 25 paquets vous attendent, dont 15 offerts grâce à ton invitation." : "Bienvenue au paddock ! 10 paquets vous attendent."); }
        else modal(`<h2>Vérifiez vos e-mails</h2><p style="color:var(--muted)">Nous avons envoyé un lien de confirmation à <b>${esc(m)}</b>. Cliquez dessus, puis revenez vous connecter.</p><button class="btn green block" data-act="close">Compris</button>`, 1);
      } catch (x) { set("ec", /Database error saving new user/i.test(x.message) ? "Inscription impossible : pseudo déjà pris ou limite de 3 comptes par appareil atteinte." : x.message); } finally { btn.disabled = false; }
    },
    lgf: async e => {
      const m = $("#le").value.trim(), p = $("#lp").value, el = $("#el");
      if (!m || !p) { el.textContent = "Entrez votre e-mail et votre mot de passe."; return; }
      const btn = e.target.querySelector("button[type=submit]"); btn.disabled = true;
      try { setSess(await http("POST", "/auth/v1/token?grant_type=password", { email: m, password: p })); await afterLogin("Bon retour au paddock !"); }
      catch (x) { el.textContent = x.message; } finally { btn.disabled = false; }
    },
    chatf: async () => {
      const i = $("#chatin"); const v = i.value.trim(); if (!v) return; i.value = "";
      try { await rpc("send_message", { name: U.chat, body: v }); await loadFor("chat"); setTimeout(() => $("#chatin") && $("#chatin").focus(), 0); } catch (x) { toast(x.message); }
    },
    gchatf: async () => {
      const i = $("#gcin"); const v = i.value.trim(); if (!v) return; i.value = "";
      try { await rpc("gchat_send", { txt: v, reply: U.gcReply ? U.gcReply.id : null }); U.gcReply = null; const rw = $("#gcrw"); if (rw) rw.innerHTML = ""; await gchatPoll(false); } catch (x) { toast(x.message); i.value = v; }
      setTimeout(() => $("#gcin") && $("#gcin").focus(), 0);
    },
    modadd: () => {}
  };

  // ---------- actions ----------
  window.BONUS_API = { spin: () => rpc("spin_wheel").then(r => { LGEV("wheel"); return r; }), claim: () => rpc("claim_surprise"), after: () => sync() };
  const act = (fn) => async (el, d, e) => { try { await fn(el, d, e); } catch (x) { toast(x.message); } };
  const after = async (v) => { await sync(); if (v) await loadFor(v); render(true); };
  const packOrder = list => {
    const rk = id => CARS[id].r === "ED" ? -1 : RAR.indexOf(CARS[id].r);
    list.sort((a, b) => rk(b.id) - rk(a.id));
    return { ids: list.map(x => x.id), fresh: list.map(x => x.new), holo: list.map(x => x.holo), vint: list.map(x => !!x.vint), i: 0 };
  };
  let preImgs = [];
  function preload(ids) {
    if (typeof IMGMODE === "undefined" || IMGMODE !== "url") return Promise.resolve();
    const ps = ids.map(id => new Promise(r => {
      const c = CARS[id]; if (!c || !c.th) return r();
      const im = new Image(); im.referrerPolicy = "no-referrer"; im.onload = im.onerror = () => r(); im.src = c.th; preImgs.push(im);
    }));
    preImgs = preImgs.slice(-12);
    return ps[0] || Promise.resolve();   // on n'attend que la première carte, les autres arrivent derrière
  }
  // Toucher « Ouvrir » plusieurs fois de suite ouvre plusieurs paquets : les réponses sont regroupées
  // et toutes les cartes sont montrées d'un coup (avant, seules celles du dernier paquet s'affichaient).
  let burst = null, lastOpen = 0;
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const isAdminMe = () => !!(S && S.user && A(S.user.name).admin);
  async function redeem(code) {
    const r = await rpc("redeem_cheat", { c: code }); if (r.err) throw new Error(r.err);
    S.packs += r.packs || 0; S.coins += r.coins || 0;
    [660, 880, 1100, 1320].forEach((f, i) => setTimeout(() => blip(f, .1), i * 110));
    const parts = [r.packs ? `+${r.packs} paquet${r.packs > 1 ? "s" : ""}` : "", r.coins ? `+${fmt(r.coins)} pistons` : ""].filter(Boolean);
    modal(`<div class="chwin"><div class="che">🎮</div><h2>${r.secret ? "CODE SECRET !" : "CODE ACTIVÉ"}</h2><div style="color:var(--muted)">${r.secret ? "Vous avez trouvé le code Konami. Respect." : "Bien joué, le cadeau est dans votre garage."}</div><div class="chr">${parts.map(p => `<span>${p}</span>`).join("")}</div><button class="btn green block" data-act="close">Super !</button></div>`, true);
    sync().then(() => render(true)).catch(() => {});
  }
  async function openKind(kind) {
    const t = Date.now();
    if (t - lastOpen < 120) return;                                      // glisser + toucher : un seul geste, une seule ouverture
    if (burst && (kind !== "normal" || burst.kind !== "normal")) return; // seuls les paquets normaux s'enchaînent
    if (burst && (burst.n >= Math.min(S.packs, 10) || burst.closed)) return;
    lastOpen = t;
    const b = burst || (burst = { kind, n: 0, done: 0, cards: [], err: null, last: t });
    b.n++; b.last = t;
    const left = Math.max(0, S.packs - b.n); document.querySelectorAll(".openbtn em").forEach(e => e.textContent = `× ${left}`);   // le compteur descend à chaque toucher
    const hb = document.querySelector(".hdash .hd b"); if (hb) { hb.textContent = left; const sp = hb.nextElementSibling; if (sp) sp.textContent = left > 1 ? "paquets" : "paquet"; }
    const p = $("#packbtn"); if (p) { p.classList.remove("shake"); void p.offsetWidth; p.classList.add("shake"); }
    blip((kind === "pro" ? 500 : 380) + (b.n - 1) * 40, .15);
    try { const res = await rpc("open_pack", { kind }); b.cards.push(...res.filter(x => CARS[x.id]));
      for (const x of res) if (x.num) { S.numb = S.numb || {}; S.numb[x.id] = x.num; setTimeout(() => CARS[x.id] && toast(`Carte numérotée N° ${x.num} / 100 : ${CARS[x.id].n} !`), 1500); }
      if (nyNow() < XM_END) { try { const r = await Promise.race([rpc("get_xmas_ed"), wait(1500)]); if (r) xmasSet(r, true).forEach(id => setTimeout(() => { toast(`Édition Noël N° ${S.xmas[id]} : ${CARS[id].n} !`); try { jingle(); } catch (e) {} }, 1700)); } catch (e) {} }
      if (kind === "normal" && typeof S.pity === "number") S.pity = res.some(x => CARS[x.id] && CARS[x.id].r === "L") ? 0 : S.pity + 1; }
    catch (x) { b.err = b.err || x; }
    b.done++;
    if (b.done < b.n) return;                                            // d'autres paquets sont encore en route
    const rv = b.cards.length ? packOrder(b.cards) : null;
    // les photos se chargent pendant que le paquet s'ouvre : plus de carte vide au moment de la découvrir
    if (rv) await Promise.all([Promise.race([preload(rv.ids.slice(0, 10)), wait(350)]), wait(Math.max(0, 300 - (Date.now() - b.last)))]);
    if (b.done < b.n) return;                                            // un toucher de plus est arrivé entre-temps : il terminera
    const q = $("#packbtn");
    if (rv && q) { q.classList.remove("shake"); q.classList.add("tear"); const fx = S.set && S.set.ofx; if (fx && window.openFx) try { openFx(fx, q); } catch (e) {} await wait(fx ? 500 : 300); if (b.done < b.n) { q.classList.remove("tear"); return; } }
    b.closed = true; burst = null;
    if (q) q.classList.remove("shake");
    if (!rv) { const em = (b.err && b.err.message) || ""; render(true); throw /fetch|network|load failed|timeout|délai|connexion|offline/i.test(em) || (typeof navigator !== "undefined" && navigator.onLine === false) ? new Error("📶 Connexion perdue : ton paquet n'a pas été ouvert, il est toujours là. Vérifie ton réseau et réessaie.") : (b.err || new Error("Ouverture impossible pour l'instant.")); }
    U.reveal = rv; U.reveal.packs = b.n;
    blip(700, .12); _go("reveal"); sync().then(() => {}).catch(() => {}); setTimeout(() => { try { PROTOLOAD(); } catch (e) {} }, 1500);   // prototypes vérifiés une seule fois, après l'ouverture
  }
  async function portal() {
    const j = await http("POST", "/functions/v1/create-portal", { returnUrl: location.origin + location.pathname }, true);
    if (j && j.url) location.href = j.url; else throw new Error("Page de gestion indisponible pour le moment.");
  }
  // ---------- Boutique : abonnement Paddock Pro ----------
  const priceLabel = () => CFG.proPriceLabel ? ` · ${esc(CFG.proPriceLabel)}` : "";
  function subPanel() {
    const s = S.sub || {}, end = s.end ? new Date(s.end).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" }) : "";
    const active = ["active", "trialing"].includes(s.status), late = s.status === "past_due";
    if (active && s.cancel) return `<div style="color:var(--muted)">Abonnement résilié : Paddock Pro reste actif jusqu'au ${end}.</div><button class="btn ghost block" data-act="manage">Reprendre ou gérer mon abonnement</button>`;
    if (active) return `<div style="color:var(--muted)">Abonnement actif${end ? ` · prochain renouvellement le ${end}` : ""}.</div><button class="btn ghost block" data-act="manage">Gérer ou résilier mon abonnement</button>`;
    if (late) return `<div style="color:var(--red)">Le dernier paiement a échoué. Mettez à jour votre carte pour garder Paddock Pro.</div><button class="btn danger block" data-act="manage">Mettre à jour mon moyen de paiement</button>`;
    if (S.acc[S.user.name] && S.acc[S.user.name].vip) return `<div style="color:var(--muted)">Paddock Pro vous a été offert par la modération.</div>`;
    return `<button class="btn pro block" data-act="buypro">S'abonner${priceLabel()}${CFG.proPriceLabel ? " / mois" : ""}</button><div style="color:var(--dim);font-size:13px">Renouvellement automatique chaque mois. Résiliable à tout moment, sans engagement.</div>`;
  }
  const _shop = V.shop;
  V.shop = function () {
    let h = _shop();
    h = h.replace('<div class="fine">Le paiement n\'est pas encore branché : aucun montant n\'est débité.</div>',
      CFG.paymentsEnabled ? '<div class="fine">Paiement sécurisé par Stripe. Les pistons arrivent quelques secondes après le paiement.</div>' : '<div class="fine">Le paiement n\'est pas encore activé : aucun montant n\'est débité.</div>');
    const btn = '<button class="btn pro block" data-act="getpro">Obtenir Paddock Pro</button>';
    const panel = window.IN_APP ? (window.PLAY ? playSubPanel() : '<div style="color:var(--muted);font-size:13px">Les achats ne sont pas disponibles dans l\'application. Si vous êtes déjà membre Paddock Pro, tous vos avantages sont bien actifs ici.</div>') : CFG.paymentsEnabled ? subPanel() : '<div style="color:var(--dim);font-size:13px">L\'abonnement sera bientôt disponible.</div>';
    if (window.IN_APP && window.PLAY) {
      h = h.replace('<div class="fine">Paiement sécurisé par Stripe. Les pistons arrivent quelques secondes après le paiement.</div>', '<div class="fine">Paiement sécurisé par Google Play. Les pistons arrivent quelques secondes après le paiement.</div>');
      if (PLAY.price.pistons_2500) h = h.replace(' 4,99 €</button>', ' ' + PLAY.price.pistons_2500 + '</button>');
      if (PLAY.price.pistons_5000) h = h.replace(' 8,99 €</button>', ' ' + PLAY.price.pistons_5000 + '</button>');
    }
    if (h.includes(btn)) h = h.replace(btn, panel);
    else h = h.replace("<div class=\"stack noapp\"><h3", panel.replace(/^/, '<div class="panel stack" style="background:var(--pro-bg);border-color:var(--pro-line)">') + "</div><div class=\"stack noapp\"><h3");
    return h;
  };
  // ---------- paiement Google Play (appli Android du Play Store) ----------
  const PLAY_SKU = { pistons_2500: "pistons_2500", pistons_5000: "pistons_5000", pro_month: "pro_mensuel" };
  window.PLAY = null;
  function playSubPanel() {
    const s = S.sub || {};
    if (s.play && Date.parse(s.play) > Date.now()) return `<div style="color:var(--muted)">Abonnement Google Play actif · renouvellement automatique chaque mois.</div><a class="btn ghost block" style="text-align:center;text-decoration:none" href="https://play.google.com/store/account/subscriptions?sku=pro_mensuel&package=click.paddock.app" target="_blank" rel="noopener">Gérer ou résilier dans Google Play</a>`;
    if (["active", "trialing"].includes(s.status)) return `<div style="color:var(--muted)">Votre abonnement Paddock Pro est actif. Tous vos avantages sont disponibles ici.</div>`;
    if (S.acc[S.user.name] && S.acc[S.user.name].vip) return `<div style="color:var(--muted)">Paddock Pro est actif sur votre compte.</div>`;
    const p = PLAY.price.pro_mensuel;
    return `<button class="btn pro block" data-act="buypro">S'abonner${p ? " · " + p + " / mois" : ""}</button><div style="color:var(--dim);font-size:13px">Paiement par Google Play, renouvellement automatique chaque mois. Résiliable à tout moment dans Google Play, sans engagement.</div>`;
  }
  async function playVerify(sku, token) { await refresh(); return http("POST", "/functions/v1/play-verify", { sku, token }, true); }
  async function playRestore() {
    try {
      const list = await PLAY.svc.listPurchases(); let n = 0;
      for (const p of list) {
        try { const r = await playVerify(p.itemId, p.purchaseToken); n++; if (r && r.consume) await PLAY.svc.consume(p.purchaseToken).catch(() => {}); } catch (e) {}
      }
      if (n && S && S.user) { await sync(); render(true); }
    } catch (e) {}
  }
  async function playInit() {
    if (!window.IN_APP || window.PLAY || !("getDigitalGoodsService" in window)) return;
    try {
      const svc = await window.getDigitalGoodsService("https://play.google.com/billing"); if (!svc) return;
      const det = await svc.getDetails(Object.values(PLAY_SKU)); const price = {};
      (det || []).forEach(d => { try { price[d.itemId] = new Intl.NumberFormat("fr-FR", { style: "currency", currency: d.price.currency }).format(+d.price.value); } catch (e) {} });
      window.PLAY = { svc, price }; window.PLAYBILL = true; if (S && S.user) render(true);
      if (S && S.user) playRestore();
    } catch (e) { console.warn("Paiement Google Play indisponible :", e && e.message); }
  }
  window.playInit = playInit;
  async function playBuy(product) {
    const sku = PLAY_SKU[product]; if (!sku) throw new Error("Produit inconnu.");
    if (!("PaymentRequest" in window)) throw new Error("Mettez à jour l'application pour acheter.");
    const req = new PaymentRequest([{ supportedMethods: "https://play.google.com/billing", data: { sku } }], { total: { label: "Total", amount: { currency: "EUR", value: "0" } } });
    let res;
    try { res = await req.show(); } catch (e) { if (e && e.name === "AbortError") return; throw new Error("Le paiement n'a pas pu démarrer."); }
    const token = res.details && res.details.purchaseToken;
    try {
      const r = await playVerify(sku, token);
      await res.complete("success").catch(() => {});
      if (r && r.consume) await PLAY.svc.consume(token).catch(() => {});
      blip(990, .2); toast(product === "pro_month" ? "Bienvenue dans Paddock Pro !" : "Merci ! Vos pistons sont arrivés.");
      await after();
    } catch (e) {
      try { await res.complete("fail"); } catch (_) {}
      throw new Error((e && e.message ? e.message + " " : "") + "Si vous avez été débité, l'achat sera crédité automatiquement au prochain lancement.");
    }
  }
  async function checkout(product) {
    if (window.IN_APP) { if (window.PLAY) return playBuy(product); toast("Les achats ne sont pas disponibles dans l'application."); return; }
    if (!CFG.paymentsEnabled) { modal(`<h2>Paiement bientôt disponible</h2><p style="color:var(--muted)">Les paiements ne sont pas encore activés sur ce site. Aucun montant n'a été débité.</p><button class="btn ghost block" data-act="close">Compris</button>`, 1); return; }
    const j = await http("POST", "/functions/v1/create-checkout", { product, returnUrl: location.origin + location.pathname }, true);
    if (j && j.url) location.href = j.url; else throw new Error("Paiement indisponible pour le moment.");
  }


  // ---------- bataille en direct ----------
  let lastLive = 0, lastInv = 0; const seenInv = new Set(), seenActive = new Set();
  const fmtSec = n => `${Math.floor(n / 60)}:${String(n % 60).padStart(2, "0")}`;
  const liveLeft = () => { const L = U.lv; return L && L.st ? Math.max(0, L.st.left - Math.floor((Date.now() - L.at) / 1000)) : 0; };
  async function livePoll(force) {
    const L = U.lv; if (!L || (L.busy && !force)) return;
    const st = await rpc("live_get", { bid: L.id });
    if (U.lv !== L) return;
    const was = L.st && L.st.status;
    if (st.foe) L.foe = absorb(st.foe);
    const key = JSON.stringify(Object.assign({}, st, { left: 0 }));
    L.at = Date.now();
    if (key !== L.key) { L.key = key; L.st = st; if (st.status === "play" && was !== "play") blip(660); if (st.status === "done" && was !== "done") { await sync(); blip(st.result === "win" ? 880 : 300); } if (U.view === "live") render(true); }
    else L.st.left = st.left;
  }
  async function liveList(quiet) {
    const r = await rpc("live_list");
    S.liveInv = (r.invites || []).map(x => ({ id: x.id, from: absorb(x.from) }));
    if (quiet) return r;
    const open = document.querySelector(".overlay");
    const fresh = S.liveInv.find(x => !seenInv.has(x.id));
    if (fresh && !open && U.view !== "live") {
      S.liveInv.forEach(x => seenInv.add(x.id));
      modal(`<h2>Défi en direct</h2><p style="color:var(--muted)">${nm(fresh.from)} vous défie en bataille en direct.</p><div class="row"><button class="btn ghost grow" data-act="lvno" data-id="${fresh.id}">Refuser</button><button class="btn green grow" data-act="lvyes" data-id="${fresh.id}">Jouer</button></div>`, 1);
    } else if (r.active && !seenActive.has(r.active) && !open && U.view !== "live" && !(U.lv && U.lv.id === r.active)) {
      seenActive.add(r.active);
      modal(`<h2>Bataille en direct</h2><p style="color:var(--muted)">Une bataille en direct vous attend.</p><div class="row"><button class="btn ghost grow" data-act="close">Plus tard</button><button class="btn green grow" data-act="lvresume" data-id="${r.active}">Reprendre</button></div>`, 1);
    }
    if (U.view === "battle") render(true);
    return r;
  }
  function openLive(id) { U.lv = { id, st: null, pick: [], at: Date.now() }; seenActive.add(id); closeModal(); window.go("live"); livePoll(true).catch(e => toast(e.message)); }
  const resTxt = (e, foe) => bResTxt(e.res, e.a, e.z, e.stat, e.by_me ? "" : foe);
  const rlog = (log, foe) => log.length ? `<div class="rlog">${log.map((e, i) => `<div><span>Manche ${i + 1} · ${e.by_me ? "vous" : esc(foe)} · ${e.stat === "hp" ? "attaque" : "défense"} · ${fmt(e.a)} contre ${fmt(e.z)}</span><b class="${e.res > 0 ? "w" : e.res < 0 ? "l" : "d"}">${e.res > 0 ? "Gagnée" : e.res < 0 ? "Perdue" : "Égalité"}</b></div>`).join("")}</div>` : "";
  V.live = () => {
    const L = U.lv;
    if (!L) return `<div class="pagehead"><h1>Bataille en direct</h1></div><div class="panel empty"><b>Aucune partie en cours</b><button class="btn green" data-act="go" data-v="battle">Retour aux batailles</button></div>`;
    const st = L.st, foe = L.foe || "Adversaire";
    if (!st) return `<div class="pagehead"><h1>Bataille en direct</h1><p>Connexion à la partie…</p></div><div class="panel"><div class="spin"></div></div>`;
    const left = liveLeft();
    const score = `<div class="score" style="margin-bottom:14px"><span>Vous <b>${st.score[0]}</b></span><span>${esc(foe)} <b>${st.score[1]}</b></span></div>`;
    if (st.status === "cancel") return `<div class="pagehead"><h1>Partie annulée</h1><p>Le défi a expiré, a été refusé ou annulé.</p></div><div class="row"><button class="btn ghost grow" data-act="lvquit">Retour</button><button class="btn green grow" data-act="lvfind">Chercher un adversaire</button></div>`;
    if (st.status === "done") {
      const t = st.result === "win" ? "Victoire !" : st.result === "draw" ? "Égalité" : "Défaite";
      return `<div class="pagehead"><h1>${t}</h1><p>${st.reward ? `Vous gagnez ${st.reward} pistons.` : st.log.length < 3 ? "La partie s'est terminée avant la fin (abandon ou temps écoulé)." : "Améliorez vos voitures et retentez votre chance."}</p></div>
        <div class="score panel"><span>Vous <b>${st.score[0]}</b></span><span>${esc(foe)} <b>${st.score[1]}</b></span></div>${rlog(st.log, foe)}
        <div class="row" style="margin-top:16px"><button class="btn ghost grow" data-act="lvquit">Terminer</button>${st.mode === "random" ? '<button class="btn green grow" data-act="lvfind">Rejouer</button>' : `<button class="btn green grow" data-act="lvinvite" data-f="${esc(foe)}">Revanche</button>`}</div>`;
    }
    if (st.status === "invite") return `<div class="pagehead"><h1>${st.mode === "random" ? "Recherche d'un adversaire" : "Défi envoyé"}</h1><p>${st.mode === "random" ? "La partie démarre dès qu'un autre joueur cherche aussi un adversaire." : `En attente de la réponse de ${esc(foe)}.`}</p></div>
      <div class="panel livebox" style="text-align:center"><div class="spin"></div><div>Expire dans <span class="timer" id="lvtimer">${fmtSec(left)}</span></div><button class="btn ghost block" data-act="lvcancel">Annuler</button></div>`;
    if (st.status === "pick") {
      if (st.picks) return `<div class="pagehead"><h1>Contre ${esc(foe)}</h1><p>Vos voitures sont prêtes. En attente de celles de ${esc(foe)}…</p></div><div class="panel livebox" style="text-align:center"><div class="spin"></div><div>Temps restant <span class="timer" id="lvtimer">${fmtSec(left)}</span></div><button class="btn ghost block" data-act="lvcancel">Abandonner</button></div>`;
      const mine = sortIds(Object.keys(S.col).map(Number), "atk");
      return `<div class="pagehead"><h1>Contre ${esc(foe)}</h1><p>Choisissez 3 voitures (${L.pick.length}/3) · <span class="timer" id="lvtimer">${fmtSec(left)}</span>${st.foe_ready ? ` · ${esc(foe)} est prêt` : ""}</p></div>
        <div class="row" style="margin-bottom:14px"><button class="btn ghost grow" data-act="lvauto">Choix automatique</button><button class="btn green grow" data-act="lvgo" ${L.pick.length === 3 ? "" : "disabled"}>Valider</button></div>
        <div class="pickgrid">${mine.slice(0, 60).map(id => cardHTML(id, { act: "lvpick", own: true, cls: L.pick.includes(id) ? "sel" : "" })).join("")}</div>
        <button class="btn ghost block" style="margin-top:16px" data-act="lvcancel">Annuler la partie</button>`;
    }
    const k = Math.min(st.round, 2), my = st.picks[k], last = st.log[st.log.length - 1];
    return `<div class="pagehead"><h1>Manche ${k + 1} / 3</h1><p>${last ? esc(resTxt(last, foe)) : "Chacun a choisi ses voitures. C'est parti !"}</p></div>${score}
      <div class="arena">${cardHTML(my, { lv: st.lv[k] })}<span class="vs">VS</span><div class="facedown">?</div></div>
      ${st.my_turn ? `<div class="turnnote">À vous de choisir · <span class="timer" id="lvtimer">${left}s</span></div><div class="row" style="margin-top:12px"><button class="btn ghost grow" data-act="lvmove" data-s="hp"><span style="color:#e58a6e;display:inline-flex">${I.atk}</span>Attaque</button><button class="btn ghost grow" data-act="lvmove" data-s="v"><span style="color:#8fb4e0;display:inline-flex">${I.def}</span>Défense</button></div>`
        : `<div class="turnnote">${esc(foe)} choisit la stat · <span class="timer" id="lvtimer">${left}s</span></div><div class="spin" style="margin-top:12px"></div>`}
      ${rlog(st.log, foe)}<button class="btn ghost block" style="margin-top:16px" data-act="lvcancel">Abandonner</button>`;
  };
  // fiche d'un autre joueur
  window.OP = async n => {
    modal(`<div class="pp"><h2><span>Profil</span><button class="x" data-act="close" aria-label="Fermer">${I.x}</button></h2><div class="spin"></div></div>`);
    try {
      const [r, dep, st, cp, cs, pinfo, gtro] = await Promise.all([rpc("get_profile", { name: n }), rpc("get_plate_dep", { name: n }).catch(() => null), rpc("get_streak", { name: n }).catch(() => null), rpc("get_complete", { name: n }).catch(() => null), rpc("get_cosm", { name: n }).catch(() => null), rpc("get_pro_info", { name: n }).catch(() => undefined), rpc("guild_trophies_of", { name: n }).catch(() => null)]);
      if (r && cp) r.comp = cp;
      if (r && cs) r.cosm = cs;
      if (r && dep) r.dep = dep;
      if (r && st) r.strk = st;
      const name = absorb(r.u) || n;
      modal(profileHTML(Object.assign({}, r, { name, pinfo, gtro, seen: T(r.seen), show: r.show || [] })));
    } catch (x) { closeModal(); toast(x.message); }
  };
  { const _cm = window.cardModal; window.cardModal = function (id, mode) { _cm(id, mode); if (!U.prices || !(id in U.prices)) window.OPRICES([id]); window.OHIST(id); }; }
  window.OHIST = async id => { U.hist = U.hist || {}; if (!(id in U.hist)) { try { U.hist[id] = await rpc("get_price_hist", { card: id }); } catch (x) { U.hist[id] = null; } } const el = document.getElementById("pxhist"); if (el && +el.dataset.id === id) el.innerHTML = histHTML(id); };
  window.OPRICES = async ids => {
    try {
      const r = await rpc("get_prices", { cards: ids }); U.prices = Object.assign(U.prices || {}, r);
      ids.forEach(id => { if (!r[id]) U.prices[id] = null; });
      const el = document.getElementById("sellpx"); if (el && ids.length === 1) el.innerHTML = priceBox(ids[0]);
      const cb = document.getElementById("cotebox"); if (cb && ids.length === 1) cb.innerHTML = coteHTML(ids[0]);
    } catch (x) {}
  };
  window.OPCOL = async n => {
    try {
      const l = await rpc("get_collection", { name: n }); const cards = {};
      l.forEach(([c, k, h]) => { if (CARS[c]) cards[c] = [k, h]; });
      closeModal(); U.pcol = { name: n, cards, q: "", r: "", b: "", t: "", sort: "rar", p: 0, mode: "" }; go("pcol");
    } catch (x) { toast(x.message); }
  };
  const pollConv = p => p ? Object.assign({}, p, { end: T(p.end) }) : null;
  window.OG = async g => {
    modal(`<div class="pp"><h2><span>${esc(g)}</span><button class="x" data-act="close" aria-label="Fermer">${I.x}</button></h2><div class="spin"></div></div>`);
    try {
      const r = await rpc("get_guild_info", { name: g });
      modal(guildHTML({ name: r.name, owner: r.owner, members: (r.members || []).map(m => ({ u: absorb(m), n: m.n })) }));
    } catch (x) { closeModal(); toast(x.message); }
  };

  // ---------- notifications sur le téléphone ----------
  const pushOk = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window && /^https:/.test(location.protocol);
  const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent), standalone = matchMedia("(display-mode: standalone)").matches || navigator.standalone;
  let pushSub = null;
  async function pushState() {
    if (!pushOk()) return;
    try { const reg = await navigator.serviceWorker.ready; pushSub = await reg.pushManager.getSubscription(); } catch (e) { pushSub = null; }
  }
  const b64u = s => { const p = "=".repeat((4 - s.length % 4) % 4), b = atob((s + p).replace(/-/g, "+").replace(/_/g, "/")); return Uint8Array.from(b, c => c.charCodeAt(0)); };
  window.PUSH = {
    row() {
      const lbl = `<div class="grow"><div style="font-weight:600">Notifications sur ce téléphone</div><div style="color:var(--muted);font-size:13px">`;
      if (!pushOk()) return `<div class="row" style="margin-top:12px">${lbl}${isIOS && !standalone ? "Sur iPhone : touchez Partager puis « Sur l'écran d'accueil », ouvrez Paddock depuis l'icône, puis revenez ici." : "Votre navigateur ne permet pas les notifications."}</div></div></div>`;
      if (Notification.permission === "denied") return `<div class="row" style="margin-top:12px">${lbl}Bloquées dans les réglages du navigateur. Autorisez-les pour paddock.click puis revenez ici.</div></div></div>`;
      return `<div class="row" style="margin-top:12px;align-items:center">${lbl}Enchère dépassée, paquets prêts, messages, défis…</div></div>${pushSub ? '<button class="btn ghost" data-act="pushoff">Désactiver</button>' : '<button class="btn green" data-act="pushon">Activer</button>'}</div>`;
    }
  };
  pushState();
  if ("serviceWorker" in navigator) navigator.serviceWorker.addEventListener("message", e => { if (e.data === "open-notifs") { const b = document.querySelector('[data-act="notifs"]'); if (b) b.click(); } });

  // recherche partout : les joueurs viennent du serveur
  window.gsPlayers = async q => {
    try { const m = await rpc("search_players", { q }); m.forEach(absorb); const g = $("#gsp"), i = $("#gq"); if (!g || !i || i.value.trim() !== q) return;
      g.innerHTML = m.length ? `<div class="mgt">Joueurs</div><div class="stack">${m.slice(0, 6).map(p => `<div class="lrow"><div class="av" style="background:${avColor(p.u)}">${avInner(p.u)}</div><div class="name">${nm(p.u)}</div></div>`).join("")}</div>` : "";
    } catch (x) {}
  };
  window.OA = {
    buyok: act(async (el, d) => { const id = +d.id; el.disabled = true; const r = await rpc("buy_card", { id }); if (r && typeof r.coins === "number") S.coins = r.coins; S.col[id] = (S.col[id] || 0) + 1; buyDone(id, !!(r && r.new)); sync().catch(() => {}); }),
    reportgo: act(async (el, d) => {
      const r = (document.querySelector("input[name=rpr]:checked") || {}).value || "autre";
      await rpc("report_user", { name: d.f, reason: r, details: $("#rpd").value.trim() }); closeModal(); toast("Signalement envoyé. Merci, la modération va regarder.");
    }),
    blockgo: act(async (el, d) => { await rpc("block_user", { name: d.f }); delete S.chats[d.f]; closeModal(); toast(`${d.f} est bloqué.`); await after("settings"); }),
    unblock: act(async (el, d) => { await rpc("unblock_user", { name: d.f }); closeModal(); toast(`${d.f} est débloqué.`); await after("settings"); }),
    rpdone: act(async (el, d) => { await rpc("resolve_report", { rid: +d.id, all_target: !!d.all }); toast("Signalement traité."); await after("mod"); }),
    pvote: act(async (el, d) => { if (!S.poll) return; S.poll = pollConv(await rpc("vote_poll", { pid: S.poll.id, choice: +d.i })); blip(700); render(true); }),
    pollnew: act(async () => {
      const q = $("#pollq").value.trim(), o = [1, 2, 3, 4].map(i => $("#pollo" + i).value.trim()).filter(Boolean);
      S.poll = pollConv(await rpc("mod_create_poll", { question: q, options: o, days: +$("#polld").value })); toast("Sondage lancé : il apparaît dans l'onglet Paquets de tous les joueurs."); render(true);
    }),
    pollclose: act(async (el, d) => { await rpc("mod_close_poll", { pid: +d.id }); S.poll = pollConv(await rpc("get_poll")); toast("Sondage clos."); render(true); }),
    autoon: act(async () => {
      const m = parseInt(($("#autoin") || {}).value) || 0; if (!m) return toast("Indiquez un maximum.");
      await rpc("set_auto_bid", { lid: +U.lid, max_amount: m }); blip(660); toast(`Enchère automatique activée jusqu'à ${fmt(m)} pistons.`); await after("market");
    }),
    autooff: act(async () => { await rpc("cancel_auto_bid", { lid: +U.lid }); toast("Enchère automatique arrêtée."); await after("market"); }),
    pubjoin: (el, d) => { try { sessionStorage.setItem("paddock-invite", d.f); } catch (e) {} U.auth = "signup"; render(); window.scrollTo(0, 0); },
    pubhave: () => { U.auth = "login"; render(); window.scrollTo(0, 0); },
    mbuy: act(async () => {
      const r = await rpc("merchant_buy"); U.merch = r; blip(880); toast(`${CARS[r.card].n} rejoint votre collection !`); await after("shop");
    }),
    // Pass Saison 02 et Autodle (Série 02)
    flash: act(async (el, d) => {
      const r = await rpc("flash_trade", { r: d.r }); S.flash = { d: parisDay(now()), n: FL_MAX - (r.left ?? 0) }; await sync(); flashDone(r);
    }),
    advbonus: act(async () => {
      const r = await rpc("claim_advent_bonus"); blip(880); S.advB = true;
      if (r.card != null && CARS[r.card]) { U.reveal = packOrder([{ id: r.card, new: r.new, holo: false }]); _go("reveal"); sync().catch(() => {}); }
    }),
    openall: async () => { if (!(S.packs > 1)) return; if (S.coins < QUICK_COST) return toast(`Il faut ${QUICK_COST} pistons pour tout ouvrir d'un coup.`);
      try { const c = await rpc("pay_quick", { k: "open" }); if (typeof c === "number") S.coins = c; } catch (e) { return toast(e.message); }
      askTilt(); buzz([20, 40, 20]); const n = Math.min(S.packs, 10);
      for (let i = 0; i < n; i++) { openKind("normal").catch(x => toast(x.message)); await wait(140); } },
    lchgift: async (el) => {
      if (el) { el.disabled = true; el.textContent = "Ouverture…"; }
      const slow = setTimeout(() => toast("Le serveur met du temps à répondre, patientez…"), 6000);
      try {
        await rpc("claim_launch_gift"); clearTimeout(slow); blip(880);
        S.launch = Object.assign({}, S.launch, { gift: true }); S.packs += LCH_GIFT;
        toast(`Cadeau de lancement : +${LCH_GIFT} paquets !`); openTdy("launch"); after().catch(() => {});
      } catch (x) {
        clearTimeout(slow); if (el) { el.disabled = false; el.textContent = "Ouvrir"; }
        if (/déjà ouvert/i.test(x.message || "")) { S.launch = Object.assign({}, S.launch, { gift: true }); openTdy("launch"); }
        toast(x.message || "Impossible d'ouvrir le cadeau, réessayez.");
      }
    },
    lchleg: act(async () => { const r = await rpc("claim_launch_leg"); blip(880); await after(); if (r && r.card != null && CARS[r.card]) { U.reveal = packOrder([{ id: r.card, new: r.new, holo: false }]); _go("reveal"); } }),
    lchrank: act(async () => { const r = await rpc("claim_launch_rank"); blip(880); await after(); const l = (r && r.cards) || []; if (l.length) { U.reveal = packOrder(l.map(x => ({ id: x.id, new: x.new, holo: false }))); _go("reveal"); } else toast("Récompense récupérée !"); }),
    s2claimpro: act(async () => { const r = await rpc("claim_s2pass_pro"); S.s2pass = r.claimed || S.s2pass; await after(); blip(880); toast(`Bonus Paddock Pro : +${S2PRO[2]} paquets !`); openTdy("s2p"); }),
    evepack: act(async () => { await rpc("claim_evening"); blip(880); toast("Paquet du soir : +1 paquet !"); await after(); }),
    s2ach: act(async (el, d) => {
      const a = S2ACH.find(x => x[0] === d.k); if (!a) return;
      const r = await rpc("claim_s2ach", { k: d.k }); S.s2ach = r.ach || S.s2ach; if (typeof r.coins === "number") S.coins = r.coins;
      blip(880, .12); toast(`${a[1]} Succès « ${a[2]} » ! +${a[5]} pistons`); render(true);
    }),
    depset: async v => { try { const r = await rpc("set_plate_dep", { d: v || "" }); S.plateDep = r || null; toast(r ? `Département ${r} enregistré.` : "Département retiré."); render(true); } catch (x) { toast(x.message); render(true); } },
    s2claim: act(async (el, d) => {
      const r = await rpc("claim_s2pass", { i: +d.i }); S.s2pass = r.claimed || S.s2pass; await after(); s2Done(S2PASS[+d.i - 1], r.card);
    }),
    dlewin: () => rpc("claim_autodle").then(r => { if (r && r.coins != null) S.coins = r.coins; render(true); if (r && r.paid) LGEV("dle"); return !!(r && r.paid); }),
    serclaim: act(async (el, d) => {
      const n = await rpc("claim_series", { sk: d.k }); blip(880); toast(`Série complétée : +${n} paquets !`); await after();
    }),
    updup: act(async (el, d) => {
      const id = +d.id; const r = await rpc("upgrade_dup", { cid: id });
      S.lvl[id] = r.lvl; S.col[id] = r.n; blip(880); toast(`${CARS[id].n} passe au niveau ${r.lvl} !`); cardModal(id); render(true); sync().catch(() => {});
    }),
    chpad: (el, d) => {
      const KON = "HHBBGDGDXA"; U.chq = ((U.chq || "") + d.k).slice(-10); blip(KON.startsWith(U.chq) ? 640 + U.chq.length * 60 : 300, .05);
      const s = document.getElementById("chseq"); if (s) s.textContent = U.chq.split("").map(k => PADK[k]).join(" ");
      if (U.chq.length === 10) { const c = U.chq.replace(/X/g, "B"); U.chq = ""; redeem(c).catch(x => { toast(x.message); if (s) s.textContent = "· · · · · · · · · ·"; }); }
    },
    chok: act(async () => { const i = document.getElementById("chcode"); const c = (i && i.value || "").trim(); if (!c) return toast("Entrez un code."); await redeem(c); }),
    chsave: act(async () => {
      const v = id => (document.getElementById(id) || {}).value || "";
      const code = v("cc_code").trim(); if (!code) return toast("Choisissez un code.");
      U.cheats = await rpc("cheat_save", { c: code, p: +v("cc_p") || 0, co: +v("cc_c") || 0, days: +v("cc_d") || null, mx: +v("cc_m") || null, on_: true });
      toast(`Code ${(U.cheats[0] || {}).code || code} enregistré.`); render(true);
    }),
    chtog: act(async (el, d) => {
      const c = (U.cheats || []).find(x => x.code === d.c); if (!c) return;
      const days = c.ends ? Math.max(1, Math.ceil((T(c.ends) - Date.now()) / 864e5)) : null;
      U.cheats = await rpc("cheat_save", { c: c.code, p: c.packs, co: c.coins, days, mx: c.max, on_: !c.active }); render(true);
    }),
    wgift: act(async (el) => {
      el.disabled = true; el.textContent = "Ouverture…";
      try { const p = await rpc("claim_wrap_gift"); if (typeof p === "number") S.packs = p; U.wgift = true; if (S.cosm && !S.cosm.w26) { S.cosm.w26 = true; WRAPSEEN(); } blip(880); toast(`Cadeau du Wrapped : +${WRAP_GIFT} paquets !`); }
      catch (x) { if (/déjà/i.test(x.message || "")) U.wgift = true; throw x; }
      finally { render(true); }
    }),
    nygift: act(async (el) => {
      el.disabled = true; el.textContent = "Ouverture…";
      try { S.ny = await rpc("claim_ny_gift"); S.packs = S.ny.packs != null ? S.ny.packs : S.packs + NY_PACKS; blip(880); toast(`Cadeau du Nouvel An : +${NY_PACKS} paquets${S.ny.card != null ? " et une légendaire Édition 2027" : ""} !`); try { nyFireworks(true); } catch (e) {} await after(); }
      catch (x) { if (/déjà/i.test(x.message || "")) S.ny = Object.assign({}, S.ny, { gift: true }); throw x; }
      finally { render(true); }
    }),
    chdel: act(async (el, d) => {
      if (U.chDel !== d.c) { U.chDel = d.c; render(true); setTimeout(() => { if (U.chDel === d.c) { U.chDel = null; render(true); } }, 4000); return; }
      U.chDel = null; U.cheats = await rpc("cheat_delete", { c: d.c }); toast(`Code ${d.c} supprimé.`); render(true);
    }),
    oauth: (el, d) => {
      const back = location.origin + location.pathname;
      try { sessionStorage.setItem("paddock-oauth", d.p); } catch (x) {}
      location.href = SB + "/auth/v1/authorize?provider=" + encodeURIComponent(d.p) + "&redirect_to=" + encodeURIComponent(back);
    },
    pickname: act(async () => {
      const i = $("#pnu"), e = $("#pne"), u = (i && i.value || "").trim();
      if (!/^[A-Za-z0-9_.-]{3,20}$/.test(u)) { if (e) e.textContent = "3 à 20 caractères : lettres, chiffres, _ . -"; return; }
      const inv = (() => { try { return sessionStorage.getItem("paddock-invite") || ""; } catch (x) { return ""; } })();
      try { await rpc("pick_username", { u, inv }); } catch (x) { if (e) e.textContent = x.message; return; }
      try { sessionStorage.removeItem("paddock-invite"); } catch (x) {}
      closeModal(); await afterLogin(`Bienvenue au paddock, ${u} ! 10 paquets vous attendent.`);
    }),
    advopen: act(async () => {
      const r = await rpc("claim_advent"); blip(880); U.advJust = r.day;
      if (r.card != null && CARS[r.card]) { U.reveal = packOrder([{ id: r.card, new: r.new, holo: false }, ...(r.card2 != null && CARS[r.card2] ? [{ id: r.card2, new: r.new2, holo: false }] : [])]); _go("reveal"); sync().catch(() => {}); return; }
      toast(r.coins ? `Case du ${r.day} décembre : +${r.coins} pistons !` : `Case du ${r.day} décembre : +${r.packs} paquet${r.packs > 1 ? "s" : ""} !`); await after();
    }),
    cotmvote: act(async (el, d) => {
      S.cotm = await rpc("vote_cotm", { c: +d.id }); blip(700); toast(`Vote enregistré pour la ${CARS[+d.id].n} !`); render(true);
    }),
    hunt: act(async (el, d) => {
      const s = +d.s; el.remove(); const r = await rpc("claim_hunt", { s });
      if (S.hunt) { S.hunt.today = (S.hunt.today || []).concat(s); S.hunt.total = r.total; } S.coins += r.coins;
      blip(990, .2); toast(`${HUNT_E[huntKey(S.hunt)] || "🎁"} Trouvé ! +${r.coins} pistons`); render(true);
    }),
    livery: act(async (el, d) => { await rpc("set_livery", { k: d.k }); toast(`Livrée ${livOf(d.k).n} appliquée.`); await after(); }),
    plateset: act(async () => { const v = ($("#platein").value || "").trim(); const r = await rpc("set_plate", { v }); toast(r ? `Plaque ${r} enregistrée.` : "Plaque retirée."); await after(); }),
    seekadd: act(async (el) => { const sk = ((S.me && S.me.seeking) || []).concat(+el.dataset.card).slice(0, seekN()); await rpc("set_seeking", { ids: sk }); closeModal(); await after(); }),
    seekrm: act(async (el, d) => { const sk = ((S.me && S.me.seeking) || []).filter(x => x !== +d.id); await rpc("set_seeking", { ids: sk }); await after(); }),
    prestigego: act(async () => {
      const r = await rpc("do_prestige"); closeModal(); blip(990, .3);
      U.reveal = packOrder([{ id: r.card, new: !S.col[r.card], holo: false }]); _go("reveal"); sync().catch(() => {});
    }),
    react: act(async (el, d) => {
      const cur = el.classList.contains("on"); const r = await rpc("react_show", { name: d.f, e: cur ? "" : d.e }); blip(700, .1);
      if (U.garages && U.garages.day && U.garages.day.u === d.f) U.garages.day.reacts = r;
      if ($("#layer .tdym")) { render(true); tdyRefresh(); }   // réaction depuis la fiche « Garage du jour » : on reste dessus
      else if ($(".modal") && window.openProfile) openProfile(d.f); else render(true);
    }),
    loyalopen: act(async () => {
      const r = await rpc("open_loyalty"); blip(990, .3);
      U.reveal = packOrder([{ id: r.card, new: r.new, holo: false }]); _go("reveal"); sync().catch(() => {});
    }),
    decorbuy: act(async (el, d) => { await rpc("buy_decor", { k: d.k }); blip(880); toast(`Décor « ${DECORS.find(x => x.k === d.k).n} » installé !`); await after(); }),
    decorset: act(async (el, d) => { await rpc("set_decor", { k: d.k }); toast("Décor installé."); await after(); }),
    barnsearch: act(async () => { S.barn = await rpc("barn_search"); toast(`Une ${CARS[S.barn.card].n} dort sous la poussière…`); render(true); }),
    barnwork: act(async () => {
      const r = await rpc("barn_work"); S.barn = r; blip(880);
      if (r.done != null && CARS[r.done]) { U.reveal = packOrder([{ id: r.done, new: r.new, holo: true }]); _go("reveal"); sync().catch(() => {}); return; }
      toast(`Étape terminée ! Prochaine étape dans ${meVip() ? 6 : 12} heures.`); await after();
    }),
    commclaim: act(async (el, d) => {
      const res = await rpc("claim_community", { wk: d.w });
      U.reveal = packOrder(res.filter(x => CARS[x.id])); blip(700, .12); _go("reveal"); sync().catch(() => {});
    }),
    wishm: act(async (el, d) => {
      const id = +d.id, on = !S.wish.includes(id);
      S.wish = on ? [...S.wish, id] : S.wish.filter(x => x !== id); save(); cardModal(id); render(true);
      await rpc("set_wish", { card: id, val: on });
    }),
    pushon: act(async () => {
      const perm = await Notification.requestPermission();
      if (perm !== "granted") { toast("Notifications refusées."); render(true); return; }
      const key = await rpc("get_push_key");
      if (!key) throw new Error("Notifications pas encore disponibles.");
      const reg = await navigator.serviceWorker.ready;
      const sub = (await reg.pushManager.getSubscription()) || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64u(key) });
      const j = sub.toJSON();
      await rpc("save_push", { endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth });
      pushSub = sub; blip(880); toast("Notifications activées sur ce téléphone."); render(true);
    }),
    pushoff: act(async () => {
      if (pushSub) { await rpc("delete_push", { endpoint: pushSub.endpoint }).catch(() => {}); await pushSub.unsubscribe().catch(() => {}); }
      pushSub = null; toast("Notifications désactivées sur ce téléphone."); render(true);
    }),
    // améliorations
    upgrade: act(async (el, d) => {
      const id = +d.id; const r = await rpc("upgrade_card", { cid: id });
      S.lvl[id] = r.lvl; S.coins = r.coins; blip(880); toast(`${CARS[id].n} passe au niveau ${r.lvl} !`); cardModal(id); render(true);
    }),
    // bataille en direct
    btab: act(async (el, d) => { U.btab = d.t; render(); if (d.t === "live") await liveList(true).then(() => render(true)); }),
    lvfind: act(async () => { const r = await rpc("live_find"); openLive(r.id); }),
    lvinvite: act(async (el, d) => { const r = await rpc("live_invite", { name: d.f }); openLive(r.id); }),
    pvlive: act(async (el, d) => { closeModal(); const r = await rpc("live_invite", { name: d.f }); openLive(r.id); }),
    lvyes: act(async (el, d) => { await rpc("live_respond", { bid: +d.id, accept: true }); openLive(+d.id); }),
    lvno: act(async (el, d) => { await rpc("live_respond", { bid: +d.id, accept: false }); closeModal(); S.liveInv = (S.liveInv || []).filter(x => x.id !== +d.id); render(true); }),
    lvresume: act(async (el, d) => { openLive(+d.id); }),
    lvcancel: act(async () => { const L = U.lv; if (!L) return; await rpc("live_cancel", { bid: L.id }); await livePoll(true); }),
    lvpick: (el) => { const L = U.lv; const id = +el.dataset.card; if (L.pick.includes(id)) L.pick = L.pick.filter(x => x !== id); else if (L.pick.length < 3) L.pick.push(id); render(true); },
    lvauto: () => { const L = U.lv; L.pick = Object.keys(S.col).map(Number).sort((a, b) => pw(b) * (1 + LVB * (lvOf(b) - 1)) - pw(a) * (1 + LVB * (lvOf(a) - 1))).slice(0, 3); render(true); },
    lvgo: act(async () => { const L = U.lv; L.busy = true; try { await rpc("live_pick", { bid: L.id, picks: L.pick }); await livePoll(true); } finally { L.busy = false; } }),
    lvmove: act(async (el, d) => { const L = U.lv; if (L.busy) return; L.busy = true; try { await rpc("live_move", { bid: L.id, stat: d.s }); await livePoll(true); } finally { L.busy = false; } }),
    lvquit: () => { U.lv = null; U.btab = "live"; window.go("battle"); },
    open: act(async () => { if (window.askTilt) askTilt(); if (window.buzz) buzz(15); if (!(S.packs > 0)) return toast("Plus de paquet disponible pour l'instant."); await openKind("normal"); }),
    openpro: act(async () => { await openKind("pro"); }),
    openev: act(async () => { await openKind("event"); }),
    shopbuy: act(async (el, d) => {
      const r = await rpc("buy_shop", { slot: +d.k }); const it = (S.shop.items || []).find(x => x.slot == d.k); if (it) it.bought = true;
      await after(); modal(`<h2><span>Boutique du jour</span><button class="x" data-act="close" aria-label="Fermer">${I.x}</button></h2>${cardHTML(r.card, { big: true })}`); render(true);
    }),
    aucbid: act(async (el, d) => {
      const v = +(d.v || (document.getElementById("aucin") || {}).value || 0); if (!v) return;
      const r = await rpc("bid_eve", { amount: v }); S.auct = r; S.auctSkew = r.now - Date.now(); try { blip(880, .12); } catch (e) {}
      toast(`Offre de ${fmt(v)} pistons placée !`); await after(); openTdy("auct"); render(true);
    }),
    lgclaim: act(async () => {
      const r = await rpc("claim_lg"); toast(`+${r.packs} paquets pour votre ligue !`); try { jingle(); } catch (e) {} await after(); LGLOAD();
    }),
    vsigclaim: act(async () => {
      const r = await rpc("claim_vsig"); S.vsig = await rpc("get_vsig"); try { jingle(); } catch (e) {} await after();
      modal(`<h2><span>Carte signée</span><button class="x" data-act="close" aria-label="Fermer">${I.x}</button></h2>${cardHTML(r.card, { big: true, vs: r.title })}`); render(true);
    }),
    cosm: act(async (el, d) => {
      const map = { f: "frame", ps: "plate", gf: "floor", gl: "light", vb: "vbg", hb: "hb" }; await rpc("set_cosm", { k: map[d.k], v: d.v || "" });
      const c = S.cosm = S.cosm || {}; c[d.k] = d.v || null; const m = document.querySelector("#layer .tdym"); render(true); if (m) openTdy(m.dataset.k);
    }),
    wishall: act(async (el) => {
      el.disabled = true; el.textContent = "Envoi…"; const sent = S.wishSent = S.wishSent || []; let n = 0;
      for (const f of (S.friends || [])) { if (sent.includes(f)) continue; try { await rpc("send_xmas_wish", { nm: f }); n++; sent.push(f); } catch (x) { if (/déjà/i.test(x.message || "")) sent.push(f); else if (/24/.test(x.message || "")) { toast(x.message); break; } } }
      try { jingle(); } catch (e) {} if (n) toast(`Joyeux Noël envoyé à ${n} ami${n > 1 ? "s" : ""} !`); render(true);
    }),
    giftsend: act(async (el, d) => { await rpc("send_gift", { nm: d.f }); LGEV("gift"); toast(`Paquet offert à ${d.f} !`); blip(880, .12); await sync(); closeModal(); openTdy("gift"); render(true); }),
    duelnew: act(async (el, d) => { await rpc("duel_create", { nm: d.f }); toast(`Défi lancé contre ${d.f} !`); await sync(); closeModal(); openTdy("duel"); render(true); }),
    duelopen: act(async (el, d) => {
      el.disabled = true; const r = await rpc("duel_open", { did: +d.id }); LGEV("duel");
      const rv = packOrder(r.cards.filter(id => CARS[id]).map(id => ({ id, new: !S.col[id], holo: false })));
      closeModal(); U.reveal = rv; blip(700, .12); _go("reveal"); toast(`Votre score : ${r.score} points`); sync().then(() => render(true)).catch(() => {});
    }),
    dhook: act(async () => { const v = (document.getElementById("dhook") || {}).value || ""; const r = await rpc("set_discord_hook", { url: v.trim() }); toast(r.hook ? "Discord relié : le code du jour vient d'être publié." : "Discord détaché."); await sync(); render(true); }),
    daily: act(async () => { const r = await rpc("claim_daily"); blip(780); toast(`Jour ${r.day} : ${dailyTxt({ c: r.coins, p: r.packs })}`); await after(); }),
    wkclaim: act(async (el, d) => { const n = await rpc("claim_week", { i: +d.i }); toast(`+${n} pistons`); await after(); }),
    claim2: act(async (el, d) => { const n = await rpc("claim_ach2", { ak: d.k }); toast(`+${n} pistons`); blip(880, .12); await after(); }),
    claim: act(async (el, d) => { const n = await rpc("claim_ach", { i: +d.i }); toast(`+${n} pistons`); await after(); }),
    brandclaim: act(async (el, d) => { const n = await rpc("claim_brand", { b: d.b }); toast(`Marque ${d.b} complétée : +${n} pistons`); await after(); }),
    fuseall: act(async (el) => {
      if (!fuseAllN()) return toast("Pas assez de doublons pour fusionner.");
      if (S.coins < QUICK_COST) return toast(`Il faut ${QUICK_COST} pistons pour tout fusionner d'un coup.`);
      const c = await rpc("pay_quick", { k: "fuse" }); if (typeof c === "number") S.coins = c;
      el.disabled = true; el.textContent = "Fusion en cours…"; const got = [], fresh = [];
      for (const r of FUSE_RS) { for (let g = 0; g < 200; g++) { let x; try { x = await rpc("fuse", { r }); } catch (e) { break; } if (!x || x.id == null) break; got.push(x.id); fresh.push(!!x.new); } }
      await sync(); closeModal(); if (!got.length) return toast("Pas assez de doublons pour fusionner."); fuseAllDone(got, fresh);
    }),
    fusego: act(async (el, d) => {
      const r = await rpc("fuse", { r: d.r }); blip(900, .25); await sync();
      modal(`<h2><span>Fusion réussie</span><button class="x" data-act="close" aria-label="Fermer">${I.x}</button></h2>${cardHTML(r.id, { big: true, isnew: r.new })}<button class="btn green block" style="margin-top:14px" data-act="fuse">Continuer</button>`); render(true);
    }),
    refdraw: act(async () => {
      modal(`<div style="text-align:center;padding:20px 0"><p style="color:var(--muted)">Tirage en cours…</p></div>`, 1);
      const [r] = await Promise.all([rpc("ref_draw"), new Promise(x => setTimeout(x, 1200))]);
      const msg = r.win && r.until ? `Gagné ! Vous profitez de Paddock Pro jusqu'au ${new Date(r.until).toLocaleDateString("fr-FR", { day: "numeric", month: "long" })}.`
        : r.converted ? "Gagné ! Vous êtes déjà membre Paddock Pro : vous recevez 2 paquets bonus." : "Pas cette fois. Vous gagnez 2 paquets bonus. Invitez 3 nouveaux amis pour retenter votre chance.";
      blip(r.win ? 880 : 330, .25);
      modal(`<div style="text-align:center"><h2 style="justify-content:center;font-size:26px">${r.win ? "Gagné !" : "Perdu…"}</h2><p style="color:var(--muted)">${esc(msg)}</p><button class="btn ${r.win ? "pro" : "green"} block" data-act="close">${r.win ? "Génial" : "D'accord"}</button></div>`, 1);
      await after();
    }),
    notifs: act(async () => {
      const pv = window.meVip && meVip(), NC = t => /ench[eè]r|vente|vendu|achet|march[ée]|pistons? pour/i.test(t) ? ["m", "🔨"] : /[ée]change/i.test(t) ? ["t", "🔁"] : /ami|message|[ée]curie|groupe|visite|r[ée]action/i.test(t) ? ["s", "👥"] : ["g", "🎮"];
      const cnt = { m: 0, t: 0, s: 0, g: 0 }; if (pv) S.notifs.forEach(n => cnt[NC(n.txt)[0]]++);
      const h = S.notifs.length ? `${pv ? `<div class="nfch"><button class="on" data-act="nfilt" data-k="">Tout <em>${S.notifs.length}</em></button>${[["m", "🔨 Marché"], ["t", "🔁 Échanges"], ["s", "👥 Social"], ["g", "🎮 Jeu"]].filter(x => cnt[x[0]]).map(x => `<button data-act="nfilt" data-k="${x[0]}">${x[1]} <em>${cnt[x[0]]}</em></button>`).join("")}</div>` : ""}<div class="stack nfl">${S.notifs.map(n => `<div class="lrow" data-nc="${pv ? NC(n.txt)[0] : ""}" style="${n.read ? "" : "border:1px solid var(--green-d)"}">${pv ? `<span class="nfi">${NC(n.txt)[1]}</span>` : ""}<div class="grow"><div>${esc(n.txt)}</div><div class="sub">${new Date(n.t).toLocaleString("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</div></div></div>`).join("")}</div>` : '<div class="empty">Aucune notification.</div>';
      const ph = patchHTML(); markPatchSeen(); render(true);
      U.freq = await rpc("get_friend_reqs").catch(() => U.freq || { in: [], out: [] });
      const rq = (U.freq.in || []).length ? `<div class="freqs"><div class="mgt">Demandes d'ami</div>${U.freq.in.map(r => `<div class="lrow freq"><div class="av" style="background:${avColor(r.n)}">${avInner(r.n)}</div><div class="grow"><b>${nm(r.n)}</b><div class="sub">veut devenir votre ami</div></div><button class="btn green" style="padding:8px 12px" data-act="frans" data-f="${esc(r.n)}" data-ok="1">Accepter</button><button class="btn ghost" style="padding:8px 12px" data-act="frans" data-f="${esc(r.n)}" data-ok="0">Refuser</button></div>`).join("")}</div>` : "";
      modal(`<h2><span>Notifications</span><button class="x" data-act="close" aria-label="Fermer">${I.x}</button></h2><div class="stack">${rq}${ph}${h}</div>`);
      if (S.notifs.some(n => !n.read)) { await rpc("mark_notifs_read"); S.notifs.forEach(n => n.read = true); render(true); }
    }),
    // marché
    bid: act(async () => {
      const v = parseInt($("#bidin").value) || 0;
      await rpc("place_bid", { lid: +U.lid, amount: v }); blip(660); toast(`Mise de ${fmt(v)} pistons placée.`); U.bid = 0; await after("market");
    }),
    sellgo: act(async (el, d) => {
      await rpc("create_listing", { card: +d.id, price: Math.max(5, parseInt($("#sprice").value) || 0), minutes: +$("#sdur").value });
      closeModal(); U.mk.tab = "mine"; toast("Carte mise en vente."); await sync(); window.go("market");
    }),
    // échanges
    newtrade: act(async (el, d) => {
      if (!S.friends.length) S.friends = (await rpc("get_friends")).map(absorb);
      if (!S.friends.length) return toast("Ajoutez d'abord un ami.");
      const who = d.f || S.friends[0];
      S.fc[who] = (await rpc("get_inventory_of", { name: who })).map(x => x[0]);
      tradeModal(who);
    }),
    trsend: act(async () => {
      await rpc("propose_trade", { name: TR.who, give: TR.give, want: TR.want });
      closeModal(); U.tr = "out"; toast(`Offre envoyée à ${TR.who}.`); window.go("trades");
    }),
    tryes: act(async (el, d) => { await rpc("respond_trade", { tid: +d.id, accept: true }); toast("Échange accepté."); await after("trades"); }),
    trno: act(async (el, d) => { await rpc("respond_trade", { tid: +d.id, accept: false }); await after("trades"); }),
    // amis
    findp: act(async () => {
      modal(`<h2><span>Rechercher un joueur</span><button class="x" data-act="close" aria-label="Fermer">${I.x}</button></h2><input class="input" id="pq" placeholder="Nom d'utilisateur…" autocomplete="off" style="border-color:var(--green-d)"><div id="pres" style="margin-top:14px"><div class="empty" style="padding:20px">Entrez au moins 2 caractères…</div></div>`);
      const q = $("#pq"); q.focus(); let tm = 0;
      q.addEventListener("input", () => {
        clearTimeout(tm); const v = q.value.trim(); const r = $("#pres");
        if (v.length < 2) { r.innerHTML = '<div class="empty" style="padding:20px">Entrez au moins 2 caractères…</div>'; return; }
        tm = setTimeout(async () => {
          try {
            const m = await rpc("search_players", { q: v }); m.forEach(absorb);
            if (!$("#pres")) return;
            $("#pres").innerHTML = m.length ? `<div class="stack">${m.map(p => `<div class="lrow"><div class="av" style="background:${avColor(p.u)}">${avInner(p.u)}</div><div class="name">${nm(p.u)}</div>${p.friend ? '<span class="pill">Ami</span>' : `<button class="btn green" style="padding:8px 14px" data-act="addf" data-f="${esc(p.u)}">Ajouter</button>`}</div>`).join("")}</div>` : '<div class="empty" style="padding:20px">Aucun joueur trouvé.</div>';
          } catch (x) { toast(x.message); }
        }, 300);
      });
    }),
    addf: act(async (el, d) => {
      const r = await rpc("request_friend", { name: d.f });
      if (r === "ami") { toast(`${d.f} et vous êtes maintenant amis !`); el.outerHTML = '<span class="pill">Ami</span>'; await loadFor("friends"); }
      else { toast(`Demande d'ami envoyée à ${d.f}.`); el.outerHTML = '<span class="pill">Demande envoyée</span>'; (U.freq = U.freq || { in: [], out: [] }).out.push(d.f); }
    }),
    frans: act(async (el, d) => {
      U.freq = await rpc("answer_friend", { name: d.f, ok: d.ok === "1" });
      toast(d.ok === "1" ? `${d.f} est maintenant votre ami !` : `Demande de ${d.f} refusée.`);
      const row = el.closest(".freq"); if (row) row.remove();
      if (d.ok === "1") S.friends = (await rpc("get_friends")).map(absorb);
      render(true);
    }),
    chat: act(async (el, d) => { U.chat = d.f; S.chats[d.f] = S.chats[d.f] || { msgs: [], unread: false }; closeModal(); window.go("chat"); setTimeout(() => sync().then(() => render(true)).catch(() => {}), 1500); }),
    // batailles
    bgo: act(async () => {
      const B = U.battle; const r = await rpc("battle_start", { name: B.foe, picks: B.pick });
      B.id = r.id; B.foeCards = [null, null, null]; B.myLv = r.my_lv || [1, 1, 1]; B.foeLv = [1, 1, 1]; B.phase = "play"; B.round = 0; B.score = [0, 0]; B.res = ""; render();
    }),
    bstat: act(async (el, d) => {
      const B = U.battle; if (B.res) return;
      const r = await rpc("battle_play", { bid: B.id, stat: d.s === "ai" ? "hp" : d.s });
      B.foeCards[B.round] = r.foe; B.foeLv[B.round] = r.foe_lv || 1; B.score = r.score; if (r.done && r.score && r.score[0] > r.score[1]) LGEV("battle"); B.reward = r.reward; B.done = r.done;
      B.res = bResTxt(r.res, r.a, r.z, r.stat, B.round === 1 ? B.foe : "");
      blip(r.res > 0 ? 780 : r.res < 0 ? 240 : 500); render();
    }),
    bnext: act(async () => { const B = U.battle; B.res = ""; if (B.round < 2) B.round++; else { B.phase = "end"; await sync(); } render(); }),
    // écuries
    gcreate: act(async () => { const n = $("#gname").value.trim(); await rpc("create_guild", { name: n }); toast("Écurie créée."); await after("guild"); }),
    ginvite: act(async () => {
      if (!S.friends.length) S.friends = (await rpc("get_friends")).map(absorb);
      const c = S.friends.filter(f => !(S.guild && S.guild.members.includes(f)));
      if (!c.length) return toast("Tous vos amis sont déjà dans l'écurie.");
      modal(`<h2><span>Inviter dans l'écurie</span><button class="x" data-act="close" aria-label="Fermer">${I.x}</button></h2><div class="stack">${c.map(f => `<div class="lrow"><div class="av" style="background:${avColor(f)}">${avInner(f)}</div><div class="name">${nm(f)}</div><button class="btn green" style="padding:8px 14px" data-act="ginv1" data-f="${esc(f)}">Inviter</button></div>`).join("")}</div>`);
    }),
    ginv1: act(async (el, d) => { await rpc("guild_invite", { name: d.f }); closeModal(); toast(`${d.f} a rejoint l'écurie.`); await after("guild"); }),
    gleave: act(async () => { await rpc("leave_guild"); await after("guild"); }),
    // modération
    modpro: act(async (el, d) => {
      const days = +d.d; await rpc("mod_pro_days", { name: d.n, days });
      toast(days ? `Paddock Pro offert à ${d.n} pour ${days} jours.` : `Paddock Pro retiré à ${d.n}.`); await after("mod");
    }),
    modt: act(async (el, d) => {
      const a = A(d.n); const flag = d.k === "vip" ? "pro" : d.k;
      const cur = flag === "pro" ? !!a.vip : flag === "mod" ? !!(a.mod || a.admin) : !!a[flag];
      await rpc("mod_set", { name: d.n, flag, val: !cur }); toast("Compte mis à jour."); await after("mod");
    }),
    modgive: act(async (el, d) => {
      modal(`<h2><span>Donner à ${esc(d.n)}</span><button class="x" data-act="close" aria-label="Fermer">${I.x}</button></h2><div class="stack"><div class="row" style="gap:8px"><input class="input grow" id="mg_p" type="number" min="0" max="10000" placeholder="Paquets (max 10 000)"><input class="input grow" id="mg_c" type="number" min="0" max="1000000" placeholder="Pistons"></div><div class="fine">Le joueur reçoit une notification « Cadeau de l'équipe Paddock ». Maximum 100 paquets et 100 000 pistons à la fois.</div><button class="btn green block" data-act="modgivego" data-n="${esc(d.n)}">Envoyer</button></div>`, true);
    }),
    modgivego: act(async (el, d) => {
      const p = +($("#mg_p").value || 0), c = +($("#mg_c").value || 0);
      await rpc("mod_give", { name: d.n, packs: p, coins: c }); closeModal();
      toast(`Envoyé à ${d.n} : ${[p ? `${p} paquet${p > 1 ? "s" : ""}` : "", c ? `${fmt(c)} pistons` : ""].filter(Boolean).join(" + ")}.`);
    }),
    modwarn: act(async (el, d) => {
      modal(`<h2><span>Avertir ${esc(d.n)}</span><button class="x" data-act="close" aria-label="Fermer">${I.x}</button></h2><div class="stack"><textarea class="input" id="mw_t" rows="3" maxlength="300" placeholder="Motif (ex. : propos insultants dans le chat)"></textarea><div class="fine">Le joueur verra ce message en grand à sa prochaine connexion.</div><button class="btn green block" data-act="modwarngo" data-n="${esc(d.n)}">Envoyer l'avertissement</button></div>`, true);
    }),
    modwarngo: act(async (el, d) => { await rpc("mod_warn", { name: d.n, txt: $("#mw_t").value }); closeModal(); toast(`Avertissement envoyé à ${d.n}.`); }),
    modinv: act(async (el, d) => {
      await reFiche(d.n);
    }),
    modtab: act(async (el, d) => { U.modtab = d.k; render(true); window.scrollTo(0, 0); }),
    modban: act(async (el, d) => {
      const a = A(d.n);
      if (a.ban) { await rpc("mod_set", { name: d.n, flag: "ban", val: false }); await rpc("mod_ban_reason", { name: d.n, txt: "" }).catch(() => {}); toast(`${d.n} n'est plus suspendu.`); return after("mod"); }
      askModal(`Suspendre ${d.n}`, "Motif (le joueur le verra)", "Ex. : triche, insultes répétées…", "Suspendre le compte", async v => {
        if (v.trim().length < 3) throw new Error("Écrivez le motif de la suspension.");
        await rpc("mod_set", { name: d.n, flag: "ban", val: true }); await rpc("mod_ban_reason", { name: d.n, txt: v });
        toast(`${d.n} est suspendu.`); await after("mod");
      });
    }),
    modnote: act(async (el, d) => askModal(`Note sur ${d.n}`, "Visible seulement par les modérateurs", "Ex. : déjà averti en privé sur Discord", "Ajouter la note", async v => { await rpc("mod_note", { name: d.n, txt: v }); toast("Note ajoutée."); await reFiche(d.n); }, true)),
    modnotedel: act(async (el, d) => { await rpc("mod_note_del", { id_: +d.id }); await reFiche(d.n); }),
    modunwarn: act(async (el, d) => { await rpc("mod_unwarn", { id_: +d.id }); toast("Avertissement levé."); await reFiche(d.n); }),
    modtake: act(async (el, d) => {
      modal(`<h2><span>Retirer à ${esc(d.n)}</span><button class="x" data-act="close" aria-label="Fermer">${I.x}</button></h2><div class="stack"><div class="row" style="gap:8px"><input class="input grow" id="mt_p" type="number" min="0" placeholder="Paquets"><input class="input grow" id="mt_c" type="number" min="0" placeholder="Pistons"></div><input class="input" id="mt_t" maxlength="120" placeholder="Raison (ex. : bug exploité)"><button class="btn green block" data-act="modtakego" data-n="${esc(d.n)}">Retirer</button></div>`, true);
    }),
    modtakego: act(async (el, d) => { await rpc("mod_take", { name: d.n, packs: +($("#mt_p").value || 0), coins: +($("#mt_c").value || 0), txt: $("#mt_t").value }); toast(`Retiré à ${d.n}.`); await reFiche(d.n); }),
    modren: act(async (el, d) => askModal(`Changer le pseudo de ${d.n}`, "Nouveau pseudo", "3 à 20 caractères", "Changer le pseudo", async v => { await rpc("mod_rename", { name: d.n, newname: v.trim() }); toast(`Pseudo changé : ${v.trim()}.`); closeModal(); await after("mod"); })),
    modimg: act(async (el, d) => { if (needConfirm("img" + d.n + d.w, `Appuie encore une fois pour retirer ${d.w === "banner" ? "la bannière" : "la photo"} de ${d.n}.`)) return; await rpc("mod_clear_img", { name: d.n, what: d.w }); toast(d.w === "banner" ? "Bannière supprimée." : "Photo de profil supprimée."); await reFiche(d.n); }),
    modnotif: act(async (el, d) => askModal(`Notification à ${d.n}`, "Message", "Ex. : merci pour ton signalement !", "Envoyer", async v => { await rpc("mod_notify", { name: d.n, txt: v }); toast("Notification envoyée."); closeModal(); }, true)),
    modrestore: act(async (el, d) => { await rpc("mod_restore_img", { name: d.n, what: d.w }); toast(d.w === "banner" ? "Bannière restaurée !" : "Photo restaurée !"); await reFiche(d.n); }),
    modreset: act(async (el, d) => { if (needConfirm("rs" + d.n + d.w)) return; await rpc("mod_reset", { name: d.n, what: d.w }); toast(d.w === "plate" ? "Plaque réinitialisée." : "Code d'invitation réinitialisé."); await reFiche(d.n); }),
    modwatch: act(async (el, d) => {
      if (d.on === "0") { await rpc("mod_watch_set", { name: d.n, on_: false, note: "" }); toast(`${d.n} n'est plus surveillé.`); return reFiche(d.n); }
      askModal(`Surveiller ${d.n}`, "Tu recevras une notification à chacune de ses connexions. Note (facultatif) :", "Ex. : soupçon de multi-compte", "Surveiller", async v => { await rpc("mod_watch_set", { name: d.n, on_: true, note: v }); toast(`${d.n} est surveillé 👁`); await reFiche(d.n); });
    }),
    moddevban: act(async (el, d) => { const on = d.on === "1"; if (on && needConfirm("dev" + d.n, `Appuie encore une fois : tous les comptes utilisés sur le téléphone de ${d.n} seront suspendus à leur prochaine connexion.`)) return; const n = await rpc("mod_ban_device", { name: d.n, on_: on }); toast(on ? `${n} appareil(s) banni(s).` : "Appareil débanni."); await reFiche(d.n); }),
    badnames: act(async () => { await rpc("set_badnames", { words: $("#bn_words").value }); toast("Pseudos interdits enregistrés."); U.modWatch2 = await rpc("mod_watch2").catch(() => U.modWatch2); render(true); }),
    gcreply: act(async (el, d) => { const m = ((U.gc || {}).msgs || []).find(x => x.id === +d.id); closeModal(); if (!m) return; U.gcReply = { id: m.id, u: m.u, t: m.t }; const rw = $("#gcrw"); if (rw) rw.innerHTML = gcReplyHTML(); gcFit(true); setTimeout(() => $("#gcin") && $("#gcin").focus(), 50); }),
    gcreplyx: act(async () => { U.gcReply = null; const rw = $("#gcrw"); if (rw) rw.innerHTML = ""; }),
    gcrep: act(async (el, d) => askModal("Signaler ce message", "Pourquoi ? (facultatif)", "Ex. : insultes, spam, arnaque…", "Signaler", async v => { await rpc("gchat_report", { id_: +d.id, reason: v }); closeModal(); toast("Merci, la modération va regarder 👍"); })),
    gcvote: act(async (el, d) => { await rpc("gchat_vote", { id_: +d.id, opt: +d.o }); await gchatPoll(false); }),
    annchat: act(async () => { const v = $("#ac_txt").value; await rpc("gchat_announce", { txt: v }); $("#ac_txt").value = ""; toast("Annonce publiée dans le chat 📣"); }),
    pollchat: act(async () => { const q = $("#pc_q").value, o = [1, 2, 3, 4].map(i => ($("#pc_o" + i) || {}).value || "").filter(x => x.trim()).join("|"); await rpc("gchat_poll", { question: q, opts: o }); ["#pc_q", "#pc_o1", "#pc_o2", "#pc_o3", "#pc_o4"].forEach(k => { const e = $(k); if (e) e.value = ""; }); toast("Sondage publié dans le chat 📊"); }),
    repdone: act(async (el, d) => { if (d.del) await rpc("gchat_del", { id_: +d.id }); await rpc("mod_chat_report_done", { id_: +d.id }); toast(d.del ? "Message supprimé." : "Signalement ignoré."); U.chatReports = await rpc("mod_chat_reports").catch(() => U.chatReports); render(true); }),
    gcpin: act(async (el, d) => { const m = ((U.gc || {}).msgs || []).find(x => x.id === +d.id); closeModal(); if (!m) return; await rpc("set_chat", { closed: !!(U.gc && U.gc.closed), pin: `${m.u} : ${m.t}`.slice(0, 200) }); toast("Message épinglé 📌"); await gchatPoll(false); }),
    gchere: act(async () => { const h = (U.gc || {}).here || []; modal(`<h2><span>👥 Dans le chat</span><button class="x" data-act="close" aria-label="Fermer">${I.x}</button></h2><div class="stack" style="gap:4px">${h.map(u => `<div class="mdrow"><button class="linkbtn" data-act="who" data-n="${esc(u)}">${esc(u)}</button></div>`).join("")}</div><div class="fine" style="margin-top:8px">Joueurs qui ont le chat ouvert en ce moment.</div>`); }),
    gcappeal: act(async () => askModal("M'excuser", "Explique en quelques mots à la modération :", "Ex. : désolé, je me suis emporté…", "Envoyer", async v => { await rpc("gchat_appeal", { txt: v }); closeModal(); toast("Demande envoyée aux modérateurs 🙏"); await gchatPoll(false); const ce = $("#gcclosed"); if (ce) ce.innerHTML = gcOffHTML(U.gc); }, true)),
    dmrep: act(async (el, d) => askModal(`Signaler ${d.f}`, "Les derniers messages de la conversation seront envoyés aux modérateurs. Motif :", "Ex. : insultes, arnaque, harcèlement…", "Signaler", async v => { const c = (S.chats[d.f] || { msgs: [] }).msgs.slice(-30).map(m => ({ me: !!m.me, txt: m.txt })); await rpc("dm_report", { name: d.f, reason: v, snap: c }); closeModal(); toast("Merci, la modération va regarder 👍"); }, true)),
    modselmode: act(async () => { U.modSel = U.modSel ? null : {}; render(true); }),
    modsel: act(async (el, d) => { U.modSel = U.modSel || {}; U.modSel[d.n] = !U.modSel[d.n]; const v = U.modSel[d.n]; setTimeout(() => { el.checked = v; }, 0); const b = $("#mdbulk"); if (b) b.outerHTML = modBulkHTML(isAdminMe()); }),
    modselclear: act(async () => { U.modSel = {}; render(true); }),
    modbulk: act(async (el, d) => {
      const L = Object.keys(U.modSel || {}).filter(k => U.modSel[k]); if (!L.length) return toast("Coche d'abord des comptes.");
      const go = async txt => { const n = await rpc("mod_bulk", { names: L, action: d.a, hours: +(d.h || 24), txt }); closeModal(); toast(`Fait pour ${n} compte${n > 1 ? "s" : ""}.`); U.modSel = {}; await after("mod"); };
      if (d.a === "warn" || d.a === "ban") return askModal(d.a === "warn" ? `Avertir ${L.length} compte${L.length > 1 ? "s" : ""}` : `Suspendre ${L.length} compte${L.length > 1 ? "s" : ""}`, "Motif (les joueurs le verront) :", "Ex. : multi-comptes", d.a === "warn" ? "Avertir" : "Suspendre", go, true);
      if (needConfirm("bulk" + d.a + L.join(","), `Appuie encore une fois pour confirmer (${L.length} compte${L.length > 1 ? "s" : ""}).`)) return; await go("");
    }),
    moddelacc: act(async (el, d) => askModal(`Supprimer le compte de ${d.n}`, `⚠️ Définitif : sa collection, ses pistons, ses paquets et ses messages sont effacés, son pseudo est libéré et le compte est bloqué. Recopie « ${d.n} » pour confirmer :`, d.n, "Supprimer définitivement", async v => { await rpc("mod_delete_account", { name: d.n, confirm: v }); closeModal(); toast(`Compte de ${d.n} supprimé.`); await after("mod"); })),
    appealok: act(async (el, d) => { await rpc("mod_appeal_ok", { id_: +d.id, accept: d.ok === "1" }); toast(d.ok === "1" ? "Joueur démuté 👍" : "Demande refusée."); U.modAppeals = await rpc("mod_appeals").catch(() => U.modAppeals); render(true); }),
    dmrepdone: act(async (el, d) => { await rpc("mod_dm_report_done", { id_: +d.id }); U.dmReports = await rpc("mod_dm_reports").catch(() => U.dmReports); render(true); }),
    ephem: act(async () => { await rpc("gchat_ephemeral", { txt: $("#ep_txt").value, minutes: +$("#ep_m").value }); $("#ep_txt").value = ""; toast("Message éphémère publié ⏳"); }),
    chatpro: act(async (el, d) => { await rpc("set_chat_pro", { on_: d.on === "1" }); toast(d.on === "1" ? "Chat réservé aux membres Pro 👑" : "Chat rouvert à tout le monde."); U.chatCfg = await rpc("get_chat_cfg").catch(() => U.chatCfg); render(true); }),
    tgsend: act(async () => {
      const k = $("#tg_k").value, txt = $("#tg_txt").value, p = +(($("#tg_p") || {}).value || 0), c = +(($("#tg_c") || {}).value || 0);
      if (needConfirm("tg" + k + p + c, "Appuie encore une fois pour envoyer au groupe choisi.")) return;
      const n = p || c ? await rpc("mod_gift_target", { kind: k, packs: p, coins: c, txt }) : await rpc("mod_notify_target", { kind: k, txt });
      toast(`Envoyé à ${fmt(n)} joueur${n > 1 ? "s" : ""} !`); ["#tg_txt", "#tg_p", "#tg_c"].forEach(s => { const e = $(s); if (e) e.value = ""; });
    }),
    commset: act(async () => { await rpc("mod_comm_set", { target: +($("#cg_t").value || 0) }); toast("Objectif commun mis à jour 🤝"); U.commGoal = await rpc("mod_comm_get").catch(() => U.commGoal); render(true); }),
    setperm: act(async (el, d) => { await rpc("mod_set_perm", { name: d.n, k: d.k, on_: d.on === "1" }); U.modTeam = await rpc("mod_team").catch(() => U.modTeam); render(true); }),
    annall: act(async () => { const v = $("#an_txt").value; const n = await rpc("mod_notify_all", { txt: v }); $("#an_txt").value = ""; toast(`Notification envoyée à ${fmt(n)} joueurs.`); }),
    bannerset: act(async (el, d) => { await rpc("set_banner", { txt: d.off ? "" : $("#bn_txt").value, hours: d.off ? 0 : +$("#bn_h").value }); toast(d.off ? "Bandeau retiré." : "Bandeau affiché pour tous les joueurs."); try { localStorage.removeItem("paddock-ann"); } catch (e) {} maintCheck(); setTimeout(() => render(true), 700); }),
    giftall: act(async () => {
      const p = +($("#ga_p").value || 0), c = +($("#ga_c").value || 0);
      if (!p && !c) return toast("Indiquez des paquets ou des pistons.");
      if (el_confirm_gift !== `${p}/${c}`) { el_confirm_gift = `${p}/${c}`; return toast(`Appuyez encore une fois pour confirmer : ${[p ? p + " paquets" : "", c ? fmt(c) + " pistons" : ""].filter(Boolean).join(" + ")} pour TOUS les joueurs.`); }
      el_confirm_gift = ""; const n = await rpc("mod_gift_all", { packs: p, coins: c, txt: $("#ga_t").value }); toast(`Cadeau envoyé à ${fmt(n)} joueurs !`); await after("mod");
    }),
    boostset: act(async (el, d) => { await rpc("set_boost", { kind: d.off ? "coins" : $("#bo_k").value, hours: d.off ? 0 : +$("#bo_h").value, amt: d.off ? 0 : +($("#bo_a").value || 0) }); toast(d.off ? "Boost arrêté." : "Boost lancé !"); maintCheck(); setTimeout(() => render(true), 700); }),
    chatcfg: act(async (el, d) => { const pin = $("#ch_pin") ? $("#ch_pin").value : ((U.chatCfg || {}).chat || {}).pin || ""; await rpc("set_chat", { closed: d.closed === "1", pin }); toast(d.pin ? "Message épinglé enregistré." : d.closed === "1" ? "Chat fermé." : "Chat rouvert."); U.chatCfg = await rpc("get_chat_cfg").catch(() => U.chatCfg); render(true); }),
    badwords: act(async () => { await rpc("set_badwords", { words: $("#ch_bw").value }); toast("Mots interdits enregistrés."); U.chatCfg = await rpc("get_chat_cfg").catch(() => U.chatCfg); render(true); }),
    setlvl: act(async (el, d) => { await rpc("mod_set_level", { name: d.n, lvl: d.l }); toast("Niveau mis à jour."); U.modTeam = await rpc("mod_team").catch(() => U.modTeam); render(true); }),
    codeusers: act(async (el, d) => {
      const l = await rpc("mod_code_users", { k: d.c });
      modal(`<h2><span>Code ${esc(d.c)}</span><button class="x" data-act="close" aria-label="Fermer">${I.x}</button></h2><div class="stack" style="gap:4px;max-height:60vh;overflow:auto">${l.map(x => `<div class="mdrow"><button class="linkbtn" data-act="modinv" data-n="${esc(x.u)}">${esc(x.u)}</button><em>${new Date(x.at).toLocaleString("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</em></div>`).join("") || '<div class="fine">Personne pour l\'instant.</div>'}</div>`);
    }),
    gcreact: act(async (el, d) => { if (d.close) closeModal(); await rpc("gchat_react", { id_: +d.id, emoji: d.e }); await gchatPoll(false); }),
    gcmute: act(async (el, d) => { await rpc("gchat_mute", { name: d.n, hours: +d.h }); closeModal(); toast(+d.h ? `${d.n} est muet pendant ${+d.h >= 24 ? (+d.h / 24) + " jour" + (+d.h >= 48 ? "s" : "") : d.h + " h"}.` : `${d.n} peut de nouveau écrire.`); }),
    gcdel: act(async (el, d) => { closeModal(); await rpc("gchat_del", { id_: +d.id }); const x = document.querySelector(`.gcm[data-id="${d.id}"]`); if (x) x.remove(); if (U.gc) U.gc.msgs = U.gc.msgs.filter(m => m.id !== +d.id); }),
    refoff: act(async () => refOffModal()),
    refshare: act(async () => { closeModal(); await refShare(); }),
    refsharelink: act(async () => refShareLink()),
    annx: act(async (el, d) => { try { localStorage.setItem("paddock-ann", d.id); } catch (e) {} annBar(U.flags); }),
    maintset: act(async (el, d) => {
      const on = d.on === "1"; await rpc("set_maint", { on_: on, msg: ($("#mt_msg") || {}).value || "" });
      toast(on ? "Maintenance activée : les joueurs voient l'écran de maintenance." : "Maintenance terminée : le jeu est de nouveau ouvert."); await after("mod");
    }),
    evtoggle: act(async () => { await rpc("set_event", { days: evOn() ? 0 : 7 }); toast(evOn() ? "Événement arrêté." : "Événement lancé pour 7 jours."); await after("mod"); }),
    evextend: act(async () => { await rpc("set_event", { days: 7 }); toast("Événement prolongé de 7 jours."); await after("mod"); }),
    // profil et paramètres
    saveacc: act(async () => {
      const n = $("#suser").value.trim(), m = $("#semail").value.trim();
      if (n !== S.user.name) await rpc("set_profile", { field: "username", val: n });
      if (m !== S.user.email) { await http("PUT", "/auth/v1/user", { email: m }, true); toast("Un lien de confirmation a été envoyé à votre nouvelle adresse."); }
      else toast("Sauvegardé.");
      await after();
    }),
    saveinv: act(async () => { const v = $("#sinv").value.trim(); await rpc("set_profile", { field: "invite", val: v }); toast(v ? "Lien d'invitation personnalisé enregistré." : "Code par défaut rétabli."); await after(); }),
    setavcard: act(async (el, d) => { await rpc("set_avatar_card", { c: +d.id }); closeModal(); toast("Photo de profil mise à jour."); await after(); }),
    rmav: act(async () => { await rpc("set_profile", { field: "avatar_card", val: "" }); closeModal(); await after(); }),
    rmbanner: act(async () => { await rpc("set_profile", { field: "banner_img", val: "" }); closeModal(); await after(); }),
    set: act(async (el, d) => {
      if (d.k === "pub") { await rpc("set_profile", { field: "public", val: String(!S.set.pub) }); await after(); return; }
      S.set[d.k] = !S.set[d.k]; save(); render();
    }),
    showpick: act(async (el) => {
      const sh = S.show.slice(); sh[U.showK] = +el.dataset.card;
      await rpc("set_profile", { field: "showcase", val: "{" + sh.map(x => x == null ? "NULL" : x).join(",") + "}" }); closeModal(); await after();
    }),
    unshow: act(async (el, d) => {
      const sh = S.show.slice(); sh[+d.k] = null;
      await rpc("set_profile", { field: "showcase", val: "{" + sh.map(x => x == null ? "NULL" : x).join(",") + "}" }); await after();
    }),
    buy: act(async (el, d) => { await checkout(+d.n === 5000 ? "pistons_5000" : "pistons_2500"); }),
    buypro: act(async () => { await checkout("pro_month"); }),
    manage: act(async () => { await portal(); }),
    logout2: act(async () => { try { await http("POST", "/auth/v1/logout", {}, true); } catch (x) {} sess = null; saveSess(); closeModal(); signedOut(); }),
    wipe2: act(async () => { await rpc("delete_account"); sess = null; saveSess(); closeModal(); signedOut(); toast("Compte supprimé."); }),
    forgot: act(async () => {
      const m = ($("#fe") && $("#fe").value.trim()) || ($("#le") && $("#le").value.trim()) || "";
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(m)) { const el = $("#fer") || $("#el"); if (el) el.textContent = "Entrez une adresse e-mail valide."; return; }
      await http("POST", "/auth/v1/recover", { email: m });
      modal(`<h2>E-mail envoyé</h2><p style="color:var(--muted)">Si un compte existe avec <b>${esc(m)}</b>, vous allez recevoir un lien pour choisir un nouveau mot de passe.</p><button class="btn green block" data-act="close">Compris</button>`, 1);
    }),
    newpw: act(async () => {
      const p = $("#npw").value; if (p.length < 8) return toast("Le mot de passe doit faire au moins 8 caractères.");
      await http("PUT", "/auth/v1/user", { password: p }, true); closeModal(); toast("Mot de passe modifié.");
    }),
    // actions purement locales désactivées en ligne
    pro: () => {}, addcoins: () => {}, wipe: (el, d) => modal(`<h2>Supprimer le compte ?</h2><p style="color:var(--muted)">Votre compte, vos cartes et vos pistons seront définitivement supprimés.</p><div class="row"><button class="btn ghost grow" data-act="close">Annuler</button><button class="btn danger grow" data-act="wipe2">Supprimer</button></div>`, 1)
  };

  // le pack Paddock Pro peut s'acheter depuis la fenêtre d'offre
  const _getpro = null;
  document.addEventListener("click", e => {
    const el = e.target.closest('[data-act="getpro"]'); if (!el || !CFG.paymentsEnabled) return;
    setTimeout(() => { const m = $(".modal"); if (m && !m.querySelector('[data-act="buypro"]')) { const b = document.createElement("button"); b.className = "btn pro block"; b.dataset.act = "buypro"; b.textContent = "S'abonner à Paddock Pro" + (CFG.proPriceLabel ? " · " + CFG.proPriceLabel + " / mois" : ""); b.style.marginTop = "10px"; m.appendChild(b); } }, 0);
  }, true);

  // changement d'ami dans la fenêtre d'échange
  window.onTradeWho = async who => {
    try { S.fc[who] = (await rpc("get_inventory_of", { name: who })).map(x => x[0]); TR.who = who; TR.want = null; drawTrade(); } catch (x) { toast(x.message); }
  };

  // import de photo et de bannière
  window.OC = e => {
    if (e.target.id === "titsel") { const k = e.target.value; (k === "fidele" ? rpc("set_title_fidele") : rpc("set_title", { k })).then(() => { toast(k ? `Titre « ${TITLES[k][0]} » affiché.` : "Titre retiré."); return after(); }).catch(x => toast(x.message)); return true; }
    if ((e.target.id === "avfile" || e.target.id === "bnfile") && e.target.files[0]) {
      const isAv = e.target.id === "avfile", f0 = e.target.files[0];
      if (f0.type === "image/gif" && window.meVip && meVip()) {
        if (f0.size > (isAv ? 650 : 1500) * 1024) { toast(isAv ? "GIF trop lourd : 650 Ko maximum pour la photo." : "GIF trop lourd : 1,5 Mo maximum pour la bannière."); return true; }
        const fr = new FileReader(); fr.onload = async () => { try { await rpc("set_profile_gif", { field: isAv ? "avatar_img" : "banner_img", val: fr.result }); closeModal(); toast(isAv ? "Photo animée enregistrée ✨" : "Bannière animée enregistrée ✨"); await after(); } catch (x) { toast(x.message); } }; fr.readAsDataURL(f0); return true;
      }
      shrinkImage(e.target.files[0], isAv ? 256 : 1200, isAv ? 256 : 400, async data => {
        try { await rpc("set_profile", { field: isAv ? "avatar_img" : "banner_img", val: data }); closeModal(); toast(isAv ? "Photo de profil mise à jour." : "Bannière mise à jour."); await after(); }
        catch (x) { toast(x.message); }
      });
      return true;
    }
    return false;
  };

  // ---------- horloge ----------
  // un minuteur vient de tomber à zéro : on redemande l'état au serveur sans attendre les 30 secondes
  let tuLast = 0, tuN = [];
  window.OTIMEUP = function () {
    const t = Date.now(), typing = document.activeElement && /INPUT|TEXTAREA/.test(document.activeElement.tagName);
    if (typing || syncing || t - tuLast < 4500) return;
    tuN = tuN.filter(x => t - x < 60000); if (tuN.length >= 2) return;
    tuLast = t; tuN.push(t);
    sync().then(() => render(true)).catch(() => {});
  };
  let lastMaint = 0;
  function banScreen(b) {
    let el = document.getElementById("banscr");
    if (!b) { if (el) el.remove(); return; }
    if (!el) { el = document.createElement("div"); el.id = "banscr"; document.body.appendChild(el); }
    el.innerHTML = `<div class="mtbox"><div class="mtic">⛔</div><b>Compte suspendu</b><p>${b.reason ? "Motif : " + esc(b.reason) : "Votre compte a été suspendu par la modération."}</p><span>Si vous pensez que c'est une erreur, contactez l'équipe sur Discord.</span><button class="btn ghost" data-act="logout" style="margin-top:8px">Se déconnecter</button></div>`;
  }
  function annBar(fl) {
    const b = fl && fl.banner, bo = fl && fl.boost; let seen = ""; try { seen = localStorage.getItem("paddock-ann") || ""; } catch (e) {}
    const parts = [];
    if (bo) parts.push(`<span class="abboost">⚡ ${bo.kind === "leg" ? `Boost Légendaire : +${bo.amt} % de chances par paquet` : `Boost : +${bo.amt} pistons par paquet`} · jusqu'à ${new Date(bo.until).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}</span>`);
    if (b && String(b.id) !== seen) parts.push(`<span>📣 ${esc(b.txt)}</span><button class="abx" data-act="annx" data-id="${b.id}" aria-label="Fermer">×</button>`);
    let el = document.getElementById("annbar");
    if (!parts.length) { if (el) el.remove(); document.body.classList.remove("hasann"); return; }
    if (!el) { el = document.createElement("div"); el.id = "annbar"; document.body.appendChild(el); }
    el.innerHTML = parts.join(""); document.body.classList.add("hasann"); document.body.style.setProperty("--annh", el.offsetHeight + "px");
  }
  function maintCheck() {
    lastMaint = Date.now();
    http("POST", "/rest/v1/rpc/get_flags", {}, false).then(fl => {
      U.flags = fl || {}; const m = (fl && fl.maint) || {};
      const on = !!m.on && !!(S && S.user) && !A(S.user.name).admin;   // les admins (et l'écran de connexion) ne sont jamais bloqués
      let el = document.getElementById("maint");
      if (on && !el) { el = document.createElement("div"); el.id = "maint"; document.body.appendChild(el); }
      if (el) { if (on) el.innerHTML = `<div class="mtbox"><div class="mtic">🔧</div><b>Maintenance en cours</b><p>${esc(m.msg || "Paddock revient dans quelques minutes.")}</p><span>La page se recharge toute seule dès que c'est fini.</span></div>`; else { const was = el.dataset.on === "1"; el.remove(); if (was) location.reload(); } }
      if (el && on) el.dataset.on = "1";
      annBar(fl);
    }).catch(() => {});
  }
  window.maintCheck = maintCheck;
  // ---------- chat en jeu ----------
  let gcLast = 0, gcBusy = false;
  async function gchatPoll(full) {
    if (gcBusy) return; gcBusy = true;
    try {
      const r = await rpc("gchat_get", { after: full ? 0 : gcLast });
      const g = U.gc || (U.gc = { msgs: [] });
      if (full) g.msgs = [];
      const fresh = (r.msgs || []).filter(m => !g.msgs.some(x => x.id === m.id));
      g.msgs = g.msgs.concat(fresh).filter(m => !(r.del || []).includes(m.id)).slice(-120);
      g.pin = r.pin; g.closed = r.closed; g.muted = r.muted; g.rx = r.rx || {}; g.votes = r.votes || {}; if (r.lvl != null) g.lvl = r.lvl; g.here = r.here || []; g.pro_only = r.pro_only; g.appealed = r.appealed;
      if (g.msgs.length) gcLast = g.msgs[g.msgs.length - 1].id;
      if (U.view === "gchat") { gcSeenSet(gcLast); if (U.gcUnread) { U.gcUnread = 0; gcBadge(); } }
      const box = $("#gcl");
      if (U.view !== "gchat" || !box) return;
      if (full) { render(true); window.scrollTo(0, 0); gcFit(true); setTimeout(() => gcFit(true), 300); setTimeout(() => gcFit(true), 1200); return; }
      const near = box.scrollHeight - box.scrollTop - box.clientHeight < 80;
      (r.del || []).forEach(id => { const x = box.querySelector(`[data-id="${id}"]`); if (x) x.remove(); });
      if (fresh.length) { const e = box.querySelector(".fine"); if (e) e.remove(); box.insertAdjacentHTML("beforeend", fresh.map(gcMsgHTML).join("")); if (fresh.some(m => /\bvroum+\b/i.test(m.t || ""))) vroum(); if (near || fresh.some(m => m.u === S.user.name)) box.scrollTop = box.scrollHeight; }
      gcFit(false);
      const pe = $("#gcpin"); if (pe) pe.innerHTML = g.pin ? `<div class="gcpin">📌 ${esc(g.pin)}</div>` : "";
      const he = $("#gchw"); if (he) he.innerHTML = gcHereHTML(g);
      const ce = $("#gcclosed"); if (ce) ce.innerHTML = gcOffHTML(g);
      box.querySelectorAll(".gcm").forEach(el => { const c = el.querySelector(".gcr"), h = gcRxHTML(el.dataset.id); if (c && c.innerHTML !== h) c.innerHTML = h; });
      box.querySelectorAll("[data-poll]").forEach(el => { const m = g.msgs.find(x => x.id === +el.dataset.poll); if (m) { const h = gcPollHTML(m); if (el.outerHTML !== h) el.outerHTML = h; } });
    } catch (e) {} finally { gcBusy = false; }
  }
  let gcPollT = 0;
  const gcSeenGet = () => { try { return +(localStorage.getItem("paddock-gc-seen") || 0); } catch (e) { return 0; } };
  const gcSeenSet = id => { try { if (id > gcSeenGet()) localStorage.setItem("paddock-gc-seen", String(id)); } catch (e) {} };
  function gcBadge() { const b = document.querySelector(".tbchat"); if (!b) return; let t = b.querySelector(".tbn"); const n = U.gcUnread || 0;
    if (!n) { if (t) t.remove(); return; } if (!t) { t = document.createElement("span"); t.className = "tbn"; b.appendChild(t); } t.textContent = n > 9 ? "9+" : n; }
  function gcUnreadCheck() {   // pastille rouge sur le bouton du chat
    const seen = gcSeenGet();
    rpc("gchat_unread", { after: seen }).then(r => { if (!r) return; if (!seen) { gcSeenSet(r.last); U.gcUnread = 0; } else U.gcUnread = r.n; gcBadge(); }).catch(() => {});
  }
  let el_confirm_gift = "";
  let refPopDone = false;
  function refOffPop() {   // popup de l'offre : une fois par jour, à l'ouverture du jeu
    if (refPopDone || !refOffOn() || document.querySelector("#layer .overlay") || U.view !== "packs") return;
    refPopDone = true; const k = new Date().toDateString(); let seen = ""; try { seen = localStorage.getItem("paddock-refoff") || ""; } catch (e) {}
    if (seen === k) return; try { localStorage.setItem("paddock-refoff", k); } catch (e) {}
    setTimeout(() => { if (!document.querySelector("#layer .overlay")) refOffModal(); }, 1200);
  }
  function askModal(title, label, ph, btn, fn, long) {
    modal(`<h2><span>${esc(title)}</span><button class="x" data-act="close" aria-label="Fermer">${I.x}</button></h2><div class="stack"><div class="fine">${esc(label)}</div>${long ? `<textarea class="input" id="ask_v" rows="3" maxlength="300" placeholder="${esc(ph)}"></textarea>` : `<input class="input" id="ask_v" maxlength="160" placeholder="${esc(ph)}">`}<button class="btn green block" id="ask_ok">${esc(btn)}</button></div>`, true);
    const b = $("#ask_ok"); b.onclick = async () => { b.disabled = true; try { await fn($("#ask_v").value || ""); } catch (x) { toast(x.message); } finally { b.disabled = false; } };
    setTimeout(() => $("#ask_v") && $("#ask_v").focus(), 50);
  }
  async function reFiche(n) { const [r, r2, r3] = await Promise.all([rpc("mod_inv", { name: n }), rpc("mod_inv2", { name: n }).catch(() => null), rpc("mod_inv3", { name: n }).catch(() => null)]); U.fiche = { n, r: Object.assign(r || {}, { x: r2, y: r3 }) }; ficheModal(); }
  window.tgCount = async k => { U.tgCount = await rpc("mod_target_count", { kind: k }).catch(() => null); const e = $("#tg_n"); if (e) e.textContent = U.tgCount != null ? `${fmt(U.tgCount)} joueur${U.tgCount > 1 ? "s" : ""} concerné${U.tgCount > 1 ? "s" : ""}` : ""; };
  function ficheExtra2(n, y, admin) {
    if (!y) return "";
    const d = v => new Date(v).toLocaleDateString("fr-FR", { day: "numeric", month: "short" }), cn = c => CARS[c] ? esc(CARS[c].n) : "Carte " + c;
    const ST = { open: "en cours", active: "en cours", sold: "vendue", done: "terminée", cancelled: "annulée", expired: "expirée" };
    return `<div class="rcount">${y.lvl != null ? `<span>Niveau <b>${y.lvl}</b></span>` : ""}<span>XP <b>${fmt(y.xp || 0)}</b></span><span>Succès <b>${y.ach || 0}/${y.ach_tot || 0}</b></span>${y.prestige ? `<span>Prestige <b>${y.prestige}</b></span>` : ""}${y.title ? `<span>Titre <b>${esc(y.title)}</b></span>` : ""}</div>
      ${y.parrain || (y.kids || []).length ? `<details class="mdnum"><summary><span>Parrainage</span><em>${(y.kids || []).length} filleul${(y.kids || []).length > 1 ? "s" : ""}</em></summary><div class="stack" style="gap:3px;margin-top:6px">${y.parrain ? `<div class="mdrow"><span>Parrain</span><button class="linkbtn" data-act="modinv" data-n="${esc(y.parrain)}">${esc(y.parrain)}</button></div>` : ""}${(y.kids || []).map(k => `<div class="mdrow"><button class="linkbtn" data-act="modinv" data-n="${esc(k.u || "")}">${esc(k.u || "?")}</button><em>inscrit le ${d(k.at)}</em></div>`).join("")}</div></details>` : ""}
      ${(y.codes || []).length ? `<details class="mdnum"><summary><span>Codes cadeaux utilisés</span><em>${y.codes.length}</em></summary><div class="stack" style="gap:3px;margin-top:6px">${y.codes.map(c => `<div class="mdrow"><span>${esc(c.k)}</span><em>${d(c.at)}</em></div>`).join("")}</div></details>` : ""}
      ${(y.sales || []).length ? `<details class="mdnum"><summary><span>Ventes au marché</span><em>${y.sales.length}</em></summary><div class="stack" style="gap:3px;margin-top:6px">${y.sales.map(x => `<div class="mdrow wrap"><span>${cn(x.c)}</span><em>${x.top ? fmt(x.top) + " pistons" + (x.buyer ? " → " + esc(x.buyer) : "") : "mise à prix " + fmt(x.p)} · ${ST[x.st] || esc(x.st || "")} · ${d(x.end)}</em></div>`).join("")}</div></details>` : ""}
      ${(y.buys || []).length ? `<details class="mdnum"><summary><span>Achats au marché</span><em>${y.buys.length}</em></summary><div class="stack" style="gap:3px;margin-top:6px">${y.buys.map(x => `<div class="mdrow wrap"><span>${cn(x.c)}</span><em>${fmt(x.p)} pistons · vendu par ${esc(x.seller || "?")} · ${d(x.end)}</em></div>`).join("")}</div></details>` : ""}
      ${admin && typeof isFounder === "function" && isFounder() && n !== S.user.name ? `<button class="btn ghost block mddanger" data-act="moddelacc" data-n="${esc(n)}">Supprimer ce compte (à sa demande)</button>` : ""}`;
  }
  let confirmKey = "", confirmT = 0;
  const needConfirm = (k, msg) => { if (confirmKey === k && Date.now() - confirmT < 5000) { confirmKey = ""; return false; } confirmKey = k; confirmT = Date.now(); toast(msg || "Appuie encore une fois pour confirmer."); return true; };
  function ficheExtra(n, x, full, admin) {
    if (!x) return "";
    const dt = v => new Date(v).toLocaleString("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
    const dur = s => s >= 3600 ? Math.floor(s / 3600) + " h " + String(Math.round(s % 3600 / 60)).padStart(2, "0") : Math.max(1, Math.round(s / 60)) + " min";
    const rk = x.risk || { s: 0, why: [] }, col = rk.s >= 60 ? "var(--red,#e5484d)" : rk.s >= 30 ? "#f0a23a" : "var(--green)";
    const b = x.bak || {};
    return `<div class="mdrisk" style="--rc:${col}"><b>${rk.s}</b><span>Score de risque${rk.why.length ? " · " + rk.why.map(esc).join(" · ") : " · rien de suspect"}</span></div>
      ${x.watch ? `<div class="mdalert">👁 Surveillé par ${esc(x.watch.by || "")}${x.watch.note ? " : " + esc(x.watch.note) : ""}</div>` : ""}
      ${x.devban ? '<div class="mdalert" style="border-color:var(--red);background:rgba(229,72,77,.1)">⛔ Appareil banni</div>' : ""}
      ${x.muted ? `<div class="fine">🔇 Muet dans le chat jusqu'au ${dt(x.muted)}</div>` : ""}
      <div class="modbtns">${full ? `${b.avatar ? `<button class="tg on mod" data-act="modrestore" data-w="avatar" data-n="${esc(n)}">↩️ Restaurer la photo</button>` : ""}${b.banner ? `<button class="tg on mod" data-act="modrestore" data-w="banner" data-n="${esc(n)}">↩️ Restaurer la bannière</button>` : ""}${x.plate ? `<button class="tg" data-act="modreset" data-w="plate" data-n="${esc(n)}">Réinitialiser la plaque (${esc(x.plate)})</button>` : ""}<button class="tg" data-act="modreset" data-w="invite" data-n="${esc(n)}">Réinitialiser le code d'invitation</button><button class="tg ${x.watch ? "on mod" : ""}" data-act="modwatch" data-on="${x.watch ? 0 : 1}" data-n="${esc(n)}">${x.watch ? "👁 Ne plus surveiller" : "👁 Surveiller"}</button>` : ""}${admin && n !== S.user.name ? `<button class="tg ban ${x.devban ? "on" : ""}" data-act="moddevban" data-on="${x.devban ? 0 : 1}" data-n="${esc(n)}">${x.devban ? "Débannir l'appareil" : "Bannir l'appareil"}</button>` : ""}</div>
      ${(x.visits || []).length ? `<details class="mdnum"><summary><span>Connexions (14 derniers jours)</span><em>${x.visits.length} jour${x.visits.length > 1 ? "s" : ""}</em></summary><div class="stack" style="gap:3px;margin-top:6px">${x.visits.map(v => `<div class="mdrow"><span>${new Date(v.d).toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short" })}</span><em>${v.n} connexion${v.n > 1 ? "s" : ""}${v.secs ? " · " + dur(v.secs) : ""} · dernière à ${new Date(v.last).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}</em></div>`).join("")}</div></details>` : ""}
      ${(x.chat || []).length ? `<details class="mdnum"><summary><span>Derniers messages du chat</span><em>${x.chat.length}</em></summary><div class="stack" style="gap:3px;margin-top:6px">${x.chat.map(m => `<div class="mdrow wrap"><span${m.del ? ' style="text-decoration:line-through;opacity:.6"' : ""}>${esc(m.t)}</span><em>${dt(m.at)}${m.del ? " · supprimé" : ""}</em></div>`).join("")}</div></details>` : ""}`;
  }
  function ficheModal() {
    const { n, r } = U.fiche; const admin = isAdminMe(), full = (U.modLvl || "full") !== "chat";
    const inv = (r.inv || []).map(x => ({ id: x.card_id ?? x.car_id ?? x.card ?? x.id, n: x.n ?? x.qty ?? x.count ?? 1 })).filter(x => CARS[x.id]);
    const rk = k => RAR.indexOf(k) < 0 ? 9 : RAR.indexOf(k);
    inv.sort((a, b) => rk(CARS[a.id].r) - rk(CARS[b.id].r) || CARS[a.id].n.localeCompare(CARS[b.id].n));
    const tot = inv.reduce((s, x) => s + x.n, 0), cnt = RAR.map(k => [k, inv.filter(x => CARS[x.id].r === k).length]).filter(x => x[1]);
    const dt = x => new Date(x).toLocaleString("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
    const KL = { reset: "Réinitialisation", watch: "Mis sous surveillance", unwatch: "Fin de surveillance", devban: "Appareil banni", devunban: "Appareil débanni", mute: "Muet dans le chat", unmute: "Plus muet", warn: "Avertissement", unwarn: "Avertissement levé", ban: "Suspension", unban: "Fin de suspension", give: "Don", take: "Retrait", rename: "Pseudo changé", img: "Image retirée", notif: "Notification", chat_del: "Message supprimé", level: "Niveau de modo" };
    modal(`<h2><span>${esc(n)}</span><button class="x" data-act="close" aria-label="Fermer">${I.x}</button></h2><div class="stack fiche">
      <div class="rcount"><span>Pistons <b>${fmt(r.coins || 0)}</b></span><span>Paquets <b>${fmt(r.packs || 0)}</b></span><span>Cartes <b>${fmt(tot)}</b></span>${r.warns ? `<span style="color:var(--red)">Avertissements <b>${r.warns}</b></span>` : ""}${r.banned ? '<span style="color:var(--red)"><b>Suspendu</b></span>' : ""}</div>
      ${r.since ? `<div class="fine">Inscrit le ${new Date(r.since).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" })}</div>` : ""}
      ${(r.alts || []).length ? `<div class="mdalert">⚠️ Même appareil que : ${r.alts.map(a => `<button class="linkbtn" data-act="modinv" data-n="${esc(a)}">${esc(a)}</button>`).join(", ")}</div>` : ""}
      <div class="modbtns">${n !== S.user.name ? `<button class="tg" data-act="modwarn" data-n="${esc(n)}">Avertir</button>` : ""}${full ? `<button class="tg" data-act="modnotif" data-n="${esc(n)}">Notifier</button><button class="tg" data-act="modren" data-n="${esc(n)}">Changer le pseudo</button>${r.hasimg ? `<button class="tg" data-act="modimg" data-w="avatar" data-n="${esc(n)}">Retirer la photo</button>` : ""}${r.hasban ? `<button class="tg" data-act="modimg" data-w="banner" data-n="${esc(n)}">Retirer la bannière</button>` : ""}<button class="tg" data-act="modnote" data-n="${esc(n)}">+ Note</button>` : ""}${admin && typeof isFounder === "function" && isFounder() ? `<button class="tg" data-act="modgive" data-n="${esc(n)}">Donner</button><button class="tg" data-act="modtake" data-n="${esc(n)}">Retirer</button>` : ""}</div>
      ${ficheExtra(n, r.x, full, admin)}
      ${ficheExtra2(n, r.y, admin)}
      ${(r.notes || []).length ? `<div class="label">Notes internes</div>${r.notes.map(x => `<div class="mdnote"><div>${esc(x.t)}</div><em>${esc(x.by || "")} · ${dt(x.at)}</em><button class="gcx" data-act="modnotedel" data-id="${x.id}" data-n="${esc(n)}" aria-label="Supprimer">×</button></div>`).join("")}` : ""}
      ${(r.wl || []).length ? `<div class="label">Avertissements</div>${r.wl.map(x => `<div class="mdnote warn"><div>${esc(x.t)}</div><em>${esc(x.by || "")} · ${dt(x.at)}</em>${full ? `<button class="tg" data-act="modunwarn" data-id="${x.id}" data-n="${esc(n)}">Lever</button>` : ""}</div>`).join("")}` : ""}
      ${(r.hist || []).length ? `<details class="mdnum"><summary><span>Historique des sanctions et actions</span><em>${r.hist.length}</em></summary><div class="stack" style="gap:3px;margin-top:6px">${r.hist.map(x => `<div class="mdrow wrap"><span><b>${KL[x.k] || x.k}</b>${x.t ? " · " + esc(x.t) : ""}</span><em>${esc(x.by || "")} · ${dt(x.at)}</em></div>`).join("")}</div></details>` : ""}
      ${full ? `<details class="mdnum"><summary><span>Collection</span><em>${inv.length} modèle${inv.length > 1 ? "s" : ""}</em></summary><div class="rcount" style="margin-top:6px">${cnt.map(([k, c]) => `<span>${RNAME[k]} <b>${c}</b></span>`).join("")}</div><div class="mdinv">${inv.map(x => `<div class="mdi r-${CARS[x.id].r}"><span>${esc(CARS[x.id].n)}</span><em>${RNAME[CARS[x.id].r] || ""}${x.n > 1 ? ` · ×${x.n}` : ""}</em></div>`).join("") || '<div class="fine">Aucune carte.</div>'}</div></details>` : ""}
    </div>`);
  }
  window.onlineTick = function () {
    if (!S || !S.user) return;
    if (Date.now() - lastMaint > 60000) maintCheck();
    if (!refPopDone && U.refOff) refOffPop();
    if (U.view === "gchat" && Date.now() - gcPollT > 3000) { gcPollT = Date.now(); gchatPoll(false); }
    updateTimers();
    const t = Date.now(), typing = document.activeElement && /INPUT|TEXTAREA/.test(document.activeElement.tagName);
    if (!typing && !syncing && !burst && t - lastSync > 30000) sync().then(() => { if (!burst && U.view !== "reveal") render(true); }).catch(() => {});
    if (!typing && t - lastPoll > (U.view === "chat" ? 5000 : 12000) && ["chat", "market", "listing", "trades"].includes(U.view)) { lastPoll = t; loadFor(U.view === "listing" ? "market" : U.view); }
    if (U.view === "live" && U.lv) {
      const tm = document.getElementById("lvtimer"); if (tm) { const l = liveLeft(); tm.textContent = U.lv.st && U.lv.st.status === "play" ? l + "s" : fmtSec(l); }
      const st = U.lv.st && U.lv.st.status;
      if (st !== "done" && st !== "cancel" && t - lastLive > 1500) { lastLive = t; livePoll().catch(() => {}); }
    } else if (t - lastInv > 10000) { lastInv = t; liveList().catch(() => {}); }
  };

  // ---------- démarrage ----------
  // services de connexion activés (Google, Apple, Discord)
  window.OAUTHP = {};
  fetch(SB + "/auth/v1/settings", { headers: { apikey: KEY } }).then(r => r.json()).then(j => { window.OAUTHP = (j && j.external) || {}; if (!S || !S.user) render(); }).catch(() => {});
  async function namePending() {
    try {
      const np = await rpc("name_pending"); if (!np || !np.pending) return;
      try { adsSignup(); } catch (x) {}
      modal(`<div class="pickn"><div style="font-size:46px">🏁</div><h2>Choisissez votre pseudo</h2><p>C'est le nom que les autres pilotes verront. Vous ne pourrez plus le changer gratuitement ensuite.</p>
        <div class="stack"><input class="input" id="pnu" maxlength="20" value="${esc(np.name || "")}" autocomplete="username"><div class="err" id="pne"></div><button class="btn green block" data-act="pickname">C'est parti</button></div></div>`, true);
      const ov = document.querySelector("#layer .overlay"); if (ov) ov.dataset.act = "";
    } catch (x) {}
  }
  async function boot() {
    const m = location.hash.match(/^#invite-([A-Za-z0-9_.-]{3,20})$/);
    if (m) { try { sessionStorage.setItem("paddock-invite", m[1]); } catch (e) {} }
    // retour du lien « mot de passe oublié » ou de confirmation d'e-mail
    const h = new URLSearchParams(location.hash.replace(/^#/, ""));
    if (h.get("access_token")) {
      setSess({ access_token: h.get("access_token"), refresh_token: h.get("refresh_token"), expires_in: +h.get("expires_in") || 3600 });
      history.replaceState(null, "", location.pathname);
      if (h.get("type") === "recovery") setTimeout(() => modal(`<h2>Nouveau mot de passe</h2><div class="stack"><input class="input" id="npw" type="password" placeholder="8 caractères minimum" autocomplete="new-password"><button class="btn green block" data-act="newpw">Enregistrer</button></div>`, 1), 400);
    }
    if (!SB || !KEY) {
      window.__booted = true;
      $("#app").innerHTML = `<div class="panel empty" style="margin-top:40px"><b>Configuration manquante</b>Renseignez l'adresse et la clé publique Supabase dans le fichier config.js.</div>`; return;
    }
    S = null;
    if (sess) { try { await sync(); } catch (e) { if (!sess || !offlineBoot()) { if (!sess) S = null; } } }
    render(); if (S && S.user && !window.OFFLINE) freqLoad();
    if (S && S.user && !window.OFFLINE) { const t = nyNow(); if (t >= NY_CD - 864e5 && t < NY_GIFT_B + 864e5 * 7) rpc("get_ny_state").then(r => { S.ny = r || {}; render(true); }).catch(() => {}); rpc("get_xmas_ed").then(r => { xmasSet(r); render(true); }).catch(() => {}); window.PROTOLOAD = () => rpc("get_proto").then(r => { if (r) { const prev = S.proto && S.proto.mine ? S.proto.mine.length : null; S.proto = r; if (prev != null && r.mine.length > prev) { const x = r.mine[r.mine.length - 1]; toast(`Prototype N° ${x[1]}/100 : ${CARS[x[0]] ? CARS[x[0]].n : ""} !`); try { jingle(); } catch (e) {} } if (!burst && U.view !== "reveal") render(true); } }).catch(() => {}); PROTOLOAD(); rpc("get_vsig").then(r => { if (r) { S.vsig = r; render(true); } }).catch(() => {}); window.WRAPSEEN = () => rpc("mark_wrap").catch(() => {}); window.LGEV = k => rpc("lg_event", { kind: k }).then(r => { if (r && r.pts && S.lg) { S.lg.pts += r.pts; } }).catch(() => {}); LGEV("login"); window.LGLOAD = () => rpc("get_lg").then(r => { if (r) { S.lg = r; render(true); } }).catch(() => {}); LGLOAD(); window.SHOPLOAD = () => rpc("get_shop").then(r => { S.shop = r; render(true); }).catch(() => {}); SHOPLOAD(); window.AUCTLOAD = () => rpc("get_eve_auction").then(r => { if (!r) return; S.auctSkew = r.now - Date.now(); S.auct = r; const m = document.querySelector("#layer .tdym[data-k='auct']"); if (m) { const b = document.getElementById("aucbest"), w = document.getElementById("aucwho"); if (b && auctPhase(r) === "live" && document.getElementById("aucin")) { b.textContent = r.best ? fmt(r.best) : "—"; w.textContent = r.best ? (r.mine ? "Vous êtes en tête" : r.who || "") : ""; const q = document.getElementById("aucq"); if (q) q.innerHTML = [0, 100, 500].map(x => `<button class="chip" data-act="aucbid" data-v="${r.min + x}">${coinIc}${fmt(r.min + x)}</button>`).join(""); const inp = document.getElementById("aucin"); if (inp && +inp.value < r.min) inp.value = r.min; } else openTdy("auct"); } if (U.view === "market" || !m) render(true); }).catch(() => {}); AUCTLOAD(); setInterval(() => { const a = S && S.auct; if (!a || document.hidden) return; const ph = auctPhase(a), t = Date.now() + (S.auctSkew || 0); const open = document.querySelector("#layer .tdym[data-k='auct']"); if (ph === "live" && (open || U.view === "market")) AUCTLOAD(); else if (ph === "soon" && a.starts - t < 1500) AUCTLOAD(); else if (ph === "live" && t >= a.ends) AUCTLOAD(); }, 3000); setInterval(() => { if (S && S.shop && S.shop.day !== new Date().toLocaleDateString("sv", { timeZone: "Europe/Paris" })) { SHOPLOAD(); AUCTLOAD(); } }, 60000); rpc("get_cosm", { name: S.user.name }).then(async r => { if (!r.w26) { try { if (await rpc("wrap_gift_state")) { r.w26 = true; WRAPSEEN(); } } catch (e) {} } S.cosm = { f: r.f || null, ps: r.ps || null, gf: r.gf || null, gl: r.gl || null, vb: r.vb || null, hb: r.hb || "", w26: !!r.w26, nc: r.nc || null, st: r.st || null }; if (window.v6nst) window.v6nst(); render(true); }).catch(() => {}); window.xpkFetch = () => rpc("get_xmas_pack").then(r => { S.xpk = !!(r && r.got); }).catch(() => { setTimeout(() => { xpkAsked = 0; }, 60000); }); window.xpkClaim = async () => { const r = await rpc("claim_xmas_pack"); S.xpk = true; try { xmasSet(await rpc("get_xmas_ed")); } catch (e) {} try { await after(); } catch (e) {} return r; }; if (t >= NY_AT) rpc("get_year_champs").then(r => { U.champs = r || []; render(true); }).catch(() => {}); }
    window.__booted = true; if (window.paddockReady) window.paddockReady();   // l'écran de chargement reste jusqu'ici : plus de page de connexion qui clignote
    if (S && S.user) namePending();
    const pm = location.hash.match(/^#profil-(.+)$/);
    if (pm) {
      const who = decodeURIComponent(pm[1]); history.replaceState(null, "", location.pathname);
      if (S && S.user) setTimeout(() => openProfile(who), 300);
      else {
        try {
          const pr = await http("POST", "/rest/v1/rpc/get_public_profile", { name: who }); if (pr) { try { pr.cosm = await http("POST", "/rest/v1/rpc/get_cosm", { name: who }); } catch (e) {} }
          if (pr) { $("#app").innerHTML = publicProfileHTML(pr); window.scrollTo(0, 0); }
          else toast("Ce joueur n'existe pas ou n'est plus sur Paddock.");
        } catch (x) { toast(x.message); }
      }
    }
    if (location.hash === "#paiement-ok") { history.replaceState(null, "", location.pathname); setTimeout(() => toast("Paiement reçu, merci ! Votre achat arrive dans quelques secondes."), 300); setTimeout(() => sync().then(() => render(true)).catch(() => {}), 4000); }
    else if (location.hash === "#paiement-annule") { history.replaceState(null, "", location.pathname); setTimeout(() => toast("Paiement annulé. Aucun montant n'a été débité."), 300); }
    setInterval(() => { if (S && S.user) tick(); }, 1000);
  }
  window.V6API = { rpc, sync, after, packOrder, go: _go, absorb, act };
  boot().then(() => playInit());
  if ("serviceWorker" in navigator && /^https:/.test(location.protocol)) navigator.serviceWorker.register("sw.js").catch(() => {});
})();
