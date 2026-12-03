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
let toastT = 0;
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

/* ---------------- Maestro / detalle (navegación fácil: lista a la izquierda, ficha a la derecha) ---------------- */
const sel = { worlds: 0, weapons: null, bestiary: null, chests: 'wood' };

function mountMD(bodyId) {
  const body = $(bodyId);
  if (!body.querySelector('.master')) { body.className = 'md'; body.innerHTML = '<div class="master"></div><div class="detail"></div>'; }
  return { master: body.querySelector('.master'), detail: body.querySelector('.detail') };
}
function mrow(key, img, title, sub, on, o) {
  o = o || {};
  return '<button class="mrow' + (on ? ' on' : '') + (o.locked ? ' lockrow' : '') + '" data-k="' + key + '"><img src="' + img + '" alt="" style="' + (o.dark ? 'filter:brightness(0)' : '') + '">' +
    '<span><b>' + esc(title) + '</b><small>' + (sub || '') + '</small></span>' + (o.badge ? '<em>' + o.badge + '</em>' : '') + '</button>';
}
function bindRows(master, fn) {
  master.querySelectorAll('.mrow').forEach(b => b.addEventListener('click', () => fn(b.dataset.k)));
}
function keepScroll(el, fn) { const t = el.scrollTop; fn(); el.scrollTop = t; }
function showSel(master) { const on = master.querySelector('.mrow.on'); if (on && on.scrollIntoView) on.scrollIntoView({ block: 'nearest' }); }

/* ---------------- Mundos ---------------- */
function renderWorlds() {
  const s = G.save;
  $('worlds-gold').textContent = 'ORO: ' + s.gold;
  const { master, detail } = mountMD('worlds-body');
  const mt = master.scrollTop;
  master.innerHTML = G.WORLDS.map((w, wi) => {
    const open = G.worldUnlocked(wi);
    return mrow(String(wi), 'assets/enemy_' + w.stages[0].boss + '.png', open ? w.name : '???', open ? s.cleared[wi] + '/' + w.stages.length + ' etapas' : 'Bloqueado', sel.worlds === wi, { dark: !open, locked: !open });
  }).join('');
  master.scrollTop = mt;
  bindRows(master, k => { sel.worlds = +k; renderWorlds(); });
  const wi = sel.worlds, w = G.WORLDS[wi], open = G.worldUnlocked(wi);
  let h = '<div class="card wide"><div class="card-title" style="color:' + w.color + '">' + esc(w.name) + '</div><div class="card-sub">' + esc(w.desc) + '</div>';
  if (!open) h += '<div class="skill"><b>BLOQUEADO</b><br><small>Supera todas las etapas de «' + esc(G.WORLDS[wi - 1].name) + '».</small></div>';
  else {
    h += '<div class="stages">';
    w.stages.forEach((st, si) => {
      const e = ENEMIES[st.boss], ok = G.stageUnlocked(wi, si), done = s.cleared[wi] > si;
      h += '<button class="mbtn stage-btn' + (done ? '' : ' gold') + '" data-w="' + wi + '" data-s="' + si + '"' + (ok ? '' : ' disabled') + '>' +
        '<img src="assets/enemy_' + st.boss + '.png" alt="" style="' + (ok ? '' : 'filter:brightness(0)') + '"><span>' + (si + 1) + '. ' + (ok ? esc(e.name) : '???') +
        '<br><small>' + st.waves + ' oleadas + jefe · ' + (done ? '✔ superada' : ok ? 'disponible' : 'bloqueada') + '</small></span></button>';
    });
    h += '</div>';
  }
  detail.innerHTML = h + '</div>';
  detail.querySelectorAll('[data-w]').forEach(b => b.addEventListener('click', () => startRun(+b.dataset.w, +b.dataset.s)));
}

function startRun(w, s) {
  G.save.sel = { world: w, stage: s };
  hideAll();
  G.startRun(w, s);
}

/* ---------------- Armas ---------------- */
function cofreHint(cat) {
  const names = Object.keys(CHESTS).filter(k => CHESTS[k].sword && CHESTS[k].sword.cats[cat]).map(k => CHESTS[k].name);
  return names.length ? names.join(' / ') : 'especiales';
}
function renderWeapons() {
  const s = G.save;
  $('weapons-gold').textContent = 'ORO: ' + s.gold + ' ◆' + s.stones;
  if (!sel.weapons || !s.owned[sel.weapons] && !G.SWORDS.some(x => x.id === sel.weapons)) sel.weapons = s.equipped;
  const { master, detail } = mountMD('weapons-body');
  const order = G.SWORDS.map((sw, i) => i).sort((a, b) => SWORD_CATS[G.SWORDS[a].cat].order - SWORD_CATS[G.SWORDS[b].cat].order || a - b);
  let html = '', lastCat = '';
  order.forEach(i => {
    const sw = G.SWORDS[i], owned = !!s.owned[sw.id];
    if (sw.cat !== lastCat) { lastCat = sw.cat; html += '<div class="mhead" style="color:' + SWORD_CATS[sw.cat].color + '">' + SWORD_CATS[sw.cat].name.toUpperCase() + '</div>'; }
    html += mrow(sw.id, 'assets/' + sw.sprite + '.png', owned ? sw.name : '???', owned ? 'Nv.' + (s.levels[sw.id] || 1) + (s.equipped === sw.id ? ' · equipada' : '') : 'No obtenida', sel.weapons === sw.id, { dark: !owned, locked: !owned });
  });
  keepScroll(master, () => { master.innerHTML = html; });
  bindRows(master, k => { sel.weapons = k; renderWeapons(); });
  showSel(master);
  const i = G.SWORDS.findIndex(x => x.id === sel.weapons), sw = G.SWORDS[i];
  const owned = !!s.owned[sw.id], lvl = s.levels[sw.id] || 1, st = s.stats[sw.id] || { kills: 0, damage: 0, skills: 0 };
  const cat = SWORD_CATS[sw.cat];
  const dmg = swordDmg(i, lvl), next = lvl < MAX_LEVEL ? swordDmg(i, lvl + 1) : null;
  const cost = lvl < MAX_LEVEL ? upgradeCostFor(i, lvl) : null;
  let h = '<div class="card wide' + (s.equipped === sw.id ? ' equipped' : '') + '">';
  h += '<div class="card-head"><img class="pix big" src="assets/' + sw.sprite + '.png" alt="" style="' + (owned ? '' : 'filter:brightness(0)') + '"><div><div class="card-title">' + (owned ? esc(sw.name) : '???') + '</div>' +
    '<span class="tag" style="background:' + cat.color + '">' + cat.name + '</span>' + (owned ? ' <span class="card-sub">Nivel ' + lvl + '/' + MAX_LEVEL + '</span>' : '') + '</div></div>';
  if (!owned) {
    h += '<div class="skill"><b>NO OBTENIDA</b><br><small>Sale en: ' + cofreHint(sw.cat) + '. Cómpralos con monedas en COFRES.</small></div>';
    h += '<div class="card-actions"><button class="mbtn small gold" data-go="chests">▣ IR A COFRES</button></div>';
  } else {
    h += '<div class="card-actions">';
    h += '<button class="mbtn small" data-act="equip"' + (s.equipped === sw.id ? ' disabled' : '') + '>' + (s.equipped === sw.id ? 'EQUIPADA' : 'EQUIPAR') + '</button>';
    h += '<button class="mbtn small gold" data-act="up"' + (cost === null || s.gold < cost ? ' disabled' : '') + '>' + (cost === null ? 'MAX' : 'MEJORAR ' + cost + 'g') + '</button>';
    h += '<button class="mbtn small" data-act="stone"' + (cost === null || s.stones < 1 ? ' disabled' : '') + '>◆ PIEDRA (' + s.stones + ')</button></div>';
    const row = (k, v, e) => '<div class="srow"><span class="k">' + k + '</span><span class="v">' + v + (e ? ' <em>' + e + '</em>' : '') + '</span></div>';
    h += '<div class="rows">' + row('Daño', dmg, next ? '→ ' + next : 'MAX') + row('Alcance', sw.range) + row('Velocidad', (60 / sw.cooldown).toFixed(1) + '/s') +
      row('Habilidad', (sw.skillCooldown / 60).toFixed(1) + ' s de recarga') + row('Eliminaciones', st.kills) + row('Daño total', Math.round(st.damage)) + row('Habilidades usadas', st.skills) + '</div>';
    h += '<div class="skill"><b>' + esc(sw.skillName) + '</b><br><small>' + esc(sw.skillDesc) + '</small></div>';
  }
  detail.innerHTML = h + '</div>';
  detail.querySelectorAll('[data-act]').forEach(b => b.addEventListener('click', () => {
    if (b.dataset.act === 'equip') G.equip(sw.id); else G.upgradeSword(sw.id, b.dataset.act === 'stone');
    keepScroll(detail, renderWeapons);
  }));
  detail.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => { sel.chests = Object.keys(CHESTS).find(k => CHESTS[k].sword && CHESTS[k].sword.cats[sw.cat]) || 'gold'; showScreen('panel-chests'); }));
}

/* ---------------- Bestiario ---------------- */
function renderBestiary() {
  const s = G.save;
  const tot = ENEMY_ORDER.length, got = ENEMY_ORDER.filter(k => s.kills[k] > 0).length;
  $('bestiary-sum').textContent = got + '/' + tot;
  $('bestiary-tabs').innerHTML = Object.keys(ENEMY_CATS).map(k => '<button class="tab' + (k === bestTab ? ' on' : '') + '" data-tab="' + k + '">' + ENEMY_CATS[k].name + '</button>').join('');
  $('bestiary-tabs').querySelectorAll('[data-tab]').forEach(b => b.addEventListener('click', () => { bestTab = b.dataset.tab; sel.bestiary = null; renderBestiary(); }));
  const { master, detail } = mountMD('bestiary-body');
  const list = ENEMY_ORDER.filter(k => ENEMIES[k].cat === bestTab);
  if (!sel.bestiary || !list.includes(sel.bestiary)) sel.bestiary = list[0];
  master.innerHTML = list.map(k => { const e = ENEMIES[k], n = s.kills[k] || 0; return mrow(k, 'assets/enemy_' + k + '.png', n ? e.name : '???', n ? 'x' + n : 'Sin datos', sel.bestiary === k, { dark: !n, locked: !n }); }).join('');
  bindRows(master, k => { sel.bestiary = k; renderBestiary(); });
  const k = sel.bestiary, e = ENEMIES[k], n = s.kills[k] || 0, fam = FAMILIES[e.family];
  let h = '<div class="card wide"><div class="card-head"><img class="pix big" src="assets/enemy_' + k + '.png" alt="" style="' + (n ? '' : 'filter:brightness(0)') + '">' +
    '<div><div class="card-title">' + (n ? esc(e.name) : '???') + '</div><div class="card-sub">' + esc(WORLDS[e.world].name) + ' · ' + esc(fam ? fam.name : '') + '</div></div></div>';
  if (!n) h += '<div class="skill"><b>SIN DATOS</b><br><small>Derrota a este enemigo para registrarlo.</small></div>';
  else {
    const row = (a, b) => '<div class="srow"><span class="k">' + a + '</span><span class="v">' + b + '</span></div>';
    h += '<div class="rows">' + row('Vida base', e.hp) + row('Daño de contacto', e.dps) + row('Velocidad', e.speed.toFixed(2)) + row('Oro', e.gold) + row('Derrotados', n) + '</div>';
    h += '<div class="skill"><b>Habilidades</b><br><small>' + esc(e.skills) + '</small></div><div class="life">' + esc(e.desc) + '</div>';
  }
  detail.innerHTML = h + '</div>';
}

/* ---------------- Cofres (tienda) ---------------- */
function renderChests() {
  const s = G.save;
  $('chests-sum').textContent = 'ORO: ' + s.gold + ' ◆' + s.stones;
  const { master, detail } = mountMD('chests-body');
  keepScroll(master, () => {
    master.innerHTML = Object.keys(CHESTS).map(k => { const c = CHESTS[k]; return mrow(k, 'assets/' + c.sprite + '.png', c.name, c.price + ' monedas', sel.chests === k, { badge: s.gold >= c.price ? '✔' : '' }); }).join('');
  });
  bindRows(master, k => { sel.chests = k; renderChests(); });
  const k = sel.chests, c = CHESTS[k];
  const sw = c.sword ? Object.keys(c.sword.cats).map(x => SWORD_CATS[x].name).join(' / ') : '—';
  const row = (a, b) => '<div class="srow"><span class="k">' + a + '</span><span class="v">' + b + '</span></div>';
  const can = s.gold >= c.price;
  detail.innerHTML = '<div class="card wide"><div class="card-head"><img class="pix big" src="assets/' + c.sprite + '.png" alt=""><div><div class="card-title" style="color:' + c.color + '">' + esc(c.name) + '</div><div class="card-sub">' + esc(c.desc) + '</div></div></div>' +
    '<div class="card-actions"><button class="mbtn gold" data-buy="' + k + '"' + (can ? '' : ' disabled') + '>COMPRAR · ' + c.price + ' monedas</button></div>' +
    '<div class="rows">' + row('Monedas', c.gold[0] + '–' + c.gold[1]) + row('Piedras de mejora', c.stones[1] ? c.stones[0] + '–' + c.stones[1] : '—') +
    row('Poción', Math.round(c.potion * 100) + '%') + row('Espada', c.sword ? Math.round(c.sword.p * 100) + '% (' + sw + ')' : '—') + row('Mejora temporal', c.buff ? 'Sí' : '—') + '</div>' +
    '<div class="life">' + (can ? '' : 'Te faltan ' + (c.price - s.gold) + ' monedas. ') + 'Abiertos en total: ' + s.chests + '. También caen cofres al superar oleadas y jefes.</div></div>';
  const b = detail.querySelector('[data-buy]');
  if (b) b.addEventListener('click', () => {
    const r = G.buyChest(k);
    if (!r) return;
    renderChests();
    reveal(r);
  });
}

function reveal(r) {
  const el = $('toast');
  el.style.borderColor = r.color;
  el.innerHTML = '<img class="shake" src="assets/' + r.sprite + '.png" alt=""><h3>Abriendo…</h3>';
  el.classList.remove('hidden');
  clearTimeout(toastT);
  setTimeout(() => {
    G.hooks.toast(r);
    if (current === 'panel-chests') renderChests();
    if (current === 'panel-weapons') renderWeapons();
  }, 650);
}

/* ---------------- Avisos ---------------- */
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
