/* Paddock — mise à jour de janvier 2027 : mini-profil, statut, QR de parrainage, départements, sondages et défis d'écuries,
   ticket du jour, boutique de style, cagnotte, variantes de cartes, séries d'évolution, événements datés. */
(function () {
  "use strict";
  if (typeof V === "undefined" || typeof OA === "undefined") return;
  const API = () => window.V6API || null;
  const ON = () => !!(window.ONLINE && API());
  const R = (fn, a) => API().rpc(fn, a);
  const $ = s => document.querySelector(s);
  const me = () => (S && S.user && S.user.name) || "";
  const rr = () => { try { render(true); } catch (e) {} };
  const syncR = () => { try { API().sync().then(rr).catch(() => {}); } catch (e) {} };

  const css = `
.mpop{position:fixed;z-index:9700;left:50%;top:50%;transform:translate(-50%,-50%) scale(.9);opacity:0;transition:transform .2s,opacity .2s;width:min(300px,88vw);background:var(--bg,#0d0d10);border:1px solid var(--line,#26262b);border-radius:20px;padding:18px 16px 14px;text-align:center;box-shadow:0 20px 60px rgba(0,0,0,.6)}
.mpop.on{transform:translate(-50%,-50%) scale(1);opacity:1}.mpbg{position:fixed;inset:0;z-index:9699;background:rgba(0,0,0,.6)}
.mpop .av{width:64px;height:64px;margin:0 auto 8px;font-size:26px}.mpop .mpn{font-size:17px;font-weight:800;display:flex;justify-content:center}.mpop .mpl{color:var(--muted);font-size:13px;margin:4px 0 10px}
.mpst{margin:6px auto 0;font-size:13px;color:var(--text);background:var(--panel2,rgba(255,255,255,.05));border:1px solid var(--line,#26262b);border-radius:12px;padding:7px 10px;max-width:340px;overflow-wrap:anywhere}
.mpst button{background:none;border:0;color:var(--gold,#cfb27a);font-weight:700;margin-left:4px;cursor:pointer}
.sttl{display:inline-block;margin:6px auto 0;padding:4px 12px;border-radius:99px;font-size:12px;font-weight:800;letter-spacing:.04em;color:#fff;background:linear-gradient(135deg,#334155,#0f172a);border:1px solid rgba(255,255,255,.18)}
.sttl.t-legende{background:linear-gradient(135deg,#f59e0b,#b45309)}.sttl.t-vitesse{background:linear-gradient(135deg,#ef4444,#7f1d1d)}.sttl.t-fou{background:linear-gradient(135deg,#8b5cf6,#4c1d95)}.sttl.t-drift{background:linear-gradient(135deg,#06b6d4,#164e63)}
.evpill{display:inline-block;margin:6px 4px 0;padding:3px 10px;border-radius:99px;font-size:12px;font-weight:700;background:rgba(56,189,248,.12);color:#7dd3fc;border:1px solid rgba(56,189,248,.35)}
.pf3:has(.sfr-neon) .pf3av,.pfid:has(.sfr-neon) .av{box-shadow:0 0 0 3px #22d3ee,0 0 18px 4px rgba(34,211,238,.55)}
.pf3:has(.sfr-carbone) .pf3av,.pfid:has(.sfr-carbone) .av{box-shadow:0 0 0 4px #1f2937,0 0 0 6px #4b5563}
.pf3:has(.sfr-orrose) .pf3av,.pfid:has(.sfr-orrose) .av{box-shadow:0 0 0 4px #f4b6a6,0 0 16px 2px rgba(244,182,166,.5)}
.pf3:has(.sfr-arc) .pf3av,.pfid:has(.sfr-arc) .av{box-shadow:0 0 0 4px #a855f7,0 0 0 7px #22d3ee,0 0 20px 4px rgba(236,72,153,.5)}
.qrbox{display:grid;justify-items:center;gap:10px}.qrbox img{width:min(240px,70vw);height:auto;image-rendering:pixelated;background:#fff;padding:12px;border-radius:14px}
.dptab{width:100%;border-collapse:collapse;font-size:14px}.dptab td{padding:8px 6px;border-bottom:1px solid var(--line,#26262b)}.dptab td:first-child{width:34px;color:var(--muted);font-weight:800}.dptab td:last-child{text-align:right;white-space:nowrap}.dptab tr.me td{color:var(--gold,#cfb27a);font-weight:800}
.gpoll{border:1px solid var(--line,#26262b);border-radius:14px;padding:12px;background:var(--panel2,rgba(255,255,255,.03))}.gpoll b.q{display:block;font-size:15px;margin-bottom:8px}
.gpo{position:relative;display:flex;justify-content:space-between;gap:8px;width:100%;text-align:left;padding:9px 11px;margin-top:6px;border-radius:10px;border:1px solid var(--line,#26262b);background:transparent;color:var(--text);overflow:hidden;cursor:pointer;font:inherit}
.gpo i{position:absolute;inset:0 auto 0 0;background:rgba(207,178,122,.18);z-index:0}.gpo span,.gpo em{position:relative;z-index:1;font-style:normal}.gpo.on{border-color:var(--gold,#cfb27a)}.gpo em{color:var(--muted);font-size:13px}
.gcre{display:inline-flex;align-items:center;gap:4px;padding:3px 9px;border-radius:99px;font-size:12px;font-weight:800;color:#fff;background:linear-gradient(135deg,#a855f7,#ec4899)}
.dbrow{display:grid;grid-template-columns:1fr auto 1fr;gap:8px;align-items:center;padding:10px;border:1px solid var(--line,#26262b);border-radius:12px;font-size:14px}.dbrow b{overflow-wrap:anywhere}.dbrow .vs{color:var(--muted);font-size:12px;text-align:center}.dbrow .r{text-align:right}.dbrow .win{color:var(--gold,#cfb27a)}
.tkban{display:flex;align-items:center;gap:12px;width:100%;margin:0 0 12px;padding:12px 14px;border-radius:16px;border:1px solid rgba(250,204,21,.55);background:linear-gradient(135deg,rgba(250,204,21,.18),rgba(236,72,153,.1));color:var(--text);font:inherit;text-align:left;cursor:pointer}
.tkban b{display:block;font-size:15px}.tkban small{color:var(--muted)}.tkban .e{font-size:28px}
.tkcard{position:relative;width:min(280px,80vw);height:150px;margin:6px auto;border-radius:16px;overflow:hidden;background:linear-gradient(135deg,#fde68a,#f59e0b);display:grid;place-items:center;color:#1c1206;font-weight:900;font-size:26px}
.tkcard canvas{position:absolute;inset:0;width:100%;height:100%;touch-action:none;cursor:pointer}
.stgrid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.stit{display:grid;gap:6px;justify-items:center;padding:12px 8px;border:1px solid var(--line,#26262b);border-radius:14px;text-align:center;min-width:0}.stit small{color:var(--muted)}
.stfr{width:46px;height:46px;border-radius:50%;background:var(--panel2,#222)}.stfr.f-neon{box-shadow:0 0 0 3px #22d3ee,0 0 14px 3px rgba(34,211,238,.55)}.stfr.f-carbone{box-shadow:0 0 0 4px #1f2937,0 0 0 6px #4b5563}.stfr.f-orrose{box-shadow:0 0 0 4px #f4b6a6,0 0 12px 2px rgba(244,182,166,.5)}.stfr.f-arc{box-shadow:0 0 0 4px #a855f7,0 0 0 7px #22d3ee,0 0 16px 3px rgba(236,72,153,.5)}
.card.v-arc{border-color:transparent!important;background-clip:padding-box;box-shadow:0 0 0 2px #f43f5e,0 0 0 4px #f59e0b,0 0 0 6px #22c55e,0 0 0 8px #3b82f6,0 0 18px 6px rgba(168,85,247,.45)!important}
.card.v-arc::after{content:"";position:absolute;inset:0;border-radius:inherit;pointer-events:none;background:linear-gradient(115deg,transparent 20%,rgba(255,0,128,.18),rgba(255,200,0,.18),rgba(0,255,160,.18),rgba(0,160,255,.18),transparent 80%);background-size:250% 100%;animation:varc 3s linear infinite;z-index:4}
@keyframes varc{to{background-position:-250% 0}}
.card.v-anim::after{content:"";position:absolute;inset:0;border-radius:inherit;pointer-events:none;z-index:4;background:repeating-linear-gradient(100deg,transparent 0 22px,rgba(255,255,255,.22) 22px 24px,transparent 24px 60px);background-size:200% 100%;animation:vanim .6s linear infinite;mix-blend-mode:screen}
@keyframes vanim{to{background-position:-120px 0}}
.card.v-pluie::after{content:"";position:absolute;inset:0;border-radius:inherit;pointer-events:none;z-index:4;background:repeating-linear-gradient(105deg,transparent 0 9px,rgba(180,210,255,.35) 9px 10px,transparent 10px 18px);background-size:100% 60px;animation:vpl .5s linear infinite;opacity:.8}
@keyframes vpl{to{background-position:0 60px}}
.card.v-neige::after{content:"";position:absolute;inset:0;border-radius:inherit;pointer-events:none;z-index:4;background-image:radial-gradient(2px 2px at 20% 30%,#fff 50%,transparent 51%),radial-gradient(2px 2px at 60% 10%,#fff 50%,transparent 51%),radial-gradient(3px 3px at 80% 60%,#fff 50%,transparent 51%),radial-gradient(2px 2px at 35% 75%,#fff 50%,transparent 51%),radial-gradient(2px 2px at 90% 20%,#fff 50%,transparent 51%);background-size:100% 100%;animation:vsn 4s linear infinite;opacity:.9}
@keyframes vsn{from{background-position:0 -200px}to{background-position:0 200px}}
@media (prefers-reduced-motion:reduce){.card.v-arc::after,.card.v-anim::after,.card.v-pluie::after,.card.v-neige::after{animation:none}}
.vtag{position:absolute;right:6px;top:6px;z-index:5;padding:2px 7px;border-radius:8px;font-size:10px;font-weight:800;background:rgba(0,0,0,.65);color:#fff}
.evhid{position:fixed;z-index:9500;font-size:34px;line-height:1;cursor:pointer;filter:drop-shadow(0 3px 6px rgba(0,0,0,.5));animation:evbob 1.6s ease-in-out infinite;background:none;border:0;padding:6px}
@keyframes evbob{50%{transform:translateY(-6px) rotate(-8deg)}}
.evban{display:flex;gap:10px;align-items:center;width:100%;margin:0 0 12px;padding:11px 14px;border-radius:16px;border:1px solid rgba(56,189,248,.45);background:rgba(56,189,248,.1);font-size:14px}.evban .e{font-size:26px}
`;
  { const st = document.createElement("style"); st.textContent = css; document.head.appendChild(st); }

  // ---------- données chargées à la demande ----------
  U.stat = U.stat || {}; U.styl = U.styl || {}; U.evc = U.evc || {};
  const loadOnce = (cache, key, fn, args) => { if (!ON() || key in cache) return; cache[key] = null; R(fn, args).then(r => { cache[key] = r == null ? false : r; rr(); }).catch(() => { cache[key] = false; }); };
  let ccNamesP = null, ccNamesT = 0;
  const creators = () => { if (ON() && Date.now() - ccNamesT > 600000) { ccNamesT = Date.now(); R("creator_names").then(r => { ccNamesP = new Set(Array.isArray(r) ? r : []); rr(); }).catch(() => {}); } return ccNamesP || new Set(); };

  // ---------- 54. boutique de style ----------
  const STY = [
    ["t-nuit", "title", "Pilote de nuit", 500], ["t-drift", "title", "Roi du drift", 800], ["t-fou", "title", "Collectionneur fou", 1200], ["t-vitesse", "title", "Fou de vitesse", 1500], ["t-legende", "title", "Légende vivante", 3000],
    ["f-neon", "frame", "Cadre Néon", 600], ["f-carbone", "frame", "Cadre Carbone", 900], ["f-orrose", "frame", "Cadre Or rose", 1500], ["f-arc", "frame", "Cadre Arc-en-ciel", 2500]];
  const styN = k => (STY.find(x => x[0] === k) || [])[2] || "";
  const myStyle = () => { if (ON() && U.mysty === undefined) { U.mysty = null; R("style_mine").then(r => { U.mysty = r || { owned: [] }; rr(); }).catch(() => { U.mysty = { owned: [] }; }); } return U.mysty || { owned: [] }; };
  const styleOf = n => n === me() ? myStyle() : (loadOnce(U.styl, n, "style_of", { name: n }), U.styl[n] || {});

  // ---------- 45 + 54 + 80 : sous le pseudo du profil ----------
  const oChamps = window.champsRibbon;
  if (typeof oChamps === "function") window.champsRibbon = function (n) {
    let h = oChamps.apply(this, arguments);
    if (!ON() || !n) return h;
    const st = styleOf(n), mine = n === me();
    if (st && st.title) h = `<div><span class="sttl ${esc(st.title)}">${esc(styN(st.title))}</span></div>` + h;
    if (st && st.frame) h += `<i class="sfr sfr-${esc(st.frame.replace(/^f-/, ""))}" hidden></i>`;
    if (mine) { if (U.mystat === undefined) { U.mystat = null; R("get_status", { name: n }).then(r => { U.mystat = r || ""; rr(); }).catch(() => { U.mystat = ""; }); } }
    else loadOnce(U.stat, n, "get_status", { name: n });
    const s = mine ? U.mystat : U.stat[n];
    if (s) h += `<div class="mpst">🔎 ${esc(s)}${mine ? `<button data-act="stedit">Modifier</button>` : ""}</div>`;
    else if (mine && U.mystat === "") h += `<div class="mpst" style="color:var(--muted)">🔎 Ajoute ton statut « je cherche… »<button data-act="stedit">Ajouter</button></div>`;
    if (mine) { if (U.myev === undefined) { U.myev = null; R("my_dated_events").then(r => { U.myev = Array.isArray(r) ? r : []; rr(); }).catch(() => { U.myev = []; }); } }
    else loadOnce(U.evc, n, "dated_event_count", { name: n });
    const ne = mine ? (U.myev || []).length : (U.evc[n] || 0);
    if (ne) h += `<span class="evpill">🎟️ ${ne} événement${ne > 1 ? "s" : ""} trouvé${ne > 1 ? "s" : ""}</span>`;
    return h;
  };

  // ---------- 44. mini-profil par appui long sur un pseudo ----------
  const closePop = () => { document.querySelectorAll(".mpop,.mpbg").forEach(e => e.remove()); };
  function miniProfile(n) {
    closePop(); if (!n) return;
    const a = A(n), isMe = n === me(), lv = isMe ? myLevel().lv : a.lv;
    loadOnce(U.stat, n, "get_status", { name: n });
    const st = isMe ? U.mystat : U.stat[n], sty = styleOf(n);
    const bg = document.createElement("div"); bg.className = "mpbg"; bg.onclick = closePop;
    const d = document.createElement("div"); d.className = "mpop"; d.setAttribute("role", "dialog");
    d.innerHTML = `<div class="av" style="background:${avColor(n)}">${avInner(n)}</div><div class="mpn">${nm(n)}</div>${sty && sty.title ? `<div><span class="sttl ${esc(sty.title)}">${esc(styN(sty.title))}</span></div>` : ""}<div class="mpl">${lv ? `Niveau ${lv}` : ""}${a.vip ? " · Pro 💎" : ""}${creators().has(n) ? " · Créateur 🎬" : ""}</div>${st ? `<div class="mpst">🔎 ${esc(st)}</div>` : ""}<div class="row" style="gap:8px;margin-top:12px"><button class="btn ghost grow" data-mpclose="1">Fermer</button><button class="btn green grow" data-mpprof="${esc(n)}">Voir le profil</button></div>`;
    d.querySelector("[data-mpclose]").onclick = closePop;
    d.querySelector("[data-mpprof]").onclick = () => { closePop(); try { openProfile(n); } catch (e) {} };
    document.body.append(bg, d); requestAnimationFrame(() => d.classList.add("on"));
    try { navigator.vibrate && navigator.vibrate(12); } catch (e) {}
  }
  {
    let t = null, sx = 0, sy = 0, fired = false;
    const target = e => e.target && e.target.closest && e.target.closest(".nm[data-name]");
    document.addEventListener("touchstart", e => { const el = target(e); if (!el || el.closest(".mpop")) return; fired = false; const p = e.touches[0]; sx = p.clientX; sy = p.clientY; clearTimeout(t); t = setTimeout(() => { fired = true; miniProfile(el.dataset.name); }, 480); }, { passive: true });
    document.addEventListener("touchmove", e => { const p = e.touches[0]; if (Math.abs(p.clientX - sx) > 10 || Math.abs(p.clientY - sy) > 10) clearTimeout(t); }, { passive: true });
    document.addEventListener("touchend", e => { clearTimeout(t); if (fired) { e.preventDefault(); e.stopPropagation(); fired = false; } }, true);
    document.addEventListener("click", e => { if (fired) { e.preventDefault(); e.stopPropagation(); fired = false; } }, true);
    document.addEventListener("contextmenu", e => { const el = target(e); if (!el || el.closest(".mpop")) return; e.preventDefault(); miniProfile(el.dataset.name); });
  }

  // ---------- 92. QR code du lien de parrainage ----------
  let qrP = null;
  const qrLib = () => qrP || (qrP = new Promise((ok, ko) => { if (window.qrcode) return ok(); const s = document.createElement("script"); s.src = "qr.js?v=1"; s.onload = ok; s.onerror = ko; document.head.appendChild(s); }));
  new MutationObserver(() => {
    const i = document.getElementById("icode"); if (!i || document.getElementById("qrbtn")) return;
    const row = i.closest(".row"); if (!row) return;
    const b = document.createElement("button"); b.id = "qrbtn"; b.className = "btn ghost block"; b.style.marginTop = "8px"; b.dataset.act = "refqr"; b.textContent = "▦ Mon QR code d'invitation";
    row.insertAdjacentElement("afterend", b);
  }).observe(document.documentElement, { childList: true, subtree: true });

  // ---------- 97. classement des départements ----------
  const DEPN = {}; try { (Array.isArray(DEPS) ? DEPS : String(DEPS).split("|").map(x => [x.slice(0, x.indexOf(" ")), x.slice(x.indexOf(" ") + 1)])).forEach(([c, n]) => { DEPN[c] = n; }); } catch (e) {}
  const oRank = V.ranking;
  if (typeof oRank === "function") V.ranking = function () { const h = oRank.apply(this, arguments); return ON() ? `<button class="btn ghost block" data-act="deprank" style="margin-bottom:12px">🗺️ Classement des départements</button>` + h : h; };

  // ---------- écuries : 41 sondages, 46 écurie de créateur, 47 tableau des défis, 58 cagnotte ----------
  const pollsHTML = () => {
    if (U.gpolls === undefined) { U.gpolls = null; R("gpoll_list").then(r => { U.gpolls = Array.isArray(r) ? r : []; rr(); }).catch(() => { U.gpolls = []; }); }
    const L = U.gpolls || [];
    const one = p => { const tot = (p.n || []).reduce((a, b) => a + b, 0), voted = p.mine != null || !p.on;
      return `<div class="gpoll"><b class="q">📊 ${esc(p.q)}</b>${p.opts.map((o, i) => { const c = (p.n || [])[i] || 0, pc = tot ? Math.round(c * 100 / tot) : 0; return `<button class="gpo${p.mine === i ? " on" : ""}" data-act="gpvote" data-p="${p.id}" data-o="${i}" ${p.on ? "" : "disabled"}>${voted ? `<i style="width:${pc}%"></i>` : ""}<span>${esc(o)}</span>${voted ? `<em>${pc} % · ${c}</em>` : ""}</button>`; }).join("")}<div class="fine" style="text-align:left;margin:8px 0 0">${esc(p.by || "?")} · ${tot} vote${tot > 1 ? "s" : ""} · ${p.on ? "se termine " + new Date(p.ends).toLocaleString("fr-FR", { weekday: "long", hour: "2-digit", minute: "2-digit" }) : "terminé"}</div></div>`; };
    return `<div class="panel stack"><div class="headrow"><b>📊 Sondages</b><button class="btn ghost" style="padding:6px 12px" data-act="gpnew">＋ Nouveau</button></div>${L.length ? L.map(one).join("") : `<div class="fine" style="text-align:left;margin:0">Aucun sondage. Lance le premier pour décider ensemble !</div>`}</div>`;
  };
  const oGuild = V.guild;
  if (typeof oGuild === "function") V.guild = function () {
    let h = oGuild.apply(this, arguments);
    try {
      if (!ON() || !S.guild) return h;
      const tab = U.gtab || "g", sub = U.gsub || "home";
      if (S.guild.owner && creators().has(S.guild.owner)) h = h.replace('<div class="gpgs">', `<div style="margin-top:6px"><span class="gcre">🎬 Écurie de créateur · ${esc(S.guild.owner)}</span></div><div class="gpgs">`);
      if (tab === "g" && sub === "home" && h.includes('<div class="gbody">')) {
        const own = S.guild.owner === me(), staff = own || (U.gmore && U.gmore.staff);
        const chestBtn = staff ? `<div class="panel stack"><b>🎁 Cagnotte</b><div class="fine" style="text-align:left;margin:0">Avec le coffre de l'écurie, offre un paquet à chaque pilote (100 pistons par pilote, soit ${S.guild.members.length * 100} pistons).</div><button class="btn green block" data-act="gchestpk">Offrir un paquet à tous</button></div>` : "";
        h = h.replace('<div class="gbody">', '<div class="gbody">' + pollsHTML() + chestBtn);
      }
      if (tab === "g" && sub === "war" && h.includes('<div class="gbody">')) h = h.replace('<div class="gbody">', '<div class="gbody"><button class="btn ghost block" data-act="gdboard" style="margin-bottom:12px">📋 Tableau des défis entre écuries</button>');
    } catch (e) {}
    return h;
  };
  // Toutes les écuries : badge créateur
  { const oCard = window.gCardHTML; if (typeof oCard === "function") window.gCardHTML = function (r) { const h = oCard.apply(this, arguments); return r && r.owner && creators().has(r.owner) ? h.replace("</b>", " 🎬</b>") : h; }; }

  // ---------- 51. ticket à gratter du jour ----------
  const tkLoad = () => { if (!ON()) return; const d = new Date().toLocaleDateString("fr-CA", { timeZone: "Europe/Paris" }); if (U.tkDay === d) return; U.tkDay = d; U.tkDone = null; R("scratch_state").then(r => { U.tkDone = !!(r && r.done); rr(); }).catch(() => { U.tkDone = true; }); };
  // ---------- 61 à 69. événements datés ----------
  const EVS = [
    { k: "epiphanie-2027", d1: "2027-01-06", d2: "2027-01-06", e: "👑", n: "Épiphanie", t: "Une fève est cachée quelque part dans le jeu. Trouve-la pour gagner 3 paquets !" },
    { k: "chandeleur-2027", d1: "2027-02-02", d2: "2027-02-02", e: "🥞", n: "Chandeleur", t: "Une crêpe s'est glissée dans le jeu. Trouve-la pour gagner 3 paquets !" },
    { k: "avril-2027", d1: "2027-04-01", d2: "2027-04-01", e: "🐟", n: "Poisson d'avril", t: "Un poisson se cache dans le jeu. Attrape-le pour gagner 3 paquets !" },
    { k: "peres-2027", d1: "2027-06-20", d2: "2027-06-20", e: "👔", n: "Fête des pères", t: "La cravate de papa traîne dans le jeu. Trouve-la pour gagner 3 paquets !" },
    { k: "tdf", d1: "2027-07-03", d2: "2027-07-25", e: "🚴", n: "Tour de France", t: "Chaque jour du Tour, un cycliste passe dans le jeu. Attrape-le pour gagner 1 paquet par étape !", daily: 1 },
    { k: "rentree-2027", d1: "2027-09-01", d2: "2027-09-03", e: "🎒", n: "Rentrée", t: "Un cartable a été oublié dans le jeu. Trouve-le pour gagner 3 paquets !" },
    { k: "sansvoiture-2027", d1: "2027-09-22", d2: "2027-09-22", e: "🚲", n: "Journée sans voiture", t: "Un vélo se balade dans le jeu. Trouve-le pour gagner 3 paquets !" }];
  const today = () => new Date().toLocaleDateString("fr-CA", { timeZone: "Europe/Paris" });
  const evNow = () => { const d = today(); const e = EVS.find(x => d >= x.d1 && d <= x.d2); return e ? Object.assign({}, e, { key: e.daily ? "tdf-" + d : e.k }) : null; };
  const myEv = () => { if (ON() && U.myev === undefined) { U.myev = null; R("my_dated_events").then(r => { U.myev = Array.isArray(r) ? r : []; rr(); }).catch(() => { U.myev = []; }); } return U.myev; };
  const evTodo = () => { const e = evNow(), m = myEv(); return e && Array.isArray(m) && !m.includes(e.key) ? e : null; };
  const EVVIEWS = ["collection", "market", "profile", "trade", "guild", "all", "shop"];
  let evSpot = null;
  function evPlace() {
    const e = evTodo(); const old = document.querySelector(".evhid");
    if (!e) { if (old) old.remove(); return; }
    if (!evSpot) { let h = 0; for (const c of me() + e.key) h = (h * 31 + c.charCodeAt(0)) >>> 0; evSpot = { v: EVVIEWS[h % EVVIEWS.length], x: 12 + (h >> 4) % 70, y: 22 + (h >> 9) % 55 }; }
    const on = U.view === evSpot.v && !document.querySelector(".overlay");
    if (!on) { if (old) old.remove(); return; }
    if (old) return;
    const b = document.createElement("button"); b.className = "evhid"; b.dataset.act = "evfind"; b.textContent = e.e; b.setAttribute("aria-label", e.n);
    b.style.left = evSpot.x + "vw"; b.style.top = evSpot.y + "vh"; document.body.appendChild(b);
  }
  setInterval(() => { try { if (ON() && S && S.user) evPlace(); } catch (e) {} }, 1200);
  const evHint = () => { const e = evTodo(); if (!e || !evSpot) return ""; const where = { collection: "Collection", market: "Marché", profile: "Profil", trade: "Échanges", guild: "Écuries", all: "Catalogue", shop: "Boutique" }[evSpot.v] || ""; return `<div class="evban"><span class="e">${e.e}</span><div><b>${esc(e.n)}</b><div style="color:var(--muted);font-size:13px">${esc(e.t)}${where ? ` Indice : regarde du côté de la page ${where}.` : ""}</div></div></div>`; };

  const oPacks = V.packs;
  if (typeof oPacks === "function") V.packs = function () {
    const h = oPacks.apply(this, arguments);
    if (!ON()) return h;
    tkLoad(); if (!evSpot && evTodo()) evPlace();
    const tk = U.tkDone === false ? `<button class="tkban" data-act="tkopen"><span class="e">🎟️</span><span><b>Ton ticket du jour est prêt !</b><small>Gratte-le gratuitement : pistons ou paquets à gagner.</small></span></button>` : "";
    return evHint() + tk + h;
  };

  // ---------- 21, 22, 24. variantes de cartes ----------
  const VARN = { arc: "🌈 Arc-en-ciel", anim: "⚡ Animée", pluie: "🌧️ Pluie", neige: "❄️ Neige" };
  let varT = 0;
  const varLoad = force => { if (!ON() || (!force && Date.now() - varT < 60000)) return; varT = Date.now(); R("my_variants").then(r => { const old = U.vars || null, nv = r && typeof r === "object" ? r : {}; U.vars = nv; if (old) { for (const id in nv) for (const k of nv[id]) if (!(old[id] || []).includes(k) && CARS[id]) toast(`Variante ${VARN[k] || k} : ${CARS[id].n} !`); } rr(); }).catch(() => {}); };
  const oCardHTML = window.cardHTML;
  if (typeof oCardHTML === "function") window.cardHTML = function (id, o) {
    const h = oCardHTML.apply(this, arguments);
    o = o || {};
    if (!ON() || !(o.count || o.own || o.big)) return h;
    varLoad(); const v = U.vars && U.vars[id]; if (!v || !v.length || !(S.col && S.col[id])) return h;
    const k = v.includes("arc") ? "arc" : v.includes("anim") ? "anim" : v.includes("pluie") ? "pluie" : "neige";
    return h.replace(/class="card(\s|")/, `class="card v-${k}$1`).replace(/<\/(div|button|a)>\s*$/, m => `<span class="vtag">${VARN[k]}${v.length > 1 ? " +" + (v.length - 1) : ""}</span>` + m);
  };

  // ---------- 25. séries d'évolution ----------
  const EVO = [
    { k: "evo-mx5", n: "MX-5, de NA à ND", e: "🌸", ids: [452, 3524, 3525, 3526, 3527], p: 5 },
    { k: "evo-z", n: "La lignée Z de Nissan", e: "⚡", ids: [428, 3508, 3509, 3183, 437, 1620, 3511], p: 6 },
    { k: "evo-supra", n: "Supra, de A60 à A90", e: "🔧", ids: [3487, 3177, 415, 416], p: 5 },
    { k: "evo-sti", n: "Impreza STI, de GC8 à GR", e: "💙", ids: [3556, 463, 3557, 3558], p: 5 },
    { k: "evo-clio", n: "La saga Clio, de I à V", e: "🇫🇷", ids: [4, 1434, 1635, 1947, 7], p: 5 },
    { k: "evo-20x", n: "Les Peugeot 20x, de 201 à 208", e: "🦁", ids: [840, 841, 35, 36, 40, 44, 46, 1929, 47], p: 7 },
    { k: "evo-vette", n: "Corvette, de C1 à C8", e: "🏁", ids: [491, 492, 3945, 1258, 1352, 3948, 1758, 493], p: 7 },
    { k: "evo-cox", n: "La Coccinelle, de 1938 à 2011", e: "🐞", ids: [91, 105, 1997], p: 4 },
    { k: "evo-500", n: "Fiat 500, de la Topolino à 2007", e: "🇮🇹", ids: [794, 239, 240], p: 4 }];
  try { if (Array.isArray(window.SERIES) || typeof SERIES !== "undefined") EVO.forEach(s => { if (CARS && s.ids.every(i => CARS[i]) && !SERIES.some(x => x.k === s.k)) SERIES.push(s); }); } catch (e) {}
  const evoCl = () => { if (ON() && U.evocl === undefined) { U.evocl = null; R("my_evo_claims").then(r => { U.evocl = Array.isArray(r) ? r : []; rr(); }).catch(() => { U.evocl = []; }); } return U.evocl || []; };
  // les séries d'évolution récupérées s'ajoutent à la liste des séries complétées (même après chaque synchro)
  const hookSer = () => { try { if (!S || typeof S !== "object") return; const d = Object.getOwnPropertyDescriptor(S, "seriesClaimed"); if (d && d.get && d.get._evo) return; let base = S.seriesClaimed; const get = function () { const a = base || (base = []); if (!ON()) return a; const e = evoCl().filter(k => !a.includes(k)); return e.length ? a.concat(e) : a; }; get._evo = 1; Object.defineProperty(S, "seriesClaimed", { get, set: v => { base = v; }, configurable: true, enumerable: true }); } catch (e) {} };
  hookSer(); setInterval(hookSer, 3000);
  const oSerclaim = OA.serclaim;
  OA.serclaim = async (el, d, e) => {
    if (!(d && d.k && /^evo-/.test(d.k)) || !ON()) return oSerclaim && oSerclaim(el, d, e);
    if (el) el.disabled = true;
    try { const n = await R("claim_evo_series", { sk: d.k }); (U.evocl = U.evocl || []).push(d.k); try { blip(880); } catch (x) {} toast(`Série complétée : +${n} paquets !`); syncR(); }
    catch (x) { toast(x.message); if (el) el.disabled = false; }
  };

  // ---------- actions ----------
  Object.assign(OA, {
    stedit: () => {
      modal(`<h2><span>Je cherche…</span><button class="x" data-act="close" aria-label="Fermer">${I.x}</button></h2><div class="stack"><div class="fine" style="text-align:left;margin:0">Dis aux autres pilotes ce que tu cherches. Ça s'affiche sur ton profil et ton mini-profil.</div><input class="input" id="stxt" maxlength="80" placeholder="Ex. des JDM des années 90, la Clio V6…" value="${esc(U.mystat || "")}" autocomplete="off"><div class="row" style="gap:8px">${U.mystat ? `<button class="btn ghost grow" data-act="stsave" data-clear="1">Retirer</button>` : ""}<button class="btn green grow" data-act="stsave">Enregistrer</button></div></div>`, 1);
    },
    stsave: async (el, d) => {
      const v = d && d.clear ? "" : (($("#stxt") || {}).value || "").trim(); el.disabled = true;
      try { const r = await R("set_status", { t: v }); U.mystat = r || ""; closeModal(); toast(r ? "Statut enregistré." : "Statut retiré."); rr(); } catch (x) { toast(x.message); el.disabled = false; }
    },
    refqr: async () => {
      const i = document.getElementById("icode"); const link = i ? i.value : "";
      if (!/^https?:/.test(link)) return toast("Ton lien d'invitation n'est pas encore prêt.");
      try { await qrLib(); } catch (x) { return toast("Impossible de créer le QR code."); }
      const q = qrcode(0, "M"); q.addData(link); q.make();
      modal(`<h2><span>QR code d'invitation</span><button class="x" data-act="close" aria-label="Fermer">${I.x}</button></h2><div class="qrbox"><img src="${q.createDataURL(8, 2)}" alt="QR code de ton lien d'invitation"><div class="fine" style="margin:0">Fais-le scanner par un ami : il arrive sur Paddock avec ton lien d'invitation. Fais une capture d'écran pour le garder.</div></div>`, 1);
    },
    deprank: async () => {
      modal(`<h2><span>Départements</span><button class="x" data-act="close" aria-label="Fermer">${I.x}</button></h2><div class="spin"></div>`, 1);
      let L = []; try { L = (await R("dept_ranking")) || []; } catch (x) { toast(x.message); }
      let mine = null; try { mine = myDep(); } catch (x) {}
      modal(`<h2><span>Départements</span><button class="x" data-act="close" aria-label="Fermer">${I.x}</button></h2><div class="fine" style="text-align:left;margin:0 0 8px">Les départements des plaques des pilotes, classés par voitures uniques cumulées.${mine ? "" : " Choisis le tien dans Profil → Personnaliser → Plaque."}</div><div style="max-height:62vh;overflow:auto"><table class="dptab">${L.map((x, i) => `<tr class="${x.d === mine ? "me" : ""}"><td>${i < 3 ? ["🥇", "🥈", "🥉"][i] : i + 1}</td><td><b>${esc(x.d)}</b> ${esc(DEPN[x.d] || "")}<br><small style="color:var(--muted)">${x.p} pilote${x.p > 1 ? "s" : ""}</small></td><td>${fmt(x.v)} voitures</td></tr>`).join("") || '<tr><td colspan="3" class="fine">Aucun département pour le moment.</td></tr>'}</table></div>`, 1);
    },
    gpnew: () => {
      modal(`<h2><span>Nouveau sondage</span><button class="x" data-act="close" aria-label="Fermer">${I.x}</button></h2><div class="stack"><input class="input" id="gpq" maxlength="120" placeholder="La question" autocomplete="off">${[1, 2, 3, 4].map(i => `<input class="input" id="gpo${i}" maxlength="40" placeholder="Réponse ${i}${i > 2 ? " (facultative)" : ""}" autocomplete="off">`).join("")}<div class="fine" style="text-align:left;margin:0">Le sondage reste ouvert 48 h pour toute l'écurie.</div><button class="btn green block" data-act="gpgo">Lancer le sondage</button></div>`, 1);
    },
    gpgo: async el => {
      const q = (($("#gpq") || {}).value || "").trim(), opts = [1, 2, 3, 4].map(i => (($("#gpo" + i) || {}).value || "").trim()).filter(Boolean);
      el.disabled = true;
      try { await R("gpoll_create", { q, opts }); closeModal(); U.gpolls = undefined; toast("Sondage lancé !"); rr(); } catch (x) { toast(x.message); el.disabled = false; }
    },
    gpvote: async (el, d) => { el.disabled = true; try { await R("gpoll_vote", { pid: +d.p, o: +d.o }); U.gpolls = undefined; rr(); } catch (x) { toast(x.message); el.disabled = false; } },
    gchestpk: async el => {
      el.disabled = true;
      try { const n = await R("guild_chest_packs"); toast(`Cadeau envoyé : 1 paquet pour ${n} pilote${n > 1 ? "s" : ""} !`); syncR(); } catch (x) { toast(x.message); el.disabled = false; }
    },
    gdboard: async () => {
      modal(`<h2><span>Défis entre écuries</span><button class="x" data-act="close" aria-label="Fermer">${I.x}</button></h2><div class="spin"></div>`, 1);
      let L = []; try { L = (await R("guild_duels_board")) || []; } catch (x) { toast(x.message); }
      const lab = x => x.status === "on" ? `⚔️ en cours · fin ${new Date(x.ends).toLocaleString("fr-FR", { weekday: "short", hour: "2-digit", minute: "2-digit" })}` : x.status === "pending" ? "⏳ en attente de réponse" : `🏆 ${esc(x.w || "égalité")}`;
      modal(`<h2><span>Défis entre écuries</span><button class="x" data-act="close" aria-label="Fermer">${I.x}</button></h2><div class="fine" style="text-align:left;margin:0 0 8px">Tous les duels en cours et ceux des 14 derniers jours. Celle qui gagne le plus d'XP en 48 h l'emporte.</div><div class="stack" style="max-height:64vh;overflow:auto">${L.map(x => `<div><div class="dbrow"><b class="${x.w === x.a ? "win" : ""}">${esc(x.a)}<br><small style="color:var(--muted)">${fmt(x.ga || 0)} XP</small></b><span class="vs">contre</span><b class="r ${x.w === x.b ? "win" : ""}">${esc(x.b)}<br><small style="color:var(--muted)">${fmt(x.gb || 0)} XP</small></b></div><div class="fine" style="margin:4px 0 0">${lab(x)}</div></div>`).join("") || '<div class="fine">Aucun défi pour le moment.</div>'}</div>`, 1);
    },
    tkopen: () => {
      modal(`<h2><span>Ticket du jour</span><button class="x" data-act="close" aria-label="Fermer">${I.x}</button></h2><div class="stack"><div class="fine" style="margin:0">Gratte la carte avec ton doigt ! Un ticket gratuit par jour.</div><div class="tkcard" id="tkc"><span id="tkr">?</span><canvas id="tkcv"></canvas></div></div>`, 1);
      const cv = $("#tkcv"); if (!cv) return;
      const r = cv.getBoundingClientRect(), dpr = window.devicePixelRatio || 1; cv.width = r.width * dpr; cv.height = r.height * dpr;
      const g = cv.getContext("2d"); g.scale(dpr, dpr); const grd = g.createLinearGradient(0, 0, r.width, r.height); grd.addColorStop(0, "#9ca3af"); grd.addColorStop(1, "#4b5563"); g.fillStyle = grd; g.fillRect(0, 0, r.width, r.height);
      g.fillStyle = "rgba(255,255,255,.85)"; g.font = "800 18px system-ui,sans-serif"; g.textAlign = "center"; g.fillText("GRATTE ICI", r.width / 2, r.height / 2 + 6);
      let asked = false, done = false, moves = 0;
      const ask = async () => { if (asked) return; asked = true; try { const x = await R("scratch_daily"); const t = x.packs ? `${x.packs} paquet${x.packs > 1 ? "s" : ""}` : `${x.coins} pistons`; const s = $("#tkr"); if (s) s.textContent = "+ " + t; U.tkRes = t; } catch (x) { const s = $("#tkr"); if (s) s.textContent = "Déjà gratté"; U.tkRes = ""; toast(x.message); } U.tkDone = true; };
      const scratch = (cx, cy) => { if (done) return; ask(); g.globalCompositeOperation = "destination-out"; g.beginPath(); g.arc(cx, cy, 20, 0, Math.PI * 2); g.fill(); if (++moves > 38) { done = true; cv.style.transition = "opacity .4s"; cv.style.opacity = "0"; setTimeout(() => { if (U.tkRes) { try { blip(990, .15); } catch (x) {} toast(`Ticket gratté : +${U.tkRes} !`); } syncR(); }, 450); } };
      const pos = e => { const b = cv.getBoundingClientRect(), p = e.touches ? e.touches[0] : e; return [p.clientX - b.left, p.clientY - b.top]; };
      let down = false;
      cv.addEventListener("pointerdown", e => { down = true; scratch(...pos(e)); });
      cv.addEventListener("pointermove", e => { if (down) scratch(...pos(e)); });
      window.addEventListener("pointerup", () => { down = false; });
    },
    stshop: () => {
      const st = myStyle(), own = st.owned || [];
      const item = ([k, slot, n, p]) => { const has = own.includes(k), on = st[slot] === k; return `<div class="stit">${slot === "title" ? `<span class="sttl ${k}">${esc(n)}</span>` : `<span class="stfr ${k}"></span><b>${esc(n)}</b>`}<small>${has ? (on ? "Équipé" : "Acheté") : fmt(p) + " pistons"}</small>${has ? `<button class="btn ${on ? "ghost" : "green"}" style="padding:6px 12px" data-act="stequip" data-k="${on ? "" : k}" data-s="${slot}">${on ? "Retirer" : "Équiper"}</button>` : `<button class="btn green" style="padding:6px 12px" data-act="stbuy" data-k="${k}" data-p="${p}">Acheter</button>`}</div>`; };
      modal(`<h2><span>Boutique de style</span><button class="x" data-act="close" aria-label="Fermer">${I.x}</button></h2><div class="stack"><div class="fine" style="text-align:left;margin:0">Des titres et des cadres de photo à afficher sur ton profil, à acheter une fois avec des pistons.</div><b>Titres</b><div class="stgrid">${STY.filter(x => x[1] === "title").map(item).join("")}</div><b>Cadres de photo</b><div class="stgrid">${STY.filter(x => x[1] === "frame").map(item).join("")}</div></div>`, 1);
    },
    stbuy: async (el, d) => {
      el.disabled = true;
      try { await R("style_buy", { k: d.k }); U.mysty = undefined; toast(`${styN(d.k)} acheté !`); syncR(); setTimeout(() => OA.stshop(), 400); } catch (x) { toast(x.message); el.disabled = false; }
    },
    stequip: async (el, d) => {
      el.disabled = true;
      try { await R("style_set", { k: d.k || "", slot: d.s }); U.mysty = undefined; toast(d.k ? "Équipé sur ton profil." : "Retiré."); myStyle(); setTimeout(() => OA.stshop(), 400); } catch (x) { toast(x.message); el.disabled = false; }
    },
    evfind: async el => {
      const e = evTodo(); if (!e) { el.remove(); return; }
      el.disabled = true;
      try { const r = await R("claim_dated_event", { ev: e.key }); el.remove(); (U.myev = U.myev || []).push(e.key); try { blip(990, .2); } catch (x) {}
        modal(`<div style="text-align:center;padding:10px 0"><div style="font-size:64px">${e.e}</div><h2 style="justify-content:center">Trouvé !</h2><p style="color:var(--muted)">${esc(e.n)} : +${r.packs} paquet${r.packs > 1 ? "s" : ""}. Tu as trouvé ${r.count} événement${r.count > 1 ? "s" : ""} en tout, ça s'affiche sur ton profil.</p><button class="btn green block" data-act="close">Super !</button></div>`, 1); syncR();
      } catch (x) { toast(x.message); el.remove(); }
    },
  });
  // Boutique : accès à la boutique de style
  const oShop = V.shop;
  if (typeof oShop === "function") V.shop = function () { const h = oShop.apply(this, arguments); return ON() ? h.replace('</div>', '</div><button class="btn ghost block" data-act="stshop" style="margin:0 0 12px">✨ Boutique de style : titres et cadres</button>') : h; };

  // après une ouverture ou une synchro, on revérifie les variantes
  setInterval(() => { if (ON() && S && S.user && (U.view === "collection" || U.view === "profile")) varLoad(); }, 20000);
})();
