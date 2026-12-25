/* =========================================================================
   Companion abilities, Companion Paths (V2's Companion Prestige) and Rebirth
   (V2's Prestige). Adapted to V1's ATB engine: abilities wrap companionAct and
   work off the damage the base action dealt. Loaded after rest.js.
   State lives in GameState.guild.abil so it saves with everything else.
   ========================================================================= */
const PATH_MIN_LEVEL = 100;
const REBIRTH_BASE_LEVEL = 300, REBIRTH_STEP = 100;
const REBIRTH_XP_PER_LEVEL = 0.4, REBIRTH_GOLD_PER_LEVEL = 0.3;   // percent banked per level at the reset (as V2)
const abil = () => { const g = GameState.guild; if(!g.abil) g.abil = { paths:{}, rebirth:{ count:0, xpPct:0, goldPct:0, highest:1 } }; return g.abil; };
const hasPath = (who, key) => abil().paths[who] === key;

const ABILITIES = {
  Joel:     [ { lv:24, n:'Lay on Hands', d:'Once per fight, heals whoever drops below 40% HP for 35% of their max.' },
              { lv:30, n:'Divine Strength', d:'15% chance per attack to surge for 4 attacks, each hitting 50% harder.' } ],
  Eliz:     [ { lv:28, n:'Bless', d:'25% chance when she acts to bless the party: +15% damage for 9 seconds.' } ],
  Zaki:     [ { lv:20, n:'Extra Attack', d:'20% chance to strike twice.' },
              { lv:34, n:'Second Wind', d:'Once per fight, below 30% HP he heals 30% of his max.' } ],
  Senedra:  [ { lv:26, n:'Favored Enemy', d:'+25% damage against ordinary enemies.' },
              { lv:32, n:'Pinning Shot', d:'15% chance to stall the enemy for a moment.' } ],
  Aisyah:   [ { lv:16, n:'Sneak Attack', d:'Her first strike each fight lands for triple damage.' },
              { lv:23, n:'Poison Blade', d:'25% chance to add 40% poison damage.' },
              { lv:31, n:'Coup de Grace', d:'Finishes enemies below 20% HP with a doubled strike.' } ],
  Mezstorm: [ { lv:25, n:'Arc Strike', d:'20% chance to arc a second bolt for 50% more damage.' },
              { lv:29, n:'Static Field', d:'15% chance to drain the enemy\u2019s momentum.' } ],
  Soel:     [ { lv:14, n:'Warm Presence', d:'Each of his moves restores 3% of San\u2019s max HP (5% from Lv 50).' } ]
};
const PATHS = {
  Joel:     { champion:{ n:'Champion of the Mended', d:'Divine Strength triggers 25% of the time and lasts 6 attacks; 10% of hits land as a Judgment for +150%.' },
              guardian:{ n:'Eternal Guardian', d:'Lay on Hands works twice per fight, below 50% HP, for 50% of max.' } },
  Eliz:     { vessel:{ n:'Sanctified Vessel', d:'Every heal is followed by a second, smaller one. Bless lasts longer.' },
              battle_cleric:{ n:'Battle Cleric', d:'After each heal she strikes the enemy as hard as San\u2019s basic attack.' } },
  Zaki:     { weapon_master:{ n:'Weapon Master', d:'Extra Attack 40%, and every hit carries bonus damage that grows with level.' },
              berserker:{ n:'Berserker', d:'+40% damage, but each swing costs him 2% of his max HP.' } },
  Senedra:  { shadow_stalker:{ n:'Shadow Stalker', d:'Every hit lands 30% harder.' },
              beastmaster:{ n:'Beastmaster', d:'Favored Enemy now +60% and applies to bosses too; Pinning Shot 30%.' } },
  Aisyah:   { assassin:{ n:'Assassin', d:'Sneak Attack lands for sextuple damage.' },
              trickster:{ n:'Trickster', d:'Coup de Grace works below 35% HP and triples; Poison Blade 40% for +70%; pays bonus gold.' } },
  Mezstorm: { stormlord:{ n:'Stormlord', d:'Arc Strike 40% of the time for +100%.' },
              tempest_warden:{ n:'Tempest Warden', d:'Static Field 30%, and each one restores 4% of San\u2019s max HP.' } }
};

let abSt = { used:{}, sneak:false, ds:0, bless:0 };
const _resetBattleUIAb = resetBattleUI;
resetBattleUI = function(){ abSt = { used:{}, sneak:false, ds:0, bless:0 }; return _resetBattleUIAb.apply(this, arguments); };

// Bless is a party-wide damage multiplier, riding on the existing bond multiplier.
const _bondAtkMultAb = window.bondAtkMult;
window.bondAtkMult = () => (_bondAtkMultAb ? _bondAtkMultAb() : 1) * (Date.now() < abSt.bless ? 1.15 : 1);

function abBase(){ const p = GameState.player; return Math.max(6, 4 + Math.floor(p.level / 2) + (window.getPlayerAtkBonus ? getPlayerAtkBonus() : 0)); }
function abExtra(who, amount, tag){
  if(!inBattle || !currentEnemy || currentEnemy.hp <= 0 || amount < 1) return;
  amount = Math.round(amount);
  currentEnemy.hp = Math.max(0, currentEnemy.hp - amount);
  if(isBoss) bossDamageDealt += amount;
  const log = document.getElementById('battle-log'); log.textContent = `${log.textContent} · ${who}: ${tag} (+${amount})`;
  popDamage(amount); checkPhaseShift(); checkInfernoInterrupt(); checkEnemyDefeatedOrResurrect();
}
function abHeal(target, amount){
  amount = Math.round(amount);
  if(target === 'player') GameState.player.hp = Math.min(GameState.player.mhp, GameState.player.hp + amount);
  else { const c = GameState.companions[target]; c.hp = Math.min(c.mhp, c.hp + amount); }
  popDamage(amount, { heal:true });
}
const abHas = (who, i) => GameState.player.level >= ABILITIES[who][i].lv;

const _companionActAb = companionAct;
companionAct = function(name){
  if(!inBattle || !currentEnemy || currentEnemy.hp <= 0) return _companionActAb.apply(this, arguments);
  const L = GameState.player.level, c = GameState.companions[name], p = GameState.player;
  const before = currentEnemy.hp;
  _companionActAb.apply(this, arguments);
  if(!inBattle || !currentEnemy || currentEnemy.hp <= 0) return;
  const dealt = Math.max(0, before - currentEnemy.hp), has = (k) => hasPath(name, k);
  const living = () => [{ k:'player', f:p.hp / p.mhp, m:p.mhp }].concat(activeCompanions.filter(n => GameState.companions[n].hp > 0).map(n => ({ k:n, f:GameState.companions[n].hp / GameState.companions[n].mhp, m:GameState.companions[n].mhp })));
  const worst = () => living().reduce((a, b) => b.f < a.f ? b : a);

  if(name === 'Joel'){
    if(abHas('Joel', 0)){
      const max = has('guardian') ? 2 : 1, thr = has('guardian') ? 0.5 : 0.4, w = worst();
      if((abSt.used.loh || 0) < max && w.f < thr){ abSt.used.loh = (abSt.used.loh || 0) + 1; abHeal(w.k, w.m * (has('guardian') ? 0.5 : 0.35)); document.getElementById('battle-log').textContent += ' · Joel lays hands on ' + (w.k === 'player' ? 'San' : w.k); }
    }
    if(abHas('Joel', 1)){
      if(abSt.ds > 0){ abSt.ds--; abExtra('Joel', dealt * 0.5, 'Divine Strength'); }
      else if(Math.random() < (has('champion') ? 0.25 : 0.15)) abSt.ds = has('champion') ? 6 : 4;
    }
    if(has('champion') && Math.random() < 0.10) abExtra('Joel', dealt * 1.5, 'Judgment');
  }
  else if(name === 'Eliz'){
    if(abHas('Eliz', 0) && Math.random() < 0.25) abSt.bless = Date.now() + (has('vessel') ? 14000 : 9000);
    if(has('vessel')){ const w = worst(); abHeal(w.k, w.m * 0.06); }
    if(has('battle_cleric')) abExtra('Eliz', abBase(), 'Smite');
  }
  else if(name === 'Zaki'){
    if(abHas('Zaki', 1) && (abSt.used.sw || 0) < 1 && c.hp / c.mhp < 0.30){ abSt.used.sw = 1; abHeal('Zaki', c.mhp * 0.30); document.getElementById('battle-log').textContent += ' · Zaki catches his Second Wind'; }
    if(abHas('Zaki', 0) && Math.random() < (has('weapon_master') ? 0.40 : 0.20)) _companionActAb.call(this, name);   // the second swing
    if(!inBattle || !currentEnemy || currentEnemy.hp <= 0) return;
    if(has('weapon_master')) abExtra('Zaki', L * 0.4 + 2, 'Mastery');
    if(has('berserker')){ abExtra('Zaki', dealt * 0.4, 'Berserk'); c.hp = Math.max(1, c.hp - Math.round(c.mhp * 0.02)); }
  }
  else if(name === 'Senedra'){
    if(abHas('Senedra', 0) && (!isBoss || has('beastmaster'))) abExtra('Senedra', dealt * (has('beastmaster') ? 0.6 : 0.25), 'Favored Enemy');
    if(has('shadow_stalker')) abExtra('Senedra', dealt * 0.3, 'Shadow Stalker');
    if(abHas('Senedra', 1) && Math.random() < (has('beastmaster') ? 0.30 : 0.15)) eATB = Math.max(0, eATB - 60);
  }
  else if(name === 'Aisyah'){
    if(abHas('Aisyah', 0) && !abSt.sneak){ abSt.sneak = true; abExtra('Aisyah', dealt * (has('assassin') ? 5 : 2), 'Sneak Attack'); }
    if(abHas('Aisyah', 1) && Math.random() < (has('trickster') ? 0.40 : 0.25)) abExtra('Aisyah', dealt * (has('trickster') ? 0.7 : 0.4), 'Poison Blade');
    if(abHas('Aisyah', 2) && currentEnemy && currentEnemy.hp > 0 && currentEnemy.hp / currentEnemy.mhp < (has('trickster') ? 0.35 : 0.20)){
      abExtra('Aisyah', dealt * (has('trickster') ? 2 : 1), 'Coup de Gr\u00e2ce');
      if(has('trickster')) p.gold += Math.round(5 + L * 0.3);
    }
  }
  else if(name === 'Mezstorm'){
    if(abHas('Mezstorm', 0) && Math.random() < (has('stormlord') ? 0.40 : 0.20)) abExtra('Mezstorm', dealt * (has('stormlord') ? 1.0 : 0.5), 'Arc Strike');
    if(abHas('Mezstorm', 1) && Math.random() < (has('tempest_warden') ? 0.30 : 0.15)){ eATB = Math.max(0, eATB - 50); if(has('tempest_warden')) abHeal('player', p.mhp * 0.04); }
  }
  else if(name === 'Soel'){
    if(abHas('Soel', 0)) abHeal('player', p.mhp * (L >= 50 ? 0.05 : 0.03));
  }
  updateBattleBars();
};

/* ---------- Rebirth ---------- */
const rebirthLevel = () => REBIRTH_BASE_LEVEL + abil().rebirth.count * REBIRTH_STEP;
const rebirthGain = () => ({ xp:+(GameState.player.level * REBIRTH_XP_PER_LEVEL).toFixed(1), gold:+(GameState.player.level * REBIRTH_GOLD_PER_LEVEL).toFixed(1) });
const _gx = window.guildXpMult, _gg = window.guildGoldMult;
window.guildXpMult = () => (_gx ? _gx() : 1) * (1 + abil().rebirth.xpPct / 100);
window.guildGoldMult = () => (_gg ? _gg() : 1) * (1 + abil().rebirth.goldPct / 100);

function doRebirth(){
  const p = GameState.player, r = abil().rebirth;
  if(p.level < rebirthLevel()) return;
  const g = rebirthGain(), old = p.level;
  if(!confirm(`Rebirth: bank Level ${old} into a permanent +${g.xp}% XP and +${g.gold}% gold, and begin again at Level 1.\n\nGear, gold, story, guild standing and companions all stay. Zone progress stays, so pick an early zone from the map to re-climb.\n\nContinue?`)) return;
  r.xpPct = +(r.xpPct + g.xp).toFixed(1); r.goldPct = +(r.goldPct + g.gold).toFixed(1); r.count++; r.highest = Math.max(r.highest, old);
  p.mhp -= 14 * (old - 1); p.mmp -= 8 * (old - 1); p.level = 1; p.xp = 0; p.hp = p.mhp; p.mp = p.mmp;
  if(window.addChronicle) addChronicle('\u{1F305}', `San was reborn from Level ${old} (rebirth ${r.count}).`);
  saveGame(); renderHub(); renderPartyScreen(); showHubToast(`Reborn. Permanent +${r.xpPct}% XP, +${r.goldPct}% gold.`);
}
function choosePath(who, key){
  if(abil().paths[who] || GameState.player.level < PATH_MIN_LEVEL) return;
  if(!confirm(`${who} takes the path of ${PATHS[who][key].n}? This cannot be undone.`)) return;
  abil().paths[who] = key; saveGame(); renderPartyScreen(); showHubToast(`${who}: ${PATHS[who][key].n}`);
}

/* ---------- Party-screen section ---------- */
const _renderPartyAb = renderPartyScreen;
renderPartyScreen = function(){
  _renderPartyAb.apply(this, arguments);
  const root = document.getElementById('party-content'), L = GameState.player.level, a = abil(), e = (s) => String(s).replace(/[&<>"]/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;' }[c]));
  let box = document.getElementById('party-abilities');
  if(!box){ box = document.createElement('div'); box.id = 'party-abilities'; root.appendChild(box); }
  let h = `<div class="inv-section-label">Abilities &amp; Paths</div><p class="sync-note">Abilities unlock by level. At Level ${PATH_MIN_LEVEL} each companion can take one permanent path.</p>`;
  Object.keys(ABILITIES).forEach(who => {
    const r = ROSTER.find(x => x.name === who); if(!r || !rosterUnlocked(r)) return;
    h += `<div class="sync-card"><div class="sync-h">${who}</div>` + ABILITIES[who].map(x => `<p class="sync-note">${L >= x.lv ? '\u2705' : '\u{1F512} Lv ' + x.lv} <b>${e(x.n)}</b>: ${e(x.d)}</p>`).join('');
    if(PATHS[who]){
      if(a.paths[who]) h += `<p class="sync-note">\u{1F31F} <b>${e(PATHS[who][a.paths[who]].n)}</b>: ${e(PATHS[who][a.paths[who]].d)}</p>`;
      else if(L >= PATH_MIN_LEVEL) h += Object.entries(PATHS[who]).map(([k, x]) => `<button class="sync-btn" data-path="${who}|${k}"><b>${e(x.n)}</b><br><span style="font-weight:400">${e(x.d)}</span></button>`).join('');
      else h += `<p class="sync-note">\u{1F512} Path unlocks at Level ${PATH_MIN_LEVEL}.</p>`;
    }
    h += '</div>';
  });
  const g = rebirthGain(), need = rebirthLevel(), r = a.rebirth;
  h += `<div class="inv-section-label">Rebirth</div><div class="sync-card"><p class="sync-note">Trade your level for a permanent bonus, then climb again, faster. Rebirths so far: ${r.count} · bonus +${r.xpPct}% XP, +${r.goldPct}% gold.</p>` +
    (L >= need ? `<button class="sync-btn primary" id="rebirth-btn">Rebirth now: +${g.xp}% XP, +${g.gold}% gold</button>` : `<p class="sync-note">Unlocks at Level ${need} (you are Level ${L}).</p>`) + '</div>';
  box.innerHTML = h;
  box.querySelectorAll('[data-path]').forEach(b => b.addEventListener('click', () => { const [w, k] = b.dataset.path.split('|'); choosePath(w, k); }));
  const rb = document.getElementById('rebirth-btn'); if(rb) rb.addEventListener('click', doRebirth);
};
