'use strict';

/* =====================================================================
   SWORD ART - interfaz: menú, mundos, armas, bestiario, cofres, avisos
   ===================================================================== */
(function () {
const $ = id => document.getElementById(id);
const G = window.Game;
const wrap = $('game-wrapper');
const SCREENS = ['menu', 'panel-worlds', 'panel-weapons', 'panel-bestiary', 'panel-chests', 'overlay'];
let current = 'menu';
let bestTab = 'escoria';
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function showScreen(id) {
  current = id;
  SCREENS.forEach(s => { const el = $(s); if (el) el.classList.toggle('hidden', s !== id); });
  wrap.classList.toggle('in-menu', !!id);
  if (id === 'menu') renderMenu();
  if (id === 'panel-worlds') renderWorlds();
  if (id === 'panel-weapons') renderWeapons();
  if (id === 'panel-bestiary') renderBestiary();
  if (id === 'panel-chests') renderChests();
}
function hideAll() { current = null; SCREENS.forEach(s => $(s).classList.add('hidden')); wrap.classList.remove('in-menu'); }

function renderMenu() {
  const s = G.save, owned = Object.keys(s.owned).length;
  $('menu-sub').textContent = 'Oro ' + s.gold + ' · Espadas ' + owned + '/' + G.SWORDS.length + ' · Eliminados ' + s.totalKills;
  const resume = G.hasRun();
  $('m-play').textContent = resume ? '▶ CONTINUAR' : '▶ JUGAR';
  $('m-new').classList.toggle('hidden', !resume);
}

/* ---------------- Mundos ---------------- */
function renderWorlds() {
  const s = G.save;
  $('worlds-gold').textContent = 'ORO: ' + s.gold;
  let html = '';
  G.WORLDS.forEach((w, wi) => {
    const open = G.worldUnlocked(wi);
    html += '<div class="card wide' + (open ? '' : ' locked-world') + '"><div class="card-head"><div><div class="card-title" style="color:' + w.color + '">' + esc(w.name) + '</div><div class="card-sub">' + esc(w.desc) + '</div></div></div>';
    if (!open) {
      html += '<div class="skill"><b>BLOQUEADO</b><br><small>Supera todas las etapas de «' + esc(G.WORLDS[wi - 1].name) + '».</small></div>';
    } else {
      html += '<div class="stages">';
      w.stages.forEach((st, si) => {
        const e = ENEMIES[st.boss], ok = G.stageUnlocked(wi, si), done = s.cleared[wi] > si;
        const seen = s.kills[st.boss] > 0 || ok;
        html += '<button class="mbtn stage-btn' + (done ? '' : ' gold') + '" data-w="' + wi + '" data-s="' + si + '"' + (ok ? '' : ' disabled') + '>' +
          '<img src="assets/enemy_' + st.boss + '.png" alt="" style="' + (seen ? '' : 'filter:brightness(0)') + '"><span>' + (si + 1) + '. ' + (ok ? esc(e.name) : '???') +
          '<br><small>' + st.waves + ' oleadas + jefe · ' + (done ? '✔ superada' : ok ? 'disponible' : 'bloqueada') + '</small></span></button>';
      });
      html += '</div>';
    }
    html += '</div>';
  });
  $('worlds-body').innerHTML = html;
  $('worlds-body').querySelectorAll('[data-w]').forEach(b => b.addEventListener('click', () => {
    startRun(+b.dataset.w, +b.dataset.s);
  }));
}

function startRun(w, s) {
  G.save.sel = { world: w, stage: s };
  hideAll();
  G.startRun(w, s);
}

/* ---------------- Armas ---------------- */
function swordCard(sw, i) {
  const s = G.save, owned = !!s.owned[sw.id], lvl = s.levels[sw.id] || 1, st = s.stats[sw.id] || { kills: 0, damage: 0, skills: 0 };
  const cat = SWORD_CATS[sw.cat];
  const dmg = swordDmg(i, lvl), next = lvl < MAX_LEVEL ? swordDmg(i, lvl + 1) : null;
  const cost = lvl < MAX_LEVEL ? upgradeCostFor(i, lvl) : null;
  let h = '<div class="card' + (s.equipped === sw.id ? ' equipped' : '') + (owned ? '' : ' locked') + '" data-id="' + sw.id + '">';
  h += '<div class="card-head"><img class="pix big" src="assets/' + sw.sprite + '.png" alt=""><div><div class="card-title">' + (owned ? esc(sw.name) : '???') + '</div>' +
    '<span class="tag" style="background:' + cat.color + '">' + cat.name + '</span>' + (owned ? ' <span class="card-sub">Nivel ' + lvl + '/' + MAX_LEVEL + '</span>' : '') + '</div></div>';
  if (!owned) {
    h += '<div class="skill"><b>NO OBTENIDA</b><br><small>Consíguela en cofres ' + cofreHint(sw.cat) + '.</small></div>';
  } else {
    const row = (k, v, e) => '<div class="srow"><span class="k">' + k + '</span><span class="v">' + v + (e ? ' <em>' + e + '</em>' : '') + '</span></div>';
    h += '<div class="rows">' + row('Daño', dmg, next ? '→ ' + next : 'MAX') + row('Alcance', sw.range) + row('Velocidad', (60 / sw.cooldown).toFixed(1) + '/s') +
      row('Habilidad', (sw.skillCooldown / 60).toFixed(1) + ' s de recarga') + row('Eliminaciones', st.kills) + row('Daño total', Math.round(st.damage)) + row('Habilidades usadas', st.skills) + '</div>';
    h += '<div class="skill"><b>' + esc(sw.skillName) + '</b><br><small>' + esc(sw.skillDesc) + '</small></div>';
    h += '<div class="card-actions">';
    h += '<button class="mbtn small" data-act="equip"' + (s.equipped === sw.id ? ' disabled' : '') + '>' + (s.equipped === sw.id ? 'EQUIPADA' : 'EQUIPAR') + '</button>';
    h += '<button class="mbtn small gold" data-act="up"' + (cost === null || s.gold < cost ? ' disabled' : '') + '>' + (cost === null ? 'MAX' : 'MEJORAR ' + cost + 'g') + '</button>';
    h += '<button class="mbtn small" data-act="stone"' + (cost === null || s.stones < 1 ? ' disabled' : '') + '>◆ PIEDRA (' + s.stones + ')</button>';
    h += '</div>';
  }
  return h + '</div>';
}
function cofreHint(cat) {
  const names = Object.keys(CHESTS).filter(k => CHESTS[k].sword && CHESTS[k].sword.cats[cat]).map(k => CHESTS[k].name);
  return names.length ? names.join(' / ') : 'especiales';
}
function renderWeapons() {
  const s = G.save;
  $('weapons-gold').textContent = 'ORO: ' + s.gold + ' ◆' + s.stones;
  const order = G.SWORDS.map((sw, i) => i).sort((a, b) => SWORD_CATS[G.SWORDS[a].cat].order - SWORD_CATS[G.SWORDS[b].cat].order);
  const body = $('weapons-body');
  const keep = body.scrollLeft;
  body.innerHTML = order.map(i => swordCard(G.SWORDS[i], i)).join('');
  body.scrollLeft = keep;
  body.querySelectorAll('[data-act]').forEach(b => b.addEventListener('click', () => {
    const id = b.closest('.card').dataset.id;
    if (b.dataset.act === 'equip') G.equip(id);
    else G.upgradeSword(id, b.dataset.act === 'stone');
    renderWeapons();
  }));
}

/* ---------------- Bestiario ---------------- */
function renderBestiary() {
  const s = G.save;
  const tot = ENEMY_ORDER.length, got = ENEMY_ORDER.filter(k => s.kills[k] > 0).length;
  $('bestiary-sum').textContent = got + '/' + tot;
  $('bestiary-tabs').innerHTML = Object.keys(ENEMY_CATS).map(k => '<button class="tab' + (k === bestTab ? ' on' : '') + '" data-tab="' + k + '">' + ENEMY_CATS[k].name + '</button>').join('');
  $('bestiary-tabs').querySelectorAll('[data-tab]').forEach(b => b.addEventListener('click', () => { bestTab = b.dataset.tab; renderBestiary(); }));
  const list = ENEMY_ORDER.filter(k => ENEMIES[k].cat === bestTab);
  $('bestiary-body').innerHTML = list.map(k => {
    const e = ENEMIES[k], n = s.kills[k] || 0, seen = n > 0;
    const fam = FAMILIES[e.family];
    let h = '<div class="card' + (seen ? '' : ' locked') + '"><div class="card-head"><img class="pix big" src="assets/enemy_' + k + '.png" alt="">' +
      '<div><div class="card-title">' + (seen ? esc(e.name) : '???') + '</div><div class="card-sub">' + esc(WORLDS[e.world].name) + ' · ' + esc(fam ? fam.name : '') + '</div></div></div>';
    if (!seen) return h + '<div class="skill"><b>SIN DATOS</b><br><small>Derrota a este enemigo para registrarlo.</small></div></div>';
    const row = (a, b) => '<div class="srow"><span class="k">' + a + '</span><span class="v">' + b + '</span></div>';
    h += '<div class="rows">' + row('Vida base', e.hp) + row('Daño de contacto', e.dps) + row('Velocidad', e.speed.toFixed(2)) + row('Oro', e.gold) + row('Derrotados', n) + '</div>';
    h += '<div class="skill"><b>Habilidades</b><br><small>' + esc(e.skills) + '</small></div><div class="life">' + esc(e.desc) + '</div></div>';
    return h;
  }).join('');
}

/* ---------------- Cofres ---------------- */
function renderChests() {
  $('chests-sum').textContent = 'Abiertos: ' + G.save.chests;
  $('chests-body').innerHTML = Object.keys(CHESTS).map(k => {
    const c = CHESTS[k];
    const sw = c.sword ? Object.keys(c.sword.cats).map(x => SWORD_CATS[x].name).join(' / ') : '—';
    const row = (a, b) => '<div class="srow"><span class="k">' + a + '</span><span class="v">' + b + '</span></div>';
    return '<div class="card"><div class="card-head"><img class="pix big" src="assets/' + c.sprite + '.png" alt=""><div><div class="card-title" style="color:' + c.color + '">' + esc(c.name) + '</div><div class="card-sub">' + esc(c.desc) + '</div></div></div>' +
      '<div class="rows">' + row('Monedas', c.gold[0] + '–' + c.gold[1]) + row('Piedras de mejora', c.stones[1] ? c.stones[0] + '–' + c.stones[1] : '—') +
      row('Poción', Math.round(c.potion * 100) + '%') + row('Espada', c.sword ? Math.round(c.sword.p * 100) + '% (' + sw + ')' : '—') + row('Mejora temporal', c.buff ? 'Sí' : '—') + '</div></div>';
  }).join('');
}

/* ---------------- Avisos ---------------- */
let toastT = 0;
G.hooks.toast = t => {
  const el = $('toast');
  el.style.borderColor = t.color;
  el.innerHTML = '<img src="assets/' + t.sprite + '.png" alt=""><h3>' + esc(t.name || t.title) + '</h3>' +
    t.lines.map(l => '<p class="' + (l.big ? 'big' : '') + '"' + (l.color ? ' style="color:' + l.color + '"' : '') + '>' + (l.sprite ? '<img style="width:24px;height:24px;vertical-align:middle" src="assets/' + l.sprite + '.png" alt=""> ' : '') + esc(l.text) + '</p>').join('');
  el.classList.remove('hidden');
  clearTimeout(toastT);
  toastT = setTimeout(() => el.classList.add('hidden'), t.lines.some(l => l.big) ? 4200 : 2800);
};

/* ---------------- Fin de partida ---------------- */
function overlay(title, text, aLabel, aFn, bLabel, bFn) {
  $('ov-title').textContent = title;
  $('ov-text').textContent = text;
  $('ov-a').textContent = aLabel; $('ov-a').onclick = aFn;
  $('ov-b').textContent = bLabel; $('ov-b').onclick = bFn;
  showScreen('overlay');
}
G.hooks.death = d => {
  const w = WORLDS[d.world];
  overlay('DERROTA', w.name + ' · etapa ' + (d.stage + 1) + ' · oleada ' + d.wave + '. Oro ganado: ' + d.gold + ' (se conserva).',
    '↺ REINTENTAR ETAPA', () => startRun(d.world, d.stage), 'MENÚ', () => { G.endRun(); showScreen('menu'); });
};
G.hooks.worldClear = d => {
  const w = WORLDS[d.world], next = WORLDS[d.world + 1];
  overlay('¡MUNDO SUPERADO!', '«' + w.name + '» completado.' + (next ? ' Se desbloqueó «' + next.name + '».' : ' ¡Has completado todos los mundos!') + ' Oro ganado: ' + d.gold + '.',
    '▶ MUNDOS', () => { G.endRun(); showScreen('panel-worlds'); }, 'MENÚ', () => { G.endRun(); showScreen('menu'); });
};
G.hooks.pause = () => showScreen('menu');

/* ---------------- Botones ---------------- */
$('m-play').addEventListener('click', () => { if (G.hasRun()) { G.resume(); hideAll(); } else showScreen('panel-worlds'); });
$('m-new').addEventListener('click', () => { G.endRun(); showScreen('panel-worlds'); });
$('m-weapons').addEventListener('click', () => showScreen('panel-weapons'));
$('m-bestiary').addEventListener('click', () => showScreen('panel-bestiary'));
$('m-chests').addEventListener('click', () => showScreen('panel-chests'));
$('m-reset').addEventListener('click', () => {
  if (confirm('¿Borrar todo el progreso (oro, armas, mejoras, bestiario y mundos)?')) { G.resetSave(); renderMenu(); }
});
document.querySelectorAll('[data-back]').forEach(b => b.addEventListener('click', () => showScreen('menu')));

showScreen('menu');
})();
