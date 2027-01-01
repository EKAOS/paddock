/* Paddock — avantages Pro (vague 3) : cadeau mensuel, titre Fidèle, vues des ventes, raretés vs moyenne,
   options Pro (OLED, icône dorée, HD), crédits, notifications par catégorie, écuries Pro. */
(function () {
  "use strict";
  const API = () => window.V6API || null;
  const ON = () => !!(window.ONLINE && API());
  const R = (fn, a) => API().rpc(fn, a);
  const $ = s => document.querySelector(s);
  const vip = () => { try { return !!(S && S.user && meVip()); } catch (e) { return false; } };
  const months = since => Math.max(1, Math.floor((Date.now() - Date.parse(since)) / 864e5 / 30.44));
  const dLong = t => new Date(t).toLocaleDateString("fr-FR", { day: "numeric", month: "long" });
  window.OA = window.OA || {};
  if (typeof V === "undefined") return;

  const css = `
body.oled{--bg:#000;--panel:#050506;--panel2:#0c0c0e;--line:#17171a;background:#000}
body.oled .topbar,body.oled .tabbar,body.oled nav{background:#000!important}
.lchbar.pgift em{color:#fde68a}.lchbar.pgift{border-color:rgba(245,196,81,.55);background:linear-gradient(135deg,rgba(245,196,81,.28),rgba(232,121,249,.12));animation:pgpulse 2.4s ease-in-out infinite}
@keyframes pgpulse{50%{box-shadow:0 0 18px rgba(245,196,81,.35)}}
.pgwin{display:grid;gap:12px;padding:6px 2px}.pgbig{font-size:64px;text-align:center;animation:pgpop .6s cubic-bezier(.2,1.6,.4,1)}@keyframes pgpop{from{transform:scale(.3) rotate(-20deg);opacity:0}}
.pgrow{display:grid;grid-template-columns:1fr 1fr;gap:10px}.pgrow div{display:grid;justify-items:center;padding:12px;border-radius:14px;background:var(--panel2);border:1px solid var(--line)}.pgrow b{font:800 24px var(--f-head);color:#fde68a}.pgrow span{color:var(--muted);font-size:12.5px}
.lvw{margin-top:14px}
.ravg{display:flex;align-items:center;gap:10px}.ravg .crr{min-width:30px;text-align:center}.ravb{height:8px;border-radius:6px;background:var(--panel2);overflow:hidden}.ravb.avg{height:4px;margin-top:3px}.ravb i{display:block;height:100%;border-radius:6px}.ravb.avg i{background:var(--muted)}
.ravn{display:grid;text-align:right;min-width:62px}.ravn small{color:var(--muted);font-size:11px}.ravg em{font-style:normal;font-weight:800;font-size:12px;min-width:52px;text-align:right}.ravg em.up{color:#86efac}.ravg em.dn{color:#fca5a5}
.crd .crdh{display:grid;justify-items:center;gap:2px;padding:8px 0}.crdh b{font:800 26px var(--f-head);letter-spacing:.2em}.crdh span{color:var(--muted)}
.crdl{display:flex;flex-wrap:wrap;gap:6px;justify-content:center}.crdl span{padding:5px 11px;border-radius:999px;background:linear-gradient(90deg,rgba(245,196,81,.16),rgba(232,121,249,.12));border:1px solid rgba(245,196,81,.3);color:#fde68a;font-weight:700;font-size:13px}
.nfch{display:flex;gap:6px;overflow-x:auto;padding-bottom:4px;margin-bottom:4px}.nfch button{flex:none;border:1px solid var(--line);background:var(--panel2);color:var(--text);border-radius:999px;padding:6px 11px;font:inherit;font-size:12.5px;cursor:pointer}.nfch button.on{border-color:#f5c451;background:rgba(245,196,81,.15)}.nfch em{font-style:normal;color:var(--muted);margin-left:3px}
.nfl .lrow .nfi{font-size:18px;width:26px;text-align:center;flex:none}
.gttl{text-align:center;margin:4px 0 14px}.gttl span{font-size:12px;letter-spacing:.3em;text-transform:uppercase;color:var(--green);font-weight:700}.gttl h1{margin:4px 0 0;font-family:var(--f-head);font-size:34px}.gmh{padding:0!important;overflow:hidden;margin-bottom:14px}.gmh .gpgh{margin:0;border-radius:0}.gmhb{padding:14px 16px 16px;display:flex;flex-direction:column;gap:12px}.gpgt b em{font-style:normal;font-size:12px;color:var(--muted)}.gmha{display:flex;gap:8px;flex-wrap:wrap}.gmha .btn{flex:1 1 30%;padding:10px 8px;white-space:nowrap}.gpgf{background:color-mix(in srgb,var(--gold) 30%,rgba(0,0,0,.4))!important;color:#fde68a!important}.gpgd{font-size:12px;color:rgba(255,255,255,.75);margin-top:8px;text-shadow:0 1px 3px #000}
.gseg button{font-size:14px!important;white-space:nowrap;padding:10px 4px!important;gap:5px!important;flex-direction:row!important}.gbody .btn{white-space:normal}.gsubs{display:flex;gap:6px;overflow-x:auto;scrollbar-width:none;margin:-4px 0 14px;padding-bottom:2px}.gsubs::-webkit-scrollbar{display:none}.gsubs button{flex:none;border:1px solid var(--line);background:var(--panel);color:var(--muted);border-radius:99px;padding:8px 14px;font-weight:700;font-size:14px}.gsubs button.on{background:var(--text);color:var(--bg);border-color:var(--text)}.gbody>.panel{margin-top:0!important;margin-bottom:12px}
.gbig{position:relative;height:22px;border-radius:99px;background:var(--panel2);overflow:hidden}.gbig i{display:block;height:100%;background:linear-gradient(90deg,var(--green),#a3e635);border-radius:99px}.gbig span{position:absolute;inset:0;display:grid;place-items:center;font-size:12px;font-weight:800;color:#fff;text-shadow:0 1px 2px #000}
.gpod{display:grid;grid-template-columns:1fr 1fr 1fr;align-items:end;gap:8px;text-align:center}.gpod>div{display:flex;flex-direction:column;align-items:center;gap:2px;background:var(--panel2);border-radius:14px 14px 6px 6px;padding:10px 4px;min-width:0}.gpod .gpo0{padding-top:18px;border:1px solid var(--gold)}.gpod b{font-size:13px;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.gpod em{font-style:normal;font-size:12px;color:var(--muted)}.gpod span{font-size:20px}.gpod .av{width:40px;height:40px}
.gcon{display:grid;grid-template-columns:minmax(70px,32%) 1fr auto;align-items:center;gap:8px;font-size:13.5px}.gcn{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.gcbar{height:8px;border-radius:99px;background:var(--panel2);overflow:hidden}.gcbar i{display:block;height:100%;background:var(--green);border-radius:99px;min-width:3px}.gcon b{font-variant-numeric:tabular-nums;min-width:28px;text-align:right}
.gmgo{padding:6px 12px!important;font-size:18px;line-height:1}.gina{border-color:color-mix(in srgb,#f87171 45%,var(--line))}
.gcard{position:relative;display:flex;align-items:center;gap:12px;padding:14px 12px 14px 16px;border:1px solid var(--line);border-radius:16px;background:var(--panel2);cursor:pointer;overflow:hidden}.gcard .gcb{position:absolute!important;left:0;top:0;bottom:0;width:5px!important;padding:0!important;margin:0!important;border-radius:0!important;background:var(--gc)}.gcard b{display:block;font-size:16px;overflow-wrap:anywhere}.gcm{display:flex;flex-wrap:wrap;gap:4px;margin-top:4px}.gcm span{font-size:11.5px;font-weight:700;padding:2px 8px;border-radius:99px;background:var(--panel);border:1px solid var(--line);color:var(--muted)}.gcm span.ok{color:var(--green);border-color:color-mix(in srgb,var(--green) 50%,var(--line))}.gcmsg{font-size:12.5px;color:var(--muted);margin-top:5px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}.gcgo{font-size:22px;color:var(--muted)}.grecp .gcard+.gcard{margin-top:8px}
.gall{display:flex;align-items:center;gap:8px}.gall .gcard{flex:1;min-width:0}.gallr{width:22px;text-align:center;color:var(--muted);font-variant-numeric:tabular-nums}
.gduel .gdv{display:grid;grid-template-columns:1fr auto 1fr;align-items:center;text-align:center;gap:8px}.gdv b{display:block;overflow-wrap:anywhere}.gdv em{font-style:normal;color:var(--muted);font-size:13px}.gdv>span{font-weight:900;color:var(--gold)}.gdbar{height:10px;border-radius:99px;background:#f87171;overflow:hidden}.gdbar i{display:block;height:100%;background:var(--green)}
.gbdg{display:inline-grid;place-items:center;width:18px;height:18px;margin-left:4px;border-radius:6px;font-size:11px;line-height:1;vertical-align:middle;background:color-mix(in srgb,var(--gc) 28%,var(--panel2));box-shadow:0 0 0 1px var(--gc)}
.gpg{padding-top:0!important;gap:12px}.gpgh{position:relative;margin:-20px -20px 0;padding:30px 20px 18px;text-align:center;border-radius:22px 22px 0 0;background:linear-gradient(160deg,color-mix(in srgb,var(--gc) 55%,#000),color-mix(in srgb,var(--gc) 18%,var(--panel)) 75%);overflow:hidden}.gpgh::before{content:"";position:absolute;inset:0;opacity:.7;pointer-events:none}.gpgh>*{position:relative}.gpgh .x{position:absolute;top:12px;right:12px;z-index:2;background:rgba(0,0,0,.35);border-radius:50%;width:36px;height:36px;display:grid;place-items:center}.gpgl{width:84px!important;height:84px!important;font-size:46px!important;margin:0 auto 10px;border-radius:24px;box-shadow:0 0 0 3px var(--gc),0 10px 30px rgba(0,0,0,.5)!important;background:color-mix(in srgb,var(--gc) 30%,#111)!important}.gpgn{margin:0!important;display:block!important;font-size:24px!important;line-height:1.15;text-shadow:0 2px 8px rgba(0,0,0,.7);overflow-wrap:anywhere}.gpgs{display:flex;flex-wrap:wrap;justify-content:center;gap:6px;margin-top:10px}.gpgs span{font-size:12.5px;font-weight:700;padding:4px 10px;border-radius:99px;background:rgba(0,0,0,.4);color:#fff}.gpgs .gpgrec{background:var(--green);color:#06120a}.gpgp small{display:block;font-size:12px;color:var(--muted);margin-top:6px;text-align:center}.gpgpb{height:8px;border-radius:99px;background:var(--panel2);overflow:hidden}.gpgpb i{display:block;height:100%;border-radius:99px;background:linear-gradient(90deg,var(--gc),color-mix(in srgb,var(--gc) 50%,#fff))}.gpgg{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}.gpgt{background:var(--panel2);border:1px solid var(--line);border-radius:14px;padding:10px 4px;text-align:center;min-width:0}.gpgt b{display:block;font-family:var(--f-head);font-size:18px}.gpgt small{display:block;font-size:11px;color:var(--muted);margin-top:2px}.gpgm{font-style:italic;color:var(--text);background:color-mix(in srgb,var(--gc) 12%,var(--panel2));border-left:3px solid var(--gc);border-radius:10px;padding:10px 12px;font-size:14px}.gpgr{display:inline-block;font-size:11.5px;font-weight:700;padding:1px 8px;border-radius:99px;background:var(--panel2);border:1px solid var(--line);margin-right:6px}.gpgr.own{background:color-mix(in srgb,var(--gold) 22%,transparent);border-color:var(--gold);color:var(--gold)}.gpgme{text-align:center;align-self:center}
.v6gx.gban{position:relative;overflow:hidden}.v6gx.gban::before{content:"";position:absolute;inset:0 0 auto 0;height:70px;opacity:.55;pointer-events:none}
.gbsw.gb-flamme,.v6gx.gb-flamme::before,.gpgh.gb-flamme::before{background:linear-gradient(120deg,#7f1d1d,#ea580c,#facc15)}.gbsw.gb-ocean,.v6gx.gb-ocean::before,.gpgh.gb-ocean::before{background:linear-gradient(120deg,#0c4a6e,#0891b2,#67e8f9)}
.gbsw.gb-nuit,.v6gx.gb-nuit::before,.gpgh.gb-nuit::before{background:linear-gradient(120deg,#020617,#312e81,#7c3aed)}.gbsw.gb-or,.v6gx.gb-or::before,.gpgh.gb-or::before{background:linear-gradient(120deg,#78350f,#d6b46a,#fef3c7)}
.gbsw.gb-carbone,.v6gx.gb-carbone::before,.gpgh.gb-carbone::before{background:repeating-linear-gradient(45deg,#18181b 0 6px,#27272a 6px 12px)}.gbsw.gb-aurore,.v6gx.gb-aurore::before,.gpgh.gb-aurore::before{background:linear-gradient(120deg,#22d3ee,#a78bfa,#f472b6,#34d399)}
.v6gx.gban>*{position:relative}
.gsh{border-radius:0!important}.v6glogo{line-height:1!important;font-style:normal!important;display:grid!important;place-items:center!important;text-align:center;padding:0;box-sizing:border-box;overflow:hidden}.gpo .v6glogo{margin:0 auto}.gs-ecu{clip-path:polygon(0 0,100% 0,100% 55%,50% 100%,0 55%)}.gs-rond{border-radius:50%!important}.gs-hexa{clip-path:polygon(25% 3%,75% 3%,100% 50%,75% 97%,25% 97%,0 50%)}.gs-losange{clip-path:polygon(50% 0,100% 50%,50% 100%,0 50%)}
.gpo{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}.gpo button{display:grid;justify-items:center;gap:5px;padding:8px 4px;border-radius:12px;border:1px solid var(--line);background:var(--panel2);color:var(--text);font:inherit;font-size:12px;cursor:pointer}.gpo button.on{border-color:#f5c451;box-shadow:0 0 0 1px #f5c451}
.gbsw{display:block;width:100%;height:22px;border-radius:7px}.gpcol{width:100%;height:42px;border:1px solid var(--line);border-radius:12px;background:var(--panel2);padding:4px}
.gprole{align-items:center;gap:8px}.gprole .select{max-width:170px}
.ggar .ggs{position:relative;display:grid;gap:3px}.ggs small{color:var(--muted);font-size:11px;text-align:center;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.ggx{position:absolute;top:-6px;right:-6px;background:var(--panel2);border-radius:50%;z-index:3}
.ggc{border:0;padding:0;background:none;cursor:pointer}
body.lowfx #snow,body.lowfx .snowcap,body.lowfx .au-track{display:none!important}
body.lowfx .card.holo::after,body.lowfx .card.holo::before,body.lowfx .card .shine,body.lowfx .ed1tag,body.lowfx .decor{animation:none!important}
body.lowfx *{backdrop-filter:none!important;-webkit-backdrop-filter:none!important}
.a2st{display:grid;gap:8px}.a2st div{display:flex;align-items:center;gap:10px;padding:10px 12px;border-radius:12px;background:var(--panel2);border:1px solid var(--line2);font-size:14px}.a2st div>b:first-child{flex:none;width:26px;height:26px;border-radius:50%;display:grid;place-items:center;background:var(--green);color:#111;font-size:13px}
.grecp{margin-top:14px}.grecr{cursor:pointer}.greqp{margin-bottom:12px}.greqp .lrow{gap:8px}.greqp .btn{padding:8px 12px}
.tierp{font-weight:800!important}.tierp.tier-bronze{background:rgba(205,127,50,.18)!important;color:#f0b27a!important}.tierp.tier-argent{background:rgba(203,213,225,.16)!important;color:#e2e8f0!important}.tierp.tier-or{background:rgba(245,196,81,.2)!important;color:#fde68a!important}.tierp.tier-platine{background:linear-gradient(90deg,rgba(125,211,252,.22),rgba(196,181,253,.22))!important;color:#e0f2fe!important}
.secg{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.secc{display:grid;justify-items:center;text-align:center;gap:3px;padding:12px 8px;border-radius:14px;background:var(--panel2);border:1px solid var(--line2);opacity:.55}.secc.on{opacity:1;border-color:rgba(245,196,81,.45)}.secc span{font-size:26px}.secc b{font-size:13.5px}.secc small{font-size:11.5px;color:var(--muted)}
body.retro{--bg:#12002b;--panel:#1d0640;--panel2:#26094f;--line:#3b0f6e;--line2:#4c1590;--green:#ff4fd8;--green-d:#a21caf;--text:#fdf4ff;--muted:#c4b5fd;background:#12002b;background-image:linear-gradient(transparent 0 calc(100% - 1px),rgba(255,79,216,.18) 0),linear-gradient(90deg,transparent 0 calc(100% - 1px),rgba(34,211,238,.14) 0);background-size:44px 44px;background-attachment:fixed}
body.retro .btn.green,body.retro .btn.pro{background:linear-gradient(90deg,#ff4fd8,#22d3ee)!important;color:#12002b!important}
body.retro h1,body.retro h2,body.retro .heye{text-shadow:0 0 12px rgba(255,79,216,.55)}
.gpin{margin:0 0 12px;border-color:rgba(245,196,81,.4)}.gpint{white-space:pre-wrap;font-size:14.5px;line-height:1.45;margin-top:6px}
.gperk{display:flex;align-items:center;gap:10px;opacity:.55;font-size:13.5px}.gperk.on{opacity:1}.gperk>span{font-size:18px;width:24px;text-align:center}.gperk em{font-style:normal;color:var(--muted);font-size:11.5px}
.gwar{display:flex;align-items:center;gap:10px;padding:8px 10px;border-radius:12px;background:var(--panel2)}.gwar.me{border:1px solid rgba(245,196,81,.5)}.gwar b{width:26px;text-align:center}.gwar em{font-style:normal;font-weight:700;color:var(--green)}
.gtro{display:flex;flex-wrap:wrap;gap:6px}.gtro span{padding:4px 9px;border-radius:999px;background:var(--panel2);font-size:12px}
.atel{margin-bottom:18px}.atelg{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}.atelg .btn{display:grid;gap:1px;padding:10px 4px;min-width:0}.atelg .btn b{font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.atelg small{font-size:11px;color:var(--muted);font-weight:600;white-space:nowrap}.atelc{margin-top:10px}
.evbar{display:flex;align-items:center;gap:12px;margin-bottom:12px;border-color:rgba(245,196,81,.45)}.evbar .eve{font-size:30px}.evbar b{display:block}.evbar small{display:block;color:var(--muted);font-size:12.5px;margin-top:2px}.evok{font-style:normal;color:var(--green);font-weight:800;font-size:18px}
.evbar.ev-valentin{background:linear-gradient(135deg,rgba(244,63,94,.25),rgba(236,72,153,.12))}.evbar.ev-paques{background:linear-gradient(135deg,rgba(163,230,53,.2),rgba(250,204,21,.14))}.evbar.ev-avril{background:linear-gradient(135deg,rgba(56,189,248,.22),rgba(14,165,233,.1))}.evbar.ev-ete{background:linear-gradient(135deg,rgba(251,191,36,.28),rgba(249,115,22,.14))}.evbar.ev-anniv{background:linear-gradient(135deg,rgba(245,196,81,.3),rgba(232,121,249,.14))}.evbar.ev-halloween{background:linear-gradient(135deg,rgba(249,115,22,.3),rgba(88,28,135,.3))}.evbar.ev-bf{background:linear-gradient(135deg,#000,#1c1917);border-color:#f5c451}
body.ev-valentin::after{content:"💗  💕  💗  💕  💗";position:fixed;left:0;right:0;top:-40px;text-align:center;font-size:22px;opacity:.5;pointer-events:none;z-index:1;animation:evfall 9s linear infinite;letter-spacing:40px}
body.ev-halloween .card:not(.big){filter:saturate(.8) contrast(1.05)}body.ev-halloween::after{content:"🦇";position:fixed;right:10%;top:16%;font-size:26px;opacity:.7;pointer-events:none;z-index:1;animation:evbat 7s ease-in-out infinite}
body.ev-ete::before{content:"";position:fixed;inset:0;pointer-events:none;z-index:0;background:radial-gradient(circle at 85% -5%,rgba(251,191,36,.22),transparent 45%)}
@keyframes evfall{to{transform:translateY(110vh)}}@keyframes evbat{0%,100%{transform:translate(0,0)}50%{transform:translate(-60vw,10vh) scale(1.2)}}
.pegg{position:fixed;z-index:60;font-size:26px;background:none;border:0;cursor:pointer;filter:drop-shadow(0 2px 6px rgba(0,0,0,.5));animation:eggw 2.4s ease-in-out infinite}@keyframes eggw{0%,100%{transform:rotate(-8deg)}50%{transform:rotate(8deg)}}
body.lowfx.ev-valentin::after,body.lowfx.ev-halloween::after{display:none}
`;
  const st = document.createElement("style"); st.textContent = css; document.head.appendChild(st);

  // ---------- options Pro : mode OLED, icône dorée ----------
  function applyOpts() {
    const on = vip();
    document.body.classList.toggle("oled", !!(on && S.set && S.set.oled && !S.set.light));
    const gold = !!(on && S.set && S.set.proicon);
    const ati = document.querySelector('link[rel="apple-touch-icon"]'); if (ati) ati.href = gold ? "icons/apple-touch-icon-pro.png" : "icons/apple-touch-icon.png";
    const mf = document.querySelector('link[rel="manifest"]'); if (mf) mf.href = gold ? "manifest-pro.webmanifest" : "manifest.webmanifest";
  }

  // ---------- état Pro (ancienneté, cadeau du mois) ----------
  let loaded = "";
  async function proLoad(force) {
    if (!ON() || !vip()) return; const me = S.user.name;
    if (loaded === me && !force) return; loaded = me;
    try {
      const [pi, g] = await Promise.all([R("get_pro_info", { name: me }).catch(() => null), R("get_pro_gift").catch(() => null)]);
      U.proInfo = U.proInfo || {}; U.proInfo[me] = pi || null; U.pgift = g || null;
      applyOpts(); render(true);
    } catch (e) {}
  }

  // titre « Fidèle » après 6 mois de Pro
  const oMT = window.myTitles;
  if (typeof oMT === "function") window.myTitles = function () {
    const t = oMT.apply(this, arguments) || [];
    const pi = S && S.user && (U.proInfo || {})[S.user.name];
    return pi && pi.since && months(pi.since) >= 6 && !t.includes("fidele") ? t.concat("fidele") : t;
  };

  // cadeau d'abonnement du mois, en haut de l'écran des paquets
  const oPacks = V.packs;
  V.packs = function () {
    const h = oPacks.apply(this, arguments); const g = U.pgift; if (!g || !vip()) return h;
    if (g.ready) return `<button class="lchbar pgift" data-act="pgift"><span>🎁</span><b class="grow">Cadeau Pro du mois : 5 paquets, 1&nbsp;000 pistons et une surprise !</b><em>Ouvrir</em></button>` + h;
    return h;
  };
  Object.assign(OA, {
    pgift: async el => {
      el.disabled = true;
      try {
        const r = await R("claim_pro_gift"); U.pgift = Object.assign({}, U.pgift, { ready: false });
        try { if (window.jingle) jingle(); } catch (e) {}
        modal(`<div class="pgwin"><div class="pgbig">🎁</div><h2 style="justify-content:center"><span>Merci d'être Pro depuis ${r.m} mois !</span></h2>
          <div class="pgrow"><div><b>+${fmt(r.packs)}</b><span>paquets</span></div><div><b>+${fmt(r.coins)}</b><span>pistons</span></div></div>
          ${r.card != null && CARS[r.card] ? `<div class="label" style="text-align:center">Surprise !</div><div style="display:flex;justify-content:center">${cardHTML(r.card, { big: true })}</div>` : `<div class="fine" style="text-align:center">${r.packs > 5 ? "Surprise : 3 paquets en plus !" : "Surprise : 2 500 pistons en plus !"}</div>`}
          <div class="fine" style="text-align:center">Prochain cadeau dans environ un mois.</div>
          <button class="btn pro block" data-act="close">Génial</button></div>`);
        await API().sync(); render(true);
      } catch (x) { toast(x.message); el.disabled = false; }
    },
  });

  // ---------- qui a regardé ma vente ----------
  document.addEventListener("click", e => {
    const el = e.target.closest && e.target.closest('[data-act="listing"]'); if (!el || !ON()) return;
    const id = +el.dataset.id; const l = (S.listings || []).find(x => +x.id === id);
    if (l && !l.mine) R("log_listing_view", { lid: id }).catch(() => {});
  }, true);
  U.lviews = U.lviews || {};
  const oListing = V.listing;
  V.listing = function () {
    let h = oListing.apply(this, arguments); if (!ON()) return h;
    const l = (S.listings || []).find(x => x.id === U.lid); if (!l || !l.mine) return h;
    const v = U.lviews[l.id];
    if (v === undefined) { U.lviews[l.id] = null; R("listing_viewers", { lid: +l.id }).then(r => { U.lviews[l.id] = r || { n: 0 }; if (U.view === "listing") render(true); }).catch(() => {}); }
    const box = !v ? "" : `<div class="panel stack lvw"><div class="headrow"><b>👀 ${v.n} joueur${v.n > 1 ? "s ont" : " a"} regardé ta vente</b>${v.pro ? '<span class="pill">PRO</span>' : ""}</div>${v.pro ? (v.who || []).map(w => `<div class="mdrow"><span>${nm(w.u)}</span><em>${new Date(w.at).toLocaleString("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</em></div>`).join("") || '<div class="fine">Personne pour l\'instant.</div>' : `<div class="fine">Découvre qui la regarde avec Paddock Pro.</div><button class="btn pro" data-act="getpro">Obtenir Paddock Pro</button>`}</div>`;
    return h + box;
  };

  // ---------- ma collection face à la moyenne ----------
  const oStats = V.stats;
  if (typeof oStats === "function") V.stats = function () {
    const h = oStats.apply(this, arguments); if (!vip() || !ON()) return h;
    if (U.ravg === undefined) { U.ravg = null; R("get_rarity_avg").then(r => { U.ravg = r || {}; render(true); }).catch(() => {}); }
    const a = U.ravg; if (!a) return h;
    const rows = ["L", "UR", "SR", "R", "PC", "C"].filter(r => a[r]).map(r => { const me = a[r].me, av = a[r].avg, mx = Math.max(1, me, av), d = av ? Math.round((me - av) / av * 100) : 0;
      return `<div class="ravg"><span class="crr" style="--rc:var(--c${r})">${r}</span><div class="grow"><div class="ravb"><i style="width:${(me / mx * 100).toFixed(1)}%;background:var(--c${r})"></i></div><div class="ravb avg"><i style="width:${(av / mx * 100).toFixed(1)}%"></i></div></div><div class="ravn"><b>${fmt(me)}</b><small>moy. ${fmt(av)}</small></div><em class="${d >= 0 ? "up" : "dn"}">${d >= 0 ? "+" : ""}${d} %</em></div>`; }).join("");
    return h + `<div class="panel stack" style="margin-top:12px"><div class="headrow"><b>Toi face à la moyenne des joueurs</b><span class="pill">PRO</span></div><div class="fine">Voitures uniques par rareté. Barre fine : la moyenne de tous les joueurs.</div>${rows}</div>`;
  };

  // ---------- réglages : options Pro et crédits ----------
  const oSet = V.settings;
  V.settings = function () {
    const h = oSet.apply(this, arguments);
    const tg = (k, l, on, d) => `<button class="mtile tg ${on ? "on" : ""}" data-act="proset" data-k="${k}" role="switch" aria-checked="${!!on}"><span style="font-size:20px">${d}</span><span>${l}</span><small>${on ? "Activé" : "Désactivé"}</small></button>`;
    const pro = vip() ? `<div class="mgt">Options Pro 💎</div><div class="mgrid">${tg("oled", "Mode OLED", S.set.oled, "⚫")}${tg("proicon", "Icône dorée", S.set.proicon, "👑")}${tg("hd", "Photos HD", S.set.hd !== false, "🖼️")}</div>${S.set.proicon ? '<div class="fine" style="margin:6px 4px 0">Pour voir l\'icône dorée : retire Paddock de ton écran d\'accueil, puis rajoute-le (Partager › Sur l\'écran d\'accueil).</div>' : ""}` : "";
    const cr = `<button class="btn ghost block" data-act="credits" style="margin-top:14px">❤️ Crédits et membres Pro</button>`;
    const i = h.lastIndexOf("</div>"); return i > 0 ? h.slice(0, i) + pro + cr + h.slice(i) : h + pro + cr;
  };
  Object.assign(OA, {
    proset: (el, d) => { if (!vip()) return; const k = d.k; S.set[k] = k === "hd" ? S.set.hd === false : !S.set[k]; save(); applyOpts(); render(true); },
    credits: async () => {
      modal(`<h2><span>Crédits</span><button class="x" data-act="close" aria-label="Fermer">${I.x}</button></h2><div class="spin"></div>`);
      let L = []; try { L = ON() ? (await R("get_pro_wall")) || [] : []; } catch (e) {}
      modal(`<h2><span>Crédits</span><button class="x" data-act="close" aria-label="Fermer">${I.x}</button></h2><div class="stack crd">
        <div class="crdh"><b>Paddock</b><span>Créé par Valentin</span></div>
        <div class="label">Merci à nos membres Paddock Pro 💎</div>
        <div class="crdl">${L.map(n => `<span>${esc(n)}</span>`).join("") || '<span class="fine">Bientôt ton nom ici !</span>'}</div>
        <div class="fine" style="text-align:center">Chaque abonnement aide le jeu à grandir. Merci ❤️</div>${vip() ? "" : '<button class="btn pro block" data-act="getpro">Rejoindre les membres Pro</button>'}</div>`);
    },
    nfilt: (el, d) => {
      const m = el.closest(".modal") || document; m.querySelectorAll(".nfch button").forEach(b => b.classList.toggle("on", b === el));
      m.querySelectorAll(".nfl > .lrow").forEach(r => { r.style.display = !d.k || r.dataset.nc === d.k ? "" : "none"; });
    },
  });

  // ---------- écuries Pro : bannière, blason, rôles, garage partagé ----------
  const ROLES = { capitaine: "🧢 Capitaine", mecanicien: "🔧 Mécanicien", pilote: "🏎️ Pilote", recrue: "🌱 Recrue" };
  const GBAN = { flamme: "Flamme", ocean: "Océan", nuit: "Nuit", or: "Or", carbone: "Carbone", aurore: "Aurore" };
  const GSHP = { ecu: "Écu", rond: "Rond", hexa: "Hexagone", losange: "Losange" };
  window.gRole = n => { const r = U.gpro && U.gpro.roles && U.gpro.roles[n]; return r && ROLES[r] ? ROLES[r] : ""; };
  async function gproLoad(force) {
    if (!ON() || !S.guild) return; if (U.gpro && U.gpro._g === S.guild.name && !force) return;
    U.gpro = { _g: S.guild.name, loading: 1 };
    try { const r = await R("guild_pro", { gname: S.guild.name }); U.gpro = Object.assign({ _g: S.guild.name }, r || {}); if (U.view === "guild") render(true); } catch (e) {}
  }
  const oGuild = V.guild;
  V.guild = function () {
    let h = oGuild.apply(this, arguments); if (!ON() || !S.guild || (U.gtab || "g") === "r") return h;
    gproLoad(); const G = U.gpro; if (!G || !G.pro) return h;
    if (G.banner) h = h.replace('class="panel stack v6gx"', `class="panel stack v6gx gban gb-${G.banner}"`);
    if (G.shape) h = h.replace('<div class="v6glogo">', `<div class="v6glogo gsh gs-${G.shape}">`);
    const own = S.guild.owner === S.user.name, slots = [];
    for (let i = 0; i < 12; i++) { const x = (G.garage || []).find(y => y.s === i);
      slots.push(x && CARS[x.c] ? `<div class="ggs">${cardHTML(x.c, { act: "allinfo" })}<small>${esc(x.u)}</small>${x.u === S.user.name || own ? `<button class="x ggx" data-act="ggrm" data-s="${i}" aria-label="Retirer">${I.x}</button>` : ""}</div>` : `<button class="slot" data-act="ggpick" data-s="${i}" aria-label="Ajouter une voiture">+</button>`); }
    U.ggar = `<div class="panel stack" style="margin-top:12px"><div class="headrow"><b>Garage de l'écurie</b><span class="pill">PRO</span></div><div class="fine">Chaque membre peut exposer ses plus belles voitures. 12 places.</div><div class="vit ggar">${slots.join("")}</div></div>`;
    return h + `<div class="panel stack" style="margin-top:12px"><div class="headrow"><b>Garage de l'écurie</b><span class="pill">PRO</span></div><div class="fine">Chaque membre peut exposer ses plus belles voitures. 12 places.</div><div class="vit ggar">${slots.join("")}</div></div>`;
  };
  const oGx = OA.gxedit;
  Object.assign(OA, {
    gxedit: (el, d) => {
      if (oGx) oGx(el, d); if (!vip() || !S.guild || S.guild.owner !== S.user.name) return;
      const G = U.gpro || {}, m = $(".modal .stack"); if (!m) return; U.gpb = G.banner || ""; U.gps = G.shape || "";
      const mem = (S.guild.members || []).filter(n => n !== S.user.name);
      const sec = document.createElement("div"); sec.className = "stack gpx";
      sec.innerHTML = `<div class="label">Couleur libre 💎</div><input type="color" class="gpcol" value="${esc(U.gxc || "#cfb27a")}" oninput="U.gxc=this.value">
        <div class="label">Blason 💎</div><div class="gpo">${Object.keys(GSHP).map(k => `<button class="${U.gps === k ? "on" : ""}" data-act="gpsh" data-v="${k}"><i class="v6glogo sm gsh gs-${k}" style="--gc:${esc(U.gxc || "#cfb27a")}">${esc((U.gex && U.gex[S.guild.name] && U.gex[S.guild.name].logo) || "🏁")}</i>${GSHP[k]}</button>`).join("")}</div>
        <div class="label">Bannière 💎</div><div class="gpo">${Object.keys(GBAN).map(k => `<button class="${U.gpb === k ? "on" : ""}" data-act="gpbn" data-v="${k}"><i class="gbsw gb-${k}"></i>${GBAN[k]}</button>`).join("")}</div>
        ${mem.length ? `<div class="label">Rôles 💎</div>${mem.map(n => `<div class="row gprole"><span class="grow">${esc(n)}</span><select class="select" data-n="${esc(n)}" onchange="OA.gprole(this)"><option value="">Membre</option>${Object.keys(ROLES).map(k => `<option value="${k}" ${(G.roles || {})[n] === k ? "selected" : ""}>${ROLES[k]}</option>`).join("")}</select></div>`).join("")}` : ""}`;
      const save = m.querySelector('[data-act="gxsave"]'); m.insertBefore(sec, save || null);
    },
    gpsh: (el, d) => { U.gps = U.gps === d.v ? "" : d.v; el.parentElement.querySelectorAll("button").forEach(b => b.classList.toggle("on", b === el && !!U.gps)); },
    gpbn: (el, d) => { U.gpb = U.gpb === d.v ? "" : d.v; el.parentElement.querySelectorAll("button").forEach(b => b.classList.toggle("on", b === el && !!U.gpb)); },
    gprole: async sel => { try { await R("set_guild_role", { name: sel.dataset.n, role: sel.value }); toast("Rôle mis à jour."); gproLoad(true); } catch (x) { toast(x.message); } },
    ggpick: (el, d) => {
      U.ggs = +d.s; U.ggq = "";
      const draw = () => { const q = (U.ggq || "").toLowerCase(); const ids = Object.keys(S.col).map(Number).filter(id => CARS[id] && (!q || CARS[id].n.toLowerCase().includes(q))).sort((a, b) => RAR.indexOf(CARS[a].r) - RAR.indexOf(CARS[b].r)).slice(0, 60);
        const g = document.getElementById("ggpg"); if (g) g.innerHTML = ids.map(id => cardHTML(id, { tag: "button", act: "ggput", cls: "ggc" })).join("") || '<div class="fine">Aucune voiture trouvée.</div>'; };
      modal(`<h2><span>Exposer une voiture</span><button class="x" data-act="close" aria-label="Fermer">${I.x}</button></h2><div class="stack"><input class="input" id="ggq" placeholder="Chercher dans ma collection" oninput="U.ggq=this.value;OA._ggdraw()"><div class="pickgrid" id="ggpg"></div></div>`);
      OA._ggdraw = draw; draw();
    },
    ggput: async (el, d) => { try { await R("guild_garage_put", { s: U.ggs, card: +d.card }); closeModal(); toast("Voiture exposée dans le garage de l'écurie 🏁"); await gproLoad(true); } catch (x) { toast(x.message); } },
    ggrm: async (el, d) => { try { await R("guild_garage_rm", { s: +d.s }); await gproLoad(true); } catch (x) { toast(x.message); } },
  });
  // enregistre bannière + blason en même temps que le logo et la couleur
  const oGs = OA.gxsave;
  if (oGs) OA.gxsave = async (el, d) => {
    const pro = vip() && S.guild && S.guild.owner === S.user.name && document.querySelector(".gpx");
    if (pro) { try { await R("set_guild_pro", { banner: U.gpb || null, shape: U.gps || null }); } catch (x) { toast(x.message); } }
    await oGs(el, d); if (pro) gproLoad(true);
  };

  // ---------- pop-up instantané quand l'équipe offre un cadeau ----------
  const GQ = [];
  const gSeen = () => { try { return JSON.parse(localStorage.getItem("paddock-giftseen") || "[]"); } catch (e) { return []; } };
  const gMark = ts => { try { localStorage.setItem("paddock-giftseen", JSON.stringify(gSeen().concat(ts).slice(-40))); } catch (e) {} };
  const isGift = x => /^Cadeau de l'équipe Paddock : /.test(x.txt || "");
  function showGift(pk, pi) {
    try { if (window.jingle) jingle(); else if (window.blip) { blip(880, .12); setTimeout(() => blip(1320, .16), 140); } } catch (e) {}
    modal(`<div class="pgwin"><div class="pgbig">🎁</div><div class="heye" style="text-align:center">Cadeau de l'équipe Paddock</div><h2 style="justify-content:center"><span>Tu as reçu un cadeau !</span></h2>
      <div class="pgrow"${pk && pi ? "" : ' style="grid-template-columns:1fr"'}>${pk ? `<div><b>+${fmt(pk)}</b><span>paquet${pk > 1 ? "s" : ""}</span></div>` : ""}${pi ? `<div><b>+${fmt(pi)}</b><span>pistons</span></div>` : ""}</div>
      <div class="fine" style="text-align:center">Merci de faire vivre Paddock ❤️</div>
      ${pk ? '<button class="btn green block" data-act="close" onclick="setTimeout(()=>go(\'packs\'),50)">Ouvrir mes paquets</button>' : '<button class="btn green block" data-act="close">Merci !</button>'}</div>`);
  }
  function giftTick() {
    if (typeof S === "undefined" || !S || !S.user || U.view === "reveal") return;
    const lay = document.getElementById("layer"); if (lay && lay.children.length) return;
    if (GQ.length) { const g = GQ.shift(); showGift(g.p, g.c); return; }
    // secours : cadeau vu dans les notifications (si le pop-up instantané n'a pas pu passer)
    if (!S.notifs) return; const seen = gSeen();
    const n = S.notifs.find(x => !x.read && Date.now() - x.t < 3 * 864e5 && isGift(x) && !seen.includes(x.t)); if (!n) return;
    gMark(n.t); const w = n.txt; const num = re => { const m = w.match(re); return m ? +m[1].replace(/\s/g, "") : 0; };
    showGift(num(/(\d[\d\s]*) paquets?/), num(/(\d[\d\s]*) pistons/));
  }
  let gpBusy = false;
  async function giftPoll() {
    if (gpBusy || !ON() || document.hidden || typeof S === "undefined" || !S || !S.user) return; gpBusy = true;
    try {
      const r = await R("my_gift_ping");
      if (r && r.length) {
        r.forEach(g => GQ.push(g));
        await API().sync().catch(() => {});
        (S.notifs || []).filter(isGift).forEach(x => { if (!gSeen().includes(x.t)) gMark(x.t); });
        if (U.view !== "reveal") render(true); giftTick();
      }
    } catch (e) {} finally { gpBusy = false; }
  }
  setInterval(giftTick, 2000);
  setInterval(giftPoll, 6000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) giftPoll(); });

  // ---------- journal des erreurs et photos cassées (pour la modération) ----------
  let errN = 0; const errSeen = new Set();
  function logErr(m, src) {
    if (!ON() || errN >= 6 || !m) return; const k = String(m).slice(0, 160); if (errSeen.has(k)) return; errSeen.add(k); errN++;
    R("log_client_error", { m: k, src: String(src || "").slice(0, 200), ua: navigator.userAgent.slice(0, 160), v: location.pathname + " · " + (U.view || "") }).catch(() => {});
  }
  window.addEventListener("error", e => {
    const t = e.target;
    if (t && t.tagName === "IMG") { const c = t.closest && t.closest("[data-card]"); if (c && t.classList.contains("phimg") && !t.dataset.lo) badImg(+c.dataset.card); return; }
    logErr(e.message, (e.filename || "").split("/").pop() + ":" + (e.lineno || 0));
  }, true);
  window.addEventListener("unhandledrejection", e => { const m = e.reason && (e.reason.message || String(e.reason)); if (m && !/fetch|network|load failed|abort/i.test(m)) logErr("Promesse : " + m, ""); });
  const BAD = new Set(); let badT = null, badN = 0;
  function badImg(id) { if (!ON() || !(id >= 0) || BAD.has(id) || badN >= 30) return; BAD.add(id); badN++; clearTimeout(badT); badT = setTimeout(() => { const ids = [...BAD]; BAD.clear(); R("report_broken_imgs", { ids }).catch(() => {}); }, 8000); }
  const oMod = V.mod;
  if (typeof oMod === "function") V.mod = function () {
    const h = oMod.apply(this, arguments); try { if (!isMod(S.user.name)) return h; } catch (e) { return h; }
    return `<div class="row" style="gap:8px;margin-bottom:10px"><button class="btn ghost" data-act="moderrs" style="flex:1">🐞 Erreurs des joueurs</button><button class="btn ghost" data-act="modimgs" style="flex:1">🖼️ Photos cassées</button></div><button class="btn ghost block" data-act="modbugs" style="margin-bottom:10px">🐞 Bugs signalés par les joueurs</button>` + h;
  };
  Object.assign(OA, {
    moderrs: async () => {
      modal(`<h2><span>Erreurs des joueurs</span><button class="x" data-act="close" aria-label="Fermer">${I.x}</button></h2><div class="spin"></div>`);
      let L = []; try { L = (await R("mod_client_errors")) || []; } catch (x) { toast(x.message); }
      modal(`<h2><span>Erreurs des joueurs</span><button class="x" data-act="close" aria-label="Fermer">${I.x}</button></h2>${L.length ? `<button class="btn ghost block" data-act="modclear" data-w="errors" style="margin-bottom:10px">🗑️ Vider la liste (${L.length})</button>` : ""}<div class="stack" style="max-height:66vh;overflow:auto">${L.map(e => `<div class="lrow" style="display:block"><b style="font-size:13px">${esc(e.m)}</b><div class="fine">${e.n > 1 ? `×${e.n} · ` : ""}${esc(e.u || "?")} · ${new Date(e.at).toLocaleString("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })} · ${esc(e.v || "")}</div><div class="fine" style="opacity:.7">${esc(e.src || "")} · ${esc(/Android/.test(e.ua) ? "Android" : /iPhone|iPad/.test(e.ua) ? "iPhone" : "Ordinateur")}</div></div>`).join("") || '<div class="fine">Aucune erreur enregistrée 🎉</div>'}</div>`);
    },
    modclear: (el, d) => { modal(`<h2><span>Vider la liste ?</span><button class="x" data-act="close" aria-label="Fermer">${I.x}</button></h2><div class="stack"><div style="color:var(--muted)">${d.w === "errors" ? "Toutes les erreurs des joueurs" : "Toutes les photos cassées signalées"} seront effacées. Les nouvelles continueront d'arriver.</div><button class="btn danger block" data-act="modcleargo" data-w="${d.w}">Oui, vider</button><button class="btn ghost block" data-act="close">Annuler</button></div>`); },
    modcleargo: async (el, d) => { el.disabled = true; try { await R("mod_clear_logs", { what: d.w }); toast("Liste vidée 🧹"); OA[d.w === "errors" ? "moderrs" : "modimgs"](); } catch (x) { toast(x.message); el.disabled = false; } },
    modimgs: async () => {
      modal(`<h2><span>Photos cassées</span><button class="x" data-act="close" aria-label="Fermer">${I.x}</button></h2><div class="spin"></div>`);
      let L = []; try { L = (await R("mod_broken_imgs")) || []; } catch (x) { toast(x.message); }
      modal(`<h2><span>Photos cassées</span><button class="x" data-act="close" aria-label="Fermer">${I.x}</button></h2><div class="fine">Voitures dont la photo ne s'affiche pas chez les joueurs (la carte montre alors un dessin).</div>${L.length ? `<button class="btn ghost block" data-act="modclear" data-w="imgs" style="margin:8px 0 10px">🗑️ Vider la liste (${L.length})</button>` : ""}<div class="stack" style="max-height:66vh;overflow:auto">${L.filter(x => CARS[x.c]).map(x => `<div class="mdrow"><span>#${x.c} · ${esc(CARS[x.c].n)}</span><em>${x.n} joueur${x.n > 1 ? "s" : ""}</em></div>`).join("") || '<div class="fine">Aucune photo cassée signalée 🎉</div>'}</div>`);
    },
  });

  // ---------- connexion perdue ----------
  window.addEventListener("offline", () => { try { toast("📶 Connexion perdue : le jeu reprendra dès que le réseau revient."); } catch (e) {} });
  window.addEventListener("online", () => { try { toast("✅ Connexion retrouvée"); if (ON()) API().sync().then(() => render(true)).catch(() => {}); } catch (e) {} });

  // ---------- animations allégées sur les téléphones modestes ----------
  const slowDev = () => { try { return matchMedia("(prefers-reduced-motion: reduce)").matches || (navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 3; } catch (e) { return false; } };
  function applyFx() { if (typeof S === "undefined" || !S || !S.set) return; const v = S.set.lowfx; document.body.classList.toggle("lowfx", v === true || (v == null && slowDev())); }
  const oSet2 = V.settings;
  V.settings = function () {
    const h = oSet2.apply(this, arguments); const v = S.set.lowfx, on = v === true || (v == null && slowDev());
    const btn = `<button class="btn ghost block" data-act="lowfx" style="margin-top:10px">${on ? "✨ Animations réduites : activées" : "✨ Animations réduites : désactivées"}${v == null ? " (auto)" : ""}</button>`;
    const bug = ON() ? `<button class="btn ghost block" data-act="bugrep" style="margin-top:10px">🐞 Signaler un bug</button>` : "";
    const i = h.lastIndexOf('<button class="btn ghost block" data-act="credits"'); return i > 0 ? h.slice(0, i) + btn + bug + h.slice(i) : h + btn + bug;
  };
  OA.lowfx = () => { const on = document.body.classList.contains("lowfx"); S.set.lowfx = !on; save(); applyFx(); render(true); toast(!on ? "Animations réduites : le jeu sera plus fluide." : "Toutes les animations sont de retour."); };

  // ---------- vibration sur les grosses cartes ----------
  let vibR = null, vibI = -1;
  const oRev = V.reveal;
  if (typeof oRev === "function") V.reveal = function () {
    const h = oRev.apply(this, arguments);
    try { const R2 = U.reveal, id = R2 && R2.ids ? R2.ids[R2.i] : null;
      if (id != null && CARS[id] && (vibR !== R2 || vibI !== R2.i)) { vibR = R2; vibI = R2.i; const r = CARS[id].r; if (navigator.vibrate && (r === "L" || r === "UR")) navigator.vibrate(r === "L" ? [80, 50, 80, 50, 160] : [60, 40, 90]); } } catch (e) {}
    return h;
  };

  // ---------- « ajoute Paddock à ton écran d'accueil », après 3 paquets ----------
  document.addEventListener("click", e => {
    const el = e.target.closest && e.target.closest('[data-act="open"],#packbtn'); if (!el) return;
    try {
      if (STANDALONE || IN_APP || localStorage.getItem("paddock-a2hs")) return;
      const n = +(localStorage.getItem("paddock-opens") || 0) + 1; localStorage.setItem("paddock-opens", n);
      if (n === 3) { localStorage.setItem("paddock-a2hs", "1"); U.a2hsDue = 1; }
    } catch (x) {}
  }, true);
  setInterval(() => {
    if (!U.a2hsDue || U.view === "reveal") return; const lay = document.getElementById("layer"); if (lay && lay.children.length) return; U.a2hsDue = 0;
    const ios = typeof IS_IOS !== "undefined" && IS_IOS, evt = typeof INSTALL_EVT !== "undefined" && INSTALL_EVT;
    modal(`<div class="pgwin"><div class="pgbig">📲</div><h2 style="justify-content:center"><span>Paddock sur ton écran d'accueil</span></h2><div class="fine" style="text-align:center">Ouvre le jeu d'un seul geste, en plein écran, et reçois les notifications de tes enchères et de tes paquets.</div>
      ${ios ? '<div class="a2st"><div><b>1</b><span>Touche le bouton <b>Partager</b> en bas de Safari</span></div><div><b>2</b><span>Choisis <b>Sur l\'écran d\'accueil</b></span></div><div><b>3</b><span>Touche <b>Ajouter</b></span></div></div><button class="btn green block" data-act="close">J\'ai compris</button>'
        : evt ? '<button class="btn green block" data-act="a2hsgo">Installer Paddock</button><button class="btn ghost block" data-act="close">Plus tard</button>'
        : '<div class="a2st"><div><b>1</b><span>Ouvre le menu <b>⋮</b> du navigateur</span></div><div><b>2</b><span>Choisis <b>Ajouter à l\'écran d\'accueil</b></span></div></div><button class="btn green block" data-act="close">J\'ai compris</button>'}</div>`);
  }, 2500);
  OA.a2hsgo = async () => { try { closeModal(); INSTALL_EVT.prompt(); await INSTALL_EVT.userChoice; INSTALL_EVT = null; } catch (e) {} };

  // ---------- les écuries qui recrutent, pour les joueurs sans écurie ----------
  let grecT = 0;
  const oPacks2 = V.packs;
  V.packs = function () {
    const h = oPacks2.apply(this, arguments);
    try {
      if (!ON() || S.guild || isLocked("guild")) return h;
      if (Date.now() - grecT > 300000) { grecT = Date.now(); R("guild_recruiting").then(r => { U.grec = r || []; if (U.view === "packs") render(true); }).catch(() => {}); }
      const L = (U.grec || []).slice(0, 2); if (!L.length) return h;
      return h + `<div class="panel stack grecp"><div class="headrow"><b>🏁 Ces écuries recrutent</b></div>${L.map(r => window.gCardHTML ? gCardHTML(r) : "").join("")}<button class="btn ghost block" data-act="gall">Voir toutes les écuries</button></div>`;
    } catch (e) { return h; }
  };

  // ---------- collections à thème ----------
  const THEMES = [{"k": "films", "n": "Stars du grand écran", "e": "🎬", "p": 7, "ids": [383, 339, 415, 505, 91, 502, 156, 4038, 282, 1206, 65]}, {"k": "police", "n": "Forces de l'ordre", "e": "🚓", "p": 6, "ids": [3942, 6423, 32, 463, 11, 311, 309, 38, 0, 5840]}, {"k": "rallye", "n": "Rois du rallye", "e": "🌲", "p": 7, "ids": [263, 2859, 3561, 3260, 3482, 220, 3823, 4420, 5165, 3265]}, {"k": "concept", "n": "Concept cars", "e": "🔮", "p": 5, "ids": [4147, 3685, 2955, 1739, 1750, 5435, 2267, 2196, 1909, 3651]}, {"k": "elec", "n": "100 % électrique", "e": "⚡", "p": 6, "ids": [483, 484, 16, 27, 199, 538, 435, 150, 490, 475, 406, 564]}, {"k": "drag", "n": "Monstres du drag", "e": "🚦", "p": 7, "ids": [508, 3977, 3976, 3973, 3989, 3961, 3921, 3998, 3982, 3979]}];
  window.THEMES = THEMES;
  U.thcl = U.thcl || null; let thT = 0;
  function thLoad() { if (!ON() || Date.now() - thT < 60000) return; thT = Date.now(); R("get_theme_claims").then(r => { U.thcl = r || []; if (U.view === "collection") render(true); }).catch(() => {}); }
  const oSer = window.seriesHTML;
  if (typeof oSer === "function") window.seriesHTML = function () {
    const h = oSer.apply(this, arguments); thLoad(); const cl = U.thcl || [];
    const rows = THEMES.map(t => { const o = t.ids.filter(id => S.col[id]).length, full = o === t.ids.length, c = cl.includes(t.k);
      return `<details class="serrow" ${full && !c ? "open" : ""}><summary class="lrow"><span class="seremo">${t.e}</span><div class="grow" style="min-width:0"><div style="display:flex;justify-content:space-between;gap:8px"><b>${esc(t.n)}${NB()}</b><span style="color:var(--muted);font-variant-numeric:tabular-nums;white-space:nowrap">${o} / ${t.ids.length}</span></div><div class="bar"><i style="width:${o / t.ids.length * 100}%"></i></div><div style="font-size:12.5px;color:${c ? "var(--green)" : "var(--muted)"};margin-top:5px">${c ? "Complétée · récompense récupérée" : `Récompense : ${t.p} paquets`}</div></div></summary>
        ${full && !c ? `<button class="btn green block" style="margin-top:10px" data-act="thclaim" data-k="${t.k}">Récupérer ${t.p} paquets</button>` : ""}<div class="vit sergrid">${t.ids.map(id => S.col[id] ? cardHTML(id, { act: "allinfo" }) : `<div class="sermiss"><span style="font-size:20px">?</span><b>${esc(CARS[id].n)}</b><span>${RNAME[CARS[id].r]}</span></div>`).join("")}</div></details>`; }).join("");
    return `<div class="label" style="font-weight:600;margin:0 0 10px">Collections à thème ${NB()}</div><div class="stack" style="margin-bottom:22px">${rows}</div><div class="label" style="font-weight:600;margin:0 0 10px">Séries</div>` + h;
  };
  OA.thclaim = async (el, d) => { el.disabled = true; try { const n = await R("claim_theme", { tk: d.k }); U.thcl = (U.thcl || []).concat(d.k); try { blip(880); } catch (e) {} toast(`Collection complétée : +${n} paquets !`); await API().sync(); render(true); } catch (x) { toast(x.message); el.disabled = false; } };

  // ---------- carte de visite qui évolue avec le niveau ----------
  const TIERS = [[50, "platine", "Pilote Platine", "💠"], [25, "or", "Pilote Or", "🥇"], [10, "argent", "Pilote Argent", "🥈"], [0, "bronze", "Pilote Bronze", "🥉"]];
  window.tierOf = lv => TIERS.find(t => lv >= t[0]);
  const oProf = V.profile;
  V.profile = function () {
    let h = oProf.apply(this, arguments);
    try {
      if (U.ptab === "tro") h += secretHTML();
    } catch (e) {}
    return h;
  };

  // ---------- succès cachés ----------
  const ownAll = ids => ids.every(id => S.col && S.col[id]);
  const SECRETS = [
    ["owl", "🦉", "Oiseau de nuit", "Ouvrir un paquet entre 2 h et 5 h du matin", () => !!lsGet("paddock-s-owl")],
    ["v208", "🦁", "Fan du fondateur", "Posséder la 208 de Valentin", () => !!(S.col && S.col[6670])],
    ["bttf", "⚡", "88 miles à l'heure", "Posséder la DeLorean DMC-12", () => !!(S.col && S.col[383])],
    ["fr", "🥖", "Douce France", "Posséder la 2CV, la 4L et la 504", () => ownAll([65, 0, 38])],
    ["tesla", "🔋", "Branché", "Posséder 4 Tesla différentes", () => [483, 484, 485, 486, 487, 488, 3989, 3992].filter(id => S.col && S.col[id]).length >= 4],
    ["k1", "🏛️", "Musée vivant", "Posséder 1 000 voitures différentes", () => Object.keys(S.col || {}).length >= 1000],
    ["leg25", "👑", "Collectionneur de couronnes", "Posséder 25 légendaires", () => Object.keys(S.col || {}).filter(id => CARS[id] && CARS[id].r === "L").length >= 25],
    ["theme", "🎬", "Thématique", "Terminer une collection à thème", () => (U.thcl || []).length > 0],
    ["rich", "💰", "Coffre-fort", "Avoir 100 000 pistons", () => (S.coins || 0) >= 100000],
    ["noel", "🎄", "Esprit de Noël", "Se connecter un 25 décembre", () => !!lsGet("paddock-s-noel")],
  ];
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function secretHTML() {
    const got = SECRETS.filter(x => { try { return x[4](); } catch (e) { return false; } });
    return `<div class="panel stack" style="margin-top:14px"><div class="headrow"><b>Succès cachés ${NB()}</b><span class="pill">${got.length} / ${SECRETS.length}</span></div><div class="secg">${SECRETS.map(x => { const ok = got.includes(x); return `<div class="secc ${ok ? "on" : ""}"><span>${ok ? x[1] : "❔"}</span><b>${ok ? esc(x[2]) : "???"}</b><small>${ok ? esc(x[3]) : "Succès caché"}</small></div>`; }).join("")}</div></div>`;
  }
  function secretCheck() {
    if (typeof S === "undefined" || !S || !S.user) return;
    const d = new Date(); if (d.getMonth() === 11 && d.getDate() === 25) lsSet("paddock-s-noel", "1");
    let seen = []; try { seen = JSON.parse(lsGet("paddock-secrets") || "[]"); } catch (e) {}
    const fresh = SECRETS.filter(x => !seen.includes(x[0]) && (() => { try { return x[4](); } catch (e) { return false; } })());
    if (!fresh.length) return; lsSet("paddock-secrets", JSON.stringify(seen.concat(fresh.map(x => x[0]))));
    if (seen.length || fresh.length < 4) fresh.slice(0, 2).forEach((x, i) => setTimeout(() => toast(`${x[1]} Succès caché débloqué : ${x[2]} !`), 800 + i * 2600));
  }
  document.addEventListener("click", e => { const el = e.target.closest && e.target.closest('[data-act="open"],#packbtn'); if (!el) return; const h = new Date().getHours(); if (h >= 2 && h < 5) lsSet("paddock-s-owl", "1"); }, true);
  setInterval(secretCheck, 15000);

  // ---------- thème rétro années 80 ----------
  function applyRetro() { if (typeof S !== "undefined" && S && S.set) document.body.classList.toggle("retro", !!S.set.retro && !S.set.light); }
  const oSet3 = V.settings;
  V.settings = function () {
    const h = oSet3.apply(this, arguments);
    const btn = `<button class="btn ghost block" data-act="retro" style="margin-top:10px">${S.set.retro ? "🌆 Thème rétro 80 : activé" : "🌆 Thème rétro 80 : désactivé"}</button>`;
    const i = h.lastIndexOf('<button class="btn ghost block" data-act="credits"'); return i > 0 ? h.slice(0, i) + btn + h.slice(i) : h + btn;
  };
  OA.retro = () => { S.set.retro = !S.set.retro; save(); applyRetro(); render(true); };

  // ================= ÉCURIES : annonce, avantages, coffre, guerre, historique =================
  let gmT = 0;
  async function gmLoad(force) {
    if (!ON() || !S.guild) return; if (!force && U.gmore && U.gmore._g === S.guild.name && Date.now() - gmT < 60000) return; gmT = Date.now();
    try { const r = await R("guild_more", { gname: S.guild.name }); U.gmore = Object.assign({ _g: S.guild.name }, r || {}); if (r && r.staff) { try { U.greqs = await R("guild_requests_list") || []; } catch (e) { U.greqs = []; } } else U.greqs = []; if (U.view === "guild") render(true); } catch (e) {}
  }
  const wkLbl = w => { const m = /^(\d{4})-(\d{2})$/.exec(w || ""); return m ? `sem. ${+m[2]}` : w; };
  const oGuild2 = V.guild;
  V.guild = function () {
    let h = oGuild2.apply(this, arguments); if (!ON() || !S.guild || (U.gtab || "g") === "r") return h;
    gmLoad(); const M = U.gmore; if (!M || M._g !== S.guild.name) return h;
    const lv = M.lv || 1, wkN = Math.min(5, Math.floor(lv / 2)), med = r => r === 1 ? "🏆" : r === 2 ? "🥈" : "🥉";
    const pin = M.pin || M.staff ? `<div class="panel gpin"><div class="headrow"><b>📌 Annonce</b>${M.staff ? '<button class="btn ghost" data-act="gpinedit" style="padding:6px 12px">Modifier</button>' : ""}</div><div class="gpint">${M.pin ? esc(M.pin) : '<span class="fine">Aucune annonce. Écris un message pour tous les membres.</span>'}</div></div>` : "";
    const perks = [[2, "🎁", `Bonus de la semaine : ${Math.max(1, wkN)} paquet${wkN > 1 ? "s" : ""} pour chaque membre (+1 tous les 2 niveaux, 5 max)`], [3, "💰", "Coffre d'écurie partagé"], [4, "🏆", "Récompenses doublées en guerre d'écuries"], [6, "⭐", "Badge doré de l'écurie"]];
    const perkP = `<div class="panel stack" style="margin-top:12px"><div class="headrow"><b>Avantages de l'écurie</b><span class="pill">Niv. ${lv}</span></div>${perks.map(x => `<div class="gperk ${lv >= x[0] ? "on" : ""}"><span>${lv >= x[0] ? x[1] : "🔒"}</span><div class="grow">${x[2]}</div><em>niv. ${x[0]}</em></div>`).join("")}${M.weekly && wkN >= 1 ? `<button class="btn green block" data-act="gweekly">Récupérer ${wkN} paquet${wkN > 1 ? "s" : ""} (bonus de la semaine)</button>` : M.weekly === false ? '<div class="fine">Bonus de la semaine déjà récupéré. Rendez-vous lundi !</div>' : ""}${(M.min_lv || 1) > 1 ? `<div class="fine">Niveau minimum pour rejoindre : ${M.min_lv}</div>` : ""}</div>`;
    const chest = lv >= 3 && M.chest != null ? `<div class="panel stack" style="margin-top:12px"><div class="headrow"><b>💰 Coffre de l'écurie</b><span class="pill">${fmt(M.chest)} pistons</span></div><div class="row" style="gap:8px"><input class="input" id="gcin" type="number" min="10" placeholder="Pistons à déposer" style="flex:1"><button class="btn ghost" data-act="gchput">Déposer</button></div>${M.staff ? `<div class="row" style="gap:8px"><select class="select" id="gcto" style="flex:1">${(S.guild.members || []).map(n => `<option value="${esc(n)}">${esc(n)}</option>`).join("")}</select><input class="input" id="gcam" type="number" min="1" placeholder="Montant" style="width:96px"><button class="btn ghost" data-act="gchgive">Donner</button></div>` : '<div class="fine">Le chef et les capitaines distribuent les pistons du coffre.</div>'}</div>` : "";
    const W = M.war || {}, top = (W.top || []).slice(0, 5);
    const war = `<div class="panel stack" style="margin-top:12px"><div class="headrow"><b>⚔️ Guerre d'écuries</b><span class="pill">${W.on ? "EN COURS" : "Ven. 18 h → dim. 22 h"}</span></div>${W.on && top.length ? `<div class="fine">L'XP gagnée par les membres pendant le week-end compte. Top 3 : 5, 3 et 2 paquets pour chaque membre${lv >= 4 ? " (doublés pour vous)" : ""}.</div>${top.map((x, i) => `<div class="gwar ${x.n === S.guild.name ? "me" : ""}"><b>${i < 3 ? med(i + 1) : i + 1}</b><span class="grow">${esc(x.n)}</span><em>${fmt(x.pts)} XP</em></div>`).join("")}` : '<div class="fine">Chaque week-end, les écuries s\'affrontent : l\'XP gagnée par les membres du vendredi 18 h au dimanche 22 h compte. Les 3 meilleures gagnent des paquets et un trophée.</div>'}${(M.trophies || []).length ? `<div class="gtro">${M.trophies.slice(0, 8).map(t => `<span title="${esc(wkLbl(t.wk))}">${med(t.r)} ${esc(wkLbl(t.wk))}</span>`).join("")}</div>` : ""}</div>`;
    const log = (M.log || []).length ? `<details class="panel" style="margin-top:12px"><summary class="headrow" style="cursor:pointer"><b>📜 Historique</b><span class="pill">${M.log.length}</span></summary><div class="stack" style="margin-top:8px">${M.log.slice(0, 20).map(x => `<div class="mdrow"><span>${esc(x.t)}</span><em>${new Date(x.at).toLocaleDateString("fr-FR", { day: "numeric", month: "short" })}</em></div>`).join("")}</div></details>` : "";
    const RQ = M.staff ? (U.greqs || []) : [];
    const reqs = RQ.length ? `<div class="panel stack greqp"><div class="headrow"><b>📨 Candidatures</b><span class="pill">${RQ.length}</span></div>${RQ.map(q => `<div class="lrow"><div class="grow" style="min-width:0"><b role="button" style="cursor:pointer" data-act="who" data-n="${esc(q.u)}">${esc(q.u)}</b><div class="fine">a postulé ${q.at ? new Date(q.at).toLocaleDateString("fr-FR", { day: "numeric", month: "short" }) : ""}</div></div><button class="btn green" data-act="ganswer" data-n="${esc(q.u)}" data-ok="1">Accepter</button><button class="btn ghost" data-act="ganswer" data-n="${esc(q.u)}" data-ok="">Refuser</button></div>`).join("")}</div>` : "";
    U.gparts = { reqs, pin, perkP, chest, war, log };
    return reqs + pin + h + perkP + chest + war + log;
  };
  Object.assign(OA, {
    gpinedit: () => { modal(`<h2><span>Annonce de l'écurie</span><button class="x" data-act="close" aria-label="Fermer">${I.x}</button></h2><div class="stack"><textarea class="input" id="gpinin" maxlength="200" rows="4" placeholder="Ex. : guerre d'écuries ce week-end, tout le monde ouvre ses paquets !">${esc((U.gmore && U.gmore.pin) || "")}</textarea><button class="btn green block" data-act="gpinsave">Épingler</button></div>`); },
    gpinsave: async () => { try { await R("guild_set_pin", { txt: $("#gpinin").value }); closeModal(); toast("Annonce épinglée 📌"); gmLoad(true); } catch (x) { toast(x.message); } },
    gweekly: async el => { el.disabled = true; try { const n = await R("guild_weekly_claim"); toast(`Bonus d'écurie : +${n} paquet${n > 1 ? "s" : ""} !`); await API().sync(); gmLoad(true); } catch (x) { toast(x.message); el.disabled = false; } },
    gchput: async () => { const v = parseInt(($("#gcin") || {}).value) || 0; try { await R("guild_chest_put", { amount: v }); toast(`${fmt(v)} pistons déposés dans le coffre.`); await API().sync(); gmLoad(true); } catch (x) { toast(x.message); } },
    gchgive: async () => { const n = ($("#gcto") || {}).value, v = parseInt(($("#gcam") || {}).value) || 0; try { await R("guild_chest_give", { name: n, amount: v }); toast(`${fmt(v)} pistons envoyés à ${n}.`); gmLoad(true); } catch (x) { toast(x.message); } },
  });
  // ---------- postuler dans une écurie ----------
  let myReqT = 0;
  function myReqLoad(force) { if (!ON() || S.guild || (!force && Date.now() - myReqT < 60000)) return Promise.resolve(); myReqT = Date.now(); return R("guild_my_requests").then(r => { U.myreqs = r || []; }).catch(() => {}); }
  // ---------- belle page d'écurie ----------
  const oOG = window.OG, oGH = window.guildHTML;
  const GROLE = { capitaine: "⭐ Capitaine", mecano: "🔧 Mécano", recrue: "🌱 Recrue" };
  function gPageHTML(g, P) {
    const col = P.color || "#cfb27a", lv = P.lv || 1, cur = 2000 * (lv - 1) * (lv - 1), nxt = 2000 * lv * lv, pct = Math.max(3, Math.min(100, Math.round((P.xp - cur) / Math.max(1, nxt - cur) * 100)));
    const xps = P.xps || {}, roles = P.roles || {};
    const rank = m => m.u === g.owner ? 0 : roles[m.u] === "capitaine" ? 1 : roles[m.u] ? 2 : 3;
    const mem = g.members.slice().sort((a, b) => rank(a) - rank(b) || (xps[b.u] || 0) - (xps[a.u] || 0));
    const role = m => m.u === g.owner ? `<span class="gpgr own">👑 Fondateur</span>` : roles[m.u] ? `<span class="gpgr">${esc(GROLE[roles[m.u]] || roles[m.u])}</span>` : "";
    const st = (v, l) => `<div class="gpgt"><b>${v}</b><small>${l}</small></div>`;
    let act = "";
    if (P.mine) act = `<div class="pill gpgme">🏁 C'est ton écurie</div>`;
    else if (ON() && !S.guild && P.recruit) act = P.applied || (U.myreqs || []).includes(g.name) ? `<button class="btn ghost block" disabled>✓ Candidature envoyée</button>` : `<button class="btn green block" data-act="gapply" data-g="${esc(g.name)}">📨 Postuler</button>`;
    return `<div class="pp stack gpg" style="--gc:${esc(col)}">
 <div class="gpgh${P.banner ? " gb-" + esc(P.banner) : ""}"><button class="x" data-act="close" aria-label="Fermer">${I.x}</button>
  <div class="v6glogo gpgl${P.shape ? " gsh gs-" + esc(P.shape) : ""}">${esc(P.logo || "🏁")}</div>
  <h2 class="gpgn">${esc(g.name)}</h2>
  <div class="gpgs"><span>Niveau ${lv}</span><span>#${P.rank}${P.of ? " sur " + P.of : ""}</span>${P.cap ? `<span>${g.members.length}/${P.cap} places</span>` : ""}${P.founder ? `<span class="gpgf">✦ Fondatrice</span>` : ""}${P.recruit ? `<span class="gpgrec">📣 Recrute</span>` : `<span>🔒 Sur invitation</span>`}</div>
 </div>
 <div class="gpgp"><div class="gpgpb"><i style="width:${pct}%"></i></div><small>${fmt(P.xp)} XP · niveau ${lv + 1} à ${fmt(nxt)} XP</small></div>
 <div class="gpgg">${st(g.members.length, "membre" + (g.members.length > 1 ? "s" : ""))}${st(fmt(P.cards || 0), "voitures")}${st(P.wins || 0, "victoire" + ((P.wins || 0) > 1 ? "s" : "") + " 🏆")}${st(P.duels != null ? P.duels : (P.podiums || 0), P.duels != null ? "duels gagnés" : "podium" + ((P.podiums || 0) > 1 ? "s" : ""))}</div>
 ${P.msg ? `<div class="gpgm">« ${esc(P.msg)} »</div>` : ""}
 ${P.recruit && P.min_lv > 1 && !P.mine ? `<div class="fine" style="margin:0">Niveau ${P.min_lv} minimum pour rejoindre.</div>` : ""}
 ${act}
 <div class="label" style="margin-top:4px">Pilotes${g.owner ? ` · fondée par ${esc(g.owner)}` : ""}</div>
 <div class="stack" style="gap:8px">${mem.map(m => `<div class="lrow" data-act="who" data-n="${esc(m.u)}" role="button" style="cursor:pointer"><div class="av" style="background:${avColor(m.u)}">${avInner(m.u)}${dotHTML(m.u)}</div><div class="name" style="min-width:0">${nm(m.u)}<div class="sub">${role(m)}${m.n != null ? fmt(m.n) + " voitures" : ""}</div></div></div>`).join("")}</div>
</div>`;
  }
  if (oGH) window.guildHTML = g => { const P = U.gpage && U.gpage.name === g.name ? U.gpage : null; try { return P ? gPageHTML(g, P) : oGH(g); } catch (e) { return oGH(g); } };
  if (oOG) window.OG = async g => {
    U.gpage = null;
    modal(`<div class="pp"><h2><span>${esc(g)}</span><button class="x" data-act="close" aria-label="Fermer">${I.x}</button></h2><div class="spin"></div></div>`);
    await Promise.all([R("guild_page", { gname: g }).then(r => { U.gpage = r; }).catch(() => {}), myReqLoad()]);
    await oOG(g);
    if (U.gpage || !ON() || S.guild) return;
    const pp = $(".modal .pp"); if (!pp || !pp.querySelector("h2") || pp.querySelector(".gapb")) return;
    const sent = (U.myreqs || []).includes(g), b = document.createElement("div"); b.className = "gapb"; b.style.marginTop = "14px";
    b.innerHTML = sent ? `<button class="btn ghost block" disabled>✓ Candidature envoyée</button>` : `<button class="btn green block" data-act="gapply" data-g="${esc(g)}">📨 Postuler</button>`;
    pp.appendChild(b);
  };
  Object.assign(OA, {
    gapply: async (el, d) => { el.disabled = true; try { await R("guild_apply", { gname: d.g }); U.myreqs = (U.myreqs || []).concat(d.g); el.outerHTML = `<button class="btn ghost block" disabled>✓ Candidature envoyée</button>`; toast(`Candidature envoyée à ${d.g} ! Le chef va te répondre.`); } catch (x) { toast(x.message); el.disabled = false; } },
    ganswer: async (el, d) => { el.disabled = true; try { await R("guild_answer", { name: d.n, ok: !!d.ok }); toast(d.ok ? `${d.n} a rejoint l'écurie 🏁` : `Candidature de ${d.n} refusée.`); U.greqs = (U.greqs || []).filter(q => q.u !== d.n); if (d.ok) { try { await API().sync(); } catch (e) {} } gmLoad(true); render(true); } catch (x) { toast(x.message); el.disabled = false; } }
  });

  // niveau minimum : réglage du chef dans « Modifier l'écurie »
  const oGx2 = OA.gxedit;
  OA.gxedit = (el, d) => {
    if (oGx2) oGx2(el, d); if (!S.guild || S.guild.owner !== S.user.name) return;
    const m = $(".modal .stack"); if (!m) return; const sec = document.createElement("div"); sec.className = "stack";
    sec.innerHTML = `<div class="label">Niveau minimum pour rejoindre</div><input class="input" id="gminlv" type="number" min="1" max="100" value="${(U.gmore && U.gmore.min_lv) || 1}">`;
    m.insertBefore(sec, m.querySelector('[data-act="gxsave"]') || null);
  };
  const oGs2 = OA.gxsave;
  if (oGs2) OA.gxsave = async (el, d) => { const v = $("#gminlv"); if (v) { try { await R("guild_set_minlv", { v: parseInt(v.value) || 1 }); } catch (x) { toast(x.message); } } await oGs2(el, d); gmLoad(true); };

  // ---------- annonce en haut : changement de l'atelier ----------
  const CR_DL0 = Date.parse("2026-12-26T12:00:00Z");
  { const st = document.createElement("style"); st.textContent = ".crpop{position:fixed;left:50%;top:calc(env(safe-area-inset-top,0px) + 10px);transform:translate(-50%,-140%);z-index:9500;width:min(440px,calc(100% - 24px));background:var(--card,#16161b);border:1px solid var(--gold,#cfb27a);border-radius:16px;padding:12px 40px 12px 14px;box-shadow:0 10px 30px rgba(0,0,0,.55);transition:transform .45s cubic-bezier(.2,.9,.3,1.2);font-size:14px;line-height:1.4}.crpop.on{transform:translate(-50%,0)}.crpop b{color:var(--gold,#cfb27a)}.crpop .x{position:absolute;top:8px;right:8px;width:28px;height:28px;border:0;background:none;color:var(--muted,#999);font-size:18px;cursor:pointer}";
    document.head.appendChild(st); }
  (function crPop() {
    let seen = false; try { seen = localStorage.getItem("paddock-crpop") === "1"; } catch (e) {}
    if (seen || Date.now() >= CR_DL0) return;
    const show = () => {
      if (!document.body || document.querySelector(".crpop")) return;
      const d = document.createElement("div"); d.className = "crpop"; d.setAttribute("role", "status");
      d.innerHTML = `<button class="x" aria-label="Fermer">✕</button><b>🛠️ Atelier : changement ${new Date().getDate() === 26 ? "aujourd'hui" : "demain"} à 13 h</b><br>Fabriquer une carte coûtera plus cher (commune 50, légendaire 1 200 poussières) et ce sera 10 fabrications max par jour. Le recyclage ne change pas.`;
      d.querySelector(".x").onclick = () => { try { localStorage.setItem("paddock-crpop", "1"); } catch (e) {} d.classList.remove("on"); setTimeout(() => d.remove(), 500); };
      document.body.appendChild(d); requestAnimationFrame(() => requestAnimationFrame(() => d.classList.add("on")));
    };
    setTimeout(show, 2500);
  })();

  // ---------- signaler un bug ----------
  let bugImg = null;
  function bugShrink(file) {
    return new Promise(res => { const fr = new FileReader(); fr.onload = () => { const im = new Image(); im.onload = () => { const k = Math.min(1, 900 / Math.max(im.width, im.height)), c = document.createElement("canvas"); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); c.getContext("2d").drawImage(im, 0, 0, c.width, c.height); let q = .7, d = c.toDataURL("image/jpeg", q); while (d.length > 440000 && q > .3) { q -= .1; d = c.toDataURL("image/jpeg", q); } res(d.length <= 440000 ? d : null); }; im.onerror = () => res(null); im.src = fr.result; }; fr.onerror = () => res(null); fr.readAsDataURL(file); });
  }
  function bugModal() {
    bugImg = null;
    modal(`<h2><span>🐞 Signaler un bug</span><button class="x" data-act="close" aria-label="Fermer">${I.x}</button></h2><div class="stack">
 <div class="fine" style="text-align:left;margin:0">Explique ce qui ne marche pas : ce que tu faisais, ce qui s'est passé, et sur quel écran. Une capture d'écran aide beaucoup !</div>
 <textarea class="input" id="bugt" rows="4" maxlength="1500" placeholder="Ex : quand j'ouvre un paquet, la carte s'affiche de travers"></textarea>
 <label class="btn ghost block" style="cursor:pointer"><input type="file" id="bugf" accept="image/*" hidden>📷 <span id="bugfl">Ajouter une capture d'écran</span></label>
 <div class="fine" style="text-align:left;margin:0">Ton téléphone et la version du jeu sont ajoutés automatiquement.</div>
 <button class="btn green block" data-act="buggo">Envoyer</button></div>`);
    const f = $("#bugf"); if (f) f.onchange = async () => { const x = f.files && f.files[0]; if (!x) return; $("#bugfl").textContent = "Préparation…"; bugImg = await bugShrink(x); $("#bugfl").textContent = bugImg ? "✓ Capture ajoutée" : "Image trop lourde, essaie une autre"; };
  }
  Object.assign(OA, {
    bugrep: () => { if (!ON()) { toast("Connecte-toi pour signaler un bug."); return; } bugModal(); },
    buggo: async el => {
      const t = ($("#bugt") || {}).value || ""; if (t.trim().length < 5) { toast("Décris le bug en quelques mots."); return; }
      el.disabled = true;
      try { await R("report_bug", { txt: t, page: String(U.view || ""), ua: navigator.userAgent.slice(0, 200), v: [...document.scripts].map(x => (x.src.match(/(\w+)\.js\?v=([\w]+)/) || []).slice(1).join("=")).filter(Boolean).join(" "), img: bugImg }); closeModal(); toast("Merci ! Ton signalement est envoyé, on regarde ça 🛠️"); }
      catch (x) { toast(x.message); el.disabled = false; }
    },
    modbugs: async () => {
      modal(`<h2><span>Bugs signalés</span><button class="x" data-act="close" aria-label="Fermer">${I.x}</button></h2><div class="spin"></div>`);
      let L = []; try { L = (await R("mod_bug_reports")) || []; } catch (x) { toast(x.message); }
      U.bugs = L;
      modal(`<h2><span>Bugs signalés</span><button class="x" data-act="close" aria-label="Fermer">${I.x}</button></h2><div class="stack" style="max-height:72vh;overflow:auto">${L.map((b, i) => `<div class="lrow" style="display:block;${b.done ? "opacity:.5" : ""}"><div style="font-size:14px;white-space:pre-wrap">${esc(b.txt)}</div>${b.img ? `<img src="${b.img}" alt="Capture" style="margin-top:8px;max-height:220px;border-radius:10px;cursor:zoom-in" data-act="modbugimg" data-i="${i}">` : ""}<div class="fine" style="text-align:left">${esc(b.u || "?")} · ${new Date(b.at).toLocaleString("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}${b.page ? " · écran " + esc(b.page) : ""}<br>${esc(b.ua || "")}</div><button class="btn ghost" style="margin-top:6px" data-act="modbugok" data-id="${b.id}">${b.done ? "↩︎ Remettre à traiter" : "✓ Réglé"}</button></div>`).join("") || '<div class="fine">Aucun bug signalé pour le moment.</div>'}</div>`);
    },
    modbugimg: (el, d) => { const b = (U.bugs || [])[+d.i]; if (b && b.img) modal(`<h2><span>Capture</span><button class="x" data-act="close" aria-label="Fermer">${I.x}</button></h2><img src="${b.img}" alt="Capture" style="width:100%;border-radius:12px">`); },
    modbugok: async (el, d) => { el.disabled = true; try { await R("mod_bug_done", { bid: +d.id }); OA.modbugs(); } catch (x) { toast(x.message); el.disabled = false; } },
  });
  // annonce en haut : comment signaler un bug (une seule fois, après celle de l'atelier)
  (function bugPop() {
    let seen = false; try { seen = localStorage.getItem("paddock-bugpop") === "1"; } catch (e) {}
    if (seen) return;
    let tries = 0;
    const go = () => {
      if (!document.body || !ON() || document.querySelector(".crpop") || document.querySelector(".overlay") || document.querySelector(".gfpack")) { if (++tries < 120) setTimeout(go, 2500); return; }
      if (document.querySelector(".bugpop")) return;
      const d = document.createElement("div"); d.className = "crpop bugpop"; d.setAttribute("role", "status");
      d.innerHTML = `<button class="x" aria-label="Fermer">✕</button><b>🐞 Un bug ? Dis-le nous !</b><br>Va dans <b style="color:inherit">Plus → Paramètres → Signaler un bug</b>, décris le souci et ajoute une capture d'écran.<div style="margin-top:10px"><button class="btn green" data-act="bugrep" style="padding:8px 14px">Signaler un bug</button></div>`;
      const close = () => { try { localStorage.setItem("paddock-bugpop", "1"); } catch (e) {} d.classList.remove("on"); setTimeout(() => d.remove(), 500); };
      d.querySelector(".x").onclick = close; d.querySelector("[data-act=bugrep]").addEventListener("click", close);
      document.body.appendChild(d); requestAnimationFrame(() => requestAnimationFrame(() => d.classList.add("on")));
      setTimeout(() => { if (d.isConnected) close(); }, 20000);
    };
    setTimeout(go, 4000);
  })();

  // annonce en haut : soutenir Paddock avec Pro (joueurs non Pro, une seule fois, dès la connexion)
  (function proPop() {
    const K = "paddock-propop";
    let seen = false; try { seen = !!localStorage.getItem(K); } catch (e) {}
    if (seen) return;
    let tries = 0;
    const go = () => {
      if (!document.body || !ON() || !S || !S.user || document.querySelector(".crpop") || document.querySelector(".overlay") || document.querySelector(".gfpack")) { if (++tries < 400) setTimeout(go, 1500); return; }
      if (typeof isVip === "function" && isVip(S.user.name)) return;
      try { localStorage.setItem(K, String(Date.now())); } catch (e) {}
      const d = document.createElement("div"); d.className = "crpop propop"; d.setAttribute("role", "status");
      d.innerHTML = `<button class="x" aria-label="Fermer">✕</button><b>💜 Soutiens Paddock</b>Paddock est un jeu indépendant. Prendre <b style="color:inherit">Paddock Pro</b>, c'est nous aider à faire vivre le jeu et à ajouter toujours plus de voitures. En plus, tu gagnes un pack de 10 cartes par jour et +25 % d'XP.<div style="margin-top:10px"><button class="btn green" data-act="getpro" style="padding:8px 14px">Découvrir Paddock Pro</button></div>`;
      const close = () => { d.classList.remove("on"); const b = document.querySelector(".propbg"); if (b) { b.classList.remove("on"); setTimeout(() => b.remove(), 400); } setTimeout(() => d.remove(), 500); };
      d.querySelector(".x").onclick = close; d.querySelector("[data-act=getpro]").addEventListener("click", close);
      const bg = document.createElement("div"); bg.className = "propbg"; bg.onclick = close;
      document.body.appendChild(bg); document.body.appendChild(d); requestAnimationFrame(() => requestAnimationFrame(() => { d.classList.add("on"); bg.classList.add("on"); }));
    };
    { const st = document.createElement("style"); st.textContent = ".crpop.propop{top:50%;transform:translate(-50%,-50%) scale(.85);opacity:0;z-index:9601;text-align:center;padding:22px 20px 18px;border-radius:22px;transition:transform .35s cubic-bezier(.2,.9,.3,1.3),opacity .25s}.crpop.propop.on{transform:translate(-50%,-50%) scale(1);opacity:1}.crpop.propop>b:first-of-type{font-size:18px;display:block;margin-bottom:6px}.propbg{position:fixed;inset:0;z-index:9600;background:rgba(0,0,0,.55);opacity:0;transition:opacity .25s}.propbg.on{opacity:1}"; document.head.appendChild(st); }
    setTimeout(go, 2000);
  })();

  // notifications téléphone réparées : bulle une seule fois pour se réabonner
  Object.assign(OA, {
    pushfresh: async el => {
      if (el) el.disabled = true;
      try {
        const perm = await Notification.requestPermission();
        if (perm !== "granted") { toast("Notifications refusées."); return; }
        const key = await R("get_push_key"); if (!key) throw new Error("Notifications pas encore disponibles.");
        const reg = await navigator.serviceWorker.ready, old = await reg.pushManager.getSubscription();
        if (old) { await R("delete_push", { endpoint: old.endpoint }).catch(() => {}); await old.unsubscribe().catch(() => {}); }
        const p = "=".repeat((4 - key.length % 4) % 4), b = atob((key + p).replace(/-/g, "+").replace(/_/g, "/"));
        const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: Uint8Array.from(b, c => c.charCodeAt(0)) }), j = sub.toJSON();
        await R("save_push", { endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth });
        toast("Notifications activées sur ce téléphone.");
      } catch (x) { toast(x.message || "Impossible d'activer les notifications."); }
      finally { const d = document.querySelector(".ntpop"); if (d) d.querySelector(".x").click(); }
    },
  });
  (function notifPop() {
    const K = "paddock-ntpop";
    let seen = false; try { seen = !!localStorage.getItem(K); } catch (e) {}
    if (seen || !("serviceWorker" in navigator && "PushManager" in window && "Notification" in window && /^https:/.test(location.protocol))) return;
    if (Notification.permission === "denied") return;
    { const st = document.createElement("style"); st.textContent = ".crpop.ntpop{top:50%;transform:translate(-50%,-50%) scale(.85);opacity:0;z-index:9601;text-align:center;padding:22px 20px 18px;border-radius:22px;transition:transform .35s cubic-bezier(.2,.9,.3,1.3),opacity .25s}.crpop.ntpop.on{transform:translate(-50%,-50%) scale(1);opacity:1}.crpop.ntpop>b:first-of-type{font-size:18px;display:block;margin-bottom:6px}.ntbg{position:fixed;inset:0;z-index:9600;background:rgba(0,0,0,.55);opacity:0;transition:opacity .25s}.ntbg.on{opacity:1}"; document.head.appendChild(st); }
    let tries = 0;
    const go = () => {
      if (!document.body || !ON() || !S || !S.user || document.querySelector(".crpop") || document.querySelector(".overlay") || document.querySelector(".gfpack")) { if (++tries < 400) setTimeout(go, 1500); return; }
      try { localStorage.setItem(K, "1"); } catch (e) {}
      const had = Notification.permission === "granted";
      const d = document.createElement("div"); d.className = "crpop ntpop"; d.setAttribute("role", "status");
      d.innerHTML = had
        ? `<button class="x" aria-label="Fermer">✕</button><b>🔔 Notifications réparées</b>Les notifications sur téléphone ne passaient plus toutes. Touche le bouton pour les réactiver sur ce téléphone.<div style="margin-top:12px"><button class="btn green" data-act="pushfresh" style="padding:8px 14px">Réactiver les notifications</button></div>`
        : `<button class="x" aria-label="Fermer">✕</button><b>🔔 Active les notifications</b>Sois prévenu sur ton téléphone quand ton enchère est dépassée, quand tes paquets sont prêts ou quand on t'écrit.<div style="margin-top:12px"><button class="btn green" data-act="pushfresh" style="padding:8px 14px">Activer les notifications</button></div>`;
      const bg = document.createElement("div"); bg.className = "ntbg";
      const close = () => { d.classList.remove("on"); bg.classList.remove("on"); setTimeout(() => { d.remove(); bg.remove(); }, 450); };
      d.querySelector(".x").onclick = close; bg.onclick = close;
      document.body.appendChild(bg); document.body.appendChild(d); requestAnimationFrame(() => requestAnimationFrame(() => { d.classList.add("on"); bg.classList.add("on"); }));
    };
    setTimeout(go, 2500);
  })();

  // ================= ATELIER : recyclage et fabrication =================
  const DV = { C: 1, PC: 2, R: 5, SR: 12, UR: 30, L: 80 };
  const CR_NEW = { C: 50, PC: 80, R: 150, SR: 300, UR: 600, L: 1200 }, CR_DL = Date.parse("2026-12-26T12:00:00Z");
  const crCost = r => Date.now() >= CR_DL ? CR_NEW[r] : DV[r] * 10;
  let dT = 0;
  function dustLoad(force) { if (!ON() || (!force && Date.now() - dT < 30000)) return; dT = Date.now(); R("get_dust").then(v => { U.dust = +v || 0; if (U.view === "collection") render(true); }).catch(() => {}); }
  const oSer2 = window.seriesHTML;
  if (typeof oSer2 === "function") window.seriesHTML = function () {
    const h = oSer2.apply(this, arguments); if (!ON()) return h; dustLoad();
    const dup = r => Object.keys(S.col).filter(id => CARS[id] && CARS[id].r === r && S.col[id] > 1).reduce((a, id) => a + S.col[id] - 1, 0);
    return `<div class="panel stack atel"><div class="headrow"><b>🛠️ Atelier</b><span class="pill">${fmt(U.dust || 0)} poussières</span></div><div class="fine">Recycle tes doubles en poussière d'atelier, puis fabrique la voiture de ton choix depuis sa fiche (touche une carte manquante).</div><div class="atelg">${["C", "PC", "R"].map(r => { const n = dup(r); return `<button class="btn ghost" data-act="recall" data-r="${r}" ${n ? "" : "disabled"}><b>${RNAME[r]}</b><small>${n} double${n > 1 ? "s" : ""}</small><small>→ ${fmt(n * DV[r])} ✨</small></button>`; }).join("")}</div><div class="fine">Valeur : commune 1 · peu commune 2 · rare 5 · super rare 12 · ultra rare 30 · légendaire 80. ${Date.now() >= CR_DL ? `Fabriquer : commune 50 · peu commune 80 · rare 150 · super rare 300 · ultra rare 600 · légendaire 1 200. Maximum 10 fabrications par jour.` : `Fabriquer coûte 10 fois plus. <b style="color:var(--gold)">${new Date().getDate() === 26 ? "Aujourd'hui" : "Demain"} 13 h : nouveaux prix (commune 50 · légendaire 1 200) et 10 fabrications max par jour.</b>`}</div></div>` + h;
  };
  const oCM = window.cardModal;
  if (typeof oCM === "function") window.cardModal = function (id, mode) {
    const r = oCM.apply(this, arguments);
    try {
      if (!ON() || !CARS[id] || id === 6670) return r; const v = DV[CARS[id].r]; if (!v) return r;
      const m = document.querySelector(".modal .stack") || document.querySelector(".modal"); if (!m) return r;
      const n = S.col[id] || 0, box = document.createElement("div"); box.className = "atelc";
      if (n > 1) box.innerHTML = `<button class="btn ghost block" data-act="recone" data-id="${id}">🛠️ Recycler 1 double (+${v} poussière${v > 1 ? "s" : ""})</button>`;
      else if (!n) box.innerHTML = `<button class="btn ghost block" data-act="craft" data-id="${id}">🛠️ Fabriquer · ${fmt(crCost(CARS[id].r))} poussières</button>${U.dust != null ? `<div class="fine" style="text-align:center;margin-top:4px">Tu as ${fmt(U.dust)} poussières d'atelier</div>` : ""}`;
      if (box.innerHTML) m.appendChild(box);
    } catch (e) {}
    return r;
  };
  Object.assign(OA, {
    recall: async (el, d) => { el.disabled = true; try { const r = await R("recycle_all", { rar: d.r }); U.dust = r.dust; toast(`${r.cards} doubles recyclés : +${fmt(r.got)} poussières ✨`); await API().sync(); render(true); } catch (x) { toast(x.message); el.disabled = false; } },
    recone: async (el, d) => { el.disabled = true; try { const r = await R("recycle_card", { cid: +d.id, k: 1 }); U.dust = r.dust; S.col[+d.id] = r.n; toast(`+${r.got} poussière${r.got > 1 ? "s" : ""} ✨ (total ${fmt(r.dust)})`); closeModal(); API().sync().then(() => render(true)).catch(() => {}); } catch (x) { toast(x.message); el.disabled = false; } },
    craft: async (el, d) => { el.disabled = true; try { const r = await R("craft_card", { cid: +d.id }); U.dust = r.dust; S.col[+d.id] = (S.col[+d.id] || 0) + 1; try { blip(880); } catch (e) {} toast(`${CARS[+d.id].n} fabriquée ! (−${fmt(r.cost)} poussières)${r.left != null ? ` · encore ${r.left} aujourd'hui` : ""}`); closeModal(); API().sync().then(() => render(true)).catch(() => {}); } catch (x) { toast(x.message); el.disabled = false; } },
  });

  // ================= ENCHÈRES DE L'ÉQUIPE PADDOCK (fondateur) =================
  const oMod2 = V.mod;
  if (typeof oMod2 === "function") V.mod = function () {
    const h = oMod2.apply(this, arguments); try { if (!(typeof isFounder === "function" && isFounder())) return h; } catch (e) { return h; }
    return `<button class="btn ghost block" data-act="houseauc" style="margin-bottom:10px">🏷️ Lancer une enchère de l'équipe Paddock</button>` + h;
  };
  Object.assign(OA, {
    houseauc: () => {
      U.haq = "";
      modal(`<h2><span>Enchère de l'équipe</span><button class="x" data-act="close" aria-label="Fermer">${I.x}</button></h2><div class="stack"><input class="input" id="haq" placeholder="Chercher une voiture" oninput="OA._hadraw(this.value)"><div class="stack" id="hal" style="max-height:34vh;overflow:auto"></div><div class="row" style="gap:8px"><input class="input" id="hap" type="number" min="5" value="500" style="flex:1;min-width:110px" aria-label="Prix de départ" placeholder="Prix de départ"><select class="select" id="hah" style="width:auto;flex:none"><option value="6">6 h</option><option value="24" selected>24 h</option><option value="48">48 h</option><option value="72">72 h</option></select></div><div class="fine" id="hasel">Choisis une voiture.</div><button class="btn green block" data-act="hago">Mettre aux enchères</button></div>`);
      OA._hadraw("");
    },
    _hadraw: q => { q = (q || "").toLowerCase(); const ids = q.length < 2 ? [] : CARS.map((c, i) => [c, i]).filter(([c]) => c && (c.b + " " + c.n).toLowerCase().includes(q)).slice(0, 30); const l = $("#hal"); if (l) l.innerHTML = ids.map(([c, i]) => `<button class="mdrow" data-act="hapick" data-id="${i}" style="width:100%;text-align:left;background:none;border:0;color:inherit;font:inherit;cursor:pointer"><span>${esc(c.b + " " + c.n)}</span><em>${c.r}</em></button>`).join("") || '<div class="fine">Tape au moins 2 lettres.</div>'; },
    hapick: (el, d) => { U.haid = +d.id; const s = $("#hasel"); if (s) s.textContent = "Voiture choisie : " + CARS[U.haid].b + " " + CARS[U.haid].n; },
    hago: async () => { if (U.haid == null) return toast("Choisis une voiture."); try { await R("mod_house_auction", { card: U.haid, price: parseInt($("#hap").value) || 500, hours: +$("#hah").value }); closeModal(); toast("Enchère lancée au marché 🏷️"); API().sync().catch(() => {}); } catch (x) { toast(x.message); } },
  });

  // ================= ÉVÉNEMENTS DATÉS (se lancent tout seuls) =================
  const EVS = [
    { k: "valentin27", a: "2027-02-12T00:00:00+01:00", b: "2027-02-15T23:59:00+01:00", e: "💘", t: "Saint-Valentin", d: "3 paquets offerts pour l'occasion", p: 3 },
    { k: "paques27", a: "2027-03-26T00:00:00+01:00", b: "2027-03-29T23:59:00+02:00", e: "🐣", t: "Chasse aux œufs de Pâques", d: "3 paquets offerts, et 5 œufs cachés dans le jeu (1 paquet chacun)", p: 3, eggs: 1 },
    { k: "avril27", a: "2027-04-01T00:00:00+02:00", b: "2027-04-01T23:59:00+02:00", e: "🐟", t: "1er avril", d: "Méfiez-vous des cartes trop belles aujourd'hui…", p: 1, fool: 1 },
    { k: "ete27", a: "2027-07-01T00:00:00+02:00", b: "2027-08-31T23:59:00+02:00", e: "☀️", t: "Été au Paddock", d: "Cabriolets et soleil : 3 paquets offerts", p: 3 },
    { k: "anniv27", a: "2027-10-01T00:00:00+02:00", b: "2027-10-07T23:59:00+02:00", e: "🎂", t: "1 an de Paddock", d: "5 paquets pour les pilotes de la première heure", p: 5 },
    { k: "halloween27", a: "2027-10-29T00:00:00+02:00", b: "2027-11-01T23:59:00+01:00", e: "🎃", t: "Halloween", d: "Les voitures sont hantées : 3 paquets offerts", p: 3 },
    { k: "bf27", a: "2027-11-26T00:00:00+01:00", b: "2027-11-29T23:59:00+01:00", e: "🖤", t: "Black Friday", d: "5 paquets offerts, sans rien acheter", p: 5 },
  ];
  window.PD_EVENTS = EVS;
  const evNow = () => window.__evNow || Date.now();
  const evCur = () => EVS.find(x => evNow() >= Date.parse(x.a) && evNow() <= Date.parse(x.b));
  let evT = 0;
  function evLoad(force) { if (!ON() || (!force && Date.now() - evT < 120000)) return; evT = Date.now(); R("event_state").then(r => { U.evcl = r || []; render(true); }).catch(() => {}); }
  function evApply() { const e = evCur(); EVS.forEach(x => document.body.classList.toggle("ev-" + x.k.replace(/\d+$/, ""), !!e && e.k === x.k)); }
  const oPacks3 = V.packs;
  V.packs = function () {
    const h = oPacks3.apply(this, arguments); const e = evCur(); if (!e) return h; evLoad(); const cl = U.evcl || [];
    const eggs = e.eggs ? [1, 2, 3, 4, 5].filter(i => cl.includes(e.k + "-egg" + i)).length : 0;
    return `<div class="panel evbar ev-${e.k.replace(/\d+$/, "")}"><span class="eve">${e.e}</span><div class="grow"><b>${esc(e.t)}</b><small>${esc(e.d)}${e.eggs ? ` · œufs trouvés : ${eggs} / 5` : ""}</small></div>${ON() && U.evcl && !cl.includes(e.k) ? `<button class="btn green" data-act="evclaim" data-k="${e.k}">+${e.p} paquet${e.p > 1 ? "s" : ""}</button>` : U.evcl ? '<em class="evok">✓</em>' : ""}</div>` + h;
  };
  OA.evclaim = async (el, d) => { el.disabled = true; try { const n = await R("claim_event", { ek: d.k }); U.evcl = (U.evcl || []).concat(d.k); try { blip(880); } catch (e) {} toast(`🎉 +${n} paquet${n > 1 ? "s" : ""} !`); await API().sync(); render(true); } catch (x) { toast(x.message); el.disabled = false; } };
  // œufs de Pâques cachés : un par écran
  const EGGV = { packs: 1, collection: 2, market: 3, profile: 4, settings: 5 };
  function eggTick() {
    const e = evCur(); document.querySelectorAll(".pegg").forEach(x => { if (!e || !e.eggs || +x.dataset.i !== EGGV[U.view]) x.remove(); });
    if (!e || !e.eggs || !ON() || !U.evcl) return; const i = EGGV[U.view]; if (!i || U.evcl.includes(e.k + "-egg" + i) || document.querySelector(".pegg")) return;
    const b = document.createElement("button"); b.className = "pegg"; b.dataset.i = i; b.setAttribute("aria-label", "Œuf de Pâques"); b.textContent = "🥚";
    const seed = (i * 7919 + (S.user.name || "").length * 131) % 100; b.style.left = (8 + seed * 0.8) + "%"; b.style.top = (22 + ((seed * 37) % 55)) + "%";
    b.onclick = async () => { b.disabled = true; try { await R("claim_event", { ek: e.k + "-egg" + i }); U.evcl.push(e.k + "-egg" + i); b.textContent = "🐣"; toast(`🥚 Œuf trouvé ! +1 paquet (${[1, 2, 3, 4, 5].filter(j => U.evcl.includes(e.k + "-egg" + j)).length} / 5)`); setTimeout(() => b.remove(), 900); API().sync().catch(() => {}); } catch (x) { toast(x.message); b.remove(); } };
    document.body.appendChild(b);
  }
  setInterval(eggTick, 1500);
  // poisson d'avril : une fausse carte incroyable, une seule fois
  document.addEventListener("click", e => {
    const ev = evCur(); if (!ev || !ev.fool) return; const el = e.target.closest && e.target.closest('[data-act="open"],#packbtn'); if (!el) return;
    try { if (localStorage.getItem("paddock-fool27")) return; localStorage.setItem("paddock-fool27", "1"); } catch (x) { return; }
    setTimeout(() => modal(`<div class="pgwin"><div class="pgbig">🤯</div><div class="heye" style="text-align:center">Carte ultra-légendaire</div><h2 style="justify-content:center"><span>Renault Twingo à réaction</span></h2><div class="fine" style="text-align:center">1 200 ch · 0 à 100 km/h en 0,8 s · 1 exemplaire au monde</div><button class="btn green block" data-act="foolrev">Ajouter à ma collection</button></div>`), 2600);
  }, true);
  OA.foolrev = () => modal(`<div class="pgwin"><div class="pgbig">🐟</div><h2 style="justify-content:center"><span>Poisson d'avril !</span></h2><div class="fine" style="text-align:center">La Twingo à réaction n'existe pas (encore). Pour te consoler, récupère ton paquet du 1er avril sur l'écran des paquets.</div><button class="btn green block" data-act="close">Bien joué…</button></div>`);
  setInterval(evApply, 30000);

  // ---------- démarrage ----------
  // ================= ÉCURIES V2 : page de mon écurie, liste, duels, badges =================
  const gLv = xp => Math.floor(Math.sqrt(Math.max(0, xp || 0) / 2000)) + 1;
  const gCap = lv => Math.min(30, 10 + 5 * Math.floor((lv - 1) / 2));
  const ago = t => { const d = (Date.now() - new Date(t).getTime()) / 86400000; return d < 1 ? "aujourd'hui" : d < 2 ? "hier" : `il y a ${Math.floor(d)} j`; };
  window.gCardHTML = r => {
    const lv = r.lv || gLv(r.xp), cap = r.cap || gCap(lv), free = Math.max(0, cap - (r.n || 0));
    return `<div class="gcard" style="--gc:${esc(r.color || "#cfb27a")}" data-act="ginfo" data-g="${esc(r.name)}" role="button"><span class="gcb"></span><div class="v6glogo">${esc(r.logo || "🏁")}</div><div class="grow" style="min-width:0"><b>${esc(r.name)}</b><div class="gcm"><span>Niv. ${lv}</span><span>${r.n}/${cap} pilotes</span>${r.recruit ? `<span class="${free ? "ok" : ""}">${free ? `${free} place${free > 1 ? "s" : ""}` : "Complète"}</span>` : `<span>Sur invitation</span>`}</div>${r.msg ? `<div class="gcmsg">${esc(r.msg)}</div>` : ""}</div><span class="gcgo">›</span></div>`;
  };
  // données de mon écurie
  let gpT = 0, glT = 0, gbT = 0;
  function gpLoad(force) {
    if (!ON() || !S.guild) return; if (!force && U.gmy && U.gmy.name === S.guild.name && Date.now() - gpT < 60000) return; gpT = Date.now();
    R("guild_page", { gname: S.guild.name }).then(r => { U.gmy = r; gWelcome(r); if (U.view === "guild") render(true); }).catch(() => {});
    R("guild_duel_state").then(r => { U.gduel = r || []; if (U.view === "guild") render(true); }).catch(() => {});
  }
  function glLoad(force) { if (!ON() || (!force && Date.now() - glT < 120000)) return; glT = Date.now(); R("guild_list").then(r => { U.glist = r || []; if (U.view === "guild" || U.view === "packs") render(true); }).catch(() => {}); }
  function gbLoad() { if (!ON() || Date.now() - gbT < 600000) return; gbT = Date.now(); R("guild_badges").then(r => { U.gbdg = r || {}; }).catch(() => {}); }
  function gWelcome(P) {
    if (!P || !P.welcome || !P.mine) return; const k = "paddock-gwel-" + P.name; let seen = false; try { seen = localStorage.getItem(k) === "1"; } catch (e) {}
    if (seen || document.querySelector(".overlay")) return; try { localStorage.setItem(k, "1"); } catch (e) {}
    modal(`<div class="pp stack" style="--gc:${esc(P.color || "#cfb27a")};text-align:center"><div class="v6glogo gpgl" style="margin:6px auto 0">${esc(P.logo || "🏁")}</div><h2 style="justify-content:center;margin:0"><span>Bienvenue chez ${esc(P.name)} !</span></h2><div class="gpgm" style="text-align:left">${esc(P.welcome)}</div><button class="btn green block" data-act="close">C'est parti 🏁</button></div>`);
  }
  // badge d'écurie à côté des pseudos
  const oNm = window.nm;
  let gbOff = 0;
  if (oNm) window.nm = n => { const h = oNm(n); if (gbOff || (U && (U.view === "ranking" || U.view === "profile"))) return h; const b = U && U.gbdg && U.gbdg[n]; if (!b) return h; return h.replace(/<\/span>$/, `<span class="gbdg" style="--gc:${esc(b.c)}" title="Écurie ${esc(b.g)}">${esc(b.l)}</span></span>`); };
  const oPH = window.profileHTML;
  if (oPH) window.profileHTML = function () { gbOff++; try { return oPH.apply(this, arguments); } finally { gbOff--; } };
  // ================= CODES CRÉATEUR (bêta) =================
  { const st = document.createElement("style"); st.textContent = ".mnme .ccbdg,.mnme .gbdg{display:none!important}.ccbdg{display:inline-grid;place-items:center;height:16px;padding:0 4px;margin-left:4px;border-radius:5px;font-size:8.5px;flex:none;font-weight:800;letter-spacing:.04em;line-height:1;vertical-align:middle;color:#fff;background:linear-gradient(135deg,#a855f7,#ec4899)}.ccbox{border:1px solid var(--gold,#cfb27a);border-radius:14px;padding:12px 14px;margin-bottom:12px;background:var(--panel2,rgba(255,255,255,.04))}.ccbox b.k{font-size:20px;letter-spacing:.08em;color:var(--gold,#cfb27a)}.ccstats{display:flex;gap:16px;margin-top:6px}.ccstats div{display:grid}.ccstats b{font-size:18px}"; document.head.appendChild(st); }
  let ccNames = null, ccT = 0;
  const ccLoad = () => { if (!ON() || Date.now() - ccT < 600000) return; ccT = Date.now(); R("creator_names").then(r => { ccNames = new Set(Array.isArray(r) ? r : []); try { render(true); } catch (e) {} }).catch(() => {}); };
  const oNm2 = window.nm;
  if (oNm2) window.nm = n => { const h = oNm2(n); ccLoad(); if (!ccNames || !ccNames.has(n) || gbOff || (U && (U.view === "ranking" || U.view === "profile"))) return h; return h.replace(/<\/span>$/, `<span class="ccbdg" title="Créateur Paddock">CRÉA</span></span>`); };
  // le joueur entre un code créateur au même endroit que les codes de triche
  const oChok = OA.chok;
  OA.chok = async (el, d, e) => {
    const i = document.getElementById("chcode"), c = (i && i.value || "").trim();
    if (!c || !ON()) return oChok(el, d, e);
    let r;
    try { r = await R("use_creator_code", { c }); } catch (x) { return toast(x.message); }
    if (!r || r.none) return oChok(el, d, e);
    S.packs += r.packs || 0; U.mycc = undefined;
    [660, 880, 1100, 1320].forEach((f, k) => setTimeout(() => blip(f, .1), k * 110));
    modal(`<div class="chwin"><div class="che">🎬</div><h2>CODE CRÉATEUR</h2><div style="color:var(--muted)">Merci de soutenir <b style="color:var(--text)">${esc(r.creator || "ce créateur")}</b> ! Le cadeau est dans ton garage.</div><div class="chr"><span>+${r.packs} paquets</span></div><button class="btn green block" data-act="close">Super !</button></div>`, 1);
    try { V6API.sync().then(() => render(true)).catch(() => {}); } catch (x) {}
  };
  // le créateur voit son code et ses chiffres dans la page des codes
  const oCheat = window.cheatPanel;
  if (typeof oCheat === "function") window.cheatPanel = function () {
    const h = oCheat.apply(this, arguments);
    if (!ON()) return h;
    if (U.mycc === undefined) { U.mycc = null; R("my_creator_code").then(r => { U.mycc = r || false; render(true); }).catch(() => { U.mycc = false; }); }
    const m = U.mycc;
    const hint = `<div class="fine" style="margin:0 0 10px">🎬 Un code créateur ? Entre-le ici aussi : 10 paquets offerts (une fois par compte).${m ? "" : ` Tu es créateur ? <a href="#" data-act="ccask" style="color:var(--gold,#cfb27a)">Demande ton code</a>.`}</div>`;
    if (!m) return hint + h;
    return `<div class="ccbox"><div class="fine" style="margin:0">Ton code créateur${m.active ? "" : " (désactivé)"}</div><b class="k">${esc(m.code)}</b><div class="ccstats"><div><b>${fmt(m.uses || 0)}</b><small>joueur${(m.uses || 0) > 1 ? "s" : ""}</small></div><div><b>${fmt(m.earned || 0)}</b><small>pistons gagnés</small></div><div><b>${fmt(m.reward || 0)}</b><small>par joueur</small></div></div></div>` + hint + h;
  };
  // demande de code créateur (formulaire envoyé dans les signalements de Modération)
  Object.assign(OA, {
    ccask: () => {
      modal(`<h2><span>Devenir créateur</span><button class="x" data-act="close" aria-label="Fermer">${I.x}</button></h2>
<div class="stack"><div style="color:var(--muted);line-height:1.5">Tu fais des vidéos ou des posts sur Paddock ? Demande ton code créateur : tes abonnés gagnent 10 paquets avec ton code, et toi des pistons pour chaque joueur, avec le badge CRÉA.</div>
<select id="ccnet"><option>TikTok</option><option>Instagram</option><option>YouTube</option><option>Twitch</option><option>Snapchat</option><option>Autre</option></select>
<input id="cchandle" placeholder="Ton compte (ex. @paddock.click)" maxlength="60" autocomplete="off">
<input id="ccsubs" placeholder="Nombre d'abonnés (environ)" maxlength="20" inputmode="numeric" autocomplete="off">
<textarea id="ccmsg" rows="3" maxlength="400" style="font:inherit" placeholder="Un mot sur ce que tu publies (facultatif)"></textarea>
<button class="btn green block" data-act="ccasksend">Envoyer ma demande</button></div>`, 1);
    },
    ccasksend: async el => {
      const v = id => (document.getElementById(id).value || "").trim();
      const net = v("ccnet"), h = v("cchandle"), sub = v("ccsubs"), m = v("ccmsg");
      if (!h) return toast("Indique ton compte.");
      if (!ON()) return toast("Connecte-toi pour envoyer ta demande.");
      el.disabled = true;
      try {
        await R("report_bug", { txt: `🎬 DEMANDE DE CODE CRÉATEUR\nRéseau : ${net}\nCompte : ${h}\nAbonnés : ${sub || "?"}${m ? "\nMessage : " + m : ""}`, page: "createur", ua: navigator.userAgent.slice(0, 200), v: "", img: null });
        closeModal(); toast("Demande envoyée ! On te répond très vite 🎬");
      } catch (x) { toast(x.message); el.disabled = false; }
    },
  });
  (function ccPop() {
    const K = "paddock-ccpop";
    let seen = false; try { seen = !!localStorage.getItem(K); } catch (e) {}
    if (seen) return;
    { const st = document.createElement("style"); st.textContent = ".crpop.ccpop{top:50%;transform:translate(-50%,-50%) scale(.85);opacity:0;z-index:9601;text-align:center;padding:22px 20px 18px;border-radius:22px;transition:transform .35s cubic-bezier(.2,.9,.3,1.3),opacity .25s}.crpop.ccpop.on{transform:translate(-50%,-50%) scale(1);opacity:1}.crpop.ccpop>b:first-of-type{font-size:18px;display:block;margin-bottom:6px}.ccbg{position:fixed;inset:0;z-index:9600;background:rgba(0,0,0,.55);opacity:0;transition:opacity .25s}.ccbg.on{opacity:1}"; document.head.appendChild(st); }
    let tries = 0;
    const go = () => {
      if (!document.body || !ON() || !S || !S.user || document.querySelector(".crpop") || document.querySelector(".overlay") || document.querySelector(".gfpack") || document.querySelector("#nyfw")) { if (++tries < 400) setTimeout(go, 1500); return; }
      if (ccNames && ccNames.has(S.user.name)) return;
      try { localStorage.setItem(K, "1"); } catch (e) {}
      const d = document.createElement("div"); d.className = "crpop ccpop"; d.setAttribute("role", "status");
      d.innerHTML = `<button class="x" aria-label="Fermer">✕</button><b>🎬 Tu crées du contenu ?</b>Tu publies sur TikTok, Instagram, YouTube ou ailleurs ? On donne des <b style="color:inherit">codes créateur</b> : tes abonnés gagnent 10 paquets avec ton code, et toi des pistons pour chaque joueur, avec le badge CRÉA. Il suffit de faire une demande.<div style="margin-top:12px"><button class="btn green" data-act="ccask" style="padding:8px 14px">Faire une demande</button></div>`;
      const bg = document.createElement("div"); bg.className = "ccbg";
      const close = () => { d.classList.remove("on"); bg.classList.remove("on"); setTimeout(() => { d.remove(); bg.remove(); }, 450); };
      d.querySelector(".x").onclick = close; bg.onclick = close; d.querySelector("[data-act=ccask]").addEventListener("click", close);
      document.body.appendChild(bg); document.body.appendChild(d); requestAnimationFrame(() => requestAnimationFrame(() => { d.classList.add("on"); bg.classList.add("on"); }));
    };
    setTimeout(go, 3500);
  })();
  // Modération (admin) : gérer les codes créateur
  const oModCC = V.mod;
  const amAdmin = () => { try { return !!A(S.user.name).admin; } catch (e) { return false; } };
  if (typeof oModCC === "function") V.mod = function () { const h = oModCC.apply(this, arguments); return amAdmin() ? `<div class="row" style="gap:8px;margin-bottom:10px"><button class="btn ghost" data-act="modccreq" style="flex:1">🎬 Demandes de créateurs</button><button class="btn ghost" data-act="modcc" style="flex:1">🎬 Codes créateur</button></div>` + h : h; };
  const isCCReq = b => b && (b.page === "createur" || /^🎬 DEMANDE DE CODE CRÉATEUR/.test(b.txt || ""));
  const fDate = t => new Date(t).toLocaleString("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  Object.assign(OA, {
    // les bugs sans les demandes de créateurs
    modbugs: async () => {
      modal(`<h2><span>Bugs signalés</span><button class="x" data-act="close" aria-label="Fermer">${I.x}</button></h2><div class="spin"></div>`);
      let L = []; try { L = (await R("mod_bug_reports")) || []; } catch (x) { toast(x.message); }
      L = L.filter(b => !isCCReq(b)); U.bugs = L;
      modal(`<h2><span>Bugs signalés</span><button class="x" data-act="close" aria-label="Fermer">${I.x}</button></h2><div class="stack" style="max-height:72vh;overflow:auto">${L.map((b, i) => `<div class="lrow" style="display:block;${b.done ? "opacity:.5" : ""}"><div style="font-size:14px;white-space:pre-wrap">${esc(b.txt)}</div>${b.img ? `<img src="${b.img}" alt="Capture" style="margin-top:8px;max-height:220px;border-radius:10px;cursor:zoom-in" data-act="modbugimg" data-i="${i}">` : ""}<div class="fine" style="text-align:left">${esc(b.u || "?")} · ${fDate(b.at)}${b.page ? " · écran " + esc(b.page) : ""}<br>${esc(b.ua || "")}</div><button class="btn ghost" style="margin-top:6px" data-act="modbugok" data-id="${b.id}">${b.done ? "↩︎ Remettre à traiter" : "✓ Réglé"}</button></div>`).join("") || '<div class="fine">Aucun bug signalé pour le moment.</div>'}</div>`);
    },
    modccreq: async () => {
      modal(`<h2><span>Demandes de créateurs</span><button class="x" data-act="close" aria-label="Fermer">${I.x}</button></h2><div class="spin"></div>`);
      let L = []; try { L = (await R("mod_bug_reports")) || []; } catch (x) { toast(x.message); }
      L = L.filter(isCCReq).sort((a, b) => (a.done ? 1 : 0) - (b.done ? 1 : 0));
      const field = (t, k) => { const m = (t || "").match(new RegExp("^" + k + " : (.*)$", "m")); return m ? m[1].trim() : ""; };
      modal(`<h2><span>Demandes de créateurs</span><button class="x" data-act="close" aria-label="Fermer">${I.x}</button></h2><div class="fine">${L.filter(b => !b.done).length} à traiter.</div><div class="stack" style="max-height:70vh;overflow:auto">${L.map(b => { const net = field(b.txt, "Réseau"), acc = field(b.txt, "Compte"), sub = field(b.txt, "Abonnés"), msg = field(b.txt, "Message"); return `<div class="lrow" style="display:block;${b.done ? "opacity:.5" : ""}"><div style="display:flex;justify-content:space-between;gap:8px;align-items:center"><b>${nm(b.u || "?")}</b><span class="pill">${esc(net || "?")}</span></div><div style="margin-top:4px;font-size:14px">${esc(acc || "?")} · ${esc(sub || "?")} abonnés</div>${msg ? `<div class="fine" style="text-align:left;white-space:pre-wrap">« ${esc(msg)} »</div>` : ""}<div class="fine" style="text-align:left">${fDate(b.at)}</div><div class="row" style="gap:8px;margin-top:6px">${b.done ? "" : `<button class="btn green" style="flex:1" data-act="modccmk" data-u="${esc(b.u || "")}" data-h="${esc(acc)}" data-id="${b.id}">Créer son code</button>`}<button class="btn ghost" style="flex:1" data-act="modccreqok" data-id="${b.id}">${b.done ? "↩︎ Remettre à traiter" : "✓ Traitée"}</button></div></div>`; }).join("") || '<div class="fine">Aucune demande pour le moment.</div>'}</div>`, 1);
    },
    modccreqok: async (el, d) => { el.disabled = true; try { await R("mod_bug_done", { bid: +d.id }); OA.modccreq(); } catch (x) { toast(x.message); el.disabled = false; } },
    modccmk: async (el, d) => {
      U.ccReqId = +d.id || null;
      await OA.modcc();
      const c = document.getElementById("ccc"), u = document.getElementById("ccu");
      if (u) u.value = d.u || "";
      if (c) c.value = (d.h || d.u || "").replace(/^@/, "").replace(/[^A-Za-z0-9_-]/g, "").toUpperCase().slice(0, 20);
    },
  });
  Object.assign(OA, {
    modcc: async () => {
      let L = []; try { L = await R("mod_creator_list") || []; } catch (x) { return toast(x.message); }
      modal(`<h2><span>Codes créateur</span><button class="x" data-act="close" aria-label="Fermer">${I.x}</button></h2>
<div class="fine">Le joueur qui entre le code gagne 10 paquets (une fois par compte). Le créateur gagne des pistons par joueur (100 joueurs payés par jour au plus).</div>
<div class="stack" style="margin:10px 0"><input id="ccc" placeholder="Code (ex. TURBO)" maxlength="20" autocapitalize="characters" autocomplete="off"><input id="ccu" placeholder="Pseudo du créateur" autocomplete="off"><input id="ccp" type="number" min="0" max="1000" value="50" placeholder="Pistons par joueur"><button class="btn green block" data-act="modccsave">Créer le code</button></div>
<div class="stack" style="max-height:50vh;overflow:auto">${L.length ? L.map(x => `<div class="lrow" style="display:block"><div style="display:flex;justify-content:space-between;gap:8px;align-items:center"><b>${esc(x.code)}</b><span class="pill">${x.active ? "actif" : "désactivé"}</span></div><div class="fine">${esc(x.u || "?")} · ${fmt(x.uses)} joueur${x.uses > 1 ? "s" : ""} · ${fmt(x.earned)} pistons gagnés · ${fmt(x.reward)} par joueur</div><div class="row" style="gap:8px;margin-top:6px"><button class="btn ghost" style="flex:1" data-act="modcctog" data-c="${esc(x.code)}" data-u="${esc(x.u || "")}" data-p="${x.reward}" data-on="${x.active ? 0 : 1}">${x.active ? "Désactiver" : "Réactiver"}</button><button class="btn ghost" style="flex:1" data-act="modccdel" data-c="${esc(x.code)}">Supprimer</button></div></div>`).join("") : `<div class="fine">Aucun code pour l'instant.</div>`}</div>`, 1);
    },
    modccsave: async el => {
      const c = (document.getElementById("ccc").value || "").trim(), u = (document.getElementById("ccu").value || "").trim(), p = +document.getElementById("ccp").value || 0;
      if (!c || !u) return toast("Entre le code et le pseudo du créateur.");
      el.disabled = true;
      try { await R("mod_creator_save", { c, uname: u, pts: p, on_: true }); ccT = 0; if (U.ccReqId) { const id = U.ccReqId; U.ccReqId = null; await R("mod_bug_done", { bid: id }).catch(() => {}); } toast("Code créateur enregistré."); OA.modcc(); } catch (x) { toast(x.message); el.disabled = false; }
    },
    modcctog: async (el, d) => { el.disabled = true; try { await R("mod_creator_save", { c: d.c, uname: d.u, pts: +d.p, on_: d.on === "1" }); ccT = 0; OA.modcc(); } catch (x) { toast(x.message); el.disabled = false; } },
    modccdel: async (el, d) => { el.disabled = true; try { await R("mod_creator_delete", { c: d.c }); ccT = 0; toast("Code supprimé."); OA.modcc(); } catch (x) { toast(x.message); el.disabled = false; } },
  });
  // page
  const SUBS = [["home", "Accueil"], ["pilots", "Pilotes"], ["garage", "Garage"], ["war", "Guerre"], ["log", "Historique"]];
  function gHeader(P) {
    const g = S.guild, ex = (U.gex && U.gex[g.name]) || {}, G = U.gpro || {};
    const col = P.color || ex.color || "#cfb27a", logo = P.logo || ex.logo || "🏁", banner = P.banner || G.banner, shape = P.shape || G.shape;
    const lv = P.lv || gLv(ex.xp), xp = P.xp != null ? P.xp : ex.xp || 0, cur = 2000 * (lv - 1) * (lv - 1), nxt = 2000 * lv * lv, pct = Math.max(3, Math.min(100, Math.round((xp - cur) / Math.max(1, nxt - cur) * 100)));
    const cap = P.cap || gCap(lv), n = g.members.length, own = g.owner === S.user.name, staff = own || (U.gmore && U.gmore.staff);
    const st = (v, l) => `<div class="gpgt"><b>${v}</b><small>${l}</small></div>`;
    return `<div class="panel gmh" style="--gc:${esc(col)}"><div class="gpgh${banner ? " gb-" + esc(banner) : ""}">
  <div class="v6glogo gpgl${shape ? " gsh gs-" + esc(shape) : ""}">${esc(logo)}</div>
  <h2 class="gpgn">${esc(g.name)}</h2>
  <div class="gpgs"><span>Niveau ${lv}</span>${P.rank ? `<span>#${P.rank}${P.of ? " sur " + P.of : ""}</span>` : ""}<span>${n}/${cap} places</span>${P.founder ? `<span class="gpgf">✦ Écurie fondatrice</span>` : ""}</div>
  ${P.created ? `<div class="gpgd">Créée le ${new Date(P.created).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" })}</div>` : ""}
 </div>
 <div class="gmhb"><div class="gpgp"><div class="gpgpb"><i style="width:${pct}%"></i></div><small>${fmt(xp)} XP · niveau ${lv + 1} à ${fmt(nxt)} XP${gCap(lv + 1) > cap ? ` (${gCap(lv + 1)} places)` : ""}</small></div>
 <div class="gpgg">${st(`${n}<em>/${cap}</em>`, "pilotes")}${st(fmt(P.cards || 0), "voitures")}${st(P.wins || 0, "victoires 🏆")}${st(P.duels || 0, "duels gagnés")}</div>
 <div class="gmha"><button class="btn green" data-act="ginvite">＋ Inviter</button><button class="btn ghost" data-act="gshare">🔗 Partager</button>${own ? `<button class="btn ghost" data-act="gxedit">⚙️ Réglages</button>` : ""}</div></div></div>`;
  }
  function gGoal() {
    const G = S.guild.goal; const wk = S.guild.wk || {}; const mem = S.guild.members.slice().sort((a, b) => (wk[b] || 0) - (wk[a] || 0));
    const max = Math.max(1, ...mem.map(m => wk[m] || 0)), pc = G ? Math.min(100, Math.round(G.pts / Math.max(1, G.target) * 100)) : 0;
    const pod = mem.slice(0, 3).filter(m => (wk[m] || 0) > 0);
    return `<div class="panel stack gwp"><div class="headrow"><b style="font-family:var(--f-head);font-size:18px">🎯 Objectif de la semaine</b>${G ? (G.done ? '<span class="pxtag good">Atteint · +60 pistons</span>' : `<span class="pill">${fmt(G.pts)} / ${fmt(G.target)}</span>`) : ""}</div>
 ${G ? `<div class="gbig"><i style="width:${pc}%"></i><span>${pc} %</span></div>` : ""}
 ${pod.length ? `<div class="gpod">${[1, 0, 2].map(i => pod[i] ? `<div class="gpo${i}"><div class="av" style="background:${avColor(pod[i])}">${avInner(pod[i])}</div><b>${esc(pod[i])}</b><em>${fmt(wk[pod[i]] || 0)} pts</em><span>${["🥇", "🥈", "🥉"][i]}</span></div>` : "<div></div>").join("")}</div>` : ""}
 <div class="label" style="margin:2px 0 0">Contribution de chaque pilote</div>
 <div class="stack" style="gap:6px">${mem.map(m => `<div class="gcon"><span class="gcn">${esc(m)}</span><div class="gcbar"><i style="width:${Math.round((wk[m] || 0) / max * 100)}%"></i></div><b>${fmt(wk[m] || 0)}</b></div>`).join("")}</div>
 <div class="fine" style="text-align:left;margin:0">Paquet ouvert 1 pt · bataille gagnée 3 pts · échange 3 pts · vente ou enchère gagnée 2 pts. Objectif atteint : +60 pistons pour chaque membre.</div></div>`;
  }
  function gPilots(P) {
    const g = S.guild, own = g.owner === S.user.name, staff = own || (U.gmore && U.gmore.staff), wk = g.wk || {}, seen = P.seen || {}, roles = Object.assign({}, (U.gpro && U.gpro.roles) || {}, P.roles || {});
    const rk = m => m === g.owner ? 0 : roles[m] === "capitaine" ? 1 : roles[m] ? 2 : 3;
    const mem = g.members.slice().sort((a, b) => rk(a) - rk(b) || (wk[b] || 0) - (wk[a] || 0));
    const sn = m => { const a = (typeof A === "function" ? A(m) : {}) || {}; return seen[m] || (a.seen ? new Date(a.seen).toISOString() : null); };
    const ina = mem.filter(m => { const t = sn(m); return t && Date.now() - new Date(t).getTime() > 7 * 86400000; });
    const role = m => m === g.owner ? `<span class="gpgr own">👑 Chef</span>` : roles[m] ? `<span class="gpgr">${esc(window.gRole && gRole(m) || roles[m])}</span>` : "";
    return `${staff && ina.length ? `<div class="panel stack gina"><div class="headrow"><b>💤 Pilotes inactifs</b><span class="pill">${ina.length}</span></div><div class="fine" style="text-align:left;margin:0">Pas connectés depuis plus de 7 jours.</div>${ina.map(m => `<div class="mdrow"><span>${esc(m)}</span><em>${ago(sn(m))}</em></div>`).join("")}</div>` : ""}
 <div class="panel stack"><div class="headrow"><b>Pilotes</b><span class="pill">${g.members.length}/${P.cap || gCap(P.lv || 1)}</span></div>
 ${mem.map(m => { const t = sn(m), off = t && Date.now() - new Date(t).getTime() > 7 * 86400000; return `<div class="lrow"><div class="av" style="background:${avColor(m)}" data-act="who" data-n="${esc(m)}" role="button">${avInner(m)}${dotHTML(m)}</div><div class="name grow" style="min-width:0" data-act="who" data-n="${esc(m)}" role="button">${nm(m)}<div class="sub">${role(m)}${fmt(wk[m] || 0)} pts cette semaine${staff && t ? ` · <span style="color:${off ? "var(--red,#f87171)" : "inherit"}">vu ${ago(t)}</span>` : ""}</div></div>${own && m !== S.user.name ? `<button class="btn ghost gmgo" data-act="gmanage" data-n="${esc(m)}" aria-label="Gérer">⋯</button>` : ""}</div>`; }).join("")}
 <div class="row" style="gap:8px;flex-wrap:wrap"><button class="btn green grow" data-act="ginvite">＋ Inviter un ami</button><button class="btn ghost grow" data-act="gshare">🔗 Lien de l'écurie</button></div>
 ${staff ? `<button class="btn ghost block" data-act="gwelc">👋 Message de bienvenue${P.welcome ? " (activé)" : ""}</button>` : ""}
 <button class="btn danger block" data-act="gleave">Quitter l'écurie</button></div>`;
  }
  function gDuel(P) {
    const D = U.gduel || [], staff = S.guild.owner === S.user.name || (U.gmore && U.gmore.staff), lv = P.lv || 1;
    const active = D.find(d => d.status === "on"), pend = D.filter(d => d.status === "pending");
    let h = `<div class="panel stack gduel"><div class="headrow"><b>🥊 Duel d'écuries</b>${active ? '<span class="pill">EN COURS</span>' : ""}</div><div class="fine" style="text-align:left;margin:0">Défie une autre écurie : pendant 48 h, celle qui gagne le plus d'XP l'emporte et reçoit <b>500 pistons</b> dans son coffre. Se débloque au niveau 3.</div>`;
    if (active) { const me = active.me_a ? active.a : active.b, them = active.me_a ? active.b : active.a, gm = active.me_a ? active.ga : active.gb, gt = active.me_a ? active.gb : active.ga, tot = Math.max(1, gm + gt);
      h += `<div class="gdv"><div><b>${esc(me)}</b><em>${fmt(gm)} XP</em></div><span>VS</span><div><b>${esc(them)}</b><em>${fmt(gt)} XP</em></div></div><div class="gdbar"><i style="width:${Math.round(gm / tot * 100)}%"></i></div><div class="fine" style="margin:0">Fin ${new Date(active.ends).toLocaleString("fr-FR", { weekday: "long", hour: "2-digit", minute: "2-digit" })}</div>`; }
    pend.forEach(d => { h += d.me_a ? `<div class="mdrow"><span>Défi envoyé à <b>${esc(d.b)}</b>, en attente</span>${staff ? `<button class="btn ghost" style="padding:6px 10px" data-act="gduelans" data-id="${d.id}" data-ok="">Annuler</button>` : ""}</div>` : `<div class="lrow"><div class="grow"><b>${esc(d.a)}</b> vous défie !</div>${staff ? `<button class="btn green" data-act="gduelans" data-id="${d.id}" data-ok="1">Accepter</button><button class="btn ghost" data-act="gduelans" data-id="${d.id}" data-ok="">Refuser</button>` : ""}</div>`; });
    D.filter(d => d.status === "done").forEach(d => { h += `<div class="mdrow"><span>${d.won ? "🏆 Victoire" : d.won === false ? "Défaite" : "Égalité"} contre ${esc(d.me_a ? d.b : d.a)}</span><em>${fmt(d.me_a ? d.ga : d.gb)} – ${fmt(d.me_a ? d.gb : d.ga)} XP</em></div>`; });
    if (!active && !pend.length && staff) h += lv >= 3 ? `<button class="btn green block" data-act="gduelpick">Défier une écurie</button>` : `<div class="fine" style="margin:0">🔒 Niveau 3 requis (ton écurie est niveau ${lv}).</div>`;
    return h + `</div>`;
  }
  function gPerks(P) {
    const lv = P.lv || 1, rows = [[1, "👥", "10 places"], [2, "🎁", "Bonus de paquets chaque semaine"], [3, "👥", "15 places · 💰 coffre partagé · 🥊 duels d'écuries"], [4, "🏆", "Récompenses doublées en guerre d'écuries"], [5, "👥", "20 places"], [6, "⭐", "Badge doré de l'écurie"], [7, "👥", "25 places"], [9, "👥", "30 places (maximum)"]];
    return `<div class="panel stack"><div class="headrow"><b>Niveaux et avantages</b><span class="pill">Niv. ${lv}</span></div>${rows.map(x => `<div class="gperk ${lv >= x[0] ? "on" : ""}"><span>${lv >= x[0] ? x[1] : "🔒"}</span><div class="grow">${x[2]}</div><em>niv. ${x[0]}</em></div>`).join("")}</div>`;
  }
  function gAll() {
    glLoad(); const L = U.glist; if (!L) return `<div class="panel"><div class="spin"></div></div>`;
    const q = (U.gq || "").toLowerCase(), f = U.gf || "all";
    const list = L.filter(r => (!q || r.name.toLowerCase().includes(q)) && (f === "all" || (f === "rec" && r.recruit) || (f === "free" && r.recruit && r.n < r.cap)));
    return `<input class="input" id="gq" placeholder="Rechercher une écurie…" value="${esc(U.gq || "")}" style="margin-bottom:10px" oninput="U.gq=this.value;clearTimeout(window._gqT);window._gqT=setTimeout(()=>{render(true);const i=document.getElementById('gq');if(i){i.focus();i.setSelectionRange(i.value.length,i.value.length)}},350)">
 <div class="tabs" style="margin-bottom:12px">${[["all", "Toutes"], ["rec", "Recrutent"], ["free", "Places libres"]].map(([k, l]) => `<button class="tab ${f === k ? "on" : ""}" data-act="gfilt" data-f="${k}">${l}</button>`).join("")}</div>
 <div class="fine" style="text-align:left;margin:0 0 8px">${list.length} écurie${list.length > 1 ? "s" : ""}, classées par XP.</div>
 <div class="stack">${list.map((r, i) => `<div class="gall"><b class="gallr">${i + 1}</b>${gCardHTML(r)}</div>`).join("") || '<div class="panel empty">Aucune écurie trouvée.</div>'}</div>`;
  }
  const oGuild3 = V.guild;
  V.guild = function () {
    const h = oGuild3.apply(this, arguments); if (!ON()) return h;
    try {
      gbLoad(); const tab = U.gtab || "g";
      const segI = h.indexOf('<div class="seg">'), rI = h.indexOf('data-t="r"', segI), segE = h.indexOf("</div>", rI) + 6;
      if (segI < 0 || rI < 0) return h;
      const seg = `<div class="seg gseg"><button class="${tab === "g" ? "on" : ""}" data-act="gtab" data-t="g">🏁 Écurie</button><button class="${tab === "r" ? "on" : ""}" data-act="gtab" data-t="r">🏆 Classement</button><button class="${tab === "a" ? "on" : ""}" data-act="gtab" data-t="a">🔍 Toutes</button></div>`;
      const title = `<div class="gttl"><span>Jouez en équipe</span><h1>Écuries</h1></div>`;
      if (tab === "r") return title + seg + h.slice(segE);
      if (tab === "a") return title + seg + gAll();
      if (!S.guild) { glLoad(); const rec = (U.glist || []).filter(r => r.recruit).slice(0, 6); const base = h.slice(segE); const cut = base.indexOf('<div class="panel stack" style="margin-top:14px"><b style="font-family:var(--f-head);font-size:17px">Écuries qui recrutent');
        return title + seg + (cut > 0 ? base.slice(0, cut) : base) + (rec.length ? `<div class="panel stack" style="margin-top:14px"><div class="headrow"><b>🏁 Ces écuries recrutent</b></div>${rec.map(gCardHTML).join("")}<button class="btn ghost block" data-act="gtab" data-t="a">Voir toutes les écuries</button></div>` : ""); }
      gpLoad(); const P = U.gmy && U.gmy.name === S.guild.name ? U.gmy : {}, X = U.gparts || {}, sub = U.gsub || "home";
      const subs = `<div class="gsubs">${SUBS.map(([k, l]) => `<button class="${sub === k ? "on" : ""}" data-act="gsub" data-s="${k}">${l}${k === "home" && X.reqs ? " •" : ""}${k === "war" && (U.gduel || []).some(d => d.status === "pending" && !d.me_a) ? " •" : ""}</button>`).join("")}</div>`;
      let body = "";
      if (sub === "home") body = (X.reqs || "") + (X.pin || "") + gGoal() + (X.perkP || "") + (X.chest || "");
      else if (sub === "pilots") body = gPilots(P);
      else if (sub === "garage") body = U.ggar && U.gpro && U.gpro.pro ? U.ggar : `<div class="panel empty">🏎️<b>Garage de l'écurie</b>Un garage commun de 12 places pour exposer vos plus belles voitures. Il s'active quand le chef de l'écurie est Pro 💎.</div>`;
      else if (sub === "war") body = gDuel(P) + (X.war || "");
      else body = gPerks(P) + (X.log ? X.log.replace("<details ", "<details open ") : `<div class="panel fine">Rien pour le moment.</div>`);
      return gHeader(P) + seg + subs + `<div class="gbody">${body}</div>`;
    } catch (e) { return h; }
  };
  Object.assign(OA, {
    gsub: (el, d) => { U.gsub = d.s; render(); },
    gfilt: (el, d) => { U.gf = d.f; render(); },
    gall: () => { U.gtab = "a"; if (typeof go === "function") go("guild"); else { U.view = "guild"; render(); } },
    gshare: async () => {
      const url = `https://paddock.click/#e-${encodeURIComponent(S.guild ? S.guild.name : "")}`, txt = `Rejoins mon écurie ${S.guild ? S.guild.name : ""} sur Paddock 🏁`;
      try { if (navigator.share) { await navigator.share({ title: "Paddock", text: txt, url }); return; } } catch (e) { if (e && e.name === "AbortError") return; }
      try { await navigator.clipboard.writeText(url); toast("Lien de l'écurie copié 🔗"); } catch (e) { modal(`<h2><span>Lien de l'écurie</span><button class="x" data-act="close" aria-label="Fermer">${I.x}</button></h2><input class="input" readonly value="${esc(url)}" onclick="this.select()">`); }
    },
    gwelc: () => { modal(`<h2><span>Message de bienvenue</span><button class="x" data-act="close" aria-label="Fermer">${I.x}</button></h2><div class="stack"><div class="fine" style="text-align:left;margin:0">S'affiche une fois à chaque nouveau pilote qui rejoint l'écurie. Laisse vide pour le désactiver.</div><textarea class="input" id="gwin" rows="4" maxlength="300" placeholder="Ex. : Bienvenue ! Ici on ouvre nos paquets chaque soir et on vise le top 3 en guerre.">${esc((U.gmy && U.gmy.welcome) || "")}</textarea><button class="btn green block" data-act="gwsave">Enregistrer</button></div>`); },
    gwsave: async () => { try { await R("guild_set_welcome", { txt: $("#gwin").value }); closeModal(); toast("Message de bienvenue enregistré 👋"); gpLoad(true); } catch (x) { toast(x.message); } },
    gmanage: (el, d) => { modal(`<h2><span>${esc(d.n)}</span><button class="x" data-act="close" aria-label="Fermer">${I.x}</button></h2><div class="stack"><button class="btn ghost block" data-act="who" data-n="${esc(d.n)}">Voir le profil</button><button class="btn ghost block" data-act="gtransfer" data-n="${esc(d.n)}">👑 Lui donner le rôle de chef</button><div class="fine" style="text-align:left;margin:0">Les rôles (capitaine, mécanicien…) se règlent dans ⚙️ Réglages.</div></div>`); },
    gtransfer: (el, d) => { modal(`<h2><span>Transférer l'écurie ?</span><button class="x" data-act="close" aria-label="Fermer">${I.x}</button></h2><div class="stack"><div style="color:var(--muted)"><b style="color:var(--text)">${esc(d.n)}</b> deviendra le chef de l'écurie. Tu deviendras capitaine. Tu ne pourras pas annuler toi-même.</div><button class="btn danger block" data-act="gtransfergo" data-n="${esc(d.n)}">Oui, ${esc(d.n)} devient chef</button><button class="btn ghost block" data-act="close">Annuler</button></div>`); },
    gtransfergo: async (el, d) => { el.disabled = true; try { await R("guild_transfer", { name: d.n }); closeModal(); toast(`${d.n} est le nouveau chef 👑`); try { await API().sync(); } catch (e) {} gpLoad(true); gproLoad(true); gmLoad(true); render(true); } catch (x) { toast(x.message); el.disabled = false; } },
    gduelpick: () => { glLoad(true); const L = (U.glist || []).filter(r => S.guild && r.name !== S.guild.name);
      modal(`<h2><span>Défier une écurie</span><button class="x" data-act="close" aria-label="Fermer">${I.x}</button></h2><div class="stack" style="max-height:66vh;overflow:auto">${L.map(r => `<div class="lrow"><div class="v6glogo sm" style="--gc:${esc(r.color || "#cfb27a")}">${esc(r.logo || "🏁")}</div><div class="grow" style="min-width:0"><b>${esc(r.name)}</b><div class="fine" style="text-align:left;margin:0">Niv. ${r.lv} · ${r.n} pilotes</div></div><button class="btn green" data-act="gduelgo" data-g="${esc(r.name)}">Défier</button></div>`).join("") || '<div class="fine">Chargement… réessaie dans un instant.</div>'}</div>`); },
    gduelgo: async (el, d) => { el.disabled = true; try { await R("guild_duel_challenge", { gname: d.g }); closeModal(); toast(`Défi envoyé à ${d.g} 🥊`); gpLoad(true); } catch (x) { toast(x.message); el.disabled = false; } },
    gduelans: async (el, d) => { el.disabled = true; try { await R("guild_duel_answer", { did: +d.id, ok: !!d.ok }); toast(d.ok ? "Duel lancé ! 48 h pour gagner le plus d'XP 🥊" : "Défi retiré."); gpLoad(true); } catch (x) { toast(x.message); el.disabled = false; } },
  });
  // lien direct vers une écurie : paddock.click/#e-Nom
  function gHash() { const m = /^#e-(.+)$/.exec(location.hash || ""); if (!m || !window.OG) return; let n = m[1]; try { n = decodeURIComponent(n); } catch (e) {} try { history.replaceState(null, "", location.pathname + location.search); } catch (e) {} window.OG(n); }
  window.addEventListener("hashchange", gHash);
  { let t = 0; const w = () => { if (typeof S !== "undefined" && S && S.user && ON()) gHash(); else if (t++ < 40) setTimeout(w, 1000); }; setTimeout(w, 2500); }

  // ---------- chat : appui long sur une réaction = qui l'a mise ----------
  {
    let tm = 0, sx = 0, sy = 0, eat = 0;
    const stop = () => { if (tm) { clearTimeout(tm); tm = 0; } };
    const show = async (id, e) => {
      eat = Date.now(); try { navigator.vibrate && navigator.vibrate(15); } catch (x) {}
      modal(`<h2><span>Réactions</span><button class="x" data-act="close" aria-label="Fermer">${I.x}</button></h2><div class="spin"></div>`);
      let r = {}; try { r = (await R("gchat_reactors", { id_: +id })) || {}; } catch (x) { toast(x.message); closeModal(); return; }
      const ks = Object.keys(r).filter(k => (r[k] || []).length).sort((a, b) => (a === e ? -1 : b === e ? 1 : r[b].length - r[a].length));
      modal(`<h2><span>Réactions</span><button class="x" data-act="close" aria-label="Fermer">${I.x}</button></h2><div class="stack" style="max-height:64vh;overflow:auto">${ks.map(k => `<div><div class="label" style="margin:4px 0 6px">${k} <span style="color:var(--muted)">${r[k].length}</span></div><div class="stack" style="gap:6px">${r[k].map(u => `<div class="lrow" data-act="who" data-n="${esc(u)}" role="button" style="cursor:pointer;padding:8px 10px"><div class="av" style="background:${avColor(u)};width:34px;height:34px">${avInner(u)}</div><div class="name">${nm(u)}</div></div>`).join("")}</div></div>`).join("") || '<div class="fine">Personne pour le moment.</div>'}</div>`);
    };
    document.addEventListener("pointerdown", e => { const b = e.target.closest(".gcrx"); if (!b || e.button > 0) return; sx = e.clientX; sy = e.clientY; stop(); tm = setTimeout(() => { tm = 0; show(b.dataset.id, b.dataset.e); }, 450); }, { passive: true });
    document.addEventListener("pointermove", e => { if (tm && (Math.abs(e.clientX - sx) > 10 || Math.abs(e.clientY - sy) > 10)) stop(); }, { passive: true });
    ["pointerup", "pointercancel", "scroll"].forEach(ev => document.addEventListener(ev, stop, { passive: true, capture: ev === "scroll" }));
    document.addEventListener("click", e => { if (Date.now() - eat < 800 && e.target.closest(".gcrx")) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
    document.addEventListener("contextmenu", e => { const b = e.target.closest(".gcrx"); if (!b) return; e.preventDefault(); stop(); show(b.dataset.id, b.dataset.e); });
    const st = document.createElement("style"); st.textContent = ".gcrx{-webkit-touch-callout:none;-webkit-user-select:none;user-select:none}"; document.head.appendChild(st);
  }

  // ---------- marché : vente groupée (Pro) ----------
  {
    const oMk = V.market;
    if (oMk) V.market = function () {
      const h = oMk.apply(this, arguments);
      if (!ON() || !meVip()) return h;
      const nm = S.listings.filter(l => l.mine).length, left = 15 - nm;
      return h.replace(/(<button class="btn green block mksell"[^>]*>[^<]*<\/button>)/, `$1<button class="btn ghost block mksellm" data-act="msell" ${left <= 0 ? "disabled" : ""}>📦 Vente groupée <span class="pxtag">PRO</span>${NB()}</button>`);
    };
    const sug = id => Math.max(5, Math.round(VAL[CARS[id].r] * .8 / 5) * 5);
    const left = () => 15 - S.listings.filter(l => l.mine).length;
    const ids = () => { const q = (U.msq || "").toLowerCase(); return Object.keys(S.col).filter(id => S.col[id] > (U.msall ? 0 : 1) && CARS[id] && (!q || CARS[id].n.toLowerCase().includes(q))).sort((a, b) => RAR.indexOf(CARS[a].r) - RAR.indexOf(CARS[b].r) || CARS[a].n.localeCompare(CARS[b].n)).slice(0, 150); };
    const listHTML = () => { const sel = U.msel || {}; return ids().map(id => { const c = CARS[id], on = !!sel[id]; return `<label class="msrow${on ? " on" : ""}"><input type="checkbox" data-msid="${id}" ${on ? "checked" : ""}><span class="msn"><b>${esc(c.n)}</b><small>${RNAME[c.r] || c.r} · ×${S.col[id]}</small></span><em>${fmt(sug(id))}</em></label>`; }).join("") || '<div class="fine">Aucune carte.</div>'; };
    const count = () => Object.keys(U.msel || {}).length;
    const foot = () => { const n = count(), l = left(); return `Mettre en vente (${n}${n > l ? ` / ${l} max` : ""})`; };
    function msModal() {
      modal(`<h2><span>Vente groupée</span><button class="x" data-act="close" aria-label="Fermer">${I.x}</button></h2><div class="stack">
 <div class="fine" style="text-align:left;margin:0">Coche les cartes à vendre (${left()} place${left() > 1 ? "s" : ""} libre${left() > 1 ? "s" : ""} au marché). Chaque carte part avec le même réglage.</div>
 <input class="input" id="msq" placeholder="Marque, modèle…" value="${esc(U.msq || "")}" autocomplete="off">
 <div class="spt"><button class="${U.msall ? "" : "on"}" data-act="msall" data-v="0">Doublons</button><button class="${U.msall ? "on" : ""}" data-act="msall" data-v="1">Toutes</button></div>
 <button class="btn ghost block" data-act="msallsel">☑︎ Cocher tous mes doublons</button>
 <div class="mslist" id="mslist">${listHTML()}</div>
 <div class="field"><label for="msprice">Mise de départ</label><select class="select" id="msmode"><option value="sug">Prix conseillé de chaque carte</option><option value="fix">Même prix pour toutes</option></select><input class="input" id="msprice" inputmode="numeric" placeholder="Prix en pistons" style="margin-top:6px;display:none"></div>
 <div class="field"><label for="msdur">Durée</label><select class="select" id="msdur"><option value="5">5 minutes</option><option value="60" selected>1 heure</option><option value="360">6 heures</option><option value="720">12 heures</option></select></div>
 <button class="btn green block" data-act="msgo" id="msgo">${foot()}</button></div>`);
    }
    document.addEventListener("change", e => {
      const t = e.target;
      if (t.dataset && t.dataset.msid) { U.msel = U.msel || {}; if (t.checked) { if (count() >= left()) { t.checked = false; toast(`Maximum ${left()} cartes : ton marché est presque plein.`); return; } U.msel[t.dataset.msid] = 1; } else delete U.msel[t.dataset.msid]; t.closest(".msrow").classList.toggle("on", t.checked); const b = $("#msgo"); if (b) b.textContent = foot(); }
      if (t.id === "msmode") { const p = $("#msprice"); if (p) p.style.display = t.value === "fix" ? "" : "none"; }
    });
    document.addEventListener("input", e => { if (e.target && e.target.id === "msq") { U.msq = e.target.value; const l = $("#mslist"); if (l) l.innerHTML = listHTML(); } });
    // Pro : vendre à la chaîne, sans attendre la resynchro entre deux ventes
    const oSellgo = OA.sellgo;
    OA.sellgo = async (el, d, e) => {
      if (!ON() || !meVip()) return oSellgo && oSellgo(el, d, e);
      const pr = $("#sprice"), du = $("#sdur"); if (!pr || !du) return oSellgo && oSellgo(el, d, e);
      el.disabled = true;
      try { await R("create_listing", { card: +d.id, price: Math.max(5, parseInt(pr.value) || 0), minutes: +du.value }); }
      catch (x) { toast(x.message); el.disabled = false; return; }
      if (S.col[d.id] > 1) S.col[d.id]--; else delete S.col[d.id];
      S.listings.push({ id: "tmp" + Date.now(), card: +d.id, mine: true, bids: [], t: now(), end: now() + du.value * 60000, start: Math.max(5, parseInt(pr.value) || 0), seller: S.user.name });
      const l = left(); toast(`${CARS[d.id].n} mise en vente ✓${l > 0 ? ` · encore ${l} place${l > 1 ? "s" : ""}` : ""}`);
      if (l > 0 && typeof sellPick === "function") sellPick(); else { closeModal(); U.mk.tab = "mine"; }
      clearTimeout(window._sellSync); window._sellSync = setTimeout(() => { API().sync().then(() => render(true)).catch(() => {}); }, 2500);
    };
    Object.assign(OA, {
      msell: () => { U.msel = {}; U.msq = ""; msModal(); },
      msallsel: () => { U.msall = false; U.msq = ""; U.msel = {}; const l = left(); Object.keys(S.col).filter(id => S.col[id] > 1 && CARS[id]).sort((a, b) => RAR.indexOf(CARS[a].r) - RAR.indexOf(CARS[b].r)).slice(0, l).forEach(id => { U.msel[id] = 1; }); msModal(); const n = count(); toast(n ? `${n} doublon${n > 1 ? "s" : ""} coché${n > 1 ? "s" : ""}${n >= l ? ` (maximum ${l} : places libres au marché)` : ""}.` : "Aucun doublon à vendre."); },
      msall: (el, d) => { U.msall = d.v === "1"; const l = $("#mslist"); if (l) l.innerHTML = listHTML(); el.parentNode.querySelectorAll("button").forEach(b => b.classList.toggle("on", b === el)); },
      msgo: async el => {
        const sel = Object.keys(U.msel || {}).slice(0, left()); if (!sel.length) { toast("Coche au moins une carte."); return; }
        const fix = $("#msmode").value === "fix", fp = Math.max(5, parseInt(($("#msprice") || {}).value) || 0), mins = +$("#msdur").value;
        if (fix && !fp) { toast("Indique un prix."); return; }
        el.disabled = true; let ok = 0, err = "";
        for (const id of sel) { el.textContent = `Mise en vente… ${ok + 1}/${sel.length}`; try { await R("create_listing", { card: +id, price: fix ? fp : sug(id), minutes: mins }); ok++; } catch (x) { err = x.message; } }
        closeModal(); U.msel = {}; toast(ok ? `${ok} carte${ok > 1 ? "s" : ""} mise${ok > 1 ? "s" : ""} en vente${err ? ` (erreur : ${err})` : ""}.` : err || "Rien n'a été mis en vente.");
        U.mk.tab = "mine"; try { await API().sync(); } catch (x) {} if (typeof go === "function") go("market"); else render(true);
      }
    });
    const st = document.createElement("style"); st.textContent = ".mksellm{margin-top:8px}.mslist{max-height:42vh;overflow:auto;display:flex;flex-direction:column;gap:6px}.msrow{display:flex;align-items:center;gap:10px;padding:9px 10px;border:1px solid var(--line);border-radius:12px;background:var(--panel2);cursor:pointer}.msrow.on{border-color:var(--green);box-shadow:0 0 0 1px var(--green)}.msrow input{width:18px;height:18px;accent-color:var(--green);flex:none}.msn{flex:1;min-width:0;display:flex;flex-direction:column}.msn b{font-size:14px;overflow-wrap:anywhere}.msn small{color:var(--muted);font-size:12px}.msrow em{font-style:normal;font-weight:700;font-size:13px;white-space:nowrap}"; document.head.appendChild(st);
  }

  // ---------- liste de voitures pas à jour (cache) : on recharge une fois ----------
  {
    const stale = () => { let k = 0; try { k = +sessionStorage.getItem("pd-stale") || 0; } catch (e) {} if (Date.now() - k < 600000) return; try { sessionStorage.setItem("pd-stale", Date.now()); } catch (e) {} toast("Nouvelles voitures disponibles, mise à jour du jeu…"); setTimeout(() => location.reload(), 1200); };
    window.PD_STALE = stale;
    const oCM = window.cardModal; if (oCM) window.cardModal = function (id) { if (!CARS[id]) { stale(); return; } return oCM.apply(this, arguments); };
    setInterval(() => { if (typeof S === "undefined" || !S || !S.col) return; const bad = Object.keys(S.col).some(id => !CARS[id]) || (S.listings || []).some(l => !CARS[l.card]); if (bad) { if (S.listings) S.listings = S.listings.filter(l => CARS[l.card]); stale(); } }, 4000);
    const oMk2 = V.market; if (oMk2) V.market = function () { if (S && S.listings && S.listings.some(l => !CARS[l.card])) S.listings = S.listings.filter(l => CARS[l.card]); return oMk2.apply(this, arguments); };
  }

  let tries = 0;
  const boot = () => { if (typeof S !== "undefined" && S && S.user) { applyOpts(); applyFx(); applyRetro(); evApply(); proLoad(); } else if (tries++ < 60) setTimeout(boot, 1000); };
  setTimeout(boot, 1500);
  setInterval(() => { if (typeof S !== "undefined" && S && S.user && vip()) proLoad(); }, 60000);
})();
