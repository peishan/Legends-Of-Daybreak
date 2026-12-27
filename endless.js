/* =========================================================================
   Boss Rush and the Fraying Frontier (ported from V2), as two endless trials
   on the Training Grounds screen. Both are chains of single boss fights whose
   difficulty and rewards climb with the streak; a defeat ends the run and
   everything already earned stays.
   - Boss Rush (Lv 30+): random story bosses, scaled to your level, only 15%
     recovery between fights.
   - The Fraying Frontier (Lv 100+): endless Frayed bosses, a full recovery
     between fights, tougher each step.
   Stats: GameState.guild.endless = { rush:{ best, runs }, frontier:{ best, runs } }
   ========================================================================= */
const RUSH_MIN_LEVEL = 30, FRONTIER_MIN_LEVEL = 100;
const RUSH_RECOVERY = 0.15, STAT_PER_KILL = 0.06, REWARD_PER_KILL = 0.15, REWARD_CAP = 3.0;
const endState = () => { const g = GameState.guild; if(!g.endless) g.endless = { rush:{ best:0, runs:0 }, frontier:{ best:0, runs:0 } }; return g.endless; };
const FRAYED = [
  { n:'A Line Still Being Tested', mech:'phase', d:'Not broken yet. Not close to broken. Just testing, patiently, how much pressure this ground can take before something gives.' },
  { n:'What Patience Wears Down', mech:'rampage', turn:5, d:'It does not attack so much as continue existing, the way erosion does. Nothing dramatic in any single moment, everything dramatic in the accumulation.' },
  { n:'The Unmaking, Concentrated', mech:'cosmic', d:'A denser pocket of the same thing that swallowed the rest of the Thinning, drawn tight enough that even standing near it costs something.' },
  { n:'Something That Forgot Where It Started', mech:'resurrect', d:'It does not remember being anything before this. It keeps reforming, the way water finds its way back into a shape no matter how often you scatter it.' },
  { n:'The Gap Between Two Held Lines', mech:'rampage', turn:4, d:'Ground that fell between two lines someone else is holding, too far from either to get backup in time. It knows exactly how isolated it has you.' },
  { n:'What the Frontier Keeps Producing', mech:'rampage', turn:4, d:'The Fraying does not run out of these. That is the shape of the problem out here: not one great enemy to finish, just an endless, patient supply of smaller ones.' },
  { n:'An Old Fraying, Grown Patient', mech:'phase', d:'Old enough that it stopped being in a hurry a long time ago. Patience costs it nothing and eventually wins nearly everything, unless someone shows up to interrupt it.' },
  { n:'The Line That Keeps Almost Breaking', mech:'rampage', turn:3, d:'Somewhere between held and lost, permanently, the tipping point stretched out indefinitely. It has been almost-breaking for longer than it can remember not almost-breaking.' }
];
let endRun = null;   // { kind:'rush'|'frontier', streak:0 }

const rewardMult = (s) => Math.min(REWARD_CAP, 1 + s * REWARD_PER_KILL);
function rushPool(){
  const L = GameState.player.level;
  const all = Object.values(ZONES).filter(z => z.boss && z.boss.name);
  let pool = all.filter(z => z.lv <= L + 8 && z.lv >= Math.max(1, L - 12));
  if(!pool.length) pool = all.filter(z => z.lv <= L + 8);
  return pool.length ? pool : all;
}
function rushBossDef(streak){
  const L = GameState.player.level, cal = curveAt(L), levelXp = 30 + (L - 1) * 25, m = 1 + streak * STAT_PER_KILL;
  const z = rushPool()[Math.floor(Math.random() * rushPool().length)], b = JSON.parse(JSON.stringify(z.boss));
  const oldAtk = b.atk || 1, atk = Math.round((cal.def + cal.mhp * 0.10) * 0.85 * m), hp = Math.round(cal.dmg * 28 * 0.75 * m), ratio = atk / oldAtk;
  b.atk = atk;
  if(b.mechanic === 'resurrect' && b.lives){ const n = b.lives.length; b.lives = b.lives.map(() => Math.round(hp / n)); } else b.hp = hp;
  for(const k in b) if(/Dmg$/.test(k) && typeof b[k] === 'number') b[k] = Math.round(b[k] * ratio);
  b.xp = Math.round(levelXp * 0.25 * rewardMult(streak)); b.g = Math.round(L * 40 * rewardMult(streak));
  b.name = b.name; return b;
}
function frontierBossDef(streak){
  const L = GameState.player.level, cal = curveAt(L), levelXp = 30 + (L - 1) * 25, m = 1 + streak * STAT_PER_KILL;
  const id = FRAYED[Math.floor(Math.random() * FRAYED.length)];
  const atk = Math.round((cal.def + cal.mhp * 0.10) * 0.9 * m), hp = Math.round(cal.dmg * 28 * 0.85 * m);
  const b = { name:id.n, mechanic:id.mech, hp, atk, spd:5, xp:Math.round(levelXp * 0.3 * rewardMult(streak)), g:Math.round(L * 45 * rewardMult(streak)),
    hint:id.d.split('. ')[0] + '.', introLine:id.d, spriteCls:'act2-body', crownCls:'act2-crown', tint:['#a8b8c8', '#3a4a5a'] };
  switch(id.mech){
    case 'rampage': b.rampageEvery = id.turn || 4; b.rampageDmg = Math.round(atk * 1.1); break;
    case 'phase': b.phaseThresholds = [0.66, 0.33]; break;
    case 'resurrect': b.lives = [Math.round(hp * 0.85), Math.round(hp * 0.2)]; b.lifeNames = ['The Frayed Shape', 'What Reforms']; delete b.hp; break;
    case 'cosmic': b.cosmicPhaseTurns = 3; b.cosmicRampageDmg = Math.round(atk * 1.1); b.cosmicFreezeDuration = 2500; b.cosmicWaveDmg = Math.round(atk * 0.7); break;
  }
  return b;
}
const endUnlocked = (kind) => GameState.player.level >= (kind === 'rush' ? RUSH_MIN_LEVEL : FRONTIER_MIN_LEVEL);

function startEndless(kind, fresh = true){
  if(!endUnlocked(kind)) return;
  if(fresh || !endRun) { endRun = { kind, streak:0 }; endState()[kind].runs++; }
  trainingMode = kind; trainingZoneId = null;
  showScreen('map');
  const boss = kind === 'rush' ? rushBossDef(endRun.streak) : frontierBossDef(endRun.streak);
  currentBossDef = boss; silencedUntil = 0;
  isBoss = true; inBattle = true; paused = false; bossTurnCount = 0; bossLifeIndex = 0; bossPhaseIndex = 0; bossCharging = false;
  const hp = boss.mechanic === 'resurrect' && boss.lives ? boss.lives[0] : boss.hp;
  currentEnemy = { name:boss.name, hp, mhp:hp, atk:boss.atk, spd:boss.spd || 5, xp:boss.xp, g:boss.g, mechanic:boss.mechanic };
  document.getElementById('battle-e-name').textContent = `${boss.name} (${kind === 'rush' ? 'Boss Rush' : 'Frontier'}, streak ${endRun.streak})`;
  document.getElementById('battle-e-hint').textContent = boss.hint || '';
  spawnEnemySprite(boss, true);
  document.getElementById('battle-screen').classList.add('boss-mode');
  document.getElementById('battle-log').textContent = (boss.introLine || `${boss.name} appears.`) + (endRun.streak ? ` (${Math.round(endRun.streak * STAT_PER_KILL * 100)}% tougher)` : '');
  resetBattleUI();
  document.getElementById('battle-screen').classList.add('show');
  updateAutoRow(); startTicking(); playTrack('antagonist');
}
function endRecover(pct){
  const p = GameState.player;
  p.hp = Math.min(p.mhp, p.hp + Math.round(p.mhp * pct)); p.mp = Math.min(p.mmp, p.mp + Math.round(p.mmp * pct));
  Object.values(GameState.companions).forEach(c => { c.hp = Math.min(c.mhp, c.hp + Math.round(c.mhp * pct)); });
}
function endVictory(){
  const kind = endRun.kind, p = GameState.player, st = endState()[kind];
  endRun.streak++; const newBest = endRun.streak > st.best; st.best = Math.max(st.best, endRun.streak);
  if(newBest && endRun.streak % 5 === 0 && window.addChronicle) addChronicle(kind === 'rush' ? '\u{1F3C6}' : '\u{1F32B}\uFE0F', `${kind === 'rush' ? 'A Boss Rush' : 'A Frontier push'} reached a streak of ${endRun.streak}.`);
  const xp = Math.round(currentEnemy.xp * (window.guildXpMult ? guildXpMult() : 1)), gold = Math.round(currentEnemy.g * (window.guildGoldMult ? guildGoldMult() : 1));
  p.gold += gold; const leveled = grantXP(xp); updateMapHud();
  let rune = ''; if(window.rollRune && endRun.streak % 3 === 0){ const r = rollRune(true); addRune(r); rune = `<br>\u{1F48E} ${RUNE_TYPES[parseRune(r).type].icon} ${runeName(r)}`; }
  endRecover(kind === 'rush' ? RUSH_RECOVERY : 1);
  document.getElementById('battle-res-eyebrow').textContent = `${kind === 'rush' ? 'Boss Rush' : 'The Fraying Frontier'} \u00b7 streak ${endRun.streak}`;
  document.getElementById('battle-res-title').textContent = `${currentEnemy.name} falls`;
  document.getElementById('battle-res-rewards').innerHTML = `+${xp} XP \u00b7 +${gold} Gold${rune}<br>Best streak: ${st.best}. The next one is ${Math.round(endRun.streak * STAT_PER_KILL * 100)}% tougher.`;
  document.getElementById('battle-result').classList.add('show');
  const cont = document.getElementById('battle-result-continue-btn'); cont.textContent = kind === 'rush' ? 'Press on' : 'Push further'; cont.onclick = () => startEndless(kind, false);
  const leave = document.getElementById('battle-result-leave-btn'); leave.style.display = 'block'; leave.textContent = 'Retreat (keep rewards)';
  if(leveled) setTimeout(() => { document.getElementById('map-levelup-text').textContent = `San reached Level ${p.level}`; flashBanner(document.getElementById('map-levelup-banner')); }, 200);
  saveGame();
}

// Route into the existing flow. Hooks the base onVictory would run still run.
const _onVictoryEnd = onVictory;
onVictory = function(){
  if(trainingMode === 'rush' || trainingMode === 'frontier'){
    inBattle = false; stopTicking();
    if(window.libraryOnWin) libraryOnWin(); if(window.bondsOnWin) bondsOnWin(); if(window.holdOnWin) holdOnWin();
    endVictory(); return;
  }
  return _onVictoryEnd.apply(this, arguments);
};
const _continueTrainingEnd = continueTraining;
continueTraining = function(){ if(trainingMode === 'rush' || trainingMode === 'frontier') return startEndless(trainingMode, false); return _continueTrainingEnd.apply(this, arguments); };
const _closeBattleEnd = closeBattle;
closeBattle = function(fled){
  const mode = trainingMode;
  _closeBattleEnd(fled);
  if((mode === 'rush' || mode === 'frontier') && fled){
    const s = endRun ? endRun.streak : 0; endRun = null; trainingMode = null; currentBossDef = null; saveGame();
    renderTrainingScreen(); showScreen('training'); showHubToast(`The run ends at a streak of ${s}. Everything earned is kept.`);
  }
};
const _leaveTrainingEnd = leaveTraining;
leaveTraining = function(){ if(trainingMode === 'rush' || trainingMode === 'frontier') endRun = null; return _leaveTrainingEnd.apply(this, arguments); };
document.getElementById('battle-result-leave-btn').removeEventListener('click', _leaveTrainingEnd);
document.getElementById('battle-result-leave-btn').addEventListener('click', () => leaveTraining());

/* ---------- Training Grounds card ---------- */
const _renderTrainingEnd = renderTrainingScreen;
renderTrainingScreen = function(){
  _renderTrainingEnd.apply(this, arguments);
  const first = document.getElementById('training-grind-list'); if(!first) return;
  let box = document.getElementById('endless-card');
  if(!box){ box = document.createElement('div'); box.id = 'endless-card'; const anchor = first.previousElementSibling || first; anchor.parentNode.insertBefore(box, anchor); }
  const es = endState();
  const row = (kind, icon, title, sub, min) => `<div class="training-row"><div class="tr-icon2">${icon}</div><div class="tr-body2"><div class="tr-name2">${title}</div><div class="tr-sub2">${endUnlocked(kind) ? sub + ' \u00b7 best streak ' + es[kind].best : 'Opens at Level ' + min}</div></div><button class="tr-btn2" data-endless="${kind}" ${endUnlocked(kind) ? '' : 'disabled'}>Begin</button></div>`;
  box.innerHTML = `<div class="inv-section-label">Endless Trials</div>` +
    row('rush', '\u{1F3C6}', 'Boss Rush', 'Story bosses, 15% recovery between', RUSH_MIN_LEVEL) +
    row('frontier', '\u{1F32B}\uFE0F', 'The Fraying Frontier', 'Frayed bosses, full recovery between', FRONTIER_MIN_LEVEL);
  box.querySelectorAll('[data-endless]').forEach(b => b.addEventListener('click', () => startEndless(b.dataset.endless, true)));
};
