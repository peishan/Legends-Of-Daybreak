/* =========================================================================
   Stronghold Defense and Mercenary Contracts (ported from V2).
   - Defense: each claimed stronghold has a 25% daily chance to come under
     siege. Repel three elite waves (15% recovery between) for a bonus. Ignoring
     or losing costs nothing, the siege just waits.
   - Mercenary contracts: short one-off jobs on the Training Grounds. Every 5
     completed contracts raises your tier: tougher, more numerous enemies and
     better pay.
   Both run as a short chain of ordinary fights ('defend' and 'merc' modes).
   State: GameState.guild.hold.siege = { id:{ active, day } }; GameState.guild.merc = { done, current, best }
   ========================================================================= */
const SIEGE_CHANCE = 0.25, SIEGE_WAVES = 3, WAVE_RECOVERY = 0.15, CONTRACTS_PER_TIER = 5, MERC_MIN_LEVEL = 5;
const CONTRACTS = [
  ['cellar', 'Cellar Vermin', 'A merchant\u2019s cellar has more legs in it than she\u2019d like. Clear it out and get paid in coin instead of favors for once.', 'The cellar is clear. She pays without haggling.', 1],
  ['usual', 'The Usual', 'No real details. Just \u201chandle it\u201d and a purse that doesn\u2019t ask questions.', 'Handled. The purse, as promised, asks nothing.', 2],
  ['caravan', 'Caravan Escort', 'A short stretch of road, a nervous merchant, and whatever decided that stretch looked profitable.', 'The caravan makes it through. The merchant stops being nervous.', 2],
  ['noise', 'Noise Complaint', 'Someone\u2019s been \u201cpracticing\u201d too loud, too late, too armed. Time to have a word.', 'The neighborhood is quiet again. The word was, in the end, mostly a sword.', 2],
  ['delivery', 'Lost Delivery', 'A shipment went missing between two very specific points. It did not walk off on its own.', 'The shipment is recovered. It did, in fact, not walk off on its own.', 2],
  ['shortnotice', 'Short Notice', 'Someone needed this handled an hour ago. You were not doing anything else important.', 'Handled, an hour late and several coins richer for the inconvenience.', 1],
  ['warehouse', 'Warehouse Watch', 'One night, one warehouse, whoever thought it was unguarded.', 'The warehouse remains exactly as guarded as advertised.', 3],
  ['pest', 'Pest Control', 'Magical vermin this time, not the mundane kind. Same job, worse smell.', 'Pest control, completed. The smell, regrettably, lingers.', 2],
  ['bridge', 'Bridge Toll Dispute', 'Someone has been charging a toll that is not theirs to charge. Correct the misunderstanding.', 'The misunderstanding is corrected, permanently and with enthusiasm.', 3],
  ['reference', 'The Reference', 'A past client vouched for you. New client, same rates, same lack of questions.', 'Another satisfied client who will, in turn, vouch for you to someone else.', 1],
  ['overdue', 'Overdue Payment', 'Someone forgot who they owed. Refresh their memory.', 'Their memory has been thoroughly refreshed.', 2],
  ['quiet', 'Quiet Work', 'In and out, minimal fuss, maximum discretion. Someone specifically requested you.', 'In, out, done. Discretion, as requested, fully maintained.', 1]
].map(([id, title, flavor, done, n]) => ({ id, title, flavor, done, n }));
const BANDITS = ['Hired Blade', 'Bandit Mage', 'Bandit Cleric', 'Cutpurse', 'Road Thug'];
const siegeSave = () => { const s = holdSave(); if(!s.siege) s.siege = {}; return s.siege; };
const mercSave = () => { const g = GameState.guild; if(!g.merc) g.merc = { done:0, current:null, best:0 }; return g.merc; };
const mercTier = () => Math.floor(mercSave().done / CONTRACTS_PER_TIER);
let seq = null;   // the chain of fights now running

/* ---------- Siege rolls ---------- */
function rollSieges(){
  const day = guildWeek(), s = siegeSave();
  claimedHolds().forEach(id => {
    const st = s[id] || (s[id] = { active:false, day:-1 });
    if(st.day === day) return;
    st.day = day;
    if(!st.active && Math.random() < SIEGE_CHANCE){ st.active = true; showHubToast(`${STRONGHOLD_DEFS[id].name} is under siege! Defend it from the Strongholds screen.`); }
  });
}

/* ---------- Generic fight chain ---------- */
function chainEnemy(template, name, hp, atk, xp, g){
  const d = JSON.parse(JSON.stringify(template));
  return { def:d, name, hp:Math.round(hp), atk:Math.round(atk), xp:Math.round(xp), g:Math.round(g) };
}
function startChainFight(){
  const e = seq.enemies[seq.i];
  trainingMode = seq.mode; trainingZoneId = null; currentBossDef = null; silencedUntil = 0;
  showScreen('map');
  currentEnemy = { name:e.name, hp:e.hp, mhp:e.hp, atk:e.atk, spd:e.def.spd || 6, xp:e.xp, g:e.g, mechanic:null };
  isBoss = false; inBattle = true; paused = false;
  document.getElementById('battle-e-name').textContent = `${e.name} (${seq.label} ${seq.i + 1}/${seq.enemies.length})`;
  document.getElementById('battle-e-hint').textContent = seq.hint || '';
  spawnEnemySprite(e.def, false);
  document.getElementById('battle-screen').classList.remove('boss-mode');
  document.getElementById('battle-log').textContent = seq.i === 0 ? seq.intro : `${seq.label} ${seq.i + 1}: ${e.name} steps forward.`;
  resetBattleUI();
  document.getElementById('battle-screen').classList.add('show');
  updateAutoRow(); startTicking(); playRandomStandard();
}
function zoneTemplates(zid){ liveZone(zid); const z = ZONES[zid]; return Object.values(z.enemyDefs); }

/* ---------- Stronghold defense ---------- */
function startDefense(id){
  const st = siegeSave()[id]; if(!st || !st.active) return;
  const def = STRONGHOLD_DEFS[id], zid = holdZone(def, id), L = GameState.player.level, cal = curveAt(L), levelXp = 30 + (L - 1) * 25;
  const tmpl = zoneTemplates(zid), names = Object.keys(ZONES[zid].enemyDefs);
  const enemies = [];
  for(let w = 0; w < SIEGE_WAVES; w++){
    const k = Math.floor(Math.random() * tmpl.length), f = 1 + w * 0.15;
    enemies.push(chainEnemy(tmpl[k], 'Besieging ' + names[k], cal.dmg * 9 * f, (cal.def + cal.mhp * 0.03) * 1.3 * f, levelXp * 0.08, L * 18));
  }
  seq = { mode:'defend', id, label:'Wave', enemies, i:0, xp:0, g:0, hint:'Hold the line.', intro:`${def.name} is under siege! ${SIEGE_WAVES} waves stand between the hold and disaster.` };
  startChainFight();
}
function siegeBonus(){
  const id = seq.id, def = STRONGHOLD_DEFS[id], L = GameState.player.level, levelXp = 30 + (L - 1) * 25, g = GameState.guild;
  const xp = Math.round(levelXp * 1.2 * guildXpMult()), gold = Math.round(L * 160 * guildGoldMult()), rep = GameState.guild.joined ? Math.round(repFor(L) * 0.5) : 0;
  GameState.player.gold += gold; grantXP(xp); if(rep){ g.rep += rep; g.repBal += rep; }
  siegeSave()[id].active = false;
  if(window.addChronicle) addChronicle('\u{1F6E1}\uFE0F', `${def.name} repelled a siege.`);
  return `${def.name} holds! Bonus +${xp.toLocaleString()} XP, +${gold.toLocaleString()} Gold${rep ? `, +${rep} Guild Rep` : ''}.`;
}

/* ---------- Mercenary contracts ---------- */
function currentContract(){
  const m = mercSave(); let c = m.current && CONTRACTS.find(x => x.id === m.current);
  if(!c){ c = CONTRACTS[Math.floor(Math.random() * CONTRACTS.length)]; m.current = c.id; }
  return c;
}
function startContract(){
  if(GameState.player.level < MERC_MIN_LEVEL) return;
  const c = currentContract(), tier = mercTier(), L = GameState.player.level, cal = curveAt(L), levelXp = 30 + (L - 1) * 25;
  const count = Math.min(3, c.n) + Math.min(3, Math.floor(tier / 2)), sm = 1 + tier * 0.06, gm = 1.4 + tier * 0.05, xm = 1.25 + tier * 0.07;
  const zids = Object.keys(ZONES).filter(z => ZONES[z].lv <= L + 4 && ZONES[z].lv >= Math.max(1, L - 20));
  const pool = zids.length ? zids : Object.keys(ZONES).slice(0, 1), tmpl = zoneTemplates(pool[Math.floor(Math.random() * pool.length)]);
  const enemies = [];
  for(let i = 0; i < count; i++) enemies.push(chainEnemy(tmpl[i % tmpl.length], BANDITS[Math.floor(Math.random() * BANDITS.length)], cal.dmg * 3.4 * sm, (cal.def + cal.mhp * 0.02) * 1.1 * sm, levelXp * 0.03 * xm, L * 8 * gm));
  seq = { mode:'merc', id:c.id, label:'Fight', enemies, i:0, xp:0, g:0, hint:c.title, intro:`Contract: ${c.title}. ${c.flavor}` };
  startChainFight();
}
function mercReward(){
  const m = mercSave(), c = CONTRACTS.find(x => x.id === seq.id); m.done++; m.best = Math.max(m.best, m.done); m.current = null;
  const bonus = Math.round(seq.g * 0.5); GameState.player.gold += bonus;
  return `${c.done} Bonus +${bonus.toLocaleString()} Gold. Contracts completed: ${m.done} (Tier ${mercTier() + 1}).`;
}

/* ---------- Victory, defeat, routing ---------- */
function recoverParty(pct){
  const p = GameState.player;
  p.hp = Math.min(p.mhp, p.hp + Math.round(p.mhp * pct)); p.mp = Math.min(p.mmp, p.mp + Math.round(p.mmp * pct));
  Object.values(GameState.companions).forEach(c => { if(c.hp > 0) c.hp = Math.min(c.mhp, c.hp + Math.round(c.mhp * pct)); });
}
function chainVictory(){
  const p = GameState.player, e = seq.enemies[seq.i];
  const xp = Math.round(e.xp * guildXpMult()), gold = Math.round(e.g * guildGoldMult());
  p.gold += gold; seq.xp += xp; seq.g += gold; const leveled = grantXP(xp); updateMapHud();
  if(window.guildOnDefeat) guildOnDefeat(currentEnemy.name, false);
  seq.i++; const last = seq.i >= seq.enemies.length;
  const note = last ? (seq.mode === 'defend' ? siegeBonus() : mercReward()) : `Next: ${seq.label} ${seq.i + 1} of ${seq.enemies.length}.`;
  if(!last) recoverParty(WAVE_RECOVERY);
  document.getElementById('battle-res-eyebrow').textContent = last ? (seq.mode === 'defend' ? 'Siege repelled' : 'Contract complete') : `${seq.label} ${seq.i} cleared`;
  document.getElementById('battle-res-title').textContent = `${e.name} falls`;
  document.getElementById('battle-res-rewards').innerHTML = `+${xp} XP \u00b7 +${gold} Gold<br>${note}`;
  document.getElementById('battle-result').classList.add('show');
  const cont = document.getElementById('battle-result-continue-btn'), leave = document.getElementById('battle-result-leave-btn');
  if(last){ cont.textContent = 'Done'; cont.onclick = () => endChain(true); leave.style.display = 'none'; }
  else { cont.textContent = seq.mode === 'defend' ? 'Hold the line' : 'Next'; cont.onclick = () => startChainFight(); leave.style.display = 'block'; leave.textContent = 'Withdraw'; }
  if(leveled) setTimeout(() => { document.getElementById('map-levelup-text').textContent = `San reached Level ${p.level}`; flashBanner(document.getElementById('map-levelup-banner')); }, 200);
  saveGame();
}
function endChain(){
  const mode = seq ? seq.mode : trainingMode; seq = null; trainingMode = null; currentBossDef = null;
  document.getElementById('battle-screen').classList.remove('show'); document.getElementById('battle-result').classList.remove('show');
  stopTicking(); inBattle = false; playTrack(null); saveGame();
  if(mode === 'defend'){ renderStrongholds(); showScreen('stronghold'); } else { renderTrainingScreen(); showScreen('training'); }
}
const isChain = (m) => m === 'defend' || m === 'merc';
const _onVictoryDef = onVictory;
onVictory = function(){
  if(isChain(trainingMode) && seq){
    inBattle = false; stopTicking();
    if(window.libraryOnWin) libraryOnWin(); if(window.bondsOnWin) bondsOnWin(); if(window.holdOnWin) holdOnWin();
    chainVictory(); return;
  }
  return _onVictoryDef.apply(this, arguments);
};
const _continueTrainingDef = continueTraining;
continueTraining = function(){ if(isChain(trainingMode) && seq) return startChainFight(); return _continueTrainingDef.apply(this, arguments); };
const _closeBattleDef = closeBattle;
closeBattle = function(fled){
  const mode = trainingMode;
  _closeBattleDef(fled);
  if(isChain(mode) && fled){ showHubToast(mode === 'defend' ? 'The wave broke through. The siege waits; try again when you are ready.' : 'The contract fell through. It is still open.'); endChain(); }
};
const _leaveTrainingDef = leaveTraining;
leaveTraining = function(){ if(isChain(trainingMode)){ endChain(); return; } return _leaveTrainingDef.apply(this, arguments); };

/* ---------- UI ---------- */
const _renderStrongholdsDef = renderStrongholds;
renderStrongholds = function(){
  rollSieges(); _renderStrongholdsDef.apply(this, arguments);
  const root = document.getElementById('stronghold-content'), s = siegeSave(), e = (t) => String(t).replace(/[&<>"]/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;' }[c]));
  const live = claimedHolds().filter(id => s[id] && s[id].active);
  if(!live.length) return;
  root.insertAdjacentHTML('afterbegin', `<div class="inv-section-label">\u2694\uFE0F Under siege</div>` + live.map(id => `<div class="sync-card"><p class="sync-note"><b>${STRONGHOLD_DEFS[id].icon} ${e(STRONGHOLD_DEFS[id].name)}</b> is under attack. Repel ${SIEGE_WAVES} waves for a bonus. Skipping costs nothing.</p><button class="sync-btn primary" data-defend="${id}">Defend the hold</button></div>`).join(''));
  root.querySelectorAll('[data-defend]').forEach(b => b.addEventListener('click', () => startDefense(b.dataset.defend)));
};
window.renderStrongholds = renderStrongholds;
const _renderHubDef = renderHub;
renderHub = function(){ _renderHubDef.apply(this, arguments); try{ rollSieges(); } catch(e){} };

const _renderTrainingDef = renderTrainingScreen;
renderTrainingScreen = function(){
  _renderTrainingDef.apply(this, arguments);
  const card = document.getElementById('endless-card'); if(!card) return;
  const e = (t) => String(t).replace(/[&<>"]/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;' }[c]));
  const open = GameState.player.level >= MERC_MIN_LEVEL, c = currentContract(), m = mercSave();
  let box = document.getElementById('merc-card');
  if(!box){ box = document.createElement('div'); box.id = 'merc-card'; card.parentNode.insertBefore(box, card); }
  box.innerHTML = `<div class="inv-section-label">Mercenary Contracts</div><div class="training-row"><div class="tr-icon2">\u{1F4CB}</div><div class="tr-body2"><div class="tr-name2">${e(c.title)}</div><div class="tr-sub2">${open ? `${e(c.flavor)} \u00b7 Tier ${mercTier() + 1} \u00b7 ${m.done} done` : 'Opens at Level ' + MERC_MIN_LEVEL}</div></div><button class="tr-btn2" id="merc-go" ${open ? '' : 'disabled'}>Take the job</button></div>`;
  const b = document.getElementById('merc-go'); if(b) b.addEventListener('click', startContract);
};
