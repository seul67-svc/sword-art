'use strict';

/* =====================================================================
   SWORD ART - motor del juego
   Lienzo 1280x720 (lógica 320x180 x SCALE 4). Depende de meta.js y data.js.
   ===================================================================== */
(function () {

const FLOOR = GROUND_Y + 4;          // línea de suelo donde pisan todos
const SAVE_KEY = 'swordart_save_v3';
const OLD_KEY = 'swordart_save_v2';
const FPS_STEP = 1000 / 60;

const num = (v, d) => (Number.isFinite(+v) ? +v : d);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rand = (a, b) => a + Math.random() * (b - a);
const randi = (a, b) => Math.floor(rand(a, b + 1));
const sgn = v => (v < 0 ? -1 : 1);
const sn = v => Math.round(v * SCALE) / SCALE;        // ajuste a pixel real

const $ = id => document.getElementById(id);
const canvas = $('gameCanvas');
const ctx = canvas.getContext('2d');
canvas.width = W * SCALE;
canvas.height = H * SCALE;

/* ---------------------------------------------------------------------
   Guardado
   --------------------------------------------------------------------- */
function defaultSave() {
  return {
    v: 3, ord: 3, gold: 0, stones: 0,
    owned: { katana: true }, levels: { katana: 1 }, equipped: 'katana',
    stats: {}, kills: {}, cleared: WORLDS.map(() => 0),
    bestWave: 0, deaths: 0, totalKills: 0, chests: 0, sel: { world: 0, stage: 0 }, pending: []
  };
}

function loadSave() {
  const d = defaultSave();
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw) {
      const s = JSON.parse(raw);
      // la espada 'magma' pasó a llamarse 'star' (Estrella Ardiente)
      ['owned', 'levels', 'stats'].forEach(k => { if (s[k] && s[k].magma !== undefined) { s[k].star = s[k].magma; delete s[k].magma; } });
      if (s.equipped === 'magma') s.equipped = 'star';
      d.gold = Math.max(0, Math.floor(num(s.gold, 0)));
      d.stones = Math.max(0, Math.floor(num(s.stones, 0)));
      SWORDS.forEach(w => {
        if (s.owned && s.owned[w.id]) d.owned[w.id] = true;
        d.levels[w.id] = clamp(Math.floor(num(s.levels && s.levels[w.id], 1)), 1, MAX_LEVEL);
        const o = (s.stats && s.stats[w.id]) || {};
        d.stats[w.id] = { kills: num(o.kills, 0), damage: num(o.damage, 0), skills: num(o.skills, 0) };
      });
      d.owned.katana = true;
      if (s.equipped && d.owned[s.equipped]) d.equipped = s.equipped;
      ENEMY_ORDER.forEach(k => { const n = Math.floor(num(s.kills && s.kills[k], 0)); if (n > 0) d.kills[k] = n; });
      const cl = (s.cleared || []).slice();
      if (s.ord !== 2 && s.ord !== 3 && cl.length > 1) { const t = cl[0]; cl[0] = cl[1]; cl[1] = t; }   // cambió el orden de los mundos
      if (s.ord !== 3) cl[2] = 0;   // el mundo 3 es nuevo (Ciudadela del Eclipse): se reinicia
      d.cleared = WORLDS.map((w, i) => clamp(Math.floor(num(cl[i], 0)), 0, w.stages.length));
      if (Array.isArray(s.pending)) d.pending = s.pending.filter(k => BUFFS[k]).slice(0, 6);
      d.bestWave = num(s.bestWave, 0); d.deaths = num(s.deaths, 0);
      d.totalKills = num(s.totalKills, 0); d.chests = num(s.chests, 0);
      if (s.sel) d.sel = { world: clamp(num(s.sel.world, 0), 0, WORLDS.length - 1), stage: Math.max(0, num(s.sel.stage, 0)) };
      return d;
    }
    // migración desde la versión 2 (3 espadas)
    const old = localStorage.getItem(OLD_KEY);
    if (old) {
      const s = JSON.parse(old);
      d.gold = Math.max(0, Math.floor(num(s.gold, 0)));
      ['katana', 'fire', 'thunder'].forEach((id, i) => {
        d.owned[id] = true;
        d.levels[id] = clamp(Math.floor(num(s.levels && s.levels[i], 1)), 1, MAX_LEVEL);
        const o = (s.swordStats && s.swordStats[i]) || {};
        d.stats[id] = { kills: num(o.kills, 0), damage: num(o.damage, 0), skills: num(o.skills, 0) };
      });
      d.totalKills = num(s.totalKills, 0);
      d.deaths = num(s.deaths, 0);
    }
  } catch (e) { /* sin almacenamiento */ }
  SWORDS.forEach(w => { if (!d.stats[w.id]) d.stats[w.id] = { kills: 0, damage: 0, skills: 0 }; if (!d.levels[w.id]) d.levels[w.id] = 1; });
  return d;
}

let save = loadSave();
let dirty = false;
function markDirty() { dirty = true; }
function saveNow() {
  dirty = false;
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) { /* ignorar */ }
}
['blur', 'pagehide'].forEach(ev => window.addEventListener(ev, saveNow));
document.addEventListener('visibilitychange', () => { if (document.hidden) saveNow(); });

const swordIdx = id => SWORDS.findIndex(s => s.id === id);
const lvlOf = id => save.levels[id] || 1;

/* ---------------------------------------------------------------------
   Imágenes
   --------------------------------------------------------------------- */
const IMG = {};
let imagesReady = false;
function loadImages(cb) {
  const keys = Object.keys(SPRITE_FILES);
  let n = keys.length;
  keys.forEach(k => {
    const im = new Image();
    const done = () => { if (--n === 0) { imagesReady = true; cb(); } };
    im.onload = done; im.onerror = done;
    im.src = SPRITE_FILES[k];
    IMG[k] = im;
  });
}
const okImg = im => im && im.complete && im.naturalWidth > 0;

const tintCache = new Map();
function getTint(img, color) {
  const key = img.src + '|' + color;
  let c = tintCache.get(key);
  if (!c) {
    c = document.createElement('canvas');
    c.width = img.naturalWidth; c.height = img.naturalHeight;
    const g = c.getContext('2d');
    g.drawImage(img, 0, 0);
    g.globalCompositeOperation = 'source-atop';
    g.fillStyle = color;
    g.fillRect(0, 0, c.width, c.height);
    tintCache.set(key, c);
  }
  return c;
}

/* ---------------------------------------------------------------------
   Estado de la partida
   --------------------------------------------------------------------- */
let state = null;
let mode = 'menu';                 // menu | play | dead | worldclear
const keys = {};
const touch = { left: false, right: false, attack: false };
const hooks = { death: null, worldClear: null, toast: null, hud: null };

const PK = {
  goo: '#7bd45a', mud: '#8a5a30', bolt: '#c36bff', bone: '#efe3bd', fire: '#ef7d57', spark: '#fff27a',
  water: '#41a6f6', wind: '#a7f0c0', light: '#fff4c2', shadow: '#7a4ad6', wave: '#b5835a'
};
const FAMCOL = {
  ice: '#73eff7', slime: '#7bd45a', mud: '#8a5a30', wraith: '#c36bff', gul: '#6a8a4a', skel: '#efe3bd', orc: '#5a8a3a',
  infernal: '#ef7d57', cienaga: '#7bd45a', espectral: '#efe3bd', eclipse: '#a78bd6'
};

/* Efectos de ataques enemigos (celdas fila,col de la hoja de efectos) */
const EFX_PROJ = { fire: [2, 3], water: [6, 4], bolt: [8, 4], shadow: [8, 4], bone: [7, 6], spark: [9, 3], light: [9, 0], wind: [6, 4] };
const EFX_HIT = { fire: [2, 8], water: [6, 8], bolt: [4, 8], shadow: [8, 8], bone: [7, 8], spark: [9, 8], light: [9, 6], wind: [6, 6], mud: [5, 7], wave: [5, 7] };
const EFX_SHOCK = { ice: [3, 8], infernal: [5, 8], cienaga: [5, 7], espectral: [9, 8], eclipse: [8, 6] };
const EFX_BLINK = { wraith: [4, 7], espectral: [9, 7], eclipse: [8, 7] };
const EFX_SUMMON = { ice: [0, 7], infernal: [5, 6], wraith: [4, 6], espectral: [9, 5], eclipse: [8, 5], cienaga: [4, 6] };
function efxHit(kind, x, z) { const f = EFX_HIT[kind]; if (f) fxAnim(f[0], f[1], x, Math.max(0, z - 4), 20, 12, { bottom: true, grow: true }); }

function newPlayer() {
  return {
    x: 60, z: 0, vx: 0, vz: 0, face: 1, hp: 100, maxHp: 100, onGround: true, coyote: 0, jumpBuf: 0,
    atkCd: 0, swing: -1, swingHit: false, skillCd: 0, inv: 0, hurt: 0, dash: 0, slow: 0, sx: 1, sy: 1,
    t: 0, step: 0, wasGround: true, castT: 0, combo: 0
  };
}

function worldOf(s) { return WORLDS[s.world]; }
function stageOf(s) { return WORLDS[s.world].stages[s.stage]; }

function startRun(world, stage) {
  world = clamp(world, 0, WORLDS.length - 1);
  stage = clamp(stage, 0, WORLDS[world].stages.length - 1);
  state = {
    world, stage, g: globalStageIndex(world, stage), wave: 1, phase: 'banner', phaseT: 130, banner: '', bannerT: 0,
    queue: [], spawnT: 0, p: newPlayer(), enemies: [], eprojs: [], pshots: [], zones: [], pick: [], parts: [], pops: [],
    fx: [], ghosts: [], hitstop: 0, shake: 0, t: 0, buffs: {}, boss: null, runGold: 0, runKills: 0, maxAlive: 4,
    ambientT: 0, flash: 0, bossIntro: 0
  };
  save.pending.forEach(k => { state.buffs[k] = BUFFS[k].time; });
  save.pending = [];
  mode = 'play';
  beginWave();
  Game.hudForce = true;
}

function beginWave() {
  const st = stageOf(state);
  state.phase = 'banner';
  state.phaseT = 120;
  state.banner = 'OLEADA ' + state.wave + '/' + st.waves;
  state.bannerT = 120;
  state.queue = planWave();
  state.spawnT = 90;
  state.maxAlive = clamp(4 + Math.floor((state.wave + state.g) / 2), 4, 9);
}

function planWave() {
  const st = stageOf(state), w = state.wave, g = state.g;
  const n = clamp(Math.round(6 + w * 1.8 + (st.fam.length - 1) * 1.5 + g * 0.5) * (st.medOnly ? 0.8 : 1), 5, 26);
  const pm = st.medOnly ? 1 : clamp(0.12 + 0.08 * w + 0.02 * g, 0.1, 0.55);
  const out = [];
  for (let i = 0; i < n; i++) {
    const famPool = [];
    st.fam.forEach((f, k) => { for (let r = 0; r < (k === 0 ? 3 : 1); r++) famPool.push(f); });
    const fam = famPool[randi(0, famPool.length - 1)];
    const tier = Math.random() < pm ? 'm' : 's';
    const id = ENEMY_ORDER.find(k => ENEMIES[k].family === fam && ENEMIES[k].tier === tier);
    if (id) out.push(id);
  }
  return out;
}

/* ---------------------------------------------------------------------
   Enemigos
   --------------------------------------------------------------------- */
function makeEnemy(id, x, o) {
  o = o || {};
  const d = ENEMIES[id], m = sprMeta(id), g = state.g;
  const hpMul = d.tier === 'b' ? 1 + 0.10 * g : 1 + 0.2 * g + 0.05 * (state.wave - 1);
  const hp = Math.round(d.hp * hpMul);
  const size = m.px / SCALE;
  return {
    id, d, x, z: d.move === 'float' ? 6 : 0, vx: 0, vz: 0, face: -1, hp, maxHp: hp, size,
    bw: Math.max(6, m.w / SCALE * 0.8), bh: Math.max(8, m.h / SCALE), tier: d.tier, t: randi(0, 200),
    state: 'move', tt: 0, ab: null, lt: 0,
    abT: d.abilities.map(a => rand(50, a.cd)),
    hitCd: 30, flash: 0, frozen: 0, stun: 0, rage: false, sx: 1, sy: 1, spawnT: 24,
    spd: d.speed * (1 + Math.min(0.3, 0.03 * g)), dmgMul: 1 + 0.07 * g,
    hopT: randi(10, 60), pT: 0, alive: true, flyer: d.move === 'float', boss: d.tier === 'b', mark: 0
  };
}

function spawnEnemy(id, x, o) {
  const e = makeEnemy(id, x, o);
  state.enemies.push(e);
  return e;
}

function aliveCount(id) { return state.enemies.filter(e => e.alive && (!id || e.id === id)).length; }

function updateSpawner() {
  if (state.phase !== 'fight') return;
  if (state.queue.length) {
    state.spawnT--;
    const nonBoss = state.enemies.filter(e => e.alive && !e.boss).length;
    if (state.spawnT <= 0 && nonBoss < state.maxAlive) {
      const id = state.queue.shift();
      const left = Math.random() < 0.5;
      spawnEnemy(id, left ? -10 : W + 10);
      state.spawnT = Math.max(28, 95 - state.g * 3 - state.wave * 3) + randi(0, 25);
    }
  } else if (!state.enemies.some(e => e.alive && !e.boss)) {
    waveClear();
  }
}

function waveClear() {
  const st = stageOf(state);
  state.phase = 'clear';
  state.phaseT = 150;
  state.banner = state.wave >= st.waves ? '¡SE ACERCA EL JEFE!' : 'OLEADA SUPERADA';
  state.bannerT = 150;
  const bonus = 4 + state.wave * 2;
  addGold(bonus, state.p.x, 40);
  healPlayer(20);
  save.bestWave = Math.max(save.bestWave, state.g * 10 + state.wave);
  const r = Math.random();
  if (r < 0.10 + Math.min(0.1, state.g * 0.02)) dropChest('gold', state.p.x + 40 * state.p.face);
  else if (r < 0.45) dropChest('wood', state.p.x + 40 * state.p.face);
  markDirty();
}

function updatePhase() {
  const st = stageOf(state);
  if (state.bannerT > 0) state.bannerT--;
  if (state.phase === 'banner') {
    if (--state.phaseT <= 0) state.phase = 'fight';
  } else if (state.phase === 'clear') {
    if (--state.phaseT <= 0) {
      if (state.wave >= st.waves) startBoss();
      else { state.wave++; beginWave(); }
    }
  } else if (state.phase === 'bossintro') {
    if (--state.phaseT <= 0) state.phase = 'boss';
  } else if (state.phase === 'stageclear') {
    if (--state.phaseT <= 0) {
      const w = worldOf(state);
      if (state.stage + 1 < w.stages.length) {
        const p = state.p;
        const keep = { buffs: state.buffs, runGold: state.runGold, runKills: state.runKills };
        startRun(state.world, state.stage + 1);
        Object.assign(state, keep);
        Object.assign(state.p, { hp: Math.min(p.maxHp, p.hp + 40) });
      } else {
        mode = 'worldclear';
        if (hooks.worldClear) hooks.worldClear({ world: state.world, gold: state.runGold });
      }
    }
  } else if (state.phase === 'fight' || state.phase === 'boss') { /* nada */ }
}

function startBoss() {
  const st = stageOf(state);
  state.phase = 'bossintro';
  state.phaseT = 130;
  const e = spawnEnemy(st.boss, W + 24);
  e.spawnT = 0;
  state.boss = e;
  state.banner = '¡JEFE! ' + e.d.name.toUpperCase();
  state.bannerT = 130;
  state.shake = Math.max(state.shake, 6);
}

function bossDefeated(e) {
  const st = stageOf(state);
  state.phase = 'stageclear';
  state.phaseT = 260;
  state.banner = '¡ETAPA SUPERADA!';
  state.bannerT = 200;
  state.flash = 8;
  // el resto de enemigos se desvanece
  state.enemies.forEach(o => { if (o.alive && o !== e) { o.alive = false; burst(o.x, o.z + o.bh / 2, FAMCOL[o.d.family] || '#fff', 10); } });
  dropChest(st.chest, e.x);
  dropChest('wood', e.x + (e.x > W / 2 ? -26 : 26));
  save.cleared[state.world] = Math.max(save.cleared[state.world], state.stage + 1);
  save.sel = { world: state.world, stage: Math.min(state.stage + 1, WORLDS[state.world].stages.length - 1) };
  saveNow();
}

/* ---------------------------------------------------------------------
   Daño, curación, oro
   --------------------------------------------------------------------- */
function addGold(n, x, z) {
  n = Math.round(n);
  if (n <= 0) return;
  save.gold += n;
  state.runGold += n;
  popup(x, FLOOR - (z || 20), '+' + n, '#ffcd75');
  markDirty();
}

function healPlayer(n) {
  const p = state.p;
  const before = p.hp;
  p.hp = Math.min(p.maxHp, p.hp + n);
  if (p.hp > before) popup(p.x, FLOOR - p.z - 22, '+' + Math.round(p.hp - before), '#a7f070');
}

function hitPlayer(dmg, fromX) {
  const p = state.p;
  if (p.inv > 0 || p.dash > 0 || mode !== 'play') return false;
  if (state.buffs.aegis > 0) dmg *= 0.6;
  dmg = Math.max(1, Math.round(dmg));
  p.hp -= dmg;
  p.inv = 55; p.hurt = 14;
  const dir = p.x >= fromX ? 1 : -1;
  p.vx = dir * 2.4; p.vz = 2.2; p.onGround = false;
  p.sx = 0.8; p.sy = 1.25;
  state.shake = Math.max(state.shake, 4);
  state.hitstop = Math.max(state.hitstop, 4);
  state.flash = 4;
  popup(p.x, FLOOR - p.z - 24, '-' + dmg, '#ff6b6b');
  sparks(p.x, p.z + 8, '#ff6b6b', 8);
  if (p.hp <= 0) die();
  return true;
}

function die() {
  const p = state.p;
  p.hp = 0;
  mode = 'dead';
  save.deaths++;
  burst(p.x, p.z + 8, '#e0a878', 22);
  state.shake = 8;
  saveNow();
  const runRef = state;
  setTimeout(() => { if (state === runRef && mode === 'dead' && hooks.death) hooks.death({ world: state.world, stage: state.stage, wave: state.wave, gold: state.runGold, kills: state.runKills }); }, 900);
}

function hurtEnemy(e, base, o) {
  o = o || {};
  if (!e.alive) return 0;
  let dmg = base;
  if (e.d.armor) dmg *= 1 - e.d.armor;
  if (e.d.shield && e.state === 'move' && !e.frozen && !o.pierce && Math.sign(state.p.x - e.x) === e.face) {
    dmg *= 0.5;
    popup(e.x, FLOOR - e.z - e.bh - 2, 'BLOQ', '#94b0c2');
  }
  if (e.frozen > 0) dmg *= 1.25;
  if (o.crit) dmg *= 1.5;
  dmg = Math.max(1, Math.round(dmg));
  e.hp -= dmg;
  e.flash = 6;
  e.sx = 1.18; e.sy = 0.84;
  const kb = (o.kb === undefined ? 1.6 : o.kb) * (e.boss ? 0.15 : e.tier === 'm' ? 0.6 : 1);
  if (!e.frozen) e.vx += (o.dir || sgn(e.x - state.p.x)) * kb;
  if (o.up) e.vz = Math.max(e.vz, o.up * (e.boss ? 0.3 : 1));
  if (o.stun && !e.boss) e.stun = Math.max(e.stun, o.stun);
  popup(e.x + rand(-3, 3), FLOOR - e.z - e.bh - 2, String(dmg), o.crit ? '#ffcd75' : '#ffffff');
  sparks(e.x, e.z + e.bh * 0.5, o.crit ? '#ffcd75' : '#ffffff', 5);
  const st = save.stats[state.p.sword];
  if (st) st.damage += dmg;
  if (e.boss && !e.rage && e.hp <= e.maxHp * 0.5 && e.hp > 0) enrage(e);
  if (e.hp <= 0) killEnemy(e);
  return dmg;
}

function enrage(e) {
  e.rage = true;
  e.spd *= 1.25;
  e.abT = e.abT.map(t => Math.min(t, 40));
  state.shake = 8;
  state.flash = 6;
  popup(e.x, FLOOR - e.z - e.bh - 8, '¡FURIA!', '#ff6b6b');
  burst(e.x, e.z + e.bh / 2, '#ff6b6b', 16);
}

function killEnemy(e) {
  if (!e.alive) return;
  e.alive = false;
  const d = e.d;
  const sword = state.p.sword;
  if (save.stats[sword]) save.stats[sword].kills++;
  save.kills[e.id] = (save.kills[e.id] || 0) + 1;
  save.totalKills++;
  state.runKills++;
  addGold(d.gold, e.x, e.z + e.bh);
  const col = FAMCOL[d.family] || '#fff';
  burst(e.x, e.z + e.bh / 2, col, e.boss ? 40 : 14);
  state.ghosts.push({ img: IMG['enemy_' + e.id], x: e.x, z: e.z, size: e.size, flip: e.face < 0, t: 0, life: e.boss ? 40 : 16 });
  state.hitstop = Math.max(state.hitstop, e.boss ? 14 : 3);
  state.shake = Math.max(state.shake, e.boss ? 10 : 2);
  if (d.split) {
    for (let i = 0; i < d.split.n; i++) {
      const c = spawnEnemy(d.split.id, e.x + (i - 1) * 8);
      c.spawnT = 0; c.vx = (i - 1) * 1.6; c.vz = 2.4; c.z = 2; c.hp = Math.round(c.hp * 0.6); c.maxHp = c.hp;
    }
  }
  const r = Math.random();
  if (!e.boss) {
    if (r < (e.tier === 'm' ? 0.16 : 0.06)) dropHeart(e.x);
    else if (e.tier === 'm' && r > 0.94) dropChest('wood', e.x);
  }
  if (e.boss) bossDefeated(e);
  markDirty();
}

/* ---------------------------------------------------------------------
   Pickups: corazones y cofres
   --------------------------------------------------------------------- */
function dropHeart(x) {
  state.pick.push({ type: 'heart', x: clamp(x, 8, W - 8), z: 14, vz: 2, t: 0, life: 600 });
}
function dropChest(kind, x) {
  state.pick.push({ type: 'chest', kind, x: clamp(x, 14, W - 14), z: 30, vz: 1.5, t: 0, life: 1200 });
}

function updatePickups() {
  const p = state.p;
  for (const k of state.pick) {
    k.t++; k.life--;
    if (k.z > 0 || k.vz > 0) {
      k.vz -= 0.22; k.z += k.vz;
      if (k.z <= 0) { k.z = 0; k.vz = k.vz < -1.5 ? -k.vz * 0.35 : 0; }
    }
    const near = Math.abs(p.x - k.x) < (k.type === 'chest' ? 11 : 9) && p.z < 14;
    if (near && k.z < 6) {
      k.life = 0;
      if (k.type === 'heart') { healPlayer(18); sparks(k.x, 8, '#ff6b6b', 8); }
      else openChest(k.kind, k.x);
    }
  }
  state.pick = state.pick.filter(k => k.life > 0);
}

function rollWeighted(map) {
  const ks = Object.keys(map);
  let tot = 0; ks.forEach(k => { tot += map[k]; });
  let r = Math.random() * tot;
  for (const k of ks) { r -= map[k]; if (r <= 0) return k; }
  return ks[0];
}

function openChest(kind, x, shop) {
  const c = CHESTS[kind];
  const lines = [];
  const inRun = !shop && !!state;
  const g = randi(c.gold[0], c.gold[1]);
  if (inRun) addGold(g, x, 20); else { save.gold += g; }
  lines.push({ icon: 'coin', text: '+' + g + ' monedas' });
  if (c.stones[1] > 0) {
    const n = randi(c.stones[0], c.stones[1]);
    if (n > 0) { save.stones += n; lines.push({ icon: 'stone', text: '+' + n + ' piedra' + (n > 1 ? 's' : '') + ' de mejora' }); }
  }
  if (Math.random() < c.potion) {
    if (inRun) { healPlayer(40); lines.push({ icon: 'potion', text: 'Poción: +40 de vida' }); }
    else { save.gold += 15; lines.push({ icon: 'potion', text: 'Poción vendida: +15 monedas' }); }
  }
  let sword = null;
  if (c.sword && Math.random() < c.sword.p) {
    const avail = {};
    Object.keys(c.sword.cats).forEach(cat => { if (SWORDS.some(s => s.cat === cat && !save.owned[s.id])) avail[cat] = c.sword.cats[cat]; });
    if (Object.keys(avail).length) {
      const cat = rollWeighted(avail);
      const pool = SWORDS.filter(s => s.cat === cat && !save.owned[s.id]);
      const sw = pool[randi(0, pool.length - 1)];
      save.owned[sw.id] = true;
      sword = sw;
      lines.push({ icon: 'sword', sprite: sw.sprite, text: '¡Nueva espada! ' + sw.name + ' (' + SWORD_CATS[sw.cat].name + ')', big: true });
    } else {
      save.stones += 2; lines.push({ icon: 'stone', text: 'Espadas repetidas: +2 piedras' });
    }
  }
  if (c.buff) {
    const bk = Object.keys(BUFFS)[randi(0, 2)];
    if (inRun) { state.buffs[bk] = BUFFS[bk].time; lines.push({ icon: 'buff', text: BUFFS[bk].name + ': ' + BUFFS[bk].desc + ' (30 s)', color: BUFFS[bk].color }); }
    else { save.pending.push(bk); lines.push({ icon: 'buff', text: BUFFS[bk].name + ': ' + BUFFS[bk].desc + ' (30 s al empezar la próxima partida)', color: BUFFS[bk].color }); }
  }
  save.chests++;
  if (inRun) { state.flash = 3; burst(x, 12, c.color, 22); }
  markDirty();
  saveNow();
  const res = { title: c.name, sprite: c.sprite, color: c.color, lines, sword };
  if (inRun && hooks.toast) hooks.toast(res);
  return res;
}

function buyChest(kind) {
  const c = CHESTS[kind];
  if (!c || save.gold < c.price) return null;
  save.gold -= c.price;
  return openChest(kind, 0, true);
}

/* ---------------------------------------------------------------------
   Partículas y textos
   --------------------------------------------------------------------- */
function burst(x, z, color, n) {
  for (let i = 0; i < n; i++) {
    const a = rand(0, Math.PI * 2), s = rand(0.6, 2.6);
    state.parts.push({ x, z, vx: Math.cos(a) * s, vz: Math.sin(a) * s + 0.8, g: 0.08, life: randi(18, 36), max: 36, color, size: rand(1, 2.4) });
  }
}
function sparks(x, z, color, n) {
  for (let i = 0; i < n; i++) {
    const a = rand(0, Math.PI * 2), s = rand(0.8, 2.2);
    state.parts.push({ x, z, vx: Math.cos(a) * s, vz: Math.sin(a) * s, g: 0.04, life: randi(8, 16), max: 16, color, size: 1 });
  }
}
function dust(x, n, dir) {
  for (let i = 0; i < n; i++) {
    state.parts.push({ x: x + rand(-3, 3), z: 0.5, vx: (dir || 0) * rand(0.1, 0.5) + rand(-0.4, 0.4), vz: rand(0.1, 0.6), g: 0.01, life: randi(10, 20), max: 20, color: '#c9b98a', size: rand(1, 1.8) });
  }
}
function popup(x, y, text, color) {
  if (state.pops.length > 40) state.pops.shift();
  state.pops.push({ x, y, text, color, life: 40, vy: -0.45 });
}
function ambient() {
  state.ambientT++;
  if (state.ambientT % 10) return;
  const w = state.world;
  const col = w === 0 ? '#dff3ff' : w === 1 ? '#ef7d57' : '#c36bff';
  state.parts.push({ x: rand(0, W), z: rand(20, 80), vx: rand(-0.15, 0.15), vz: w === 1 ? 0.25 : -0.15, g: 0, life: 120, max: 120, color: col, size: 1, amb: true });
}

/* ---------------------------------------------------------------------
   Proyectiles, zonas y ataques enemigos
   --------------------------------------------------------------------- */
function eshot(e, kind, ang, speed, dmg, o) {
  o = o || {};
  const x = e.x + e.face * e.bw * 0.4, z = e.z + e.bh * 0.6;
  state.eprojs.push({
    x, z, vx: Math.cos(ang) * speed, vz: Math.sin(ang) * speed, g: 0, kind, dmg: dmg * e.dmgMul, slow: o.slow || 0, life: 160, t: 0, lob: false
  });
}
function aimAngle(e) {
  const p = state.p;
  const dx = p.x - (e.x + e.face * e.bw * 0.4), dz = (p.z + 7) - (e.z + e.bh * 0.6);
  return Math.atan2(dz, dx);
}
function lob(e, a) {
  const p = state.p;
  const x = e.x + e.face * e.bw * 0.4, z0 = e.z + e.bh * 0.6;
  const T = 50, g = 0.12;
  const tx = clamp(p.x + p.vx * 12, 6, W - 6);
  state.eprojs.push({
    x, z: z0, vx: (tx - x) / T, vz: -z0 / T + 0.5 * g * T, g, kind: a.proj, dmg: a.dmg * e.dmgMul, slow: a.slow || 0, life: 120, t: 0, lob: true, zone: a.zone
  });
}
function spawnZone(z) { state.zones.push(Object.assign({ t: 0, tick: 0 }, z)); }

function shock(e, r, dmg, slow, waves) {
  const p = state.p;
  state.shake = Math.max(state.shake, 5);
  dust(e.x, 10, 1); dust(e.x, 10, -1);
  burst(e.x, 2, '#c9b98a', 8);
  { const f = EFX_SHOCK[e.d.family] || [5, 7]; fxAnim(f[0], f[1], e.x, 0, Math.max(26, r * 2.1), 16, { bottom: true, grow: true }); }
  if (p.z < 8 && Math.abs(p.x - e.x) < r + 4) {
    if (hitPlayer(dmg * e.dmgMul, e.x) && slow) p.slow = slow;
  }
  if (waves) {
    [-1, 1].forEach(d => state.eprojs.push({ x: e.x + d * 6, z: 3, vx: d * 1.7, vz: 0, g: 0, kind: 'wave', dmg: dmg * 0.7 * e.dmgMul, slow: 0, life: 80, t: 0, lob: false, ground: true }));
  }
}

function canUse(e, a) {
  const p = state.p, dist = Math.abs(p.x - e.x);
  switch (a.t) {
    case 'lunge': return dist < 130 && dist > 20;
    case 'stomp': return dist < (a.r || 36) + 16;
    case 'sweep': return dist < (a.range || 24) + 8;
    case 'leap': return dist < 160 && dist > 24;
    case 'spit': case 'lob': case 'bolts': return dist > 40 && dist < 240;
    case 'summon': return aliveCount(a.id) < (a.max || 3);
    case 'spikes': return dist < 200;
    default: return true;
  }
}

function startAbility(e, a, i) {
  e.state = 'tele';
  e.ab = a;
  e.tt = a.t === 'blink' ? 16 : (a.tele || 18);
  e.abT[i] = a.cd * (e.rage ? 0.65 : 1) * rand(0.85, 1.15);
  e.vx = 0;
  e.face = sgn(state.p.x - e.x);
}

function execAbility(e) {
  const a = e.ab, p = state.p;
  const dir = sgn(p.x - e.x);
  e.face = dir;
  e.state = 'move';
  e.sx = 0.85; e.sy = 1.18;
  switch (a.t) {
    case 'lunge': e.state = 'lunge'; e.lt = a.len; e.vx = dir * a.speed; break;
    case 'leap': {
      e.state = 'leap'; e.vz = 4.4; e.vx = clamp((p.x - e.x) / 34, -2.6, 2.6); e.flyer = false; break;
    }
    case 'stomp': shock(e, a.r, a.dmg, a.slow, a.waves); e.state = 'recover'; e.tt = 18; break;
    case 'sweep': {
      fxAnim(7, 0, e.x + dir * 10, e.z + e.bh * 0.45, 26, 12, { flip: dir < 0 });
      if (Math.abs(p.x - e.x) < a.range + 6 && Math.sign(p.x - e.x) === dir && p.z < 14) hitPlayer(a.dmg * e.dmgMul, e.x);
      e.state = 'recover'; e.tt = 14; break;
    }
    case 'spit': eshot(e, a.proj, aimAngle(e), 1.7, a.dmg, a); e.state = 'recover'; e.tt = 14; break;
    case 'lob': {
      const n = a.n || 1;
      for (let i = 0; i < n; i++) setTimeout(() => { if (state && e.alive && mode === 'play') lob(e, a); }, i * 220);
      e.state = 'recover'; e.tt = 16; break;
    }
    case 'bolts': {
      const base = aimAngle(e), n = a.n || 3;
      for (let i = 0; i < n; i++) {
        const off = n === 1 ? 0 : (i / (n - 1) - 0.5) * a.spread;
        eshot(e, a.proj, base + off, 1.6, a.dmg, a);
      }
      e.state = 'recover'; e.tt = 16; break;
    }
    case 'summon': {
      const n = a.n || 2;
      for (let i = 0; i < n; i++) {
        if (aliveCount(a.id) >= (a.max || 4)) break;
        const c = spawnEnemy(a.id, clamp(e.x + (i % 2 ? 1 : -1) * (14 + i * 6), 4, W - 4));
        c.spawnT = 10; c.vz = 2; c.hp = Math.round(c.hp * 0.8); c.maxHp = c.hp;
        burst(c.x, 6, FAMCOL[c.d.family] || '#fff', 8);
        { const sf = EFX_SUMMON[e.d.family] || [4, 6]; fxAnim(sf[0], sf[1], c.x, 0, 28, 18, { bottom: true, grow: true }); }
      }
      e.state = 'recover'; e.tt = 20; break;
    }
    case 'blink': {
      const side = Math.random() < 0.5 ? -1 : 1;
      const bf = EFX_BLINK[e.d.family] || [4, 7];
      burst(e.x, e.z + e.bh / 2, FAMCOL[e.d.family] || '#fff', 10);
      fxAnim(bf[0], bf[1], e.x, e.z + e.bh / 2, 26, 14);
      e.x = clamp(p.x + side * rand(38, 60), 8, W - 8);
      burst(e.x, e.z + e.bh / 2, FAMCOL[e.d.family] || '#fff', 10);
      fxAnim(bf[0], bf[1], e.x, e.z + e.bh / 2, 26, 14, { grow: true });
      e.face = sgn(p.x - e.x);
      e.state = 'recover'; e.tt = 12; break;
    }
    case 'spikes': {
      const dirS = sgn(p.x - e.x);
      for (let i = 0; i < a.n; i++) {
        spawnZone({ kind: 'spike', x: clamp(e.x + dirS * (14 + i * a.gap), 4, W - 4), delay: 18 + i * 7, up: 16, dmg: a.dmg * e.dmgMul, style: a.kind, e });
      }
      e.state = 'recover'; e.tt = 22; break;
    }
    case 'zone': {
      for (let i = 0; i < 3; i++) {
        spawnZone({ kind: 'burst', x: clamp(i === 0 ? p.x : p.x + rand(-70, 70), 14, W - 14), r: 16, delay: 40 + i * 14, up: 14, dmg: 12 * e.dmgMul });
      }
      e.state = 'recover'; e.tt = 18; break;
    }
    default: break;
  }
}

function updateEnemy(e) {
  const p = state.p;
  e.t++;
  if (e.flash > 0) e.flash--;
  if (e.hitCd > 0) e.hitCd--;
  e.sx += (1 - e.sx) * 0.2; e.sy += (1 - e.sy) * 0.2;
  if (e.spawnT > 0) { e.spawnT--; }
  const d = e.d;

  // física vertical
  const flying = e.flyer && e.state !== 'leap';
  if (flying) {
    const target = 7 + Math.sin(e.t * 0.06) * 3;
    e.z += (target - e.z) * 0.1;
    if (e.vz > 0) { e.z += e.vz; e.vz *= 0.85; }
  } else if (e.z > 0 || e.vz > 0) {
    e.vz -= 0.25; e.z += e.vz;
    if (e.z <= 0) {
      e.z = 0;
      if (e.vz < -1) { e.sx = 1.2; e.sy = 0.8; dust(e.x, 3, 0); }
      e.vz = 0;
      if (e.state === 'leap') {
        const a = e.ab || {};
        shock(e, a.r || 40, a.dmg || 14, a.slow, a.waves);
        e.state = 'recover'; e.tt = 24; e.flyer = d.move === 'float';
      }
    }
  }

  if (e.frozen > 0) { e.frozen--; e.vx *= 0.8; e.x = clamp(e.x + e.vx, -20, W + 20); return; }
  if (e.stun > 0) { e.stun--; e.vx *= 0.85; e.x = clamp(e.x + e.vx, -20, W + 20); return; }

  const dx = p.x - e.x, dist = Math.abs(dx), dir = sgn(dx);
  const airborne = e.z > 1;

  switch (e.state) {
    case 'move': {
      e.face = dir;
      let want = 0;
      if (d.keep) { if (dist < d.keep - 12) want = -dir; else if (dist > d.keep + 12) want = dir; }
      else if (dist > 5) want = dir;
      // los que huyen quedan contra el borde: en ese caso se acercan
      if (d.keep && ((e.x < 30 && want < 0) || (e.x > W - 30 && want > 0))) e.pushT = 80;
      if (e.pushT > 0) { e.pushT--; want = dir; }
      // cualquier enemigo pegado a una esquina sale hacia el jugador
      if (!want && ((e.x < 10 && dir > 0) || (e.x > W - 10 && dir < 0)) && dist > 20) want = dir;
      if (d.move === 'hop') {
        if (!airborne) {
          e.vx *= 0.7;
          if (--e.hopT <= 0 && e.spawnT <= 0) { e.vz = 2.7; e.hopT = randi(40, 70); e.sx = 0.85; e.sy = 1.2; e.vx = dir * e.spd * 2.3; }
        }
      } else {
        e.vx += (want * e.spd - e.vx) * 0.15;
      }
      if (d.puddle) { e.pT++; if (e.pT >= d.puddle) { e.pT = 0; spawnZone({ kind: 'pool', x: e.x, w: 18, life: 200, slow: 40, dmg: 0, style: 'mud', owner: 'enemy' }); } }
      // habilidades
      for (let i = 0; i < d.abilities.length; i++) {
        e.abT[i]--;
        if (e.abT[i] <= 0 && e.state === 'move' && e.spawnT <= 0 && canUse(e, d.abilities[i])) startAbility(e, d.abilities[i], i);
        else if (e.abT[i] <= 0 && e.state === 'move') e.abT[i] = 20;
      }
      break;
    }
    case 'tele':
      e.face = e.ab.t === 'lunge' ? e.face : dir;
      e.vx *= 0.7;
      if (e.ab.t === 'blink') e.mark = 0;
      if (--e.tt <= 0) execAbility(e);
      break;
    case 'lunge':
      if (--e.lt <= 0) { e.state = 'recover'; e.tt = 22; e.vx *= 0.3; }
      break;
    case 'leap': break;
    case 'recover':
      e.vx *= 0.8;
      if (--e.tt <= 0) e.state = 'move';
      break;
    default: e.state = 'move';
  }

  e.x = clamp(e.x + e.vx, -20, W + 20);
  if (e.x < 6 && e.spawnT <= 0 && e.state === 'move' && !d.keep) e.x = Math.max(e.x, 0);

  // daño por contacto
  if (e.spawnT <= 0 && e.hitCd <= 0 && e.state !== 'tele' && p.inv <= 0 && p.dash <= 0) {
    const overlapX = Math.abs(p.x - e.x) < e.bw / 2 + 3;
    const overlapZ = p.z < e.z + e.bh * 0.85 && p.z + 14 > e.z;
    if (overlapX && overlapZ) {
      const mul = e.state === 'lunge' ? 1.4 : 0.8;
      if (hitPlayer(d.dps * e.dmgMul * mul, e.x)) e.hitCd = 45;
    }
  }
}

function updateEnemyShots() {
  const p = state.p;
  for (const s of state.eprojs) {
    s.t++; s.life--;
    s.x += s.vx; s.z += s.vz; s.vz -= s.g;
    if (s.x < -10 || s.x > W + 10) s.life = 0;
    if (s.lob) {
      if (s.z <= 0 && s.t > 4) {
        s.life = 0;
        sparks(s.x, 2, PK[s.kind], 8); efxHit(s.kind, s.x, 2);
        if (Math.abs(p.x - s.x) < 11 && p.z < 10 && hitPlayer(s.dmg, s.x) && s.slow) p.slow = s.slow;
        if (s.zone) spawnZone({ kind: 'pool', x: s.x, w: 22, life: 200, slow: 40, dmg: s.kind === 'fire' ? 4 : 0, style: s.kind, owner: 'enemy' });
      }
    } else if (s.ground) {
      if (Math.abs(p.x - s.x) < 5 && p.z < 6 && hitPlayer(s.dmg, s.x - s.vx)) { s.life = 0; efxHit('wave', s.x, 0); }
    } else {
      if (s.z < -2 || s.z > 150) s.life = 0;
      if (Math.abs(p.x - s.x) < 5 && Math.abs((p.z + 7) - s.z) < 9 && hitPlayer(s.dmg, s.x - s.vx)) { s.life = 0; if (s.slow) p.slow = s.slow; sparks(s.x, s.z, PK[s.kind], 6); efxHit(s.kind, s.x, s.z); }
    }
  }
  state.eprojs = state.eprojs.filter(s => s.life > 0);
}

function updateZones() {
  const p = state.p;
  for (const z of state.zones) {
    z.t++;
    if (z.kind === 'spike') {
      if (z.t === z.delay) { dust(z.x, 4, 0); state.shake = Math.max(state.shake, 2); }
      if (z.t >= z.delay && z.t < z.delay + z.up && !z.hit && Math.abs(p.x - z.x) < 7 && p.z < 12) { if (hitPlayer(z.dmg, z.x)) z.hit = true; }
      if (z.t > z.delay + z.up + 10) z.dead = true;
    } else if (z.kind === 'burst') {
      if (z.t === z.delay) { state.shake = Math.max(state.shake, 3); burst(z.x, 6, '#a78bd6', 8); }
      if (z.t >= z.delay && z.t < z.delay + z.up && !z.hit && Math.abs(p.x - z.x) < z.r && p.z < 22) { if (hitPlayer(z.dmg, z.x)) z.hit = true; }
      if (z.t > z.delay + z.up + 6) z.dead = true;
    } else if (z.kind === 'pool') {
      if (z.t > z.life) z.dead = true;
      if (Math.abs(p.x - z.x) < z.w / 2 && p.z < 4) {
        p.slow = Math.max(p.slow, 12);
        if (z.dmg > 0 && ++z.tick >= 30) { z.tick = 0; hitPlayer(z.dmg, z.x); }
      }
    } else if (z.kind === 'fpool') {            // magma del jugador
      if (z.t > z.life) z.dead = true;
      if (++z.tick >= 15) {
        z.tick = 0;
        state.enemies.forEach(e => { if (e.alive && Math.abs(e.x - z.x) < z.w / 2 + e.bw / 2 && e.z < 10) hurtEnemy(e, z.dmg, { kb: 0 }); });
      }
    }
  }
  state.zones = state.zones.filter(z => !z.dead);
}

/* ---------------------------------------------------------------------
   Jugador
   --------------------------------------------------------------------- */
const curSword = () => SWORDS[swordIdx(save.equipped)];
function curDmg() {
  const i = swordIdx(save.equipped);
  let d = swordDmg(i, lvlOf(save.equipped));
  if (state && state.buffs.rage > 0) d *= 1.5;
  return d;
}
function atkCooldown() {
  const sw = curSword();
  return Math.round(sw.cooldown * (state.buffs.haste > 0 ? 0.65 : 1));
}

function tryAttack() {
  const p = state.p;
  if (p.atkCd > 0 || p.dash > 0 || mode !== 'play') return;
  p.swing = 0; p.swingHit = false; p.combo = (p.combo || 0) ^ 1;
  p.atkCd = atkCooldown();
  p.vx += p.face * 0.9;
  p.sx = 1.1; p.sy = 0.92;
}

function swingDamage() {
  const p = state.p, sw = curSword();
  const reach = sw.range;
  const lo = p.face > 0 ? p.x - 3 : p.x - reach, hi = p.face > 0 ? p.x + reach : p.x + 3;
  let hits = 0;
  state.enemies.forEach(e => {
    if (!e.alive) return;
    if (e.x + e.bw / 2 < lo || e.x - e.bw / 2 > hi) return;
    if (p.z > e.z + e.bh || p.z + 20 < e.z) return;
    const crit = Math.random() < 0.12;
    hurtEnemy(e, curDmg(), { dir: p.face, crit, kb: 1.8 });
    const fr = FX_ROW[sw.id];
    if (fr != null) fxAnim(fr, FX_IMPACT[fr], e.x, e.z, crit ? 22 : 16, 10, { bottom: true, grow: true });
    hits++;
  });
  if (hits) { state.hitstop = Math.max(state.hitstop, 3); state.shake = Math.max(state.shake, 2); }
}

function trySkill() {
  const p = state.p;
  if (p.skillCd > 0 || mode !== 'play' || p.dash > 0) return;
  const sw = curSword();
  p.skillCd = sw.skillCooldown;
  p.castT = 14;
  save.stats[sw.id].skills++;
  SKILLS[sw.skill](p, sw);
  markDirty();
}

function switchSword() {
  const owned = SWORDS.filter(s => save.owned[s.id]);
  if (owned.length < 2) { if (state) popup(state.p.x, FLOOR - 30, 'Sin más espadas', '#94b0c2'); return; }
  const i = owned.findIndex(s => s.id === save.equipped);
  save.equipped = owned[(i + 1) % owned.length].id;
  if (state) { state.p.sx = 0.85; state.p.sy = 1.15; popup(state.p.x, FLOOR - 30, curSword().name, curSword().color); }
  markDirty();
}

function upgradeCost() {
  const i = swordIdx(save.equipped), l = lvlOf(save.equipped);
  return l >= MAX_LEVEL ? Infinity : upgradeCostFor(i, l);
}
function upgradeSword(id, useStone) {
  id = id || save.equipped;
  const i = swordIdx(id), l = lvlOf(id);
  if (l >= MAX_LEVEL || !save.owned[id]) return false;
  const c = upgradeCostFor(i, l);
  if (!useStone && save.gold >= c) save.gold -= c;
  else if (save.stones > 0) save.stones--;
  else return false;
  save.levels[id] = l + 1;
  markDirty(); saveNow();
  if (state && mode === 'play') {
    popup(state.p.x, FLOOR - 30, '¡Nivel ' + (l + 1) + '!', '#a7f070');
    burst(state.p.x, 10, '#a7f070', 14);
  }
  return true;
}

let runMode = false;
function setRun(v) {
  runMode = v;
  const b = $('btn-run'); if (b) b.classList.toggle('on', runMode);
}
function updatePlayer() {
  const p = state.p;
  p.t++;
  const left = keys.a || keys.ArrowLeft || touch.left, right = keys.d || keys.ArrowRight || touch.right;
  let ax = 0;
  if (p.dash <= 0 && p.hurt <= 6) { if (left) ax -= 1; if (right) ax += 1; }
  const slowMul = p.slow > 0 ? 0.55 : 1;
  const maxV = (runMode ? 1.5 : 0.9) * slowMul;   // correr = velocidad anterior; caminar es más lento
  if (p.dash <= 0) {
    if (ax) { p.vx += (ax * maxV - p.vx) * 0.22; p.face = ax; }
    else p.vx *= 0.78;
  }
  p.x = clamp(p.x + p.vx, 6, W - 6);
  if (p.slow > 0) p.slow--;

  // salto
  p.wasGround = p.onGround;
  if (p.jumpBuf > 0) p.jumpBuf--;
  if (p.onGround) p.coyote = 6; else if (p.coyote > 0) p.coyote--;
  if (p.jumpBuf > 0 && p.coyote > 0 && p.dash <= 0) {
    p.vz = 4.5; p.onGround = false; p.coyote = 0; p.jumpBuf = 0; p.sx = 0.8; p.sy = 1.25; dust(p.x, 4, 0);
  }
  if (!p.onGround) {
    const hold = keys.w || keys.ArrowUp || keys[' '] || touch.jump;
    p.vz -= (p.vz > 0 && !hold) ? 0.42 : 0.26;
    p.z += p.vz;
    if (p.z <= 0) { p.z = 0; p.vz = 0; p.onGround = true; p.sx = 1.25; p.sy = 0.78; dust(p.x, 6, 0); }
  }
  if (p.onGround && ax && p.t % 9 === 0) dust(p.x - p.face * 3, 1, -p.face);

  // dash
  if (p.dash > 0) {
    p.dash--;
    p.x = clamp(p.x + p.vx, 6, W - 6);
    if (p.t % 2 === 0) state.parts.push({ x: p.x, z: p.z + 6, vx: 0, vz: 0, g: 0, life: 10, max: 10, color: '#dff3ff', size: 2.5 });
    state.enemies.forEach(e => {
      if (e.alive && !p.dashHit.has(e) && Math.abs(e.x - p.x) < e.bw / 2 + 6 && p.z < e.z + e.bh) {
        p.dashHit.add(e);
        hurtEnemy(e, curDmg() * curSword().skillMult, { dir: p.face, kb: 2.5, crit: false });
      }
    });
    if (p.dash === 0) p.vx *= 0.3;
  }

  // ataque
  if (p.atkCd > 0) p.atkCd--;
  if (p.skillCd > 0) p.skillCd--;
  if (p.castT > 0) p.castT--;
  if (p.inv > 0) p.inv--;
  if (p.hurt > 0) p.hurt--;
  if ((keys.j || keys.z || touch.attack) && p.atkCd <= 0) tryAttack();
  if (p.swing >= 0) {
    p.swing++;
    if (p.swing === 5 && !p.swingHit) { p.swingHit = true; swingDamage(); p.vx += p.face * 1.1; }
    if (p.swing > 15) p.swing = -1;
  }
  p.sx += (1 - p.sx) * 0.2; p.sy += (1 - p.sy) * 0.2;
  Object.keys(state.buffs).forEach(k => { if (state.buffs[k] > 0) state.buffs[k]--; });
}

/* ---------------------------------------------------------------------
   Habilidades de espadas
   --------------------------------------------------------------------- */
function drawFxSpr(r, c, x, z, size, opt) {
  const im = IMG['fx_' + r + '_' + c];
  if (!okImg(im)) return false;
  opt = opt || {};
  ctx.save(); ctx.globalAlpha = opt.a == null ? 1 : opt.a;
  ctx.translate(sn(x), sn(FLOOR - z));
  if (opt.flip) ctx.scale(-1, 1);
  ctx.drawImage(im, -size / 2, opt.bottom ? -size : -size / 2, size, size);
  ctx.restore(); return true;
}
function fxAnim(r, c, x, z, size, life, opt) {
  opt = opt || {};
  state.fx.push({ t: 0, update() { return ++this.t < life; }, draw() {
    const k = this.t / life;
    drawFxSpr(r, c, x, z, size * (opt.grow ? 0.6 + 0.5 * k : 1), { a: Math.min(1, (1 - k) * 1.6), bottom: opt.bottom, flip: opt.flip });
  } });
}

function slashFx(x, z, dir, color, life) {
  return { t: 0, life, update() { return ++this.t < this.life; }, draw() {
    const k = this.t / this.life;
    ctx.save(); ctx.globalAlpha = 1 - k; ctx.strokeStyle = color; ctx.lineWidth = 2.2 * (1 - k) + 0.6;
    ctx.beginPath(); ctx.arc(sn(x), sn(FLOOR - z), 12 + k * 6, dir > 0 ? -1.3 : Math.PI - 1.3 + 0.0, dir > 0 ? 1.0 : Math.PI + 1.0);
    ctx.stroke(); ctx.restore();
  } };
}

function enemiesIn(x0, x1) { return state.enemies.filter(e => e.alive && e.x + e.bw / 2 >= Math.min(x0, x1) && e.x - e.bw / 2 <= Math.max(x0, x1)); }

function explosion(x, z, r, dmg, color, opts) {
  state.enemies.forEach(e => {
    if (e.alive && Math.abs(e.x - x) < r + e.bw / 2) hurtEnemy(e, dmg, Object.assign({ dir: sgn(e.x - x), kb: 2, up: 1.2 }, opts));
  });
  burst(x, z, color, 18);
  state.shake = Math.max(state.shake, 4);
  { const f = (opts && opts.fxr) || [5, 8]; fxAnim(f[0], f[1], x, Math.max(0, z - 2), r * 2.4, 14, { bottom: true, grow: true }); }
  state.fx.push({ t: 0, update() { return ++this.t < 12; }, draw() {
    const k = this.t / 12;
    ctx.save(); ctx.globalAlpha = 0.8 * (1 - k); ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(sn(x), sn(FLOOR - z), r * (0.3 + k * 0.8), 0, Math.PI * 2); ctx.fill(); ctx.restore();
  } });
}

const SKILLS = {
  dash(p, sw) {
    p.dash = 14; p.vx = p.face * 5.2; p.dashHit = new Set(); p.inv = Math.max(p.inv, 16);
    state.shake = 3;
  },
  fireball(p, sw) {
    const dmg = curDmg() * sw.skillMult;
    state.pshots.push({ kind: 'fireball', x: p.x + p.face * 8, z: p.z + 8, vx: p.face * 3.2, life: 90, dmg, hit: new Set(), t: 0 });
  },
  storm(p, sw) {
    const dmg = curDmg() * sw.skillMult;
    const targets = state.enemies.filter(e => e.alive && Math.abs(e.x - p.x) < 100).slice(0, 6);
    if (!targets.length) targets.push({ x: p.x + p.face * 40, z: 0, bw: 8, bh: 10, alive: false, fake: true });
    targets.forEach((e, i) => {
      state.fx.push({ t: -i * 5, life: 14, update() {
        this.t++;
        if (this.t === 0) {
          if (!e.fake && e.alive) hurtEnemy(e, dmg, { up: 2.2, kb: 0.8, stun: 30 });
          state.shake = Math.max(state.shake, 3);
          burst(e.x, 6, '#73eff7', 8);
        }
        return this.t < this.life;
      }, draw() {
        if (this.t < 0) return;
        const k = this.t / this.life;
        if (drawFxSpr(6, 3, e.x, 0, 48, { a: 1 - k, bottom: true })) { drawFxSpr(6, 8, e.x, 0, 22, { a: 1 - k, bottom: true }); return; }
        ctx.save(); ctx.globalAlpha = 1 - k; ctx.strokeStyle = '#e8fbff'; ctx.lineWidth = 2;
        ctx.beginPath(); let x = e.x, y = 0; ctx.moveTo(sn(x), 0);
        const seed = e.x * 7 + this.t;
        for (let s = 1; s <= 8; s++) { y = FLOOR * s / 8; x = e.x + Math.sin(seed + s * 2.3) * 4; ctx.lineTo(sn(x), sn(y)); }
        ctx.stroke(); ctx.lineWidth = 5; ctx.globalAlpha = 0.25 * (1 - k); ctx.strokeStyle = '#41a6f6'; ctx.stroke(); ctx.restore();
      } });
    });
  },
  void(p, sw) {
    const dmg = curDmg() * sw.skillMult / 9, cx = clamp(p.x + p.face * 55, 20, W - 20);
    state.fx.push({ t: 0, update() {
      this.t++;
      state.enemies.forEach(e => {
        if (!e.alive || Math.abs(e.x - cx) > 80) return;
        e.x += clamp((cx - e.x) * 0.06, -1.6, 1.6);
        if (this.t % 10 === 0 && Math.abs(e.x - cx) < 40) hurtEnemy(e, dmg, { kb: 0, pierce: true });
      });
      if (this.t % 4 === 0) { const a = rand(0, 6.28); state.parts.push({ x: cx + Math.cos(a) * 30, z: 18 + Math.sin(a) * 14, vx: -Math.cos(a) * 1.2, vz: -Math.sin(a) * 0.8, g: 0, life: 20, max: 20, color: '#a78bd6', size: 1.6 }); }
      return this.t < 90;
    }, draw() {
      const r = 8 + Math.sin(this.t * 0.3) * 1.5, k = Math.min(1, this.t / 10) * Math.min(1, (90 - this.t) / 10);
      if (drawFxSpr(4, 6, cx, 18, (r + 14) * 2.6, { a: k })) return;
      ctx.save(); ctx.globalAlpha = k; ctx.fillStyle = '#2a1a4a'; ctx.beginPath(); ctx.arc(sn(cx), sn(FLOOR - 18), r + 4, 0, 6.3); ctx.fill();
      ctx.fillStyle = '#a78bd6'; ctx.globalAlpha = 0.6 * k; ctx.beginPath(); ctx.arc(sn(cx), sn(FLOOR - 18), r + 7, 0, 6.3); ctx.fill();
      ctx.globalAlpha = k; ctx.fillStyle = '#0d0e15'; ctx.beginPath(); ctx.arc(sn(cx), sn(FLOOR - 18), r, 0, 6.3); ctx.fill(); ctx.restore();
    } });
  },
  meteor(p, sw) {
    const dmg = curDmg() * sw.skillMult;
    for (let i = 0; i < 8; i++) {
      const tx = clamp(p.x + p.face * (24 + i * 14) + rand(-8, 8), 8, W - 8);
      state.fx.push({ t: -i * 8, update() {
        this.t++;
        if (this.t === 18) explosion(tx, 4, 18, dmg, '#a78bd6', { fxr: [8, 6] });
        return this.t < 20;
      }, draw() {
        if (this.t < 0 || this.t >= 18) return;
        const k = this.t / 18, y = -10 + (FLOOR - 4 + 10) * k, x = tx - 20 * (1 - k);
        ctx.save(); ctx.fillStyle = '#ffffff'; ctx.fillRect(sn(x) - 1, sn(y) - 1, 3, 3);
        ctx.fillStyle = '#7a6bd6'; ctx.globalAlpha = 0.7; ctx.fillRect(sn(x) - 3, sn(y) - 3, 3, 3); ctx.fillRect(sn(x) - 7, sn(y) - 6, 3, 3); ctx.restore();
      } });
    }
  },
  nova(p, sw) {
    const dmg = curDmg() * sw.skillMult, cx = p.x;
    healPlayer(10);
    const hit = new Set();
    state.fx.push({ t: 0, update() {
      this.t++;
      const r = this.t * 5;
      state.enemies.forEach(e => { if (e.alive && !hit.has(e) && Math.abs(e.x - cx) < r) { hit.add(e); hurtEnemy(e, dmg, { dir: sgn(e.x - cx), kb: 3.2, up: 1.5 }); } });
      return this.t < 18;
    }, draw() {
      const k = this.t / 18, r = this.t * 5;
      if (drawFxSpr(9, 6, cx, 8, Math.max(8, r * 2), { a: 1 - k }) ) { drawFxSpr(9, 3, cx, 14, 20 * (1 - k * 0.5), { a: 1 - k }); return; }
      ctx.save(); ctx.globalAlpha = 1 - k; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.ellipse(sn(cx), sn(FLOOR - 8), r, r * 0.45, 0, 0, 6.3); ctx.stroke();
      ctx.strokeStyle = '#fff4c2'; ctx.lineWidth = 6; ctx.globalAlpha = 0.3 * (1 - k); ctx.stroke(); ctx.restore();
    } });
  },
  beam(p, sw) {
    const dmg = curDmg() * sw.skillMult, dir = p.face, ox = p.x + dir * 8;
    state.fx.push({ t: 0, hit: new Set(), update() {
      this.t++;
      if (this.t === 12 || this.t === 22) {
        const x1 = dir > 0 ? W + 10 : -10;
        enemiesIn(ox, x1).forEach(e => { if (e.z < 30) hurtEnemy(e, dmg * (this.t === 12 ? 0.6 : 0.4), { dir, kb: 0.5, stun: 50, pierce: true }); });
        state.shake = Math.max(state.shake, 4);
      }
      return this.t < 30;
    }, draw() {
      if (this.t < 14) drawFxSpr(9, 3, ox, 9, 18 + this.t, { a: 1 - this.t / 16 });
      if (this.t < 6) { ctx.save(); ctx.fillStyle = '#fff4c2'; ctx.globalAlpha = this.t / 6; ctx.beginPath(); ctx.arc(sn(ox), sn(FLOOR - 9), 4 + this.t / 2, 0, 6.3); ctx.fill(); ctx.restore(); return; }
      const k = (this.t - 6) / 24, h = (this.t < 12 ? 2 : 12) * (1 - k * 0.6);
      const x0 = dir > 0 ? ox : 0, w = dir > 0 ? W - ox : ox;
      ctx.save(); ctx.globalAlpha = this.t < 12 ? 0.6 : 0.95 - k * 0.5;
      ctx.fillStyle = '#ffcd75'; ctx.fillRect(x0, sn(FLOOR - 9 - h / 2) - 1, w, h + 2);
      ctx.fillStyle = '#fff4c2'; ctx.fillRect(x0, sn(FLOOR - 9 - h / 4), w, h / 2);
      ctx.restore();
    } });
  },
  dragon(p, sw) {
    const dmg = curDmg() * sw.skillMult;
    state.pshots.push({ kind: 'dragon', x: p.x + p.face * 6, z: p.z + 10, vx: p.face * 4.2, life: 90, dmg, hit: new Set(), t: 0, trail: [] });
  },
  frost(p, sw) {
    const dmg = curDmg() * sw.skillMult, cx = p.x;
    state.enemies.forEach(e => {
      if (e.alive && Math.abs(e.x - cx) < 75) { hurtEnemy(e, dmg, { kb: 0, pierce: true }); if (e.alive && !e.boss) e.frozen = 110; else if (e.alive) e.stun = 0; }
    });
    state.fx.push({ t: 0, update() { this.t++; for (let i = 0; i < 2; i++) state.parts.push({ x: cx + rand(-70, 70), z: rand(2, 30), vx: rand(-0.3, 0.3), vz: rand(-0.2, 0.5), g: 0, life: 24, max: 24, color: i ? '#dff3ff' : '#73eff7', size: 1.8 }); return this.t < 16; },
      draw() { const k = this.t / 16; [-52, -26, 0, 26, 52].forEach((o, i) => drawFxSpr(3, i % 2 ? 3 : 8, cx + o, 0, 30 + (i % 3) * 6, { a: Math.min(1, (1 - k) * 1.8), bottom: true })); ctx.save(); ctx.globalAlpha = 0.45 * (1 - k); ctx.fillStyle = '#c9ecf8'; ctx.beginPath(); ctx.ellipse(sn(cx), sn(FLOOR - 4), 75 * (0.4 + k * 0.6), 12, 0, 0, 6.3); ctx.fill(); ctx.restore(); } });
    state.shake = 3;
  },
  quake(p, sw) {
    const dmg = curDmg() * sw.skillMult, dir = p.face;
    for (let i = 0; i < 7; i++) {
      const x = clamp(p.x + dir * (16 + i * 15), 6, W - 6);
      state.fx.push({ t: -i * 4, update() {
        this.t++;
        if (this.t === 0) {
          state.enemies.forEach(e => { if (e.alive && Math.abs(e.x - x) < 10 + e.bw / 2) hurtEnemy(e, dmg / 2.2, { up: 3, kb: 0.8, pierce: true }); });
          burst(x, 4, '#ef7d57', 8); state.shake = Math.max(state.shake, 3);
          state.zones.push({ kind: 'fpool', t: 0, tick: 0, x, w: 16, life: 120, dmg: dmg * 0.08, style: 'magma' });
        }
        return this.t < 16;
      }, draw() {
        if (this.t < 0) return;
        const k = this.t / 16, h = 20 * Math.sin(k * Math.PI);
        if (drawFxSpr(5, 6, x, 0, 12 + 18 * Math.sin(k * Math.PI), { a: 1 - k * 0.6, bottom: true })) return;
        ctx.save(); ctx.fillStyle = '#ef7d57'; ctx.fillRect(sn(x) - 4, sn(FLOOR - h), 8, h);
        ctx.fillStyle = '#ffcd75'; ctx.fillRect(sn(x) - 2, sn(FLOOR - h), 4, h); ctx.restore();
      } });
    }
  }
};

function updateShots() {
  for (const s of state.pshots) {
    s.t++; s.life--; s.x += s.vx;
    if (s.kind === 'dragon') {
      s.z = 10 + Math.sin(s.t * 0.3) * 5;
      s.trail.unshift({ x: s.x, z: s.z }); if (s.trail.length > 14) s.trail.pop();
      state.enemies.forEach(e => {
        if (e.alive && !s.hit.has(e) && Math.abs(e.x - s.x) < e.bw / 2 + 5) { s.hit.add(e); hurtEnemy(e, s.dmg, { dir: sgn(s.vx), kb: 2, up: 1 }); }
      });
      if (s.t % 2 === 0) state.parts.push({ x: s.x, z: s.z, vx: 0, vz: 0, g: 0, life: 14, max: 14, color: '#73eff7', size: 2 });
      if (s.x < -20 || s.x > W + 20) s.life = 0;
    } else if (s.kind === 'fireball') {
      if (s.t % 2 === 0) state.parts.push({ x: s.x - Math.sign(s.vx) * 4, z: s.z + rand(-2, 2), vx: 0, vz: 0.2, g: 0, life: 12, max: 12, color: '#ffcd75', size: 2 });
      const hitE = state.enemies.find(e => e.alive && Math.abs(e.x - s.x) < e.bw / 2 + 5 && s.z < e.z + e.bh + 4);
      if (hitE || s.x < -10 || s.x > W + 10 || s.life <= 0) {
        s.life = 0;
        if (hitE || s.life <= 0) explosion(s.x, 6, 26, s.dmg, '#ef7d57');
      }
    }
  }
  state.pshots = state.pshots.filter(s => s.life > 0);
}

/* ---------------------------------------------------------------------
   Actualización general
   --------------------------------------------------------------------- */
function update() {
  state.t++;
  if (state.shake > 0) state.shake *= 0.85;
  if (state.flash > 0) state.flash--;
  if (state.hitstop > 0) { state.hitstop--; return; }
  updatePhase();
  if (mode === 'play' || mode === 'dead') {
    if (mode === 'play') updatePlayer();
    state.enemies.forEach(updateEnemy);
    state.enemies = state.enemies.filter(e => e.alive);
    updateEnemyShots();
    updateZones();
    updateShots();
    updatePickups();
    updateSpawner();
  }
  state.fx = state.fx.filter(f => f.update());
  state.ghosts.forEach(g => g.t++);
  state.ghosts = state.ghosts.filter(g => g.t < g.life);
  for (const q of state.parts) { q.life--; q.x += q.vx; q.z += q.vz; q.vz -= q.g; if (q.z < 0) { q.z = 0; q.vz = 0; q.vx *= 0.8; } }
  state.parts = state.parts.filter(q => q.life > 0);
  for (const q of state.pops) { q.life--; q.y += q.vy; }
  state.pops = state.pops.filter(q => q.life > 0);
  ambient();
}

/* ---------------------------------------------------------------------
   Dibujo
   --------------------------------------------------------------------- */
function drawShadow(x, w, z) {
  const k = clamp(1 - z / 60, 0.4, 1);
  ctx.save(); ctx.globalAlpha = 0.35 * k; ctx.fillStyle = '#0d0e15';
  ctx.beginPath(); ctx.ellipse(sn(x), sn(FLOOR + 0.5), w * 0.5 * k, 1.8 * k, 0, 0, 6.3); ctx.fill(); ctx.restore();
}

function drawBackground() {
  const w = worldOf(state);
  const bg = IMG[w.bg];
  if (okImg(bg)) ctx.drawImage(bg, 0, 0, W, H);
  else { ctx.fillStyle = '#1a1c2c'; ctx.fillRect(0, 0, W, H); }
  if (w.tint) {
    ctx.save(); ctx.globalAlpha = 0.3; ctx.fillStyle = w.tint; ctx.globalCompositeOperation = 'multiply'; ctx.fillRect(0, 0, W, H); ctx.restore();
  }
}

/* ---------- animación del héroe ---------- */
const HERO_STEP = ['heroWalk1', 'heroIdle', 'heroWalk2', 'heroIdle'];
const easeOut = k => 1 - Math.pow(1 - k, 2.2);
const easeIn = k => k * k;
const lerp = (a, b, k) => a + (b - a) * k;
/* claves [t, manoX, manoY, rotEspada] con interpolación entre ellas */
const KEYS_A = [[0, 3.5, -7, -0.25], [4, 1.0, -11.0, -2.0], [9, 5.6, -6.2, 1.0], [15, 3.6, -7, -0.25]];
const KEYS_B = [[0, 3.5, -7, -0.25], [4, 4.2, -5.0, 1.25], [9, 5.0, -11.5, -1.95], [15, 3.6, -7, -0.25]];
function sampleKeys(keys, t) {
  for (let i = 0; i < keys.length - 1; i++) {
    const a = keys[i], b = keys[i + 1];
    if (t <= b[0]) {
      let k = (t - a[0]) / (b[0] - a[0]);
      k = i === 1 ? easeOut(k) : i === 0 ? easeIn(k) : k * k * (3 - 2 * k);
      return { x: lerp(a[1], b[1], k), y: lerp(a[2], b[2], k), r: lerp(a[3], b[3], k) };
    }
  }
  const l = keys[keys.length - 1];
  return { x: l[1], y: l[2], r: l[3] };
}

function heroPose(p) {
  const pose = { frame: 'hs_0_0', dx: 0, dy: 0, lean: 0, sx: 1, sy: 1, hx: 3.5, hy: -7, rot: -0.25 };
  const moving = Math.abs(p.vx) > 0.3;
  const breath = Math.sin(p.t * 0.07);
  if (mode === 'dead') { pose.frame = 'hs_5_5'; pose.noSword = true; return pose; }
  if (p.hurt > 6) { pose.frame = 'hs_5_2'; pose.rot = 0.4; }
  else if (p.dash > 0) { pose.frame = 'hs_4_4'; pose.rot = 0.9; pose.sx = 1.05; }
  else if (p.swing >= 0) {
    const s = p.swing, sk = sampleKeys(p.combo ? KEYS_B : KEYS_A, s);
    pose.rot = sk.r;
    const i = s < 3 ? 0 : s < 5 ? 1 : s < 7 ? 2 : s < 9 ? 3 : s < 12 ? 4 : 5;
    pose.frame = p.combo ? 'hs_4_' + Math.min(i, 4) : 'hs_2_' + i;
  } else if (p.castT > 0) { pose.frame = 'hs_2_1'; pose.rot = -1.15; }
  else if (!p.onGround) { pose.frame = p.vz > 1.2 ? 'hw_2_1' : p.vz > 0.3 ? 'hw_2_2' : p.vz > -0.8 ? 'hw_2_3' : 'hw_2_4'; pose.rot = p.vz > 0 ? -0.8 : -0.05; }
  else if (moving) {
    const run = Math.abs(p.vx) > 1.1;
    pose.frame = run ? 'hw_1_' + (Math.floor(p.step * 0.45) % 8) : 'hw_0_' + (Math.floor(p.step * 0.6) % 8);
    pose.rot = run ? -0.5 + Math.sin(p.step * 0.8) * 0.1 : -0.25 + Math.sin(p.step * 0.75) * 0.1;
  } else {
    pose.frame = 'hs_0_' + (Math.floor(p.t / 10) % 6);
    pose.sy = 1 + breath * 0.008; pose.rot = -0.25 + breath * 0.04;
  }
  const hh = HERO_HAND[pose.frame];
  if (hh) { pose.hx = hh[0] / 4; pose.hy = hh[1] / 4; }
  return pose;
}

/* Rotación "RotSprite": se amplía x3 sin suavizar, se gira y se reduce sin suavizar.
   Así las espadas y brazos girados conservan píxeles nítidos y a la misma escala (64x64). */
const ROT_STEP = Math.PI / 36;           // 5 grados
const rotCache = new Map();
function rotSprite(img, key, angle, pvx, pvy, work, f) {
  f = f || 1;
  const step = Math.round(angle / ROT_STEP);
  const ck = key + '|' + step + '|' + f;
  let c = rotCache.get(ck);
  if (c) return c;
  const SS = 3, iw = img.naturalWidth, ih = img.naturalHeight;
  const big = document.createElement('canvas');
  big.width = big.height = work * SS;
  const g = big.getContext('2d');
  g.imageSmoothingEnabled = false;
  g.translate(work * SS / 2, work * SS / 2);
  g.rotate(step * ROT_STEP);
  g.drawImage(img, -pvx * iw * SS * f, -pvy * ih * SS * f, iw * SS * f, ih * SS * f);
  c = document.createElement('canvas');
  c.width = c.height = work;
  const o = c.getContext('2d');
  o.imageSmoothingEnabled = false;
  o.drawImage(big, 0, 0, work, work);
  rotCache.set(ck, c);
  return c;
}
/* dibuja un sprite girado con su pivote en (x,y) (unidades lógicas) */
function drawRot(img, key, angle, pvx, pvy, work, x, y, f) {
  const c = rotSprite(img, key, angle, pvx, pvy, work, f);
  const s = work / SCALE;
  ctx.drawImage(c, sn(x) - s / 2, sn(y) - s / 2, s, s);
}

const SWORD_SCALE = 0.50;                // el sprite es 64x64; en mano se dibuja al 50%
const ARM_L1 = 2.4, ARM_L2 = 2.6;        // manga y antebrazo+puño (tamaño real del sprite del héroe)
const ARM_S = { x: 1.9, y: -9.3 };
function clampHand(hx, hy) {
  const dx = hx - ARM_S.x, dy = hy - ARM_S.y, d = Math.hypot(dx, dy), m = ARM_L1 + ARM_L2 - 0.1;
  return d > m ? { x: ARM_S.x + dx / d * m, y: ARM_S.y + dy / d * m } : { x: hx, y: hy };
}
function drawArm(hx, hy, behind) {
  const S = ARM_S;
  let dx = hx - S.x, dy = hy - S.y, d = Math.hypot(dx, dy);
  const dm = ARM_L1 + ARM_L2 - 0.1;
  if (d > dm) { hx = S.x + dx / d * dm; hy = S.y + dy / d * dm; dx = hx - S.x; dy = hy - S.y; d = dm; }
  d = Math.max(d, 1.2);
  const a = (d * d + ARM_L1 * ARM_L1 - ARM_L2 * ARM_L2) / (2 * d), h = Math.sqrt(Math.max(0, ARM_L1 * ARM_L1 - a * a));
  const ux = dx / d, uy = dy / d;
  let ex = S.x + ux * a - uy * h, ey = S.y + uy * a + ux * h;
  const ex2 = S.x + ux * a + uy * h, ey2 = S.y + uy * a - ux * h;
  if (ey2 > ey) { ex = ex2; ey = ey2; }
  const up = IMG.heroArmUp, fo = IMG.heroArmFore;
  if (!okImg(up) || !okImg(fo)) return;
  // los sprites apuntan hacia abajo (+y): se giran para que apunten de un punto al siguiente
  drawRot(up, 'up', Math.atan2(ey - S.y, ex - S.x) - Math.PI / 2, 0.5, 0.5, 64, S.x, S.y);
  drawRot(fo, 'fo', Math.atan2(hy - ey, hx - ex) - Math.PI / 2, 0.5, 0.5, 64, ex, ey);
}

function drawHero() {
  const p = state.p;
  if (p.onGround && Math.abs(p.vx) > 0.3) p.step += Math.abs(p.vx) * 0.5; else if (p.onGround) p.step = Math.round(p.step / 2) * 2 % 4;
  const pose = heroPose(p);
  const img = IMG[pose.frame];
  const x = sn(p.x), y = sn(FLOOR - p.z);
  drawShadow(p.x, 12, p.z);
  const bw = Math.round(64 * p.sx * pose.sx) / SCALE, bh = Math.round(64 * p.sy * pose.sy) / SCALE;
  if (p.dash > 0 && okImg(img)) {
    for (let i = 1; i <= 3; i++) {
      ctx.save(); ctx.globalAlpha = 0.28 / i; ctx.translate(x - p.face * i * 5, y); ctx.scale(p.face, 1);
      ctx.drawImage(getTint(img, '#bfe3ff'), -bw / 2, -bh, bw, bh); ctx.restore();
    }
  }
  if (p.inv > 0 && Math.floor(p.inv / 3) % 2 === 0 && p.hurt <= 0) ctx.globalAlpha = 0.55;
  ctx.save();
  ctx.translate(sn(x + p.face * pose.dx), sn(y + pose.dy));
  ctx.scale(p.face, 1);
  // inclinación: desplaza la cabeza sin girar el sprite (mantiene los píxeles nítidos)
  const lean = 0;
  if (okImg(img)) {
    ctx.drawImage(img, 0, 0, 64, 64, -bw / 2, -bh, bw, bh);
    if (p.hurt > 0) { ctx.globalAlpha = 0.5; ctx.drawImage(getTint(img, '#ff4040'), -bw / 2, -bh, bw, bh); ctx.globalAlpha = 1; }
  }
  const hx = pose.hx, hy = pose.hy;
  const sw = curSword(), si = IMG[sw.sprite];
  if (okImg(si) && !pose.noSword) {
    const pv = (typeof SWORD_PIV !== 'undefined' && SWORD_PIV[sw.sprite]) || { px: 0.28, py: 0.75 };
    drawRot(si, sw.sprite, pose.rot, pv.px, pv.py, 128, hx, hy, SWORD_SCALE);
    // el puño se redibuja encima de la empuñadura para que la espada parezca agarrada
    if (okImg(img)) {
      const cx = 32 + hx * 4, cy = 64 + hy * 4, r = 5, k = bw * SCALE / 64;
      ctx.drawImage(img, cx - r, cy - r, 2 * r, 2 * r, -bw / 2 + (cx - r) * k / SCALE, -bh + (cy - r) * k / SCALE, 2 * r * k / SCALE, 2 * r * k / SCALE);
    }
  }
  if (p.swing >= 4 && p.swing < 11) {
    const k = (p.swing - 4) / 6, A = p.combo ? [1.0, -2.4] : [-2.5, 0.5];
    const head = lerp(A[0], A[1], k), tail = lerp(A[0], A[1], Math.max(0, k - 0.55));
    const fr = FX_ROW[sw.id], fl = FX_SLASH[fr], fim = fl && IMG['fx_' + fr + '_' + fl[Math.min(fl.length - 1, Math.floor(k * fl.length))]];
    if (okImg(fim)) {
      ctx.save(); ctx.globalAlpha = 1 - k * 0.6; ctx.translate(7, -8); if (p.combo) ctx.scale(1, -1);
      ctx.drawImage(fim, -12, -12, 24, 24); ctx.restore();
    } else {
    ctx.save(); ctx.globalAlpha = 0.75 * (1 - k * 0.7); ctx.strokeStyle = sw.color; ctx.lineWidth = 2.6 * (1 - k * 0.5);
    ctx.beginPath(); ctx.arc(2.5, -7.5, 8.5, tail, head, A[1] < A[0]); ctx.stroke();
    ctx.globalAlpha *= 0.45; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 0.9; ctx.beginPath(); ctx.arc(2.5, -7.5, 7.5, tail, head, A[1] < A[0]); ctx.stroke(); ctx.restore();
    }
  }
  ctx.restore();
  ctx.globalAlpha = 1;
}

function enemyFrame(e) {
  if (!e.d.frames) return 0;
  if (e.state === 'tele') return 2;
  if (e.state === 'leap') return 2;
  if (e.state === 'lunge') return 1;
  if (e.state === 'recover') return e.tt > 7 ? 3 : 0;
  if (Math.abs(e.vx) > 0.12 && Math.floor(e.t / 9) % 2) return 1;
  return 0;
}
function drawEnemy(e) {
  const fi = enemyFrame(e);
  let img = IMG['enemy_' + e.id + (fi ? '_f' + fi : '')];
  if (!okImg(img)) img = IMG['enemy_' + e.id];
  const x = sn(e.x), y = sn(FLOOR - e.z);
  drawShadow(e.x, e.bw, e.z);
  if (!okImg(img)) { ctx.fillStyle = '#c36bff'; ctx.fillRect(x - 4, y - 10, 8, 10); return; }
  const grow = e.spawnT > 0 ? 1 - e.spawnT / 24 : 1;
  const bob = e.flyer ? 0 : Math.sin((e.t + e.id.length * 5) * 0.09) * 0.25;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale((e.face < 0 ? -1 : 1) * e.sx * (e.state === 'tele' ? 1 + Math.sin(e.t * 1.2) * 0.04 : 1), e.sy * (1 + bob * 0.04));
  ctx.globalAlpha = Math.max(0.2, grow);
  ctx.drawImage(img, -e.size / 2, -e.size, e.size, e.size);
  ctx.globalAlpha = 1;
  if (e.flash > 0) { ctx.globalAlpha = 0.75; ctx.drawImage(getTint(img, '#ffffff'), -e.size / 2, -e.size, e.size, e.size); }
  else if (e.frozen > 0) { ctx.globalAlpha = 0.55; ctx.drawImage(getTint(img, '#73eff7'), -e.size / 2, -e.size, e.size, e.size); }
  else if (e.rage) { ctx.globalAlpha = 0.18 + 0.12 * Math.sin(e.t * 0.3); ctx.drawImage(getTint(img, '#ff2030'), -e.size / 2, -e.size, e.size, e.size); }
  else if (e.state === 'tele' && Math.floor(e.t / 3) % 2 === 0) { ctx.globalAlpha = 0.45; ctx.drawImage(getTint(img, '#ffe08a'), -e.size / 2, -e.size, e.size, e.size); }
  ctx.restore();
  // aviso de ataque
  if (e.state === 'tele') {
    ctx.save(); ctx.fillStyle = '#ff4a4a'; ctx.font = 'bold 9px "Courier New", monospace'; ctx.textAlign = 'center';
    ctx.fillText('!', x, sn(y - e.bh - 3 - Math.abs(Math.sin(e.t * 0.3)) * 2)); ctx.restore();
    if (e.ab && (e.ab.t === 'stomp' || e.ab.t === 'leap')) {
      ctx.save(); ctx.strokeStyle = 'rgba(255,74,74,.6)'; ctx.lineWidth = 0.8; ctx.setLineDash([2, 2]);
      ctx.beginPath(); ctx.ellipse(x, sn(FLOOR), e.ab.r || 40, 4, 0, 0, 6.3); ctx.stroke(); ctx.restore();
    }
  }
  // barra de vida de enemigos comunes
  if (!e.boss && e.hp < e.maxHp) {
    const w = e.tier === 'm' ? 16 : 11;
    ctx.fillStyle = '#1a1c2c'; ctx.fillRect(x - w / 2 - 0.5, y - e.bh - 5.5, w + 1, 2.4);
    ctx.fillStyle = '#e43b44'; ctx.fillRect(x - w / 2, y - e.bh - 5, w * Math.max(0, e.hp / e.maxHp), 1.4);
  }
}

function drawZone(z) {
  ctx.save();
  if (z.kind === 'spike') {
    const col = z.style === 'ice' ? '#73eff7' : z.style === 'bone' ? '#efe3bd' : '#8a6a4a';
    if (z.t < z.delay) {
      ctx.globalAlpha = 0.4 + 0.3 * Math.sin(z.t * 0.6); ctx.fillStyle = '#ff4a4a'; ctx.fillRect(sn(z.x) - 3, FLOOR - 1, 6, 2);
    } else {
      const k = Math.min(1, (z.t - z.delay) / 5), fade = z.t > z.delay + z.up ? 1 - (z.t - z.delay - z.up) / 10 : 1;
      const h = 16 * k * Math.max(0, fade);
      const sc = z.style === 'ice' ? [0, 7] : z.style === 'bone' ? [1, 5] : null;
      if (sc && IMG['fx_' + sc[0] + '_' + sc[1]]) { drawFxSpr(sc[0], sc[1], z.x, 0, 30 * Math.max(0.15, k), { a: Math.max(0, fade), bottom: true }); ctx.restore(); return; }
      ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(sn(z.x) - 4, FLOOR); ctx.lineTo(sn(z.x), FLOOR - h); ctx.lineTo(sn(z.x) + 4, FLOOR); ctx.fill();
      ctx.fillStyle = '#ffffff'; ctx.globalAlpha = 0.5; ctx.beginPath(); ctx.moveTo(sn(z.x) - 1, FLOOR); ctx.lineTo(sn(z.x), FLOOR - h); ctx.lineTo(sn(z.x) + 1, FLOOR); ctx.fill();
    }
  } else if (z.kind === 'burst') {
    if (z.t < z.delay) {
      ctx.globalAlpha = 0.25 + 0.2 * Math.sin(z.t * 0.5); ctx.fillStyle = '#7a4ad6';
      ctx.beginPath(); ctx.ellipse(sn(z.x), FLOOR, z.r, 4, 0, 0, 6.3); ctx.fill();
      ctx.globalAlpha = 0.9; ctx.strokeStyle = '#c36bff'; ctx.lineWidth = 0.6; ctx.stroke();
    } else {
      const k = (z.t - z.delay) / (z.up + 6);
      if (IMG.fx_4_8 && drawFxSpr(4, 8, z.x, 0, 46 * Math.min(1, 0.3 + k * 2), { a: Math.max(0, 1 - k), bottom: true })) { ctx.restore(); return; }
      ctx.globalAlpha = Math.max(0, 1 - k); ctx.fillStyle = '#a78bd6'; ctx.fillRect(sn(z.x) - z.r * 0.7, FLOOR - 40 * Math.min(1, k * 3), z.r * 1.4, 40 * Math.min(1, k * 3));
      ctx.fillStyle = '#ffffff'; ctx.fillRect(sn(z.x) - 2, FLOOR - 40 * Math.min(1, k * 3), 4, 40 * Math.min(1, k * 3));
    }
  } else if (z.kind === 'pool' || z.kind === 'fpool') {
    const col = PK[z.style] || (z.style === 'magma' ? '#ef7d57' : '#8a5a30');
    const fade = Math.min(1, (z.life - z.t) / 30);
    ctx.globalAlpha = 0.65 * fade; ctx.fillStyle = col; ctx.beginPath(); ctx.ellipse(sn(z.x), FLOOR + 0.5, z.w / 2, 2.4, 0, 0, 6.3); ctx.fill();
    if (z.kind === 'fpool') { ctx.globalAlpha = 0.9 * fade; ctx.fillStyle = '#ffcd75'; ctx.fillRect(sn(z.x) - 3 + Math.sin(z.t * 0.3) * 2, FLOOR - 1, 2, 2); }
  }
  ctx.restore();
}

function drawPickup(k) {
  const bob = Math.sin(k.t * 0.12) * 1.2;
  const x = sn(k.x), y = sn(FLOOR - k.z - (k.z < 1 ? bob * 0.3 : 0));
  if (k.type === 'heart') {
    const im = IMG.heart;
    drawShadow(k.x, 8, k.z);
    if (okImg(im)) ctx.drawImage(im, x - 4, y - 8 + bob, 8, 8);
  } else {
    const c = CHESTS[k.kind], im = IMG[c.sprite];
    drawShadow(k.x, 14, k.z);
    if (okImg(im)) ctx.drawImage(im, x - 8, y - 15, 16, 16);
    if (k.life < 200 && k.life % 20 < 10) return;
    ctx.save(); ctx.globalAlpha = 0.5 + 0.4 * Math.sin(k.t * 0.15); ctx.fillStyle = c.color; ctx.fillRect(x - 1, y - 19 + bob, 2, 2); ctx.restore();
  }
}

function drawEnemyShot(s) {
  const x = sn(s.x), y = sn(FLOOR - s.z), c = PK[s.kind] || '#fff';
  ctx.save();
  const pf = EFX_PROJ[s.kind], pim = pf && IMG['fx_' + pf[0] + '_' + pf[1]];
  if (s.kind !== 'wave' && okImg(pim)) {
    const ang = Math.atan2(-s.vz, Math.abs(s.vx) || 0.01);
    ctx.globalAlpha = 0.3; ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y, 4, 0, 6.3); ctx.fill(); ctx.globalAlpha = 1;
    ctx.translate(x, y); ctx.scale(s.vx < 0 ? -1 : 1, 1); ctx.rotate(pf[0] === 9 ? s.t * 0.2 : ang);
    ctx.drawImage(pim, -7, -7, 14, 14);
  } else if (s.kind === 'wave') {
    ctx.fillStyle = c; ctx.fillRect(x - 3, FLOOR - 4, 6, 4); ctx.fillStyle = '#e0c8a0'; ctx.fillRect(x - 2, FLOOR - 5, 3, 2);
  } else {
    ctx.globalAlpha = 0.35; ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y, 5, 0, 6.3); ctx.fill();
    ctx.globalAlpha = 1; ctx.beginPath(); ctx.arc(x, y, 3, 0, 6.3); ctx.fillStyle = c; ctx.fill();
    ctx.fillStyle = '#ffffff'; ctx.fillRect(x - 1, y - 1, 1.5, 1.5);
  }
  ctx.restore();
}

function drawPlayerShot(s) {
  const x = sn(s.x), y = sn(FLOOR - s.z);
  if (s.kind === 'fireball') {
    const im = IMG.fireball;
    if (okImg(im)) { ctx.save(); ctx.translate(x, y); ctx.scale(Math.sign(s.vx), 1); ctx.drawImage(im, -8, -8, 16, 16); ctx.restore(); }
  } else if (s.kind === 'dragon') {
    ctx.save();
    s.trail.forEach((t, i) => {
      const k = 1 - i / s.trail.length;
      ctx.globalAlpha = 0.9 * k; ctx.fillStyle = i % 2 ? '#41a6f6' : '#73eff7';
      const r = 1.5 + 3 * k; ctx.beginPath(); ctx.arc(sn(t.x), sn(FLOOR - t.z), r, 0, 6.3); ctx.fill();
    });
    ctx.globalAlpha = 1; ctx.fillStyle = '#dff3ff'; ctx.beginPath(); ctx.arc(x, y, 5, 0, 6.3); ctx.fill();
    ctx.fillStyle = '#41a6f6'; ctx.fillRect(x + Math.sign(s.vx) * 2, y - 2, 2, 2);
    ctx.fillStyle = '#ffffff'; ctx.fillRect(x + Math.sign(s.vx) * 3, y - 3, 1, 1);
    ctx.restore();
  }
}

let zoomI = 3; const ZOOMS = [1, 1.5, 2, 2.6, 3.2];
try { const z = parseInt(localStorage.getItem('swordart_zoom'), 10); if (z >= 0 && z < ZOOMS.length) zoomI = z; } catch (e) { /* */ }
let camX = 160, camY = 0;
function setZoom(d) { zoomI = clamp(zoomI + d, 0, ZOOMS.length - 1); try { localStorage.setItem('swordart_zoom2', zoomI); } catch (e) { /* */ } }
let camZ = 2.6, camL = 0;
function applyCamera() {
  const p = state.p;
  // encuadre: incluye a los enemigos cercanos (los que disparan de lejos) sin alejar de más
  let lo = p.x, hi = p.x;
  state.enemies.forEach(e => { if (e.alive && Math.abs(e.x - p.x) < 115) { lo = Math.min(lo, e.x); hi = Math.max(hi, e.x); } });
  const fit = W / (hi - lo + 56);
  const tz = clamp(Math.min(ZOOMS[zoomI], fit), 1, ZOOMS[zoomI]);
  camZ += (tz - camZ) * 0.06;
  const z = camZ, vw = W / z, vh = H / z;
  const tx = clamp((lo + hi) / 2 * 0.5 + p.x * 0.5, vw / 2, W - vw / 2);
  const ty = clamp(FLOOR - p.z * 0.8 - vh * 0.64, 0, H - vh);
  camX += (tx - camX) * 0.2; camY += (ty - camY) * 0.2;
  const q = z * SCALE;
  const cx = Math.round((camX - vw / 2) * q) / q, cy = Math.round(camY * q) / q;
  camL = cx;
  ctx.scale(z, z); ctx.translate(-cx, -cy);
}
function drawOffscreen() {
  let l = 0, r = 0; const vw = W / camZ;
  state.enemies.forEach(e => { if (!e.alive) return; if (e.x < camL - 2) l++; else if (e.x > camL + vw + 2) r++; });
  ctx.save(); ctx.font = 'bold 9px "Courier New", monospace'; ctx.textBaseline = 'middle';
  if (l) { ctx.fillStyle = 'rgba(228,59,68,.85)'; ctx.textAlign = 'left'; ctx.fillText('◀ ' + l, 3, 100); }
  if (r) { ctx.fillStyle = 'rgba(228,59,68,.85)'; ctx.textAlign = 'right'; ctx.fillText(r + ' ▶', W - 3, 100); }
  ctx.restore();
}

function draw() {
  ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, W, H);
  if (!state) { ctx.fillStyle = '#0d0e15'; ctx.fillRect(0, 0, W, H); return; }
  ctx.save();
  if (state.shake > 0.3) ctx.translate(sn(rand(-1, 1) * state.shake * 0.5), sn(rand(-1, 1) * state.shake * 0.5));
  applyCamera();
  drawBackground();
  state.zones.forEach(drawZone);
  state.pick.forEach(drawPickup);
  state.ghosts.forEach(g => {
    if (!okImg(g.img)) return;
    const k = g.t / g.life;
    ctx.save(); ctx.globalAlpha = 1 - k; ctx.translate(sn(g.x), sn(FLOOR - g.z)); ctx.scale((g.flip ? -1 : 1) * (1 + k * 0.15), 1 - k * 0.35);
    ctx.drawImage(getTint(g.img, '#ffffff'), -g.size / 2, -g.size, g.size, g.size); ctx.restore();
  });
  const list = state.enemies.slice().sort((a, b) => a.size - b.size);
  list.forEach(drawEnemy);
  drawHero();
  state.eprojs.forEach(drawEnemyShot);
  state.pshots.forEach(drawPlayerShot);
  state.fx.forEach(f => f.draw());
  state.parts.forEach(q => {
    ctx.globalAlpha = clamp(q.life / (q.max * 0.6), 0, 1) * (q.amb ? 0.5 : 1);
    ctx.fillStyle = q.color;
    ctx.fillRect(sn(q.x), sn(FLOOR - q.z), q.size, q.size);
  });
  ctx.globalAlpha = 1;
  ctx.font = 'bold 6px "Courier New", monospace'; ctx.textAlign = 'center';
  state.pops.forEach(q => {
    ctx.globalAlpha = clamp(q.life / 14, 0, 1);
    ctx.fillStyle = '#1a1c2c'; ctx.fillText(q.text, sn(q.x) + 0.5, sn(q.y) + 0.5);
    ctx.fillStyle = q.color; ctx.fillText(q.text, sn(q.x), sn(q.y));
  });
  ctx.globalAlpha = 1;
  ctx.restore();
  drawOffscreen();
  drawOverlayHud();
  if (state.flash > 0) { ctx.save(); ctx.globalAlpha = 0.12 * state.flash / 4; ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H); ctx.restore(); }
}

function drawOverlayHud() {
  // barra del jefe
  const b = state.boss;
  if (b && b.alive && (state.phase === 'boss' || state.phase === 'bossintro')) {
    const bw = 170, x = (W - bw) / 2, y = 26;
    ctx.save();
    ctx.fillStyle = '#0d0e15'; ctx.fillRect(x - 2, y - 2, bw + 4, 9);
    ctx.fillStyle = '#3a4466'; ctx.fillRect(x, y, bw, 5);
    ctx.fillStyle = b.rage ? '#ff4a4a' : '#e43b44'; ctx.fillRect(x, y, bw * Math.max(0, b.hp / b.maxHp), 5);
    ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.fillRect(x, y, bw * Math.max(0, b.hp / b.maxHp), 1.5);
    ctx.fillStyle = '#ffffff'; ctx.font = 'bold 5.5px "Courier New", monospace'; ctx.textAlign = 'center';
    ctx.fillText(b.d.name.toUpperCase(), W / 2, y + 14);
    ctx.restore();
  }
  // banner
  if (state.bannerT > 0) {
    const t = state.bannerT, a = clamp(Math.min(t / 20, (130 - Math.min(130, state.bannerMax || 130) + t) / 20 + 1), 0, 1);
    const alpha = clamp(Math.min(t, 24) / 24, 0, 1);
    ctx.save(); ctx.globalAlpha = alpha; ctx.textAlign = 'center';
    ctx.font = 'bold 13px "Courier New", monospace';
    ctx.fillStyle = '#1a1c2c'; ctx.fillText(state.banner, W / 2 + 0.8, 76.8);
    ctx.fillStyle = state.phase === 'bossintro' ? '#ff6b6b' : '#ffcd75'; ctx.fillText(state.banner, W / 2, 76);
    ctx.restore();
  }
}

/* ---------------------------------------------------------------------
   HUD (DOM)
   --------------------------------------------------------------------- */
const hudEls = {};
['hp-val', 'hp-fill', 'wave-label', 'evo-label', 'gold-label', 'sword-label', 'cost-label', 'buff-label', 'btn-skill', 'btn-upgrade'].forEach(id => { hudEls[id] = $(id); });
let hudCache = {};
function setText(id, v) { if (hudCache[id] !== v && hudEls[id]) { hudCache[id] = v; hudEls[id].textContent = v; } }

function updateHud() {
  if (!state) return;
  const p = state.p, st = stageOf(state), w = worldOf(state);
  setText('hp-val', Math.max(0, Math.ceil(p.hp)) + '/' + p.maxHp);
  if (hudEls['hp-fill']) hudEls['hp-fill'].style.width = clamp(p.hp / p.maxHp * 100, 0, 100) + '%';
  setText('wave-label', (state.phase === 'boss' || state.phase === 'bossintro') ? '¡JEFE!' : state.phase === 'stageclear' ? '¡SUPERADA!' : 'OLEADA ' + state.wave + '/' + st.waves);
  setText('evo-label', w.name + ' · ' + (state.stage + 1) + '/' + w.stages.length + (state.phase === 'boss' || state.phase === 'bossintro' ? '' : ' · jefe en ' + Math.max(0, st.waves - state.wave + 1)));
  setText('gold-label', 'ORO: ' + save.gold + (save.stones ? '  ◆' + save.stones : ''));
  const sw = curSword();
  setText('sword-label', sw.name + ' Lv.' + lvlOf(sw.id));
  const c = upgradeCost();
  setText('cost-label', c === Infinity ? 'MAX' : (save.gold >= c ? c + 'g' : save.stones > 0 ? '◆1' : c + 'g'));
  if (hudEls['btn-upgrade']) hudEls['btn-upgrade'].classList.toggle('poor', c === Infinity || (save.gold < c && save.stones < 1));
  const bf = Object.keys(state.buffs).filter(k => state.buffs[k] > 0).map(k => BUFFS[k].name + ' ' + Math.ceil(state.buffs[k] / 60) + 's').join(' · ');
  setText('buff-label', bf);
  if (hudEls['btn-skill']) hudEls['btn-skill'].style.setProperty('--cd', String(p.skillCd > 0 ? (p.skillCd / sw.skillCooldown).toFixed(2) : 0));
  if (hooks.hud) hooks.hud();
}

/* ---------------------------------------------------------------------
   Entrada
   --------------------------------------------------------------------- */
const KEYMAP = { ArrowLeft: 'ArrowLeft', ArrowRight: 'ArrowRight', ArrowUp: 'ArrowUp', ' ': ' ' };
window.addEventListener('keydown', ev => {
  const k = ev.key.length === 1 ? ev.key.toLowerCase() : ev.key;
  if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' '].includes(k)) ev.preventDefault();
  if (ev.repeat) { keys[k] = true; return; }
  keys[k] = true;
  if (!state || mode !== 'play') return;
  if (k === 'w' || k === 'ArrowUp' || k === ' ') state.p.jumpBuf = 8;
  else if (k === 'k' || k === 'x') trySkill();
  else if (k === 'l' || k === 'c') switchSword();
  else if (k === 'u') upgradeSword();
  else if (k === 'Shift' || k === 'r') setRun(!runMode);
  else if (k === 'Escape' || k === 'p') Game.pause();
});
window.addEventListener('keyup', ev => { keys[ev.key.length === 1 ? ev.key.toLowerCase() : ev.key] = false; });
window.addEventListener('blur', () => { Object.keys(keys).forEach(k => { keys[k] = false; }); touch.left = touch.right = touch.attack = touch.jump = false; });

function bindHold(id, prop) {
  const el = $(id);
  if (!el) return;
  const on = ev => { ev.preventDefault(); touch[prop] = true; try { el.setPointerCapture(ev.pointerId); } catch (e) { /* */ } };
  const off = ev => { ev.preventDefault(); touch[prop] = false; };
  el.addEventListener('pointerdown', on);
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(n => el.addEventListener(n, off));
  el.addEventListener('contextmenu', e => e.preventDefault());
}
function bindTap(id, fn) {
  const el = $(id);
  if (!el) return;
  el.addEventListener('pointerdown', ev => { ev.preventDefault(); if (state && mode === 'play') fn(); });
  el.addEventListener('contextmenu', e => e.preventDefault());
}
bindHold('btn-left', 'left');
bindHold('btn-right', 'right');
bindHold('btn-attack', 'attack');
bindHold('btn-jump', 'jump');
bindTap('btn-jump', () => { state.p.jumpBuf = 8; });
bindTap('btn-skill', trySkill);
bindTap('btn-run', () => setRun(!runMode));
const zin = $('btn-zin'), zout = $('btn-zout');
if (zin) zin.addEventListener('pointerdown', ev => { ev.preventDefault(); setZoom(1); });
if (zout) zout.addEventListener('pointerdown', ev => { ev.preventDefault(); setZoom(-1); });
bindTap('btn-switch', switchSword);
bindTap('btn-upgrade', () => {
  if (!upgradeSword()) { popup(state.p.x, FLOOR - 30, upgradeCost() === Infinity ? 'Nivel máximo' : 'Oro insuficiente', '#ff6b6b'); }
});
const mb = $('btn-menu');
if (mb) mb.addEventListener('pointerdown', ev => { ev.preventDefault(); Game.pause(); });

/* ---------------------------------------------------------------------
   Bucle principal
   --------------------------------------------------------------------- */
let last = 0, acc = 0, saveT = 0, hudT = 0;
function frame(ts) {
  requestAnimationFrame(frame);
  if (!last) last = ts;
  acc += Math.min(100, ts - last);
  last = ts;
  while (acc >= FPS_STEP) {
    acc -= FPS_STEP;
    if (state && (mode === 'play' || mode === 'dead' || mode === 'worldclear')) update();
    if (++saveT >= 600) { saveT = 0; if (dirty) saveNow(); }
  }
  if (state) { draw(); if (++hudT >= 4 || Game.hudForce) { hudT = 0; Game.hudForce = false; if (mode !== 'menu') updateHud(); } }
  else draw();
}

/* ---------------------------------------------------------------------
   API pública para la interfaz
   --------------------------------------------------------------------- */
const Game = {
  hooks, SWORDS, WORLDS, hudForce: false,
  get save() { return save; },
  get mode() { return mode; },
  get state() { return state; },
  saveNow, markDirty,
  startRun,
  inRun() { return !!state && (mode === 'play'); },
  pause() { if (mode === 'play') { mode = 'paused'; saveNow(); if (hooks.pause) hooks.pause(); } },
  resume() { if (state && mode === 'paused') mode = 'play'; },
  hasRun() { return !!state && mode === 'paused'; },
  endRun() { state = null; mode = 'menu'; },
  upgradeSword, upgradeCost, curSword, buyChest,
  equip(id) { if (save.owned[id]) { save.equipped = id; markDirty(); saveNow(); } },
  resetSave() { try { localStorage.removeItem(SAVE_KEY); localStorage.removeItem(OLD_KEY); } catch (e) { /* */ } save = defaultSave(); state = null; mode = 'menu'; saveNow(); },
  worldUnlocked(i) { return i === 0 || save.cleared[i - 1] >= WORLDS[i - 1].stages.length; },
  stageUnlocked(w, s) { return Game.worldUnlocked(w) && s <= save.cleared[w]; },
  ready: false,
  /* utilidades para pruebas */
  _t: { update, draw, spawnEnemy, makeEnemy, openChest, killEnemy, hurtEnemy, SKILLS, trySkill, switchSword, dropChest }
};
window.Game = Game;

loadImages(() => {
  Game.ready = true;
  if (hooks.ready) hooks.ready();
});
requestAnimationFrame(frame);

})();
