/* =========================================================================
   The Temple (ported from V2): standing with the Temple, Brother Corin's
   Vigil (Temple Trials), growth elixirs, the Garden and the Infirmary.
   - Standing comes from Temple reputation (zone clears, hunts, the Vigil).
   - The Vigil (Lv 200+): one attempt a day against a persistent trial, eight
     tiers of it, paying XP, gold and reputation.
   - Elixirs: +50% XP for real time; one runs at a time. Bought with gold, or
     brewed in the Infirmary once Dr. AA has joined.
   - Garden: claim any stronghold, tend once a day, harvest 4 real hours later.
   State: GameState.guild.temple
   ========================================================================= */
const TEMPLE_RANKS = [[0, 'Visitor'], [300, 'Friend of the Temple'], [1500, 'Devoted'], [6000, 'Trusted'], [20000, 'Chosen']];
const VIGIL_MIN_LEVEL = 200, VIGIL_HIT = [0.10, 0.18];
const VIGIL = [
  ['What the Vigil First Demands', 400, 'Brother Corin does not call it a test of strength. He calls it a test of whether conviction survives contact with something that actually pushes back.'],
  ['The Doubt He Never Named', 550, 'He lost someone the temple\u2019s own magic could not save. He has never once said her name out loud during a Trial. He does not need to.'],
  ['A Faith Tested on Purpose', 700, 'Not tested by accident this time. Tested deliberately, on his own terms, in a room he built to keep asking himself the same hard question.'],
  ['What Devotion Actually Costs', 900, 'Sister Wren paid a different cost for hers: years devoted to something false. His cost was ordinary grief instead of a cult, and no less real.'],
  ['The Vigil, Renewed', 1150, 'He does not claim the doubt is gone. He claims it stopped being the only thing in the room with him, which he has decided is close enough to faith to keep going on.'],
  ['What the Temple Still Holds', 1450, 'Whole, unlike so much else the Breaking touched. He has never fully explained why he thinks that matters as much as it clearly does to him.'],
  ['The Last Honest Question', 1800, 'Not whether the gods are real. Whether showing up anyway, real or not, was ever the point in the first place.'],
  ['Brother Corin\u2019s Own Answer', 2200, 'He has one, finally. He still will not say it out loud. He just keeps showing up, tier after tier, and lets that be the answer.']
].map(([n, rep, d], i) => ({ n, rep, d, tier:i + 1 }));
const ELIXIRS = [
  { id:'esg30', n:'Elixir of Swift Growth', min:30, pct:0.5, kills:120, rank:2, herbs:3, brew:30, jt:1 },
  { id:'esg2h', n:'Elixir of Swift Growth (2 Hour)', min:120, pct:0.5, kills:400, rank:2, herbs:6, brew:45, jt:1 },
  { id:'esg4h', n:'Elixir of Swift Growth (4 Hour)', min:240, pct:0.5, kills:700, rank:3, herbs:10, brew:60, jt:2 },
  { id:'esg8h', n:'Elixir of Swift Growth (8 Hour)', min:480, pct:0.5, kills:1200, rank:4, herbs:16, brew:90, jt:3 },
  { id:'esg12h', n:'Elixir of Swift Growth (12 Hour)', min:720, pct:0.5, kills:1700, rank:5, herbs:24, brew:120, jt:4 },
  { id:'potent30', n:'Potent Growth Elixir', min:30, pct:1.0, kills:0, rank:9, herbs:12, brew:60, jt:3, high:true },
  { id:'potent2h', n:'Potent Growth Elixir (2 Hour)', min:120, pct:1.0, kills:0, rank:9, herbs:20, brew:90, jt:4, high:true }
];
const JOVIE_TIERS = [[0, 'Apprentice'], [10, 'Practiced'], [25, 'Skilled'], [50, 'Expert'], [100, 'Master']];
const tmp = () => { const g = GameState.guild; if(!g.temple) g.temple = { trial:{ tier:1, frac:1, day:-1 }, elixirs:{}, boostUntil:0, boostPct:0, garden:{ tended:0, ready:0, day:-1 }, brew:null, made:0, highDay:-1 }; return g.temple; };
const templeRank = () => { const r = GameState.player.templeRep || 0; let k = 1; TEMPLE_RANKS.forEach(([t], i) => { if(r >= t) k = i + 1; }); return k; };
const infirmaryOpen = () => ROSTER.some(r => r.name === 'Dr. AA' && rosterUnlocked(r));
const gardenOpen = () => claimedHolds().length > 0;
const jovieTier = () => { let t = 1; JOVIE_TIERS.forEach(([n], i) => { if(tmp().made >= n) t = i + 1; }); return t; };
const herbs = () => GameState.materials['Herb Bundle'] || 0;
const elixirCost = (x) => Math.round(x.kills * (40 + GameState.player.level * 6));
const boostLeft = () => Math.max(0, tmp().boostUntil - Date.now());

const _gxT = window.guildXpMult; window.guildXpMult = () => (_gxT ? _gxT() : 1) * (1 + (boostLeft() > 0 ? tmp().boostPct : 0));

/* ---------- Vigil ---------- */
const vigil = () => VIGIL[Math.min(tmp().trial.tier, VIGIL.length) - 1];
function attemptVigil(){
  const t = tmp().trial, day = guildWeek(), p = GameState.player;
  if(p.level < VIGIL_MIN_LEVEL || t.day === day) return;
  t.day = day; const dmg = VIGIL_HIT[0] + Math.random() * (VIGIL_HIT[1] - VIGIL_HIT[0]); t.frac = Math.max(0, t.frac - dmg);
  let msg = `You strike the Vigil (${Math.round(dmg * 100)}%). ${Math.round(t.frac * 100)}% remains.`;
  if(t.frac <= 0){
    const v = vigil(), L = p.level, levelXp = 30 + (L - 1) * 25, xp = Math.round(levelXp * 1.5 * v.tier * guildXpMult()), gold = Math.round(L * 120 * v.tier * guildGoldMult());
    p.gold += gold; p.templeRep += v.rep; grantXP(xp);
    msg = `${v.n} falls! +${xp.toLocaleString()} XP, +${gold.toLocaleString()} Gold, +${v.rep} Temple rep.`;
    if(window.addChronicle) addChronicle('\u{1F64F}', `Brother Corin\u2019s Vigil, tier ${v.tier}, was answered.`);
    if(t.tier < VIGIL.length) t.tier++; t.frac = 1;
  }
  saveGame(); showHubToast(msg); renderTemple();
}

/* ---------- Elixirs ---------- */
function buyElixir(id){ const x = ELIXIRS.find(e => e.id === id), p = GameState.player, c = elixirCost(x); if(!x || x.high || p.gold < c || templeRank() < x.rank) return; p.gold -= c; tmp().elixirs[id] = (tmp().elixirs[id] || 0) + 1; saveGame(); renderTemple(); }
function drinkElixir(id){
  const x = ELIXIRS.find(e => e.id === id), t = tmp(); if(!x || !(t.elixirs[id] > 0) || boostLeft() > 5 * 60000) return;
  t.elixirs[id]--; t.boostUntil = Date.now() + x.min * 60000; t.boostPct = x.pct; saveGame(); showHubToast(`+${Math.round(x.pct * 100)}% XP for ${x.min >= 60 ? x.min / 60 + ' hours' : x.min + ' minutes'}.`); renderTemple();
}

/* ---------- Garden ---------- */
function tendGarden(){ const g = tmp().garden, day = guildWeek(); if(!gardenOpen() || g.day === day || g.ready) return; g.day = day; g.tended = Date.now(); g.ready = g.tended + 4 * 3600000; saveGame(); renderTemple(); }
function harvestGarden(){
  const g = tmp().garden; if(!g.ready || Date.now() < g.ready) return;
  const n = 3 + Math.floor(Math.random() * 4) + Math.floor(GameState.player.level / 200);
  GameState.materials['Herb Bundle'] = herbs() + n; g.ready = 0; saveGame(); showHubToast(`Harvested ${n} Herb Bundles.`); renderTemple();
}

/* ---------- Infirmary ---------- */
function startBrew(id){
  const x = ELIXIRS.find(e => e.id === id), t = tmp();
  if(!x || t.brew || !infirmaryOpen() || herbs() < x.herbs || jovieTier() < x.jt || (x.high && t.highDay === guildWeek())) return;
  GameState.materials['Herb Bundle'] = herbs() - x.herbs; t.brew = { id, ready:Date.now() + x.brew * 60000 };
  if(x.high) t.highDay = guildWeek(); saveGame(); renderTemple();
}
function collectBrew(){ const t = tmp(); if(!t.brew || Date.now() < t.brew.ready) return; t.elixirs[t.brew.id] = (t.elixirs[t.brew.id] || 0) + 1; t.made++; t.brew = null; saveGame(); showHubToast('Brew collected.'); renderTemple(); }

/* ---------- Screen ---------- */
const fmtT = (ms) => { const m = Math.ceil(ms / 60000); return m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m`; };
function renderTemple(){
  const root = document.getElementById('temple-content'), p = GameState.player, t = tmp(), e = (s) => String(s).replace(/[&<>"]/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;' }[c]));
  const rk = templeRank(), next = TEMPLE_RANKS[rk], day = guildWeek();
  let h = `<div class="inv-section-label">The Temple</div><div class="sync-card" style="text-align:center"><div class="sync-h">${TEMPLE_RANKS[rk - 1][1]}</div><p class="sync-note">Temple reputation ${p.templeRep.toLocaleString()}${next ? ` \u00b7 next rank at ${next[0].toLocaleString()}` : ''}. Rest at camp is free from 100 rep.</p></div>`;
  h += `<div class="inv-section-label">Brother Corin\u2019s Vigil</div><div class="sync-card">`;
  if(p.level < VIGIL_MIN_LEVEL) h += `<p class="sync-note">Brother Corin is not ready for you yet. Opens at Level ${VIGIL_MIN_LEVEL}.</p>`;
  else { const v = vigil(); h += `<div class="sync-h">Tier ${v.tier}: ${e(v.n)}</div><p class="sync-note">${e(v.d)}</p><p class="sync-note">${Math.round(t.trial.frac * 100)}% remains \u00b7 pays ${v.rep} Temple rep plus XP and gold</p><button class="sync-btn primary" id="vigil-go" ${t.trial.day === day ? 'disabled' : ''}>${t.trial.day === day ? 'Faced today. Return tomorrow' : 'Face the Vigil'}</button>`; }
  h += '</div>';
  const left = boostLeft();
  h += `<div class="inv-section-label">Elixirs</div><div class="sync-card"><p class="sync-note">${left > 0 ? `<b>Active:</b> +${Math.round(t.boostPct * 100)}% XP, ${fmtT(left)} left.` : 'No elixir active.'} Only one runs at a time; drink another once it is under 5 minutes from ending.</p>`;
  ELIXIRS.forEach(x => {
    const own = t.elixirs[x.id] || 0, cost = elixirCost(x), shop = !x.high && templeRank() >= x.rank;
    if(x.high && !own && !(infirmaryOpen() && jovieTier() >= x.jt)) return; if(!x.high && !shop && !own) return;
    h += `<div class="trinket-row"><div class="tr-icon r-rare">\u{1F9EA}</div><div class="tr-body"><div class="tr-name">${e(x.n)}</div><div class="tr-stats">+${Math.round(x.pct * 100)}% XP for ${x.min >= 60 ? x.min / 60 + 'h' : x.min + 'm'} \u00b7 owned ${own}</div></div>` +
      (own ? `<button class="tr-buy" data-drink="${x.id}" ${left > 5 * 60000 ? 'disabled' : ''}>Drink</button>` : '') + (shop ? `<button class="tr-buy" data-buy="${x.id}" ${p.gold < cost ? 'disabled' : ''}>${cost.toLocaleString()}G</button>` : '') + '</div>';
  });
  h += '</div>';
  const g = t.garden;
  h += `<div class="inv-section-label">Garden</div><div class="sync-card"><p class="sync-note">Herb Bundles: ${herbs()}. ${gardenOpen() ? 'Tend it once a day; harvest is ready 4 real hours later.' : 'Claim a stronghold to get a garden.'}</p>`;
  if(gardenOpen()) h += g.ready ? (Date.now() >= g.ready ? `<button class="sync-btn primary" id="garden-harvest">Harvest</button>` : `<button class="sync-btn" disabled>Growing, ready in ${fmtT(g.ready - Date.now())}</button>`) : `<button class="sync-btn primary" id="garden-tend" ${g.day === day ? 'disabled' : ''}>${g.day === day ? 'Tended today' : 'Tend the garden'}</button>`;
  h += '</div>';
  h += `<div class="inv-section-label">Infirmary</div><div class="sync-card">`;
  if(!infirmaryOpen()) h += `<p class="sync-note">Dr. AA runs the Infirmary. It opens when he joins you.</p>`;
  else {
    h += `<p class="sync-note">Dr. AA is ${JOVIE_TIERS[jovieTier() - 1][1]} (${t.made} brewed). Brew elixirs from herbs; the Potent ones are limited to one brew a day.</p>`;
    if(t.brew){ const x = ELIXIRS.find(q => q.id === t.brew.id); h += Date.now() >= t.brew.ready ? `<button class="sync-btn primary" id="brew-collect">Collect ${e(x.n)}</button>` : `<button class="sync-btn" disabled>Brewing ${e(x.n)}: ${fmtT(t.brew.ready - Date.now())}</button>`; }
    else ELIXIRS.forEach(x => { const lock = jovieTier() < x.jt ? `needs ${JOVIE_TIERS[x.jt - 1][1]}` : x.high && t.highDay === day ? 'brewed today' : herbs() < x.herbs ? `needs ${x.herbs} herbs` : ''; h += `<button class="sync-btn ${lock ? 'ghost' : ''}" data-brew="${x.id}" ${lock ? 'disabled' : ''}>${e(x.n)}: ${x.herbs} herbs, ${x.brew}m${lock ? ' (' + lock + ')' : ''}</button>`; });
  }
  h += '</div>';
  root.innerHTML = h;
  const on = (id, f) => { const b = document.getElementById(id); if(b) b.addEventListener('click', f); };
  on('vigil-go', attemptVigil); on('garden-tend', tendGarden); on('garden-harvest', harvestGarden); on('brew-collect', collectBrew);
  root.querySelectorAll('[data-buy]').forEach(b => b.addEventListener('click', () => buyElixir(b.dataset.buy)));
  root.querySelectorAll('[data-drink]').forEach(b => b.addEventListener('click', () => drinkElixir(b.dataset.drink)));
  root.querySelectorAll('[data-brew]').forEach(b => b.addEventListener('click', () => startBrew(b.dataset.brew)));
}
window.renderTemple = renderTemple;
document.getElementById('hub-tile-temple').addEventListener('click', () => { renderTemple(); showScreen('temple'); });
document.getElementById('temple-back-btn').addEventListener('click', () => showScreen('hub'));
