/* =========================================================================
   Records: the Bestiary (every creature you have felled, with counts) and
   Achievements (milestones across the whole game). Each achievement earned
   adds a permanent +0.2% XP and gold. Loaded after endless.js.
   State: GameState.guild.rec = { kills, bosses, seen:{ name:{k,boss,lv,z} }, ach:{ id:day } }
   ========================================================================= */
const ACH_BONUS = 0.002;
const rec = () => { const g = GameState.guild; if(!g.rec) g.rec = { kills:0, bosses:0, seen:{}, ach:{} }; return g.rec; };
const safe = (f, d = 0) => { try{ const v = f(); return v === undefined || v === null || Number.isNaN(v) ? d : v; } catch(e){ return d; } };
const zonesCleared = () => Object.values(GameState.zoneState).filter(z => z.bossDefeated).length;
const speciesSeen = () => Object.keys(rec().seen).length;
const forgedMax = () => safe(() => Math.max(0, ...Object.values(fs().forged)));
const bestRuneTier = () => safe(() => Math.max(-1, ...fs().runes.map(r => parseRune(r).tier), ...Object.values(fs().sock).flat().filter(Boolean).map(r => parseRune(r).tier)), -1);
const maxBond = () => safe(() => Math.max(...ROSTER.filter(r => rosterUnlocked(r)).map(r => bondVal(r.name))));
const HOLDS = () => safe(() => Object.keys(STRONGHOLD_DEFS).filter(id => holdLevel(id) > 0).length);
const huntsDone = () => safe(() => Object.keys(GameState.guild.hunts).length);

// [id, icon, name, description, value() => number, goal]
const ACHIEVEMENTS = [
  ['k100', '\u2694\uFE0F', 'First Blood, Many Times', 'Defeat 100 enemies', () => rec().kills, 100],
  ['k1k', '\u2694\uFE0F', 'The Road Worn Smooth', 'Defeat 1,000 enemies', () => rec().kills, 1000],
  ['k10k', '\u2694\uFE0F', 'A Thousand Quiet Fights', 'Defeat 10,000 enemies', () => rec().kills, 10000],
  ['k100k', '\u2694\uFE0F', 'The Long Defence', 'Defeat 100,000 enemies', () => rec().kills, 100000],
  ['b10', '\u{1F451}', 'Crown Breaker', 'Defeat 10 bosses', () => rec().bosses, 10],
  ['b50', '\u{1F451}', 'Bane of Thrones', 'Defeat 50 bosses', () => rec().bosses, 50],
  ['b200', '\u{1F451}', 'Nothing Left Standing', 'Defeat 200 bosses', () => rec().bosses, 200],
  ['l50', '\u{1F31F}', 'Finding Her Feet', 'Reach Level 50', () => GameState.player.level, 50],
  ['l100', '\u{1F31F}', 'Past the Hundredth Step', 'Reach Level 100', () => GameState.player.level, 100],
  ['l250', '\u{1F31F}', 'Far From the Map', 'Reach Level 250', () => GameState.player.level, 250],
  ['l500', '\u{1F31F}', 'Half a Thousand', 'Reach Level 500', () => GameState.player.level, 500],
  ['l1000', '\u{1F31F}', 'Where the Walk Leads', 'Reach Level 1000', () => GameState.player.level, 1000],
  ['z25', '\u{1F5FA}\uFE0F', 'Quarter of the World', 'Clear 25 zones', zonesCleared, 25],
  ['z100', '\u{1F5FA}\uFE0F', 'Half of Everything', 'Clear 100 zones', zonesCleared, 100],
  ['z200', '\u{1F5FA}\uFE0F', 'The Whole Map', 'Clear 200 zones', zonesCleared, 200],
  ['c50', '\u{1F4D6}', 'A Reader', 'Read 50 journal chapters', () => GameState.readChapters.size, 50],
  ['c150', '\u{1F4D6}', 'A Long Read', 'Read 150 journal chapters', () => GameState.readChapters.size, 150],
  ['c244', '\u{1F4D6}', 'Every Page', 'Read every journal chapter', () => GameState.readChapters.size, 244],
  ['s50', '\u{1F43E}', 'Naturalist', 'Meet 50 kinds of creature', speciesSeen, 50],
  ['s250', '\u{1F43E}', 'Field Guide', 'Meet 250 kinds of creature', speciesSeen, 250],
  ['s600', '\u{1F43E}', 'Complete Bestiary', 'Meet 600 kinds of creature', speciesSeen, 600],
  ['g1', '\u{1F3DB}\uFE0F', 'Signed the Roll', 'Join the Guild', () => GameState.guild.joined ? 1 : 0, 1],
  ['g5', '\u{1F3DB}\uFE0F', 'Trusted Hand', 'Reach Guild rank 5', () => safe(() => guildRank().rank), 5],
  ['g10', '\u{1F3DB}\uFE0F', 'Guild Paragon', 'Reach Guild rank 10', () => safe(() => guildRank().rank), 10],
  ['h7', '\u{1F441}\uFE0F', 'Closed Eye, Opened', 'Finish all 7 Temple Hunts', huntsDone, 7],
  ['w10', '\u{1F6E1}\uFE0F', 'Muster Master', 'Win 10 Guild War rounds in a row', () => safe(() => warState().best), 10],
  ['lib50', '\u{1F52E}', 'First Light Through the Door', 'Reach 50 Library breakthroughs', () => safe(() => lib().total), 50],
  ['lib200', '\u{1F52E}', 'Reading the Whole Library', 'Reach 200 Library breakthroughs', () => safe(() => lib().total), 200],
  ['hold4', '\u{1F3F0}', 'Four Roofs', 'Hold 4 strongholds', HOLDS, 4],
  ['hold8', '\u{1F3F0}', 'Eight Roofs', 'Hold all 8 strongholds', HOLDS, 8],
  ['voy5', '\u26F5', 'Sea Legs', 'Reach Voyager level 5', () => safe(() => voy().level), 5],
  ['voy20', '\u26F5', 'Old Salt', 'Reach Voyager level 20', () => safe(() => voy().level), 20],
  ['bond100', '\u{1F49E}', 'Close', 'Reach 100 affinity with a companion', maxBond, 100],
  ['bond200', '\u{1F49E}', 'Chosen Family', 'Reach 200 affinity with a companion', maxBond, 200],
  ['mem10', '\u{1F54A}\uFE0F', 'Looking Back', 'Open 10 Memories', () => safe(() => MEMORIES.filter(m => GameState.readChapters.has(m.id)).length), 10],
  ['path1', '\u{1F31F}', 'A Path Chosen', 'Choose a companion path', () => safe(() => Object.keys(abil().paths).length), 1],
  ['path6', '\u{1F31F}', 'Everyone Decided', 'Choose all six companion paths', () => safe(() => Object.keys(abil().paths).length), 6],
  ['reb1', '\u{1F305}', 'Begin Again', 'Rebirth once', () => safe(() => abil().rebirth.count), 1],
  ['reb3', '\u{1F305}', 'Third Dawn', 'Rebirth three times', () => safe(() => abil().rebirth.count), 3],
  ['forge6', '\u2692\uFE0F', 'Fully Tempered', 'Forge an item to +6', forgedMax, 6],
  ['rune3', '\u{1F48E}', 'Perfected Rune', 'Make a +++ rune', () => bestRuneTier() + 1, 4],
  ['rush10', '\u{1F3C6}', 'Ten Deep', 'Reach a Boss Rush streak of 10', () => safe(() => endState().rush.best), 10],
  ['rush25', '\u{1F3C6}', 'Twenty-Five Deep', 'Reach a Boss Rush streak of 25', () => safe(() => endState().rush.best), 25],
  ['fr10', '\u{1F32B}\uFE0F', 'Held the Line', 'Reach a Frontier streak of 10', () => safe(() => endState().frontier.best), 10],
  ['gold1m', '\u{1FA99}', 'Seven Figures', 'Hold 1,000,000 gold at once', () => GameState.player.gold, 1000000]
];
const achDone = () => rec().ach;
const achCount = () => Object.keys(achDone()).length;
function checkAchievements(){
  const r = rec(); let any = false;
  ACHIEVEMENTS.forEach(([id, icon, name, , val, goal]) => {
    if(r.ach[id] || safe(val) < goal) return;
    r.ach[id] = 1; any = true; showHubToast(`${icon} Achievement: ${name}`);
    if(window.addChronicle) addChronicle(icon, `Achievement earned: ${name}.`);
  });
  return any;
}
const _gxA = window.guildXpMult, _ggA = window.guildGoldMult;
window.guildXpMult = () => (_gxA ? _gxA() : 1) * (1 + achCount() * ACH_BONUS);
window.guildGoldMult = () => (_ggA ? _ggA() : 1) * (1 + achCount() * ACH_BONUS);

// Count every felled enemy.
const _onVictoryRec = onVictory;
onVictory = function(){
  const name = currentEnemy && currentEnemy.name, boss = isBoss, r = rec();
  _onVictoryRec.apply(this, arguments);
  if(!name) return;
  r.kills++; if(boss) r.bosses++;
  let s = r.seen[name];
  if(!s){ const z = ZONES[GameState.currentZone]; s = r.seen[name] = { k:0, boss:!!boss, lv:GameState.player.level, z:(trainingMode === 'hunt' ? 'Temple Hunt' : trainingMode === 'war' ? 'Guild War' : trainingMode === 'siege' ? 'Guild Siege' : trainingMode === 'rush' ? 'Boss Rush' : trainingMode === 'frontier' ? 'The Frontier' : trainingMode === 'sea' ? 'The Open Sea' : z ? z.name : '') }; }
  s.k++; if(boss) s.boss = true;
  if(checkAchievements()) saveGame();
};

/* ---------- Screen ---------- */
let recTab = 'ach', recFilter = '', recBossOnly = false, recShown = 60;
function renderRecords(){
  const root = document.getElementById('records-content'), r = rec();
  const e = (s) => String(s).replace(/[&<>"]/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;' }[c]));
  checkAchievements();
  let h = `<div style="display:flex;gap:8px;margin-bottom:12px"><button class="sync-btn ${recTab === 'ach' ? 'primary' : ''}" data-tab="ach" style="margin:0">Achievements ${achCount()}/${ACHIEVEMENTS.length}</button><button class="sync-btn ${recTab === 'best' ? 'primary' : ''}" data-tab="best" style="margin:0">Bestiary ${speciesSeen()}</button></div>`;
  if(recTab === 'ach'){
    h += `<p class="sync-note">Each achievement adds a permanent +0.2% XP and gold (now +${(achCount() * ACH_BONUS * 100).toFixed(1)}%). ${r.kills.toLocaleString()} enemies and ${r.bosses.toLocaleString()} bosses defeated.</p>`;
    const rows = ACHIEVEMENTS.map(a => ({ a, done:!!r.ach[a[0]], v:safe(a[4]) }));
    rows.sort((x, y) => (x.done - y.done) || (y.v / y.a[5] - x.v / x.a[5]));
    h += rows.map(({ a, done, v }) => `<div class="trinket-row" style="${done ? '' : 'opacity:.78'}"><div class="tr-icon ${done ? 'r-epic' : ''}">${a[1]}</div><div class="tr-body"><div class="tr-name">${e(a[2])}${done ? ' \u2705' : ''}</div><div class="tr-stats">${e(a[3])}</div>${done ? '' : `<div class="tr-mats">${Math.min(v, a[5]).toLocaleString()} / ${a[5].toLocaleString()}</div>`}</div></div>`).join('');
  } else {
    h += `<p class="sync-note">${speciesSeen()} kinds of creature met, ${Object.values(r.seen).filter(s => s.boss).length} of them bosses.</p>
      <div style="display:flex;gap:8px;margin-bottom:10px"><input id="rec-search" class="sync-input" placeholder="Search by name or place" value="${e(recFilter)}" style="flex:1;margin:0"><button class="sync-btn small ${recBossOnly ? 'primary' : ''}" id="rec-boss" style="margin:0">Bosses</button></div>`;
    const q = recFilter.trim().toLowerCase();
    const list = Object.entries(r.seen).filter(([n, s]) => (!recBossOnly || s.boss) && (!q || n.toLowerCase().includes(q) || (s.z || '').toLowerCase().includes(q)))
      .sort((a, b) => b[1].k - a[1].k || a[0].localeCompare(b[0]));
    h += list.slice(0, recShown).map(([n, s]) => `<div class="trinket-row"><div class="tr-icon">${s.boss ? '\u{1F451}' : '\u{1F43E}'}</div><div class="tr-body"><div class="tr-name">${e(n)}</div><div class="tr-stats">${e(s.z || 'Unknown')} \u00b7 first met at Lv ${s.lv}</div></div><div class="tr-mats">\u00d7${s.k.toLocaleString()}</div></div>`).join('') || '<p class="sync-note">Nothing matches yet.</p>';
    if(list.length > recShown) h += `<button class="sync-btn" id="rec-more">Show more (${list.length - recShown} left)</button>`;
  }
  root.innerHTML = h;
  root.querySelectorAll('[data-tab]').forEach(b => b.addEventListener('click', () => { recTab = b.dataset.tab; recShown = 60; renderRecords(); }));
  const s = document.getElementById('rec-search'); if(s) s.addEventListener('change', () => { recFilter = s.value; recShown = 60; renderRecords(); });
  const bo = document.getElementById('rec-boss'); if(bo) bo.addEventListener('click', () => { recBossOnly = !recBossOnly; recShown = 60; renderRecords(); });
  const mo = document.getElementById('rec-more'); if(mo) mo.addEventListener('click', () => { recShown += 60; renderRecords(); });
}
window.renderRecords = renderRecords;
document.getElementById('hub-tile-records').addEventListener('click', () => { renderRecords(); showScreen('records'); });
document.getElementById('records-back-btn').addEventListener('click', () => showScreen('hub'));
