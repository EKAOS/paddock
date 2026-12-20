/* Paddock — vague 6 : variantes, pays, raretés, badges, groupes, statut, Autodle flou, écuries, événements… */
(function () {
  "use strict";
  const API = () => window.V6API || null;
  const ON = () => !!(window.ONLINE && API());
  const R = (fn, a) => API().rpc(fn, a);
  const $ = s => document.querySelector(s);
  const parisD = (t) => new Date(t || now()).toLocaleDateString("sv-SE", { timeZone: "Europe/Paris" });
  const ph = (t, p) => `<div class="pagehead"><h1>${t}</h1>${p ? `<p>${p}</p>` : ""}</div>`;
  const spin = '<div class="panel"><div class="spin"></div></div>';
  window.OA = window.OA || {};
  U.v6 = U.v6 || null; U.nst = U.nst || {};

  // ---------- état serveur ----------
  let v6busy = false, v6first = true, v6last = 0, v6tm = 0;
  async function v6load(quiet) {
    if (!ON()) return;
    const wait = 2500 - (now() - v6last); if (v6busy || wait > 0) { clearTimeout(v6tm); v6tm = setTimeout(() => v6load(quiet), Math.max(400, wait)); return; }
    v6busy = true; v6last = now();
    try {
      const r = await R("get_v6");
      const old = S.var || {};
      S.var = r.var || {}; U.v6 = r;
      if (!v6first && !quiet) {
        for (const k of ["gold", "night", "sketch"]) for (const id in (S.var[k] || {})) {
          if ((S.var[k][id] || 0) > ((old[k] || {})[id] || 0) && CARS[id]) toast(`${V6TAG[k]} : ${CARS[id].n} !`);
        }
      }
      v6first = false;
      bdayCheck();
    } catch (e) {} finally { v6busy = false; }
  }
  window.v6load = v6load;

  // ---------- statuts et couleurs de pseudo ----------
  async function loadNames(names) {
    if (!ON()) return; names = [...new Set(names.filter(Boolean))].filter(n => !U.nst[n] || now() - U.nst[n].t > 120000).slice(0, 200);
    if (!names.length) return;
    try { const r = await R("get_names_cosm", { names }); names.forEach(n => { U.nst[n] = Object.assign({ t: now() }, r[n] || {}); }); return true; } catch (e) {}
  }
  window.v6nst = () => { myNst(); try { render(true); } catch (e) {} };
  async function namesFromDom() {
    if (!ON()) return; const view = U.view;
    const names = [...document.querySelectorAll(".nm[data-name]")].map(e => e.dataset.name).filter(n => n && !U.nst[n]);
    if (!names.length) return;
    const before = JSON.stringify(names.map(n => U.nst[n] || null));
    if (await loadNames(names)) { const after = JSON.stringify(names.map(n => { const x = U.nst[n] || {}; return x.nc || x.st ? [x.nc, x.st] : null; })); if (after !== JSON.stringify(names.map(() => null)) && U.view === view) render(true); }
  }
  function myNst() { const c = myCosm(); if (S && S.user) U.nst[S.user.name] = { t: now() + 9e9, nc: meVip() ? c.nc : null, st: c.st }; }

  // ---------- go : chargement des nouvelles pages ----------
  const og = window.go;
  window.go = function (v) {
    og(v);
    if (!S || !S.user) return;
    if (v === "reveal" || v === "packs") setTimeout(() => v6load(), v === "reveal" ? 400 : 0);
    if (v === "rarest") loadRarest();
    if (v === "groups") loadGroups();
    if (v === "group") groupPoll(true);
    if (v === "blurdle") loadBlur();
    if (v === "mhist") loadHist();
    if (v === "amb") loadAmb();
    if (v === "badges" && !U.v6) v6load(true);
    if (v === "friends") friendsExtra();
    if (v === "gchat") setTimeout(() => { loadNames(((U.gc || {}).msgs || []).map(m => m.u)).then(ok => { if (ok && U.view === "gchat") render(true); }); }, 1200);
    if (v === "guild") guildExtra();
    setTimeout(namesFromDom, 700);
    if (v === "gchat" && typeof gcFit === "function") { setTimeout(() => gcFit(true), 80); setTimeout(() => gcFit(true), 700); }
  };

  // ---------- accueil : bandeau pitié + zéro doublon + raccourcis ----------
  const SC_ALL = [["market", "Marché", "🛒"], ["trades", "Échanges", "🔁"], ["collection", "Collection", "🗂"], ["gchat", "Chat", "💬"], ["friends", "Amis", "👥"], ["groups", "Groupes", "👪"], ["battle", "Bataille", "⚔️"], ["blurdle", "Autodle flou", "🔍"], ["rarest", "Raretés", "💎"], ["shop", "Boutique", "🪙"], ["ranking", "Classement", "🏅"], ["guild", "Écurie", "🏁"], ["badges", "Badges", "⭐"]];
  const scGet = () => { let r; try { r = JSON.parse(localStorage.getItem("paddock-sc") || "null"); } catch (e) {} r = (r || ["market", "gchat", "collection", "blurdle"]).filter(k => SC_ALL.some(x => x[0] === k)); return r; };
  function v6strip() {
    const v = U.v6; let chips = "";
    if (v) {
      const left = Math.max(0, 400 - (v.pity || 0)), nx = 1000 - ((v.pulls || 0) % 1000);
      chips += `<button class="v6c" data-act="v6info" data-k="pity"><b>🎯 ${left}</b><span>cartes avant une légendaire garantie</span></button>`;
      chips += `<button class="v6c" data-act="v6info" data-k="gold"><b>🏆 ${nx}</b><span>cartes avant ta prochaine carte en or</span></button>`;
      chips += `<button class="v6c gold" data-act="nodup" ${v.nodup ? "disabled" : ""}><b>✨ Zéro doublon</b><span>${v.nodup ? "Déjà ouvert aujourd'hui" : "5 cartes que tu n'as pas · 1 500 P"}</span></button>`;
      if (v.million) { const p = Math.min(100, v.million.n / v.million.target * 100); chips += `<button class="v6c wide" data-act="million"><b>🌍 Objectif ${fmt(v.million.target)} paquets ${NB()}</b><span class="v6bar"><i style="width:${p.toFixed(2)}%"></i></span><span>${fmt(v.million.n)} ouverts par tous les joueurs</span></button>`; }
    }
    const sc = scGet().map(k => SC_ALL.find(x => x[0] === k)).filter(Boolean);
    return `${chips ? `<div class="v6strip">${chips}</div>` : ""}<div class="v6sc">${sc.map(x => `<button data-act="go" data-v="${x[0]}"><span>${x[2]}</span>${x[1]}</button>`).join("")}<button data-act="scedit" aria-label="Modifier les raccourcis">✎</button></div>`;
  }
  const oPacks = V.packs;
  V.packs = () => { let h = oPacks(), rb = ""; try { rb = typeof refOffBanner === "function" ? refOffBanner() : ""; } catch (e) {} if (rb && h.startsWith(rb)) h = h.slice(rb.length); else rb = ""; let i = h.indexOf('<div class="hmini">'); if (i < 0) i = h.indexOf('<div class="mgt">Autres paquets'); return i < 0 ? h + rb + v6strip() : h.slice(0, i) + (rb ? `<div style="margin:6px 0 4px">${rb}</div>` : "") + v6strip() + h.slice(i); };

  Object.assign(OA, {
    v6info: (el, d) => modal(`<h2><span>${d.k === "pity" ? "🎯 Légendaire garantie" : "🏆 Cartes en or massif"}</span><button class="x" data-act="close" aria-label="Fermer">${I.x}</button></h2><div class="stack"><div style="color:var(--muted);line-height:1.5">${d.k === "pity" ? "Si tu tires 400 cartes d'affilée sans légendaire, la suivante t'est offerte automatiquement. Le compteur repart à zéro à chaque légendaire." : "Chaque 1 000e carte que tu tires devient une carte en or massif, unique dans ta collection. Il y a aussi les cartes Esquisse ✏️ et Nuit 🌙, qui sortent au hasard (1 chance sur 150)."}</div><button class="btn ghost block" data-act="close">Compris</button></div>`, 1),
    nodup: async (el) => {
      if (!ON()) return toast("Disponible en ligne.");
      if (S.coins < 1500) return toast("Il te faut 1 500 pistons.");
      el.disabled = true;
      try { const r = await R("open_nodup"); await API().sync(); v6load(true); if (r && r.length) { U.reveal = API().packOrder(r); API().go("reveal"); } else toast("Tu as déjà toutes les voitures !"); }
      catch (x) { toast(x.message); el.disabled = false; }
    },
    million: () => { const v = U.v6 && U.v6.million; if (!v) return; const done = v.n >= v.target, got = (U.v6.gifts || []).includes("million");
      modal(`<h2><span>🌍 Objectif ${fmt(v.target)} paquets</span><button class="x" data-act="close" aria-label="Fermer">${I.x}</button></h2><div class="stack"><div style="color:var(--muted);line-height:1.5">Tous les joueurs ouvrent des paquets ensemble. Quand le compteur atteint ${fmt(v.target)}, chacun gagne <b style="color:var(--text)">35 paquets</b>.</div><div class="v6bar big"><i style="width:${Math.min(100, v.n / v.target * 100).toFixed(2)}%"></i></div><div style="text-align:center;font-weight:800">${fmt(v.n)} / ${fmt(v.target)}</div>${done ? `<button class="btn green block" data-act="gift" data-k="million" ${got ? "disabled" : ""}>${got ? "Récompense récupérée" : "Récupérer mes 35 paquets"}</button>` : ""}<button class="btn ghost block" data-act="close">Fermer</button></div>`, 1); },
    gift: async (el, d) => { try { el.disabled = true; const r = await R("claim_gift", { k: d.k }); closeModal(); await API().sync(); v6load(true); toast(`🎁 ${r.packs ? r.packs + " paquets" : ""}${r.packs && r.card != null ? " et " : ""}${r.card != null && CARS[r.card] ? CARS[r.card].n : ""} ajouté${r.packs > 1 ? "s" : ""} !`); render(true); } catch (x) { toast(x.message); el.disabled = false; } },
    scedit: () => { const cur = scGet(); modal(`<h2><span>Raccourcis de l'accueil</span><button class="x" data-act="close" aria-label="Fermer">${I.x}</button></h2><div class="stack"><div style="color:var(--muted);font-size:13px">Choisissez jusqu'à 4 raccourcis.</div><div class="v6scg">${SC_ALL.map(x => `<button class="${cur.includes(x[0]) ? "on" : ""}" data-act="sctog" data-v="${x[0]}"><span>${x[2]}</span>${x[1]}</button>`).join("")}</div><button class="btn green block" data-act="close">Terminé</button></div>`, 1); },
    sctog: (el, d) => { let c = scGet(); c = c.includes(d.v) ? c.filter(x => x !== d.v) : c.concat(d.v); if (c.length > 4) return toast("4 raccourcis maximum."); try { localStorage.setItem("paddock-sc", JSON.stringify(c)); } catch (e) {} el.classList.toggle("on"); render(true); },
  });

  // ---------- son du moteur (cartes légendaires) ----------
  let actx = null;
  function engine(hp) {
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      const t = actx.currentTime, base = 32 + Math.min(40, (hp || 300) / 25);
      const out = actx.createGain(); out.gain.setValueAtTime(0.0001, t); out.gain.exponentialRampToValueAtTime(0.5, t + 0.15); out.gain.setValueAtTime(0.5, t + 2.4); out.gain.exponentialRampToValueAtTime(0.0001, t + 3.2);
      const lp = actx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.setValueAtTime(500, t); lp.frequency.linearRampToValueAtTime(2200, t + 1.4); lp.frequency.linearRampToValueAtTime(700, t + 3);
      const ws = actx.createWaveShaper(); const cv = new Float32Array(1024); for (let i = 0; i < 1024; i++) { const x = i / 512 - 1; cv[i] = Math.tanh(3 * x); } ws.curve = cv;
      lp.connect(out); ws.connect(lp); out.connect(actx.destination);
      [1, 2, 0.5, 3].forEach((m, k) => {
        const o = actx.createOscillator(); o.type = k === 2 ? "square" : "sawtooth"; const g = actx.createGain(); g.gain.value = [0.5, 0.25, 0.35, 0.12][k];
        o.frequency.setValueAtTime(base * m, t); o.frequency.exponentialRampToValueAtTime(base * m * 3.2, t + 1.3); o.frequency.exponentialRampToValueAtTime(base * m * 1.4, t + 2.2); o.frequency.exponentialRampToValueAtTime(base * m * 2.6, t + 2.6); o.frequency.exponentialRampToValueAtTime(base * m, t + 3.1);
        const lfo = actx.createOscillator(); lfo.frequency.value = 28; const lg = actx.createGain(); lg.gain.value = base * m * 0.05; lfo.connect(lg); lg.connect(o.frequency); lfo.start(t); lfo.stop(t + 3.3);
        o.connect(g); g.connect(ws); o.start(t); o.stop(t + 3.3);
      });
      try { navigator.vibrate && navigator.vibrate([60, 40, 120, 60, 200]); } catch (e) {}
    } catch (e) {}
  }
  const oCM = window.cardModal;
  window.cardModal = function (id, mode) {
    const r = oCM.apply(this, arguments);
    try {
      const c = CARS[id]; const ov = [...document.querySelectorAll("#layer .overlay")].pop(); const box = ov && (ov.querySelector(".modal") || ov.firstElementChild);
      if (c && box && !box.querySelector(".v6eng")) {
        let h = "";
        if (c.r === "L" || c.r === "ED") h += `<button class="btn ghost v6eng" data-act="engine" data-id="${id}">🔊 Écouter le moteur</button>`;
        if (ON()) h += `<div class="v6own fine" id="v6own"></div>`;
        if (h) { const w = document.createElement("div"); w.className = "stack"; w.style.marginTop = "10px"; w.innerHTML = h; const card = box.querySelector(".card.big"); (card && card.parentElement === box ? card : box.lastElementChild).after(w);
          if (ON()) R("card_owners", { c: id }).then(n => { const e = document.getElementById("v6own"); if (e) e.textContent = n === 0 ? "Personne ne possède encore cette voiture." : n === 1 ? "1 seul joueur possède cette voiture." : `${fmt(n)} joueurs possèdent cette voiture.`; }).catch(() => {}); }
      }
    } catch (e) {}
    return r;
  };
  OA.engine = (el, d) => { const c = CARS[+d.id]; engine(c && c.hp); };

  // ---------- collection par pays ----------
  async function loadCountries() { if (!ON()) { U.ccp = offCC(); render(true); return; } try { U.ccp = await R("cc_progress"); if (U.view === "countries") render(true); } catch (e) { toast(e.message); } }
  function offCC() { const r = {}; CARS.forEach(c => { const k = BRAND_CC[c.b]; if (!k) return; r[k] = r[k] || [0, 0]; r[k][1]++; if (S.col[c.id]) r[k][0]++; }); return r; }
  V.countries = () => ph("Pays", "Collectionnez les voitures de chaque pays") + `<div class="panel" style="text-align:center;padding:28px 16px"><div style="font-size:44px">🔧</div><b style="font-family:var(--f-head);font-size:19px;display:block;margin:8px 0 4px">En maintenance</b><div class="fine">La collection par pays revient bientôt, avec de nouvelles récompenses.</div><button class="btn ghost block" style="margin-top:14px" data-act="go" data-v="collection">Voir ma collection</button></div>`;
  V.countriesOld = () => {
    const p = U.ccp; if (!p) return ph("Pays", "Collectionnez les voitures de chaque pays") + spin;
    const cl = (U.v6 && U.v6.cc) || [], TH = [25, 50, 75, 100], RW = [1, 2, 3, 10];
    const L = Object.entries(p).filter(([k]) => CC_INFO[k]).sort((a, b) => b[1][1] - a[1][1]);
    return ph(`Pays ${NB()}`, "Collectionnez les voitures de chaque pays et gagnez des paquets à 25, 50, 75 et 100 %") + `<div class="stack">${L.map(([k, [o, t]]) => { const pc = o / t * 100, I2 = CC_INFO[k];
      return `<div class="panel v6cc" style="--f1:${I2[2][0]};--f2:${I2[2][1]};--f3:${I2[2][2]}"><div class="headrow"><b style="font-size:16px">${I2[0]} ${I2[1]}</b><span style="color:var(--muted);font-size:13px">${fmt(o)} / ${fmt(t)}</span></div><div class="v6bar"><i style="width:${pc.toFixed(1)}%"></i></div><div class="v6tiers">${TH.map((th, i) => { const got = cl.includes(k + ":" + (i + 1)), ok = pc >= th; return `<button class="${got ? "got" : ok ? "ok" : ""}" data-act="ccclaim" data-k="${k}" data-t="${i + 1}" ${ok && !got ? "" : "disabled"}>${th} %<small>${got ? "✓" : "+" + RW[i] + " 📦"}</small></button>`; }).join("")}</div><button class="linkbtn" data-act="ccsee" data-k="${k}">Voir les voitures</button></div>`; }).join("")}</div>`;
  };
  Object.assign(OA, {
    ccclaim: async (el, d) => { if (!ON()) return toast("Disponible en ligne."); el.disabled = true; try { const r = await R("claim_country", { cc_: d.k, tier: +d.t }); await API().sync(); await v6load(true); blip && blip(880); toast(`+${r.packs} paquet${r.packs > 1 ? "s" : ""} !`); render(true); } catch (x) { toast(x.message); el.disabled = false; } },
    ccsee: (el, d) => { U.ccsee = d.k; go("ccsee"); },
  });
  V.ccsee = () => { const k = U.ccsee, I2 = CC_INFO[k]; if (!I2) return ""; const ids = CARS.filter(c => BRAND_CC[c.b] === k).map(c => c.id); const own = ids.filter(id => S.col[id]), miss = ids.filter(id => !S.col[id]);
    return ph(`${I2[0]} ${I2[1]}`, `${fmt(own.length)} / ${fmt(ids.length)} voitures`) + `<button class="linkbtn" data-act="go" data-v="countries">← Tous les pays</button><div class="label" style="margin:12px 0 8px">Dans ma collection</div><div class="grid">${own.slice(0, 120).map(id => cardHTML(id, { count: true, act: "allinfo" })).join("") || '<div class="fine">Aucune pour le moment.</div>'}</div>${own.length > 120 ? `<div class="fine">… et ${own.length - 120} autres</div>` : ""}<div class="label" style="margin:16px 0 8px">Il me manque (${fmt(miss.length)})</div><div class="v6miss">${miss.slice(0, 300).map(id => `<button data-act="allinfo" data-card="${id}">${esc(CARS[id].n)}</button>`).join("")}</div>`; };

  // ---------- les plus rares ----------
  async function loadRarest() { if (!ON()) return; try { U.rarest = await R("rarest_cards"); if (U.view === "rarest") render(true); } catch (e) { toast(e.message); } }
  V.rarest = () => { const L = U.rarest; if (!window.ONLINE) return ph("Les plus rares") + '<div class="panel">Disponible en ligne.</div>'; if (!L) return ph("Les plus rares", "Les voitures que presque personne n'a") + spin;
    return ph(`Les plus rares ${NB()}`, "Les voitures que le moins de joueurs possèdent") + `<div class="grid">${L.filter(x => CARS[x[0]]).map(([id, o]) => `<div class="v6rw">${cardHTML(id, { act: "allinfo", owned: true })}<div class="v6rn">${o === 1 ? (S.col[id] ? "👑 Seul au monde : toi !" : "1 seul joueur") : `${o} joueurs`}${S.col[id] && o > 1 ? " · dont toi" : ""}</div></div>`).join("")}</div>`; };

  // ---------- badges ----------
  const AN_MS = 365 * 864e5;
  window.anBadge = t => { const v = typeof t === "number" ? t : Date.parse(t || ""); if (!v) return ""; const y = Math.floor((now() - v) / AN_MS); return y >= 1 ? `<span class="anb" title="Inscrit depuis ${y} an${y > 1 ? "s" : ""}">🎂 ${y} an${y > 1 ? "s" : ""}</span>` : ""; };
  V.badges = () => {
    const me = myMe(), lv = myLevel().lv, st = myStreak ? myStreak() : {}, sin = S.user.since, cz = myCosm();
    const B = [
      ["cert", "Compte certifié", BADGE.cert, !!(S.acc[S.user.name] || {}).cert, "Un compte officiel, vérifié par l'équipe Paddock."],
      ["pro", "Paddock Pro", BADGE.vip, meVip(), "Membre Paddock Pro : packs quotidiens, bonus et personnalisation."],
      ["lvl", "Niveau", `<span class="lvc">${lv}</span>`, true, "Il monte avec l'expérience : paquets, batailles, Autodle, défis."],
      ["prst", "Prestige", me.prestige ? `<span class="prst">${prIcon(me.prestige)}</span>` : "🛡", !!me.prestige, `Atteindre le niveau ${PRESTIGE_LV} et repartir au niveau 1.`],
      ["flame", "Série de connexion", `<span class="flame">🔥 ${(st && st.cur) || 0}</span>`, (st && st.cur) >= 2, "Se connecter au moins 2 jours d'affilée."],
      ["wrap", "Wrapped 2026", wrapBadge(true), !!cz.w26, "Regarder son Wrapped 2026 jusqu'au bout."],
      ["pion", "Pionnier", pionBadge(1), !!pionBadge(sin), "S'inscrire avant le 1er janvier 2027. Ne pourra plus jamais être obtenu."],
      ["anb", "Ancienneté", '<span class="anb">🎂 1 an</span>', !!anBadge(sin), "Fêter son premier anniversaire sur Paddock (un an après l'inscription)."],
      ["mod", "Modérateur", BADGE.mod, isMod(S.user.name), "Faire partie de l'équipe de modération."],
    ];
    const tl = myTitles();
    return ph(`Badges ${NB()}`, "Tous les badges du jeu, et comment les obtenir") + `<div class="stack">${B.map(b => `<div class="panel v6bd ${b[3] ? "on" : ""}"><div class="v6bi">${b[2]}</div><div class="grow"><b>${b[1]} ${b[3] ? '<span class="v6ok">Obtenu</span>' : '<span class="v6no">🔒</span>'}</b><div class="fine">${b[4]}</div></div></div>`).join("")}
      <div class="mgt" style="margin-top:8px">Titres de pilote</div>${Object.entries(TITLES).map(([k, t]) => `<div class="panel v6bd ${tl.includes(k) ? "on" : ""}"><div class="v6bi"><span class="ptitle" style="margin:0">${t[0]}</span></div><div class="grow"><b>${tl.includes(k) ? '<span class="v6ok">Obtenu</span>' : '<span class="v6no">🔒</span>'}</b><div class="fine">${t[1]}</div></div></div>`).join("")}</div>`;
  };

  // ---------- anniversaire d'inscription ----------
  function bdayCheck() {
    if (!U.v6 || !U.v6.since) return; const s = new Date(U.v6.since), d = parisD(), sd = parisD(s.getTime());
    const yrs = +d.slice(0, 4) - +sd.slice(0, 4); if (yrs < 1 || sd.slice(5) !== d.slice(5)) return;
    if ((U.v6.gifts || []).includes("bday" + d.slice(0, 4))) return;
    try { if (sessionStorage.getItem("v6bday")) return; sessionStorage.setItem("v6bday", "1"); } catch (e) {}
    modal(`<div style="text-align:center" class="stack"><div style="font-size:56px">🎂</div><h2 style="justify-content:center">Joyeux anniversaire Paddock !</h2><div style="color:var(--muted)">Ça fait ${yrs} an${yrs > 1 ? "s" : ""} que tu collectionnes avec nous. Voici 5 paquets pour fêter ça !</div><button class="btn green block" data-act="gift" data-k="bday">Récupérer mes 5 paquets</button></div>`, 1);
  }

  // ---------- événements datés : Saint-Valentin, Pâques, anniversaire de Paddock ----------
  const EVS = [{ k: "valentin", a: "2027-02-10", b: "2027-02-16", e: "💘", t: "Saint-Valentin", s: "Chaque jour, une voiture rare offerte" }, { k: "paques", a: "2027-03-26", b: "2027-04-01", e: "🐣", t: "Pâques", s: "Chaque jour, un œuf avec une voiture rare" }, { k: "anniv", a: "2027-10-22", b: "2027-10-28", e: "🎉", t: "Paddock a 1 an !", s: "10 paquets offerts à tous" }];
  function evNow() { const d = parisD(); return EVS.find(x => d >= x.a && d <= x.b); }
  function evBanner() { const e = evNow(); if (!e || !U.v6) return ""; const d = parisD(), key = e.k === "valentin" ? "val" + d : e.k === "paques" ? "paq" + d : "anniv2027", got = (U.v6.gifts || []).includes(key);
    return `<button class="lchbar v6ev ev-${e.k}" data-act="gift" data-k="${e.k}" ${got ? "disabled" : ""}><span>${e.e}</span><b class="grow">${e.t} : ${got ? (e.k === "anniv" ? "cadeau récupéré, merci d'être là !" : "reviens demain pour la suivante") : e.s}</b><em>${got ? "✓" : "Ouvrir"}</em></button>`; }
  const oPacks2 = V.packs;
  V.packs = () => { const h = oPacks2(), b = evBanner(); if (!b) return h; const i = h.indexOf('<div class="v6strip">'); return i < 0 ? h + b : h.slice(0, i) + b + h.slice(i); };
  function evTheme() { const e = evNow(); document.body.classList.toggle("ev-val", !!e && e.k === "valentin"); }

  // ---------- Nouvel An : compte à rebours et feux d'artifice ----------
  const NY0 = Date.UTC(2026, 11, 31, 23, 0, 0);
  function nyTick() {
    const t = now(), left = NY0 - t; let el = document.getElementById("v6ny");
    if (left > 0 && left < 3600e3) {
      if (!el) { el = document.createElement("div"); el.id = "v6ny"; document.body.appendChild(el); }
      const m = Math.floor(left / 60000), s = Math.floor(left / 1000) % 60; el.innerHTML = `🎆 2027 dans <b>${m ? m + " min " : ""}${String(s).padStart(2, "0")} s</b>`; el.classList.toggle("final", left < 10000);
    } else if (el) el.remove();
    if (t >= NY0 && t < NY0 + 15 * 60e3) { let done = false; try { done = localStorage.getItem("v6fw27") === "1"; localStorage.setItem("v6fw27", "1"); } catch (e) {} if (!done) fireworks(25000, "Bonne année 2027 ! 🎉"); }
  }
  window.v6fireworks = fireworks;
  function fireworks(ms, msg) {
    if (document.getElementById("v6fw")) return; const cv = document.createElement("canvas"); cv.id = "v6fw"; document.body.appendChild(cv);
    const W = cv.width = innerWidth * (devicePixelRatio > 1 ? 2 : 1), H = cv.height = innerHeight * (devicePixelRatio > 1 ? 2 : 1), x = cv.getContext("2d"), P = [], C = ["#f5d77a", "#f472b6", "#60a5fa", "#34d399", "#f87171", "#c084fc", "#ffffff"];
    let m; if (msg) { m = document.createElement("div"); m.id = "v6fwm"; m.textContent = msg; document.body.appendChild(m); }
    const t0 = performance.now(); let last = 0;
    const boom = () => { const cx = W * (.15 + Math.random() * .7), cy = H * (.12 + Math.random() * .4), c = C[Math.random() * C.length | 0], n = 70; for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, v = (2 + Math.random() * 3) * (W / 700); P.push({ x: cx, y: cy, vx: Math.cos(a) * v, vy: Math.sin(a) * v, l: 1, c }); } };
    (function loop(t) { if (t - t0 > ms) { cv.remove(); m && m.remove(); return; } requestAnimationFrame(loop); if (t - last > 420) { boom(); last = t; }
      x.fillStyle = "rgba(0,0,0,.18)"; x.globalCompositeOperation = "destination-out"; x.fillRect(0, 0, W, H); x.globalCompositeOperation = "lighter";
      for (let i = P.length - 1; i >= 0; i--) { const p = P[i]; p.x += p.vx; p.y += p.vy; p.vy += .04 * (W / 700); p.vx *= .985; p.l -= .012; if (p.l <= 0) { P.splice(i, 1); continue; } x.globalAlpha = p.l; x.fillStyle = p.c; x.beginPath(); x.arc(p.x, p.y, 2.2 * (W / 700), 0, 7); x.fill(); } x.globalAlpha = 1; })(t0);
    try { navigator.vibrate && navigator.vibrate([100, 60, 100, 60, 300]); } catch (e) {}
  }

  // ---------- paramètres : thème, daltonien, statut, couleur du pseudo ----------
  const THEMES = [["", "Classique", "#0a0a0b"], ["minuit", "Minuit", "#0d1424"], ["carbone", "Carbone", "#1c1c1f"], ["retro", "Rétro", "#271b10"], ["neon", "Néon", "#1a1030"], ["garage", "Garage", "#1c221f"]];
  const NCS = [["", "Normal", "var(--text)"], ["or", "Or", "#f5d77a"], ["rubis", "Rubis", "#f87171"], ["saphir", "Saphir", "#60a5fa"], ["emeraude", "Émeraude", "#34d399"], ["amethyste", "Améthyste", "#c084fc"], ["corail", "Corail", "#fb923c"], ["glace", "Glace", "#7dd3fc"], ["arcenciel", "Arc-en-ciel", "linear-gradient(90deg,#f87171,#fbbf24,#34d399,#60a5fa,#c084fc)"]];
  const thGet = () => { try { return localStorage.getItem("paddock-th") || ""; } catch (e) { return ""; } };
  function thApply() { const k = thGet(); THEMES.forEach(t => t[0] && document.body.classList.toggle("th-" + t[0], t[0] === k)); document.body.classList.toggle("cb", !!(S && S.set && S.set.cb)); }
  window.V6SET = () => {
    const th = thGet(), c = myCosm(), st = c.st || "";
    return `<div class="accrow v6row"><div class="grow"><b>Thème ${NB()}</b><span>${(THEMES.find(t => t[0] === th) || THEMES[0])[1]}</span></div><div class="accs">${THEMES.map(t => `<button class="acc ${t[0] === th ? "on" : ""}" data-act="v6th" data-k="${t[0]}" style="background:linear-gradient(135deg,${t[2]} 50%,var(--green) 50%);border:1px solid var(--line2)" aria-label="${t[1]}" title="${t[1]}"></button>`).join("")}</div></div>
    <div class="accrow"><div class="grow"><b>Mode daltonien ${NB()}</b><span>Couleurs de rareté faciles à distinguer</span></div><button class="btn ${S.set.cb ? "green" : "ghost"}" data-act="v6cb">${S.set.cb ? "Activé" : "Désactivé"}</button></div>
    ${window.ONLINE ? `<div class="accrow v6row"><div class="grow"><b>Mon statut ${NB()}</b><span>Visible par vos amis</span></div><div class="v6seg">${[["", "🟢 En ligne"], ["absent", "🟠 Absent"], ["occupe", "🔴 Ne pas déranger"]].map(x => `<button class="${st === x[0] ? "on" : ""}" data-act="v6st" data-k="${x[0]}">${x[1]}</button>`).join("")}</div></div>
    <div class="accrow v6row"><div class="grow"><b>Couleur du pseudo ${BADGE.vip} ${NB()}</b><span>${meVip() ? "Visible dans le chat et sur votre profil" : "Réservé aux membres Paddock Pro"}</span></div><div class="accs">${NCS.map(n => `<button class="acc ${(c.nc || "") === n[0] ? "on" : ""}" data-act="v6nc" data-k="${n[0]}" style="background:${n[2]}" aria-label="${n[1]}" ${meVip() || !n[0] ? "" : "disabled"}></button>`).join("")}</div></div>` : ""}`;
  };
  Object.assign(OA, {
    v6th: (el, d) => { try { localStorage.setItem("paddock-th", d.k); } catch (e) {} thApply(); render(true); },
    v6cb: () => { S.set.cb = !S.set.cb; save(); thApply(); render(true); },
    v6st: async (el, d) => { try { await R("set_cosm", { k: "st", v: d.k }); myCosm().st = d.k || null; myNst(); toast(d.k === "absent" ? "Statut : absent." : d.k === "occupe" ? "Statut : ne pas déranger. Les sons sont coupés." : "Statut : en ligne."); render(true); } catch (x) { toast(x.message); } },
    v6nc: async (el, d) => { try { await R("set_cosm", { k: "nc", v: d.k }); myCosm().nc = d.k || null; myNst(); render(true); } catch (x) { toast(x.message); } },
  });
  // ne pas déranger : coupe les sons
  if (typeof window.blip === "function") { const ob = window.blip; window.blip = function () { if (myCosm().st === "occupe") return; return ob.apply(this, arguments); }; }

  // ---------- profil : visiteurs, statut, ancienneté ----------
  const oOP = window.openProfile;
  window.openProfile = function (n) { const r = oOP.apply(this, arguments); if (ON() && S.user && n !== S.user.name) R("log_pview", { name: n }).catch(() => {}); loadNames([n]).then(ok => { if (ok) stDecor(n); }); setTimeout(() => stDecor(n), 900); return r; };
  function stDecor(n) { const pp = document.querySelector("#layer .pp"); if (!pp) return; const o = U.nst[n] || {}, s = o.st, e = pp.querySelector("#ppst"); if (e && s && !e.dataset.done) { e.dataset.done = 1; e.classList.add(s); e.insertAdjacentHTML("afterbegin", s === "absent" ? "🟠 Absent · " : "🔴 Ne pas déranger · "); } const h2 = pp.querySelector(".pfn2"); if (h2 && o.nc && h2.querySelector(".nmt")) h2.querySelector(".nmt").classList.add("nc-" + o.nc); }
  const oProf = V.profile;
  V.profile = () => { let h = oProf(); if (window.ONLINE && (!U.ptab || U.ptab === "vit" || U.ptab === "vitrine")) h += visitorsHTML(); return h; };
  function visitorsHTML() { const L = U.visitors; if (!L) { if (!U.visL) { U.visL = 1; R("my_visitors").then(r => { U.visitors = r || []; if (U.view === "profile") render(true); }).catch(() => {}); } return ""; }
    return `<div class="panel stack" style="margin-top:14px"><b style="font-family:var(--f-head);font-size:17px">Visiteurs récents ${NB()}</b>${L.length ? `<div class="v6vis">${L.map(v => `<button class="v6vi" data-act="who" data-n="${esc(v.u)}"><span class="av" style="background:${avColor(v.u)}">${avInner(v.u)}</span><b>${esc(v.u)}</b><small>${agoTxt(now() - new Date(v.at).getTime())}</small></button>`).join("")}</div>` : '<div class="fine">Personne n\'a encore visité votre profil. Partagez-le !</div>'}</div>`; }

  // ---------- amis : suggestions + statuts ----------
  async function friendsExtra() {
    if (!ON()) return;
    try { const [sg] = await Promise.all([R("friend_suggest"), loadNames((S.friends || []).map(f => typeof f === "string" ? f : f.u || f.name))]); U.fsug = sg || []; if (U.view === "friends") render(true); } catch (e) {}
  }
  const oFr = V.friends;
  V.friends = () => { let h = oFr(); const L = U.fsug; if (L && L.length) h += `<div class="panel stack" style="margin-top:14px"><b style="font-family:var(--f-head);font-size:17px">Suggestions d'amis ${NB()}</b><div class="fine">Des joueurs qui ont des amis en commun avec vous.</div>${L.map(p => `<div class="lrow"><div class="av" style="background:${avColor(p.u)}">${avInner(p.u)}</div><div class="grow" style="min-width:0">${nm(p.u)}<div class="fine">${p.n} ami${p.n > 1 ? "s" : ""} en commun</div></div><button class="btn ghost" data-act="who" data-n="${esc(p.u)}">Voir</button></div>`).join("")}</div>`; return h; };
  if (!OA.who) OA.who = (el, d) => openProfile(d.n);

  // ---------- groupes privés ----------
  async function loadGroups() { if (!ON()) return; try { U.groups = await R("group_list"); if (U.view === "groups") render(true); } catch (e) { toast(e.message); } }
  V.groups = () => { if (!window.ONLINE) return ph("Groupes") + '<div class="panel">Disponible en ligne.</div>'; const L = U.groups;
    return ph(`Groupes ${NB()}`, "Discutez à plusieurs avec vos amis (jusqu'à 10)") + `<button class="btn green block" data-act="grpnew">＋ Créer un groupe</button><div class="stack" style="margin-top:12px">${!L ? spin : L.length ? L.map(g => `<button class="panel lrow v6grp" data-act="grpopen" data-id="${g.id}"><div class="av" style="background:${avColor(g.name)}">👥</div><div class="grow" style="min-width:0;text-align:left"><b>${esc(g.name)}</b><div class="fine" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${g.last ? esc(g.last.u + " : " + g.last.t) : esc((g.members || []).join(", "))}</div></div>${g.unread ? `<i class="pftb">${g.unread}</i>` : ""}</button>`).join("") : '<div class="panel fine">Aucun groupe pour le moment. Créez-en un avec vos amis !</div>'}</div>`; };
  let grpT = 0;
  async function groupPoll(full) {
    clearTimeout(grpT); if (U.view !== "group" || !U.grp) return;
    try { const g = U.grp, r = await R("group_get", { g: g.id, after: full ? 0 : (g.last || 0) }); if (full) g.msgs = []; g.msgs = (g.msgs || []).concat(r.filter(m => !(g.msgs || []).some(x => x.id === m.id))).slice(-200); if (g.msgs.length) g.last = g.msgs[g.msgs.length - 1].id;
      const box = $("#grpl"); if (full || !box) render(true); else if (r.length) { box.insertAdjacentHTML("beforeend", r.map(grpMsg).join("")); box.scrollTop = box.scrollHeight; }
      if (full) { const b = $("#grpl"); if (b) b.scrollTop = b.scrollHeight; }
    } catch (e) { if (full) toast(e.message); }
    grpT = setTimeout(() => groupPoll(false), 4000);
  }
  const grpMsg = m => `<div class="gcm${m.u === S.user.name ? " me" : ""}"><button class="av gcav" data-act="who" data-n="${esc(m.u)}" style="background:${avColor(m.u)}">${avInner(m.u)}</button><div class="gcw"><div class="gcb"><div class="gch"><button class="gcn" data-act="who" data-n="${esc(m.u)}">${esc(m.u)}</button><em>${new Date(m.at).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}</em></div><div class="gct">${gcTxt(m.t)}</div></div></div></div>`;
  V.group = () => { const g = U.grp; if (!g) return ""; return `<div class="pagehead"><h1 style="display:flex;align-items:center;gap:8px"><button class="x" data-act="go" data-v="groups" aria-label="Retour">←</button>${esc(g.name)}</h1><p>${esc((g.members || []).join(", "))}</p></div><div class="row" style="gap:8px;margin-bottom:10px"><button class="btn ghost" data-act="grpadd">＋ Ajouter un ami</button><button class="btn ghost" data-act="grpleave">Quitter</button></div><div class="gcl" id="grpl" style="max-height:58vh;overflow:auto">${(g.msgs || []).map(grpMsg).join("") || '<div class="fine" style="text-align:center;padding:30px 0">Aucun message. Dites bonjour !</div>'}</div><form class="chatbar" id="grpf"><button type="button" class="btn ghost gccbtn" data-act="gcpick" data-t="grpin">🃏</button><input class="input grow" id="grpin" maxlength="300" placeholder="Votre message…" autocomplete="off"><button class="btn green" type="submit">Envoyer</button></form>`; };
  document.addEventListener("submit", async e => {
    if (e.target.id !== "grpf") return; e.preventDefault(); const i = $("#grpin"), v = i.value.trim(); if (!v || !U.grp) return; i.value = "";
    try { await R("group_send", { g: U.grp.id, txt: v }); groupPoll(false); } catch (x) { toast(x.message); i.value = v; }
  }, true);
  const frNames = () => (S.friends || []).map(f => typeof f === "string" ? f : f.u || f.name).filter(Boolean);
  Object.assign(OA, {
    grpopen: (el, d) => { const g = (U.groups || []).find(x => x.id === +d.id); if (!g) return; U.grp = { id: g.id, name: g.name, members: g.members, msgs: [] }; go("group"); },
    grpnew: () => { const F = frNames(); if (!F.length) return toast("Ajoutez d'abord des amis."); modal(`<h2><span>Nouveau groupe</span><button class="x" data-act="close" aria-label="Fermer">${I.x}</button></h2><div class="stack"><input class="input" id="grpn" maxlength="30" placeholder="Nom du groupe"><div class="fine">Choisissez jusqu'à 9 amis :</div><div class="v6pick">${F.map(n => `<label><input type="checkbox" value="${esc(n)}"> ${esc(n)}</label>`).join("")}</div><button class="btn green block" data-act="grpmk">Créer</button></div>`, 1); },
    grpmk: async (el) => { const n = $("#grpn").value.trim(), m = [...document.querySelectorAll(".v6pick input:checked")].map(x => x.value); el.disabled = true; try { const id = await R("group_create", { name: n, members: m }); closeModal(); await loadGroups(); U.grp = { id, name: n, members: [S.user.name].concat(m), msgs: [] }; go("group"); } catch (x) { toast(x.message); el.disabled = false; } },
    grpadd: () => { const F = frNames().filter(n => !(U.grp.members || []).includes(n)); if (!F.length) return toast("Tous vos amis sont déjà dans le groupe."); modal(`<h2><span>Ajouter un ami</span><button class="x" data-act="close" aria-label="Fermer">${I.x}</button></h2><div class="stack">${F.map(n => `<button class="btn ghost block" data-act="grpaddgo" data-n="${esc(n)}">${esc(n)}</button>`).join("")}</div>`, 1); },
    grpaddgo: async (el, d) => { try { await R("group_add", { g: U.grp.id, name: d.n }); U.grp.members.push(d.n); closeModal(); toast(`${d.n} a rejoint le groupe.`); render(true); } catch (x) { toast(x.message); } },
    grpleave: async (el) => { if (!needLeave(el)) return; try { await R("group_leave", { g: U.grp.id }); U.grp = null; go("groups"); } catch (x) { toast(x.message); } },
  });
  function needLeave(el) { if (el.dataset.sure) return true; el.dataset.sure = 1; el.textContent = "Confirmer ?"; setTimeout(() => { if (el.isConnected) { delete el.dataset.sure; el.textContent = "Quitter"; } }, 3000); return false; }

  // ---------- chat : carte dans le message, modifier son message ----------
  Object.assign(OA, {
    gcpick: (el, d) => { U.gcpickT = d.t || "gcin"; modal(`<h2><span>Montrer une carte</span><button class="x" data-act="close" aria-label="Fermer">${I.x}</button></h2><div class="stack"><input class="input" id="gcpq" placeholder="Cherchez dans votre collection…" autocomplete="off"><div id="gcpr" class="v6pr"></div></div>`, 1); setTimeout(() => { const q = $("#gcpq"); if (q) { q.focus(); q.oninput = gcpRender; gcpRender(); } }, 50); },
    gcput: (el, d) => { const i = document.getElementById(U.gcpickT || "gcin"); closeModal(); if (i) { i.value = (i.value ? i.value.trimEnd() + " " : "") + `[#${d.id}] `; i.focus(); } },
    gcedit: (el, d) => { const m = ((U.gc || {}).msgs || []).find(x => x.id === +d.id); if (!m) return; modal(`<h2><span>Modifier le message</span><button class="x" data-act="close" aria-label="Fermer">${I.x}</button></h2><div class="stack"><div class="fine">Vous avez 1 minute après l'envoi pour le modifier.</div><textarea class="input" id="gced" rows="3" maxlength="300">${esc(m.t)}</textarea><button class="btn green block" data-act="gceditgo" data-id="${m.id}">Enregistrer</button></div>`, 1); },
    gceditgo: async (el, d) => { const m = ((U.gc || {}).msgs || []).find(x => x.id === +d.id), v = ($("#gced") || {}).value || ""; if (!m || !v.trim()) return; el.disabled = true; try { await R("gchat_edit", { id_: m.id, txt: v.trim() }); m.t = v.trim(); closeModal(); const e = document.querySelector(`.gcm[data-id="${m.id}"] .gct`); if (e) e.innerHTML = gcTxt(m.t) + ' <small class="fine">(modifié)</small>'; } catch (x) { toast(x.message); el.disabled = false; } },
  });
  function gcpRender() { const q = ($("#gcpq") || {}).value || "", ql = q.toLowerCase().trim(); let ids = Object.keys(S.col).map(Number).filter(id => CARS[id] && (!ql || CARS[id].n.toLowerCase().includes(ql))); ids.sort((a, b) => RAR.indexOf(CARS[b].r) - RAR.indexOf(CARS[a].r)); const r = $("#gcpr"); if (r) r.innerHTML = ids.slice(0, 40).map(id => `<button class="gcc" data-act="gcput" data-id="${id}">${CARS[id].th ? `<img src="${esc(CARS[id].th)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : ""}<span>${esc(CARS[id].n)}</span><em>${RSHORT[CARS[id].r]}</em></button>`).join("") || '<div class="fine">Aucune carte.</div>'; }
  // éditions des autres joueurs
  setInterval(async () => { if (!ON() || U.view !== "gchat") return; try { const e = await R("gchat_edits"); for (const id in e) { const m = ((U.gc || {}).msgs || []).find(x => x.id === +id); if (m && m.t !== e[id]) { m.t = e[id]; const el = document.querySelector(`.gcm[data-id="${id}"] .gct`); if (el) el.innerHTML = gcTxt(e[id]) + ' <small class="fine">(modifié)</small>'; } } } catch (x) {} }, 8000);

  // ---------- Autodle flou ----------
  const BLUR_IDS = window.BLUR_IDS || [];
  const blurToday = () => { const d0 = Date.UTC(2026, 0, 1), d = Date.parse(parisD() + "T00:00:00Z"), n = Math.round((d - d0) / 864e5); return BLUR_IDS.length ? BLUR_IDS[(n * 7919) % BLUR_IDS.length] : null; };
  async function loadBlur() { if (!ON()) { U.blur = U.blur && U.blur.d === parisD() ? U.blur : { d: parisD(), tries: 0, won: false, g: [] }; render(true); return; } try { const r = await R("blurdle_state"); U.blur = Object.assign({ d: parisD(), g: (U.blur && U.blur.d === parisD() && U.blur.g) || [] }, r); if (U.view === "blurdle") render(true); } catch (e) { toast(e.message); } }
  V.blurdle = () => { const b = U.blur; if (!b) return ph("Autodle flou") + spin; const id = blurToday(); if (id == null) return ph("Autodle flou") + '<div class="panel">Indisponible.</div>';
    const over = b.won || b.tries >= 6, bl = over ? 0 : [26, 18, 12, 8, 5, 3][b.tries] || 3, c = CARS[id];
    return ph(`Autodle flou ${NB()}`, "Devinez la voiture du jour à partir de sa photo floue. 6 essais, 25 pistons à gagner.") + `<div class="panel stack"><div class="v6blur"><img src="${esc(c.th)}" alt="" referrerpolicy="no-referrer" style="filter:blur(${bl}px) saturate(${over ? 1 : .8});transform:scale(${over ? 1 : 1.12})"></div>
      <div class="headrow"><b>Essai ${Math.min(6, b.tries + (over ? 0 : 1))} / 6</b><span class="fine">${over ? (b.won ? "Bravo ! +25 pistons" : "Perdu, retentez demain") : "La photo se précise à chaque essai"}</span></div>
      ${(b.g || []).map(x => `<div class="v6g bad">❌ ${esc(CARS[x] ? CARS[x].n : "?")}</div>`).join("")}
      ${over ? `<div class="v6g ${b.won ? "ok" : ""}">${b.won ? "✅" : "La réponse :"} <b>${esc(c.n)}</b></div><button class="btn ghost block" data-act="allinfo" data-card="${id}">Voir la carte</button>` : `<input class="input" id="blq" placeholder="Marque ou modèle…" autocomplete="off"><div id="blr" class="v6pr"></div>`}</div>`; };
  document.addEventListener("input", e => { if (e.target.id !== "blq") return; const q = e.target.value.toLowerCase().trim(), r = $("#blr"); if (!r) return; if (q.length < 2) { r.innerHTML = ""; return; } const L = CARS.filter(c => c.r !== "ED" && c.n.toLowerCase().includes(q)).slice(0, 12); r.innerHTML = L.map(c => `<button class="gcc" data-act="blguess" data-id="${c.id}"><span>${esc(c.n)}</span><em>${c.y1}</em></button>`).join(""); });
  OA.blguess = async (el, d) => { const b = U.blur, id = +d.id; if (!b || b.won || b.tries >= 6) return;
    if (ON()) { try { const r = await R("blurdle_guess", { c: id }); b.tries = r.tries; b.won = r.ok; if (!r.ok) b.g = (b.g || []).concat(id); if (r.ok) { S.coins += 25; blip && blip(880); toast("Bravo ! +25 pistons"); } } catch (x) { return toast(x.message); } }
    else { b.tries++; if (id === blurToday()) { b.won = true; S.coins += 25; save(); } else b.g = (b.g || []).concat(id); }
    render(true); };

  // ---------- entraînement contre un bot ----------
  V.bot = () => { const B = U.bot; const mine = Object.keys(S.col).map(Number).filter(id => CARS[id]);
    if (mine.length < 3) return ph("Entraînement") + '<div class="panel">Il vous faut au moins 3 voitures.</div>';
    if (!B) return ph(`Entraînement ${NB()}`, "Une bataille rapide contre le bot, sans rien perdre. Vos 3 meilleures voitures contre 3 voitures du bot.") + `<div class="stack"><button class="btn green block" data-act="botgo" data-k="easy">🟢 Facile</button><button class="btn block" data-act="botgo" data-k="mid">🟠 Normal</button><button class="btn ghost block" data-act="botgo" data-k="hard">🔴 Difficile</button></div>`;
    return ph("Entraînement", B.win ? "🏆 Victoire !" : B.draw ? "Égalité" : "Défaite… retentez !") + `<div class="stack">${B.rounds.map((r, i) => `<div class="panel v6br"><div class="fine">Manche ${i + 1} · ${r.k === "hp" ? "Puissance" : "Vitesse"}</div><div class="v6bv"><div class="${r.a > r.b ? "w" : ""}">${cardHTML(r.me, { own: true })}<b>${fmt(r.a)} ${r.k === "hp" ? "ch" : "km/h"}</b></div><span>VS</span><div class="${r.b > r.a ? "w" : ""}">${cardHTML(r.bot, {})}<b>${fmt(r.b)} ${r.k === "hp" ? "ch" : "km/h"}</b></div></div></div>`).join("")}<div class="row" style="gap:8px"><button class="btn green grow" data-act="botgo" data-k="${B.k}">Rejouer</button><button class="btn ghost grow" data-act="botreset">Changer de niveau</button></div></div>`; };
  Object.assign(OA, {
    botgo: (el, d) => { const mine = Object.keys(S.col).map(Number).filter(id => CARS[id]); const sc = id => effS(id, "hp", lvOf(id)) + effS(id, "v", lvOf(id)); mine.sort((a, b) => sc(b) - sc(a)); const me = mine.slice(0, 3); const avg = me.reduce((s, id) => s + sc(id), 0) / 3, f = { easy: .7, mid: 1, hard: 1.25 }[d.k] || 1;
      const pool = CARS.filter(c => c.r !== "ED" && Math.abs(c.hp + c.v - avg * f) < avg * .25).map(c => c.id); const bot = []; while (bot.length < 3) { const x = pool.length ? pool[Math.random() * pool.length | 0] : Math.random() * CARS.length | 0; if (!bot.includes(x)) bot.push(x); }
      const rounds = me.map((m, i) => { const k = Math.random() < .5 ? "hp" : "v"; return { me: m, bot: bot[i], k, a: effS(m, k, lvOf(m)), b: CARS[bot[i]][k] }; }); const w = rounds.filter(r => r.a > r.b).length, l = rounds.filter(r => r.b > r.a).length;
      U.bot = { k: d.k, rounds, win: w > l, draw: w === l }; render(true); window.scrollTo(0, 0); },
    botreset: () => { U.bot = null; render(true); },
  });

  // ---------- historique du marché ----------
  async function loadHist() { if (!ON()) return; try { U.mhist = await R("my_market_history"); if (U.view === "mhist") render(true); } catch (e) { toast(e.message); } }
  V.mhist = () => { if (!window.ONLINE) return ph("Historique") + '<div class="panel">Disponible en ligne.</div>'; const L0 = U.mhist; if (!L0) return ph("Historique") + spin;
    const f = U.mhf || "all", L = L0.filter(x => CARS[x.card] && (f === "all" || x.k === f));
    const sold = L0.filter(x => x.k === "sold").reduce((s, x) => s + x.price, 0), bought = L0.filter(x => x.k === "bought").reduce((s, x) => s + x.price, 0);
    const T = { sold: "📤 Vendue", unsold: "⏹ Invendue", bought: "📥 Achetée" };
    return ph(`Historique du marché ${NB()}`, "Vos ventes clôturées et vos achats aux enchères") + `<div class="rcount"><span>Ventes <b>${fmt(sold)} P</b></span><span>Achats <b>${fmt(bought)} P</b></span><span>Bilan <b style="color:${sold - bought >= 0 ? "var(--green)" : "var(--red)"}">${sold - bought >= 0 ? "+" : ""}${fmt(sold - bought)} P</b></span></div>
      <div class="tabs" style="margin-top:12px">${[["all", "Tout"], ["sold", "Vendues"], ["unsold", "Invendues"], ["bought", "Achats"]].map(t => `<button class="tab ${f === t[0] ? "on" : ""}" data-act="mhf" data-f="${t[0]}">${t[1]}</button>`).join("")}</div>
      <div class="stack" style="margin-top:12px">${L.length ? L.map(x => `<div class="panel lrow v6hr" data-act="mhbids" data-i="${L0.indexOf(x)}"><div class="grow" style="min-width:0;text-align:left"><b>${T[x.k]} · ${esc(CARS[x.card].n)}${x.holo ? " ✦" : ""}</b><div class="fine" style="text-align:left">${x.k === "unsold" ? "Aucune enchère" : `${x.k === "sold" ? "à" : "de"} ${esc(x.who || "?")}`} · ${new Date(x.at).toLocaleDateString("fr-FR", { day: "numeric", month: "short" })}${x.k !== "bought" ? ` · mise à prix ${fmt(x.start || 0)} P` : ""}</div>${x.nb ? `<div class="fine" style="text-align:left">👥 ${x.nb} enchérisseur${x.nb > 1 ? "s" : ""} · ${x.nbids} enchère${x.nbids > 1 ? "s" : ""}</div>` : ""}</div><b style="color:${x.k === "sold" ? "var(--green)" : x.k === "unsold" ? "var(--muted)" : "var(--text)"}">${x.k === "sold" ? "+" + fmt(x.price) : x.k === "unsold" ? "—" : "−" + fmt(x.price)}${x.k === "unsold" ? "" : " P"}</b></div>`).join("") : '<div class="panel fine">Rien ici pour le moment.</div>'}</div>`; };
  OA.mhf = (el, d) => { U.mhf = d.f; render(true); };
  OA.mhbids = async (el, d) => {
    const x = (U.mhist || [])[+d.i]; if (!x) return; const c = CARS[x.card];
    const head = `<h2><span>${esc(c ? c.n : "Vente")}${x.holo ? " ✦" : ""}</span><button class="x" data-act="close" aria-label="Fermer">${I.x}</button></h2>`;
    const foot = `<button class="btn ghost block" data-act="allinfo" data-card="${x.card}">Voir la carte</button>`;
    if (!x.nb || x.id == null) return modal(head + `<div class="stack"><div class="fine">Aucune enchère sur cette vente (mise à prix ${fmt(x.start || 0)} P).</div>${foot}</div>`, 1);
    modal(head + `<div class="stack">${spin}</div>`, 1);
    try {
      const B = await R("listing_bids", { lid: x.id }), top = B.length ? B[0].a : 0;
      const per = {}; B.forEach(b => { per[b.u] = Math.max(per[b.u] || 0, b.a); });
      modal(head + `<div class="stack"><div class="rcount"><span>Prix final <b>${fmt(top)} P</b></span><span>Mise à prix <b>${fmt(x.start || 0)} P</b></span></div>
        <div class="mgt">Enchérisseurs (${Object.keys(per).length})</div>${Object.entries(per).sort((a, b) => b[1] - a[1]).map(([u, a], i) => `<div class="lrow"><b style="width:20px">${i === 0 ? "🏆" : i + 1}</b><div class="grow" style="min-width:0">${nm(u)}</div><b>${fmt(a)} P</b></div>`).join("")}
        <div class="mgt">Toutes les enchères (${B.length})</div><div class="v6bids">${B.map(b => `<div><span>${esc(b.u || "?")}</span><b>${fmt(b.a)} P</b>${b.t ? `<small>${new Date(b.t).toLocaleString("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</small>` : ""}</div>`).join("")}</div>${foot}</div>`, 1);
    } catch (e) { modal(head + `<div class="stack"><div class="fine">${esc(e.message)}</div>${foot}</div>`, 1); }
  };

  // ---------- écuries : logo, niveau, recrutement ----------
  const GLOGOS = ["🏁", "🏎️", "🚗", "🔥", "⚡", "👑", "🐺", "🦅", "🐉", "🦁", "💎", "⭐", "🛞", "🚀", "🌪️", "🏆"];
  const glv = xp => Math.floor(Math.sqrt(Math.max(0, xp) / 2000)) + 1;
  async function guildExtra() { if (!ON()) return; const names = [S.guild && S.guild.name].concat((U.guildRank || []).map(g => g.name || g.n || g.g)).filter(Boolean); try { const [ex, rec] = await Promise.all([R("guild_extras", { names }), R("guild_recruiting")]); U.gex = ex || {}; U.grec = rec || []; if (U.view === "guild") render(true); } catch (e) {} }
  const oGuild = V.guild;
  V.guild = () => { let h = oGuild(); if (!window.ONLINE) return h; const g = S.guild, ex = g && U.gex && U.gex[g.name];
    if (g && ex) { const lv = glv(ex.xp), nx = 2000 * lv * lv, cur = 2000 * (lv - 1) * (lv - 1);
      h = `<div class="panel stack v6gx" style="--gc:${ex.color || "#cfb27a"}"><div class="row" style="gap:12px;align-items:center"><div class="v6glogo">${ex.logo || "🏁"}</div><div class="grow"><b style="font-family:var(--f-head);font-size:18px">${esc(g.name)}</b><div class="fine">Niveau d'écurie <b style="color:var(--text)">${lv}</b> · ${fmt(ex.xp)} XP cumulés par ${ex.n} membre${ex.n > 1 ? "s" : ""}</div><div class="v6bar"><i style="width:${Math.min(100, (ex.xp - cur) / (nx - cur) * 100).toFixed(1)}%"></i></div></div></div>${ex.recruit ? `<div class="fine">📣 En recrutement${ex.msg ? " : " + esc(ex.msg) : ""}</div>` : ""}<button class="btn ghost" data-act="gxedit">Logo, couleur et recrutement ${NB()}</button></div>` + h; }
    else if (g && !U.gex) h = `<div class="panel fine">…</div>` + h;
    if (!g && U.grec && U.grec.length) h += `<div class="panel stack" style="margin-top:14px"><b style="font-family:var(--f-head);font-size:17px">Écuries qui recrutent ${NB()}</b>${U.grec.map(r => `<div class="lrow"><div class="v6glogo sm" style="--gc:${r.color || "#cfb27a"}">${r.logo || "🏁"}</div><div class="grow" style="min-width:0"><b>${esc(r.name)}</b><div class="fine">Niv. ${glv(r.xp)} · ${r.n} membre${r.n > 1 ? "s" : ""}${r.msg ? " · " + esc(r.msg) : ""}</div></div><button class="btn ghost" data-act="ginfo" data-g="${esc(r.name)}">Voir</button></div>`).join("")}</div>`;
    return h; };
  Object.assign(OA, {
    gxedit: () => { const ex = (U.gex && U.gex[S.guild.name]) || {}; U.gxl = ex.logo || "🏁"; U.gxc = ex.color || "#cfb27a";
      modal(`<h2><span>Mon écurie</span><button class="x" data-act="close" aria-label="Fermer">${I.x}</button></h2><div class="stack"><div class="label">Logo</div><div class="v6lg">${GLOGOS.map(l => `<button class="${l === U.gxl ? "on" : ""}" data-act="gxl" data-v="${l}">${l}</button>`).join("")}</div><div class="label">Couleur</div><div class="accs">${["#cfb27a", "#ef4444", "#3b82f6", "#22c55e", "#a855f7", "#f97316", "#06b6d4", "#e5e7eb"].map(c => `<button class="acc ${c === U.gxc ? "on" : ""}" data-act="gxc" data-v="${c}" style="background:${c}"></button>`).join("")}</div><label class="row" style="gap:8px;align-items:center"><input type="checkbox" id="gxr" ${ex.recruit ? "checked" : ""}> Afficher l'écurie comme « en recrutement »</label><input class="input" id="gxm" maxlength="140" placeholder="Message de recrutement (optionnel)" value="${esc(ex.msg || "")}"><button class="btn green block" data-act="gxsave">Enregistrer</button></div>`, 1); },
    gxl: (el, d) => { U.gxl = d.v; el.parentElement.querySelectorAll("button").forEach(b => b.classList.toggle("on", b === el)); },
    gxc: (el, d) => { U.gxc = d.v; el.parentElement.querySelectorAll("button").forEach(b => b.classList.toggle("on", b === el)); },
    gxsave: async (el) => { el.disabled = true; try { await R("set_guild_extra", { logo: U.gxl, color: U.gxc, recruit: $("#gxr").checked, msg: $("#gxm").value.trim() }); closeModal(); toast("Écurie mise à jour."); await guildExtra(); } catch (x) { toast(x.message); el.disabled = false; } },
  });

  // ---------- ambassadeurs ----------
  async function loadAmb() { if (!ON()) return; try { U.amb = await R("amb_state"); if (U.view === "amb") render(true); } catch (e) { toast(e.message); } }
  V.amb = () => { if (!window.ONLINE) return ph("Ambassadeurs") + '<div class="panel">Disponible en ligne.</div>'; const a = U.amb; if (!a) return ph("Ambassadeurs") + spin; const T = [[5, 10, "Bronze", "🥉"], [15, 30, "Argent", "🥈"], [30, 75, "Or", "🥇"]];
    return ph(`Programme Ambassadeur ${NB()}`, "Invitez vos amis : quand ils atteignent le niveau 5, vous montez en grade") + `<div class="panel stack"><div class="headrow"><b>Vos filleuls au niveau 5</b><b style="font-size:22px">${a.n}</b></div>${T.map((t, i) => { const got = (a.claimed || []).includes("amb" + (i + 1)), ok = a.n >= t[0]; return `<div class="lrow"><div style="font-size:28px">${t[3]}</div><div class="grow"><b>Ambassadeur ${t[2]}</b><div class="fine">${t[0]} filleuls · ${t[1]} paquets</div><div class="v6bar"><i style="width:${Math.min(100, a.n / t[0] * 100)}%"></i></div></div><button class="btn ${ok && !got ? "green" : "ghost"}" data-act="ambclaim" data-t="${i + 1}" ${ok && !got ? "" : "disabled"}>${got ? "✓" : "Récupérer"}</button></div>`; }).join("")}<button class="btn block" data-act="refshare">Partager mon lien</button></div>
      <div class="panel stack" style="margin-top:14px"><b style="font-family:var(--f-head);font-size:17px">Meilleurs ambassadeurs</b>${(a.top || []).length ? a.top.map((p, i) => `<div class="lrow"><b style="width:22px">${i + 1}</b><div class="grow">${nm(p.u)}</div><b>${p.n}</b></div>`).join("") : '<div class="fine">Personne pour le moment. Soyez le premier !</div>'}</div>`; };
  OA.ambclaim = async (el, d) => { el.disabled = true; try { const r = await R("claim_amb", { tier: +d.t }); await API().sync(); toast(`+${r.packs} paquets !`); loadAmb(); } catch (x) { toast(x.message); el.disabled = false; } };

  // ---------- récap du mois ----------
  async function recapCheck() {
    if (!ON()) return; const d = parisD(); if (+d.slice(8) > 7) return; const key = "v6recap-" + d.slice(0, 7); try { if (localStorage.getItem(key)) return; } catch (e) { return; }
    try { const r = await R("month_recap"); if (!r || (!r.packs && !r.sold && !r.legends)) return; try { localStorage.setItem(key, "1"); } catch (e) {}
      const mo = new Date(r.month + "-15").toLocaleDateString("fr-FR", { month: "long", year: "numeric" });
      modal(`<h2><span>Ton mois de ${mo}</span><button class="x" data-act="close" aria-label="Fermer">${I.x}</button></h2><div class="stack"><div class="v6rec">${[["📦", r.packs, "paquets ouverts"], ["📅", r.days, "jours de jeu"], ["⭐", r.legends || 0, "légendaires"], ["💰", r.sold, "cartes vendues"]].map(x => `<div><span>${x[0]}</span><b>${fmt(x[1])}</b><small>${x[2]}</small></div>`).join("")}</div><div class="fine" style="text-align:center">Merci de faire vivre Paddock. On se retrouve ce mois-ci ! 🏁</div><button class="btn green block" data-act="close">Continuer</button></div>`, 1);
    } catch (e) {}
  }

  // ---------- garage 3D : décor de Noël ----------
  window.XMAS3D = (T, sc) => {
    if (parisD() > "2027-01-07") return;
    const tree = (x, z) => { const g = new T.Group(); const tr = new T.Mesh(new T.CylinderGeometry(.12, .16, .5, 8), new T.MeshStandardMaterial({ color: 0x5b3a1e })); tr.position.y = .25; g.add(tr);
      [[1.1, 1.2, .9], [.85, 1, 1.6], [.6, .8, 2.2]].forEach(([r, h, y]) => { const c = new T.Mesh(new T.ConeGeometry(r, h, 14), new T.MeshStandardMaterial({ color: 0x14532d, roughness: .8 })); c.position.y = y; g.add(c); });
      const st = new T.Mesh(new T.OctahedronGeometry(.18), new T.MeshStandardMaterial({ color: 0xfde047, emissive: 0xfde047, emissiveIntensity: 1 })); st.position.y = 2.75; g.add(st);
      const C = [0xef4444, 0xfacc15, 0x3b82f6, 0xf472b6, 0x22c55e]; for (let i = 0; i < 26; i++) { const a = i * 2.4, y = .7 + (i / 26) * 1.8, r = 1.05 - (i / 26) * .75; const b = new T.Mesh(new T.SphereGeometry(.07, 8, 8), new T.MeshStandardMaterial({ color: C[i % 5], emissive: C[i % 5], emissiveIntensity: .9 })); b.position.set(Math.cos(a) * r, y, Math.sin(a) * r); g.add(b); }
      const pl = new T.PointLight(0xffd7a0, .6, 6); pl.position.y = 1.6; g.add(pl); g.position.set(x, 0, z); sc.add(g); };
    tree(-5.2, -3.2); tree(5.2, -3.2);
    const gift = (x, z, c) => { const m = new T.Mesh(new T.BoxGeometry(.5, .4, .5), new T.MeshStandardMaterial({ color: c })); m.position.set(x, .2, z); sc.add(m); const rb = new T.Mesh(new T.BoxGeometry(.52, .42, .1), new T.MeshStandardMaterial({ color: 0xfde047 })); rb.position.copy(m.position); sc.add(rb); };
    gift(-4.3, -2.4, 0xdc2626); gift(-4.6, -1.8, 0x2563eb); gift(4.4, -2.3, 0x16a34a); gift(4.7, -1.8, 0xdc2626);
  };


  // ---------- annuler une mise en vente ou une fusion pendant 5 secondes ----------
  function undoBar(msg, run) {
    document.querySelectorAll(".v6undo").forEach(x => x.remove());
    const b = document.createElement("div"); b.className = "v6undo"; let n = 5, done = false;
    b.innerHTML = `<span>${msg} <b>5</b></span><button>Annuler</button><i></i>`; document.body.appendChild(b);
    const t = setInterval(() => { n--; const e = b.querySelector("b"); if (e) e.textContent = n; if (n <= 0) fin(true); }, 1000);
    function fin(go) { if (done) return; done = true; clearInterval(t); b.classList.add("out"); setTimeout(() => b.remove(), 300); if (go) run(); else toast("Annulé."); }
    b.querySelector("button").onclick = () => fin(false);
  }
  if (OA.sellgo) { const o = OA.sellgo; OA.sellgo = (el, d, e) => { const p = $("#sprice"), du = $("#sdur"); if (!p || !du) return o(el, d, e); const pv = p.value, dv = du.value, c = CARS[+d.id];
    closeModal(); undoBar(`Mise en vente de ${esc(c ? c.n : "la carte")} dans`, () => { const box = document.createElement("div"); box.style.display = "none"; box.innerHTML = `<input id="sprice" value="${esc(pv)}"><select id="sdur"><option value="${esc(dv)}" selected></option></select>`; document.body.appendChild(box); Promise.resolve(o(el, d, e)).finally(() => box.remove()); }); }; }
  if (OA.fuseall) { const o = OA.fuseall; OA.fuseall = (el, d, e) => { if (typeof fuseAllN === "function" && !fuseAllN()) return o(el, d, e); closeModal(); undoBar("Fusion de tous les doublons dans", () => { const fake = document.createElement("button"); o(fake, d, e); }); }; }

  // ---------- tutoriel interactif : on montre les vrais boutons ----------
  const TOUR = [
    { s: "#packbtn", t: "Ouvrez un paquet", p: "Touchez le paquet pour l'ouvrir : 5 vraies voitures à chaque fois. Un nouveau paquet arrive toutes les 10 minutes." },
    { s: ".hdash", t: "Votre tableau de bord", p: "Vos paquets en réserve, votre niveau et votre série de connexion. Revenez chaque jour pour la faire grandir 🔥" },
    { s: ".v6strip", t: "Bonus de la Saison 2.1", p: "Une légendaire garantie après 400 cartes sans, et un paquet zéro doublon chaque jour." },
    { s: '#navin [data-v="collection"]', t: "Votre collection", p: "Toutes vos voitures, rangées par rareté et par série. Plus une voiture est célèbre, plus elle est rare." },
    { s: '#navin [data-v="market"]', t: "Le marché", p: "Vendez vos doublons aux enchères et achetez les voitures qui vous manquent." },
    { s: ".tbchat", t: "Le chat", p: "Discutez avec tous les joueurs, montrez vos plus belles cartes et faites des sondages (dès le niveau 3)." },
    { s: '#navin [data-act="more"],#navin [data-v="more"]', t: "Et tout le reste", p: "Profil, amis, groupes, écuries, Autodle, badges… tout est dans « Plus »." },
  ];
  let tourI = 0, tourEl = null;
  function tourEnd() { try { localStorage.setItem("paddock-tuto", "1"); } catch (e) {} if (tourEl) { tourEl.remove(); tourEl = null; } window.removeEventListener("resize", tourPlace); }
  function tourPlace() {
    if (!tourEl) return; const st = TOUR[tourI]; let tg = null; for (const q of st.s.split(",")) { tg = document.querySelector(q); if (tg && tg.getBoundingClientRect().height > 8 && tg.getBoundingClientRect().width > 8) break; tg = null; }
    if (!tg) { if (tourI < TOUR.length - 1) { tourI++; return tourPlace(); } return tourEnd(); }
    { const r0 = tg.getBoundingClientRect(), de = document.documentElement, sb = de.style.scrollBehavior; de.style.scrollBehavior = "auto"; window.scrollTo(0, Math.max(0, r0.top + scrollY - innerHeight / 2 + r0.height / 2)); de.style.scrollBehavior = sb; }
    clearTimeout(tourPlace.t); if (!tourPlace.again) { tourPlace.t = setTimeout(() => { tourPlace.again = 1; tourPlace(); tourPlace.again = 0; }, 450); }
    const r = tg.getBoundingClientRect(), pad = 8, hole = tourEl.querySelector(".v6hole"), bub = tourEl.querySelector(".v6bub");
    Object.assign(hole.style, { left: r.left - pad + "px", top: r.top - pad + "px", width: r.width + pad * 2 + "px", height: r.height + pad * 2 + "px" });
    bub.innerHTML = `<div class="v6tdots">${TOUR.map((_, k) => `<i class="${k === tourI ? "on" : ""}"></i>`).join("")}</div><b>${st.t}</b><p>${st.p}</p><div class="row" style="gap:8px"><button class="btn ghost grow" data-tour="skip">Passer</button><button class="btn green grow" data-tour="next">${tourI === TOUR.length - 1 ? "C'est parti !" : "Suivant"}</button></div>`;
    const below = r.bottom + 14 + 190 < innerHeight; bub.style.top = below ? r.bottom + pad + 12 + "px" : ""; bub.style.bottom = below ? "" : innerHeight - r.top + pad + 12 + "px";
  }
  window.showTuto = function () {
    if (tourEl) return;
    try { localStorage.setItem("paddock-intro-s02", "1"); localStorage.setItem("paddock-intro-s21", "1"); } catch (e) {} if (U.view !== "packs") { try { go("packs"); } catch (e) {} }
    tourI = 0; tourEl = document.createElement("div"); tourEl.className = "v6tour"; tourEl.innerHTML = '<div class="v6hole"></div><div class="v6bub"></div>'; document.body.appendChild(tourEl);
    tourEl.addEventListener("click", e => { e.stopPropagation(); const b = e.target.closest("[data-tour]"); if (!b) return; if (b.dataset.tour === "skip" || tourI >= TOUR.length - 1) return tourEnd(); tourI++; tourPlace(); }, true);
    window.addEventListener("resize", tourPlace); setTimeout(tourPlace, 350);
  };
  const oSet = V.settings;
  V.settings = () => oSet().replace('<div class="mgt">Préférences</div>', '<div class="mgt">Préférences</div><button class="btn ghost block" style="margin-bottom:10px" data-act="v6tour">🎓 Revoir le tutoriel</button>');
  OA.v6tour = () => { go("packs"); setTimeout(() => window.showTuto(), 400); };


  // ---------- accueil : le paquet et le bouton d'ouverture tiennent dans l'écran ----------
  let fitLast = "";
  function fitStage() {
    if (U.view !== "packs") return; const st = document.querySelector(".packview .stage"), btn = document.querySelector(".packview .openbtn"); if (!st || !btn) return;
    const top = st.getBoundingClientRect().top + window.scrollY;
    let bottom = innerHeight; for (const e of [document.getElementById("nav"), document.getElementById("annbar")]) { if (!e) continue; const r = e.getBoundingClientRect(); if (r.height > 0 && getComputedStyle(e).display !== "none" && r.top > innerHeight / 2) bottom = Math.min(bottom, r.top); }
    const hint = document.querySelector(".packview .swipehint"), extra = btn.offsetHeight + (hint ? hint.offsetHeight + 18 : 0) + 40;
    const h = Math.round(Math.max(190, Math.min(372, bottom - top - extra))), k = h + ":" + innerHeight;
    if (k === fitLast && st.style.getPropertyValue("--sh") === h + "px") return; fitLast = k; st.style.setProperty("--sh", h + "px");
  }
  setInterval(fitStage, 600); window.addEventListener("resize", fitStage);


  // ---------- menu Plus : tient toujours dans l'écran, sans défiler ----------
  function fitMenu() { const m = document.querySelector("#layer .modal .mnu"); if (!m) return; const md = m.closest(".modal"); let th = 74; m.style.setProperty("--th", th + "px"); let k = 0; while (md.scrollHeight > md.clientHeight + 1 && th > 50 && k++ < 12) { th -= 3; m.style.setProperty("--th", th + "px"); }
    m.querySelectorAll(".mtile").forEach(t => { t.style.fontSize = ""; let f = parseFloat(getComputedStyle(t).fontSize), j = 0; while (t.scrollWidth > t.clientWidth + 1 && f > 8 && j++ < 10) { f -= .4; t.style.setProperty("font-size", f + "px", "important"); } }); }
  new MutationObserver(() => { if (document.querySelector("#layer .mnu")) requestAnimationFrame(fitMenu); }).observe(document.getElementById("layer") || document.body, { childList: true });
  window.addEventListener("resize", () => requestAnimationFrame(fitMenu));

  // ---------- démarrage ----------
  function boot() {
    thApply(); evTheme(); myNst();
    if (window.ONLINE) { const t = setInterval(() => { if (API() && S && S.user && S.user.name) { clearInterval(t); myNst(); v6load(true).then(() => { if (U.view === "packs") render(true); }); setTimeout(recapCheck, 6000); } }, 700); }
    setInterval(nyTick, 1000); setInterval(evTheme, 60000);
  }
  if (document.readyState === "complete") boot(); else window.addEventListener("load", boot);
})();
