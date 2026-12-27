/* =========================================================================
   The Forge and Runes (ported from V2, adapted to V1's seven gear slots).
   - Forge: temper the gear you wear, up to +6. Each step adds 12% of the
     item's ATK and DEF. Forge levels are remembered per item name, so
     swapping gear back and forth never loses them. Costs are counted in
     "kills' worth of gold" at your level, so they keep pace with the economy.
   - Runes: found from Lv 10. Socket them into gear slots for small, capped
     bonuses; three matching runes combine into the next tier.
   State: GameState.guild.forge = { forged:{ itemName:level }, runes:[ 'type:tier' ], sock:{ slotKey:[ 'type:tier'|null ] } }
   ========================================================================= */
const FORGE_UNLOCK_LEVEL = 20, FORGE_MAX = 6, FORGE_GROWTH = 0.12;
const FORGE_KILLS = [10, 25, 60, 125, 250, 900];       // gold cost of each step, in kills' worth at your level
const RUNE_CAP = 200, RUNE_MIN_LEVEL = 10;
const GEAR_SLOTS = [
  { key:'equippedWeapon', icon:'⚔️', n:'Weapon', max:3 }, { key:'equippedArmor', icon:'🛡️', n:'Armor', max:3 },
  { key:'equippedHead', icon:'🪖', n:'Head', max:2 }, { key:'equippedHands', icon:'🧤', n:'Hands', max:1 },
  { key:'equippedFeet', icon:'🥾', n:'Feet', max:1 }, { key:'equippedRing', icon:'💍', n:'Ring', max:2 }, { key:'equippedAmulet', icon:'📿', n:'Trinket', max:2 }
];
const RUNE_TYPES = {
  power:   { n:'Power',   icon:'⚔️', r:0, d:'ATK',            fx:'atkFlat' },
  guard:   { n:'Guard',   icon:'🛡️', r:0, d:'DEF',            fx:'defFlat' },
  life:    { n:'Life',    icon:'💚', r:0, d:'HP after a win', fx:'winHp' },
  mana:    { n:'Mana',    icon:'💧', r:0, d:'MP after a win', fx:'winMp' },
  mind:    { n:'Mind',    icon:'🔮', r:1, d:'spell damage',   fx:'spell' },
  phoenix: { n:'Phoenix', icon:'🔥', r:1, d:'attack damage',  fx:'atkPct' },
  frost:   { n:'Frost',   icon:'❄️', r:1, d:'DEF',            fx:'defPct' },
  storm:   { n:'Storm',   icon:'⚡', r:1, d:'critical chance', fx:'crit' },
  void:    { n:'Void',    icon:'🌑', r:2, d:'spell damage',   fx:'spell' }
};
const TIER_MULT = [1, 2.2, 4.8, 10], TIER_MARK = ['', ' +', ' ++', ' +++'];
const CAPS = { spell:0.6, atkPct:0.5, defPct:0.5, crit:0.25, winHp:0.5, winMp:0.5 };
const PER = { spell:0.015, atkPct:0.015, defPct:0.015, crit:0.01, winHp:0.01, winMp:0.015 };
const fs = () => { const g = GameState.guild; if(!g.forge) g.forge = { forged:{}, runes:[], sock:{} }; return g.forge; };
const parseRune = (s) => { const [t, k] = s.split(':'); return { type:t, tier:+k, def:RUNE_TYPES[t] }; };
const runeName = (s) => { const r = parseRune(s); return `Rune of ${r.def.n}${TIER_MARK[r.tier]}`; };
const forgeOpen = () => GameState.player.level >= FORGE_UNLOCK_LEVEL;
const socketsOpen = (slot) => { const L = GameState.player.level; return L < RUNE_MIN_LEVEL ? 0 : Math.min(slot.max, 1 + (L >= 40) + (L >= 150)); };
const killGold = () => 40 + GameState.player.level * 6;
const forgeCost = (lv) => Math.round(FORGE_KILLS[lv] * killGold());

function runeTotals(){
  const L = GameState.player.level, t = { atkFlat:0, defFlat:0, spell:0, atkPct:0, defPct:0, crit:0, winHp:0, winMp:0 };
  const s = fs().sock;
  GEAR_SLOTS.forEach(sl => (s[sl.key] || []).slice(0, socketsOpen(sl)).forEach(r => {
    if(!r) return; const x = parseRune(r), m = TIER_MULT[x.tier];
    if(x.def.fx === 'atkFlat' || x.def.fx === 'defFlat') t[x.def.fx] += Math.round((1 + L * 0.15) * m);
    else t[x.def.fx] += PER[x.def.fx] * m * (x.type === 'void' ? 1.6 : 1);
  }));
  Object.keys(CAPS).forEach(k => t[k] = Math.min(CAPS[k], t[k]));
  return t;
}
function forgeBonus(stat){
  const p = GameState.player; let sum = 0;
  GEAR_SLOTS.forEach(sl => { const it = p[sl.key]; if(it && it[stat]) sum += Math.round(it[stat] * FORGE_GROWTH * (fs().forged[it.n] || 0)); });
  return sum;
}

// Hooks into the existing stat functions.
const _atkB = getPlayerAtkBonus, _defB = getPlayerDefBonus;
getPlayerAtkBonus = function(){ return _atkB.apply(this, arguments) + forgeBonus('atk') + runeTotals().atkFlat; };
getPlayerDefBonus = function(){ const t = runeTotals(); return Math.round((_defB.apply(this, arguments) + forgeBonus('def') + t.defFlat) * (1 + t.defPct)); };
const _bam = window.bondAtkMult; window.bondAtkMult = () => (_bam ? _bam() : 1) * (1 + runeTotals().atkPct);
const _lm = window.libraryMult; window.libraryMult = () => (_lm ? _lm() : 1) * (1 + runeTotals().spell);
const _gc = window.guildCrit; window.guildCrit = () => (_gc ? _gc() : 0) + runeTotals().crit;

// Drops and post-win restores.
function addRune(s){ const f = fs(); f.runes.push(s); if(f.runes.length > RUNE_CAP){ f.runes.sort((a, b) => parseRune(a).tier - parseRune(b).tier); f.runes.splice(0, f.runes.length - RUNE_CAP); } }
function rollRune(boss){
  const keys = Object.keys(RUNE_TYPES), x = Math.random() + (boss ? 0.25 : 0);
  const pool = keys.filter(k => RUNE_TYPES[k].r <= (x > 0.97 ? 2 : x > 0.7 ? 1 : 0));
  const type = pool[Math.floor(Math.random() * pool.length)], y = Math.random() + (boss ? 0.3 : 0);
  return `${type}:${y > 0.95 ? 2 : y > 0.7 ? 1 : 0}`;
}
const _onVictoryForge = onVictory;
onVictory = function(){
  const wasBoss = isBoss;
  _onVictoryForge.apply(this, arguments);
  const p = GameState.player, t = runeTotals();
  if(t.winHp) p.hp = Math.min(p.mhp, p.hp + Math.round(p.mhp * t.winHp * 0.2));
  if(t.winMp) p.mp = Math.min(p.mmp, p.mp + Math.round(p.mmp * t.winMp * 0.2));
  if(p.level >= RUNE_MIN_LEVEL && (wasBoss || Math.random() < 0.22)){
    const r = rollRune(wasBoss); addRune(r);
    const el = document.getElementById('battle-res-rewards'); if(el) el.innerHTML += `<br>\u{1F48E} ${RUNE_TYPES[parseRune(r).type].icon} ${runeName(r)}`;
  }
};

/* ---------- Actions ---------- */
function forgeUp(key){
  const p = GameState.player, it = p[key]; if(!it || !forgeOpen()) return;
  const lv = fs().forged[it.n] || 0; if(lv >= FORGE_MAX) return;
  const cost = forgeCost(lv); if(p.gold < cost) return;
  p.gold -= cost; fs().forged[it.n] = lv + 1; saveGame(); renderForge();
}
function socketRune(slotKey, idx, rune){
  const s = fs(), a = s.sock[slotKey] || (s.sock[slotKey] = []), i = s.runes.indexOf(rune); if(i < 0) return;
  if(a[idx]) s.runes.push(a[idx]);
  s.runes.splice(s.runes.indexOf(rune), 1); a[idx] = rune; forgePick = null; saveGame(); renderForge();
}
function unsocket(slotKey, idx){ const s = fs(), a = s.sock[slotKey]; if(!a || !a[idx]) return; s.runes.push(a[idx]); a[idx] = null; saveGame(); renderForge(); }
function combineRune(r){
  const s = fs(); if(parseRune(r).tier >= 3) return;
  let n = 0; const keep = []; s.runes.forEach(x => { if(x === r && n < 3){ n++; } else keep.push(x); });
  if(n < 3) return; const x = parseRune(r); s.runes = keep; addRune(`${x.type}:${x.tier + 1}`); saveGame(); renderForge();
}
function combineAll(){ const s = fs(); let again = true; while(again){ again = false; const c = {}; s.runes.forEach(r => c[r] = (c[r] || 0) + 1); for(const r in c) if(c[r] >= 3 && parseRune(r).tier < 3){ combineRune(r); again = true; break; } } }

/* ---------- Screen ---------- */
let forgePick = null;
function renderForge(){
  const root = document.getElementById('forge-content'), p = GameState.player, f = fs(), L = p.level;
  const e = (s) => String(s).replace(/[&<>"]/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;' }[c]));
  let h = `<div class="inv-section-label">The Forge</div>`;
  if(!forgeOpen()) h += `<div class="sync-card"><p class="sync-note">The Forge opens at Level ${FORGE_UNLOCK_LEVEL}.</p></div>`;
  else {
    h += `<p class="sync-note">Each step adds 12% of an item\u2019s ATK and DEF. Forge levels follow the item, not the slot. Gold: ${p.gold.toLocaleString()}</p>`;
    GEAR_SLOTS.forEach(sl => {
      const it = p[sl.key]; if(!it) return;
      const lv = f.forged[it.n] || 0, cost = lv < FORGE_MAX ? forgeCost(lv) : 0;
      h += `<div class="trinket-row"><div class="tr-icon r-epic">${sl.icon}</div><div class="tr-body"><div class="tr-name">${e(it.n)}${lv ? ' +' + lv : ''}</div><div class="tr-stats">${it.atk ? '+' + (it.atk + Math.round(it.atk * FORGE_GROWTH * lv)) + ' ATK ' : ''}${it.def ? '+' + (it.def + Math.round(it.def * FORGE_GROWTH * lv)) + ' DEF' : ''}${!it.atk && !it.def ? 'No ATK or DEF to temper' : ''}</div></div>` +
        (lv >= FORGE_MAX ? '<div class="tr-mats">Max</div>' : `<button class="tr-buy" data-forge="${sl.key}" ${p.gold < cost || (!it.atk && !it.def) ? 'disabled' : ''}>${cost.toLocaleString()}G</button>`) + '</div>';
    });
  }
  h += `<div class="inv-section-label">Runes</div>`;
  if(L < RUNE_MIN_LEVEL) h += `<div class="sync-card"><p class="sync-note">Runes start dropping at Level ${RUNE_MIN_LEVEL}.</p></div>`;
  else {
    const t = runeTotals(), pc = (x) => Math.round(x * 100) + '%';
    h += `<p class="sync-note">Active: +${t.atkFlat} ATK, +${t.defFlat} DEF, attacks +${pc(t.atkPct)}, DEF +${pc(t.defPct)}, spells +${pc(t.spell)}, crit +${pc(t.crit)}, win heal ${pc(t.winHp * 0.2)} HP / ${pc(t.winMp * 0.2)} MP</p>`;
    GEAR_SLOTS.forEach(sl => {
      const n = socketsOpen(sl), a = f.sock[sl.key] || []; let cells = '';
      for(let i = 0; i < sl.max; i++){
        if(i >= n){ cells += `<button class="sync-btn small sock" disabled>\u{1F512}</button>`; continue; }
        const r = a[i]; cells += `<button class="sync-btn small sock" data-sock="${sl.key}|${i}">${r ? RUNE_TYPES[parseRune(r).type].icon + TIER_MARK[parseRune(r).tier] : '\u25EF'}</button>`;
      }
      h += `<div style="display:flex;align-items:center;gap:8px;margin-bottom:6px"><span style="flex:1;font-size:12.5px"><span style="display:inline-block;width:28px">${sl.icon}</span>${sl.n}</span>${cells}</div>`;
    });
    const c = {}; f.runes.forEach(r => c[r] = (c[r] || 0) + 1);
    const keys = Object.keys(c).sort((x, y) => parseRune(y).tier - parseRune(x).tier || x.localeCompare(y));
    if(forgePick) h += `<p class="sync-note"><b>Choose a rune for the ${e(GEAR_SLOTS.find(s => s.key === forgePick.slot).n)} socket</b> <button class="sync-btn small" data-cancel="1">Cancel</button></p>`;
    h += `<div class="sync-card"><div class="sync-h">Your runes (${f.runes.length}/${RUNE_CAP})</div>` + (keys.length ? keys.map(r => {
      const x = parseRune(r);
      return `<div style="display:flex;align-items:center;gap:8px;margin-bottom:6px"><span style="flex:1;font-size:12.5px"><span style="display:inline-block;width:28px">${x.def.icon}</span>${e(runeName(r))} \u00d7${c[r]}<br><span style="opacity:.7">+${x.def.fx.endsWith('Flat') ? Math.round((1 + L * 0.15) * TIER_MULT[x.tier]) : (PER[x.def.fx] * TIER_MULT[x.tier] * (x.type === 'void' ? 1.6 : 1) * 100).toFixed(1) + '%'} ${x.def.d}</span></span>` +
        (forgePick ? `<button class="sync-btn small" data-use="${r}">Socket</button>` : '') + (c[r] >= 3 && x.tier < 3 ? `<button class="sync-btn small" data-comb="${r}">Combine 3</button>` : '') + '</div>';
    }).join('') + `<button class="sync-btn" id="forge-comb-all">Combine everything possible</button>` : '<p class="sync-note">None yet. Fights past Level 10 drop them; bosses always do.</p>') + '</div>';
  }
  root.innerHTML = h;
  root.querySelectorAll('[data-forge]').forEach(b => b.addEventListener('click', () => forgeUp(b.dataset.forge)));
  root.querySelectorAll('[data-sock]').forEach(b => b.addEventListener('click', () => { const [k, i] = b.dataset.sock.split('|'); if((fs().sock[k] || [])[+i]) unsocket(k, +i); else { forgePick = { slot:k, idx:+i }; renderForge(); } }));
  root.querySelectorAll('[data-use]').forEach(b => b.addEventListener('click', () => socketRune(forgePick.slot, forgePick.idx, b.dataset.use)));
  root.querySelectorAll('[data-comb]').forEach(b => b.addEventListener('click', () => combineRune(b.dataset.comb)));
  const ca = document.getElementById('forge-comb-all'); if(ca) ca.addEventListener('click', combineAll);
  const cc = root.querySelector('[data-cancel]'); if(cc) cc.addEventListener('click', () => { forgePick = null; renderForge(); });
}
window.renderForge = renderForge;
document.getElementById('hub-tile-forge').addEventListener('click', () => { forgePick = null; renderForge(); showScreen('forge'); });
document.getElementById('forge-back-btn').addEventListener('click', () => showScreen('hub'));
