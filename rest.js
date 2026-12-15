/* =========================================================================
   Camp & Revival. Nobody stays fallen for good.
   - After any victory, fallen companions come to at 25% HP.
   - The hub's Camp card heals and revives the whole party. It costs gold
     until the Temple vouches for you (100 reputation), then it is free.
   Loaded after game.js (wraps onVictory and renderHub).
   ========================================================================= */
const CAMP_FREE_REP = 100;
const campMembers = () => Object.values(GameState.companions || {});
const campFallen = () => Object.entries(GameState.companions || {}).filter(([, c]) => c.hp <= 0).map(([n]) => n);
const campHurt = () => GameState.player.hp < GameState.player.mhp || campMembers().some(c => c.hp < c.mhp);
const campFree = () => (GameState.player.templeRep || 0) >= CAMP_FREE_REP;
// A modest fee that scales with level; only charged when someone has fallen.
const campCost = () => campFree() ? 0 : campFallen().length * Math.max(20, Math.round(GameState.player.level * 6));

const _onVictoryCamp = onVictory;
onVictory = function(){
  _onVictoryCamp.apply(this, arguments);
  campMembers().forEach(c => { if(c.hp <= 0) c.hp = Math.max(1, Math.ceil(c.mhp * 0.25)); });
};

function campRest(){
  const p = GameState.player, fallen = campFallen(), cost = campCost();
  if(!fallen.length && !campHurt()){ showHubToast('Everyone is already rested.'); return; }
  if(cost > p.gold){ showHubToast(`You need ${cost} gold to bring ${fallen.join(', ')} back.`); return; }
  p.gold -= cost; p.hp = p.mhp; p.mp = p.mmp;
  campMembers().forEach(c => c.hp = c.mhp);
  if(window.addChronicle && fallen.length) addChronicle('⛺', `The party made camp and ${fallen.join(', ')} ${fallen.length > 1 ? 'were' : 'was'} brought back.`);
  saveGame(); renderHub();
  showHubToast(fallen.length ? `${fallen.join(', ')} back on their feet.` : 'The party is rested.');
}

function renderCamp(){
  const label = document.getElementById('hub-roster').previousElementSibling;
  let box = document.getElementById('hub-camp');
  if(!box){ box = document.createElement('div'); box.id = 'hub-camp'; label.parentNode.insertBefore(box, label); }
  const fallen = campFallen(), cost = campCost();
  if(!fallen.length && !campHurt()){ box.innerHTML = ''; return; }
  box.innerHTML = `<div class="hub-section-label">Camp</div><div class="sync-card">
    <p class="sync-note">${fallen.length ? `<b>Fallen:</b> ${fallen.join(', ')}. ` : ''}${campFree() ? 'The Temple tends your wounded for free.' : (fallen.length ? `Reviving costs ${cost} gold until the Temple knows your name (${CAMP_FREE_REP} reputation).` : 'A rest will restore everyone.')}</p>
    <button class="sync-btn primary" id="hub-camp-btn">⛺ Rest at camp${cost ? ` (${cost}G)` : ''}</button></div>`;
  document.getElementById('hub-camp-btn').addEventListener('click', campRest);
}
const _renderHubCamp = renderHub;
renderHub = function(){ _renderHubCamp.apply(this, arguments); renderCamp(); };
