'use strict';

/* =====================================================================
   SWORD ART
   ===================================================================== */

const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

const W = 320;
const H = 180;
canvas.width = W;
canvas.height = H;
ctx.imageSmoothingEnabled = false;

const GROUND_Y = 148;
const GRAVITY = 0.45;
const STEP = 1000 / 60;
const ATK_DUR = 12;   // frames que dura el golpe
const HIT_FRAME = 8;  // el golpe conecta cuando quedan 8 frames de animación

const $ = id => document.getElementById(id);
const rnd = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const easeOut = t => 1 - Math.pow(1 - t, 3);
const ready = img => !!(img && img.complete && img.naturalWidth !== 0);
const num = (v, d) => (typeof v === 'number' && isFinite(v) ? v : d);

/* ---------------------------------------------------------------------
   Sprites
   --------------------------------------------------------------------- */
const sprites = {};
const spriteFiles = {
  heroIdle: 'assets/hero_idle.png',
  heroWalk: 'assets/hero_walk.png',
  bg: 'assets/background.png',
  fireball: 'assets/projectile_fire.png',
  swordFast: 'assets/sword_fast.png',
  swordFire: 'assets/sword_fire.png',
  swordLightning: 'assets/sword_lightning.png',
  slime: 'assets/enemy_slime.png',
  skeleton: 'assets/enemy_skeleton.png',
  knight: 'assets/enemy_knight.png',
  boss: 'assets/boss_demon.png'
};

let loadedCount = 0;
const totalSprites = Object.keys(spriteFiles).length;
let gameStarted = false;

function startGame() {
  if (gameStarted) return;
  gameStarted = true;
  spawnWave();
  showBanner(state.wave);
  requestAnimationFrame(loop);
}

for (const key in spriteFiles) {
  sprites[key] = new Image();
  const done = () => {
    loadedCount++;
    if (loadedCount === totalSprites && !gameStarted) startGame();
  };
  sprites[key].onload = done;
  sprites[key].onerror = () => {
    console.warn('No se pudo cargar: ' + spriteFiles[key]);
    done();
  };
  sprites[key].src = spriteFiles[key];
}

// Arranque de respaldo por si alguna imagen tarda
setTimeout(() => { if (!gameStarted) startGame(); }, 800);

// Siluetas de color (para el destello al recibir un golpe). Funciona en todos los navegadores.
const tintCache = {};
function getTint(img, color) {
  const key = (img.src || '') + '|' + color;
  let c = tintCache[key];
  if (!c) {
    c = document.createElement('canvas');
    c.width = img.naturalWidth;
    c.height = img.naturalHeight;
    const g = c.getContext('2d');
    g.drawImage(img, 0, 0);
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = color;
    g.fillRect(0, 0, c.width, c.height);
    tintCache[key] = c;
  }
  return c;
}

/* ---------------------------------------------------------------------
   Datos: armas y enemigos
   --------------------------------------------------------------------- */
const SWORDS = [
  {
    id: 'fast', name: 'Hoja Rápida', spriteKey: 'swordFast', color: '#63c74d',
    baseDmg: 14, range: 24, cooldown: 14, skillCooldown: 150, skillMult: 1.6,
    skillName: 'Corte Relámpago',
    skillDesc: 'Te lanzas hacia delante atravesando enemigos (160% de daño). Eres invulnerable durante el impulso.'
  },
  {
    id: 'fire', name: 'Mandoble Ígneo', spriteKey: 'swordFire', color: '#e43b44',
    baseDmg: 30, range: 32, cooldown: 30, skillCooldown: 210, skillMult: 2.2,
    skillName: 'Bola de Fuego',
    skillDesc: 'Lanza una bola de fuego que explota al impactar (220% de daño y explosión en área).'
  },
  {
    id: 'lightning', name: 'Katana Rayo', spriteKey: 'swordLightning', color: '#0095e9',
    baseDmg: 20, range: 28, cooldown: 20, skillCooldown: 180, skillMult: 1.9,
    skillName: 'Tormenta',
    skillDesc: 'Descarga rayos sobre los enemigos cercanos (190% de daño) y los lanza por los aires.'
  }
];

const ENEMIES = {
  slime: {
    name: 'Slime', plural: 'Slimes', spriteKey: 'slime', size: 16, baseHp: 28, dps: 15, from: 1,
    desc: 'Gelatina saltarina. Rebota hacia ti y es la primera en caer.'
  },
  skeleton: {
    name: 'Esqueleto', plural: 'Esqueletos', spriteKey: 'skeleton', size: 16, baseHp: 28, dps: 15, from: 3,
    desc: 'Huesos reanimados que avanzan sin descanso.'
  },
  knight: {
    name: 'Caballero Oscuro', plural: 'Caballeros Oscuros', spriteKey: 'knight', size: 16, baseHp: 28, dps: 15, from: 5,
    desc: 'Soldado maldito. Rápido y letal en grupo.'
  },
  boss: {
    name: 'Jefe Demonio', plural: 'JEFE DEMONIO', spriteKey: 'boss', size: 24, baseHp: 160, dps: 30, from: 4,
    desc: 'Señor de las sombras. Salta para aplastarte: esquiva el salto.'
  }
};
const ENEMY_ORDER = ['slime', 'skeleton', 'knight', 'boss'];

function enemyTypeFor(wave) {
  if (wave % 4 === 0) return 'boss';
  const tier = Math.floor((wave - 1) / 2);
  return tier >= 2 ? 'knight' : tier === 1 ? 'skeleton' : 'slime';
}

function enemyStats(type, wave) {
  const e = ENEMIES[type];
  const tier = Math.floor((wave - 1) / 2);
  const isBoss = type === 'boss';
  const hp = Math.round(e.baseHp * (1 + wave * 0.3));
  return {
    hp,
    speed: (isBoss ? 0.55 : 0.85) + Math.min(0.8, tier * 0.12),
    dps: e.dps,
    gold: isBoss ? 35 + wave * 5 : 6 + wave,
    size: e.size
  };
}

/* ---------------------------------------------------------------------
   Guardado (localStorage)
   --------------------------------------------------------------------- */
const SAVE_KEY = 'swordart_save_v2';

function defaultSave() {
  const bestiary = {};
  ENEMY_ORDER.forEach(k => { bestiary[k] = { kills: 0, maxWave: 0 }; });
  return {
    gold: 0,
    levels: SWORDS.map(() => 1),
    swordStats: SWORDS.map(() => ({ kills: 0, damage: 0, skills: 0 })),
    bestiary,
    bestWave: 1,
    totalKills: 0,
    deaths: 0,
    selected: 0
  };
}

function loadSave() {
  const d = defaultSave();
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw) {
      const s = JSON.parse(raw);
      d.gold = Math.max(0, Math.floor(num(s.gold, 0)));
      if (Array.isArray(s.levels)) d.levels = d.levels.map((v, i) => Math.max(1, Math.floor(num(s.levels[i], 1))));
      if (Array.isArray(s.swordStats)) {
        d.swordStats = d.swordStats.map((v, i) => {
          const o = s.swordStats[i] || {};
          return { kills: num(o.kills, 0), damage: num(o.damage, 0), skills: num(o.skills, 0) };
        });
      }
      if (s.bestiary) {
        ENEMY_ORDER.forEach(k => {
          const o = s.bestiary[k] || {};
          d.bestiary[k] = { kills: num(o.kills, 0), maxWave: num(o.maxWave, 0) };
        });
      }
      d.bestWave = Math.max(1, Math.floor(num(s.bestWave, 1)));
      d.totalKills = num(s.totalKills, 0);
      d.deaths = num(s.deaths, 0);
      d.selected = clamp(Math.floor(num(s.selected, 0)), 0, SWORDS.length - 1);
    } else {
      const old = parseInt(localStorage.getItem('swordart_best') || '0', 10);
      if (old > 0) d.bestWave = old;
    }
  } catch (e) { /* sin acceso a localStorage: se juega sin guardar */ }
  return d;
}

let save = loadSave();
let dirty = false;
function markDirty() { dirty = true; }
function persist() {
  dirty = false;
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) { /* ignorar */ }
}

const swordDmg = (idx, lvl) => Math.floor(SWORDS[idx].baseDmg * (1 + (lvl - 1) * 0.35));
const upgradeCost = idx => Math.floor(15 * Math.pow(1.5, save.levels[idx] - 1));

function getSword(idx = state.swordIdx) {
  const s = SWORDS[idx];
  const level = save.levels[idx];
  return { ...s, level, dmg: swordDmg(idx, level) };
}

/* ---------------------------------------------------------------------
   Estado de juego
   --------------------------------------------------------------------- */
const state = {
  mode: 'menu',          // 'menu' | 'play'
  wave: 1,
  swordIdx: save.selected,
  frame: 0,
  over: 0,
  waveTimer: 0,
  banner: null,
  shake: 0,
  hitstop: 0,
  flash: 0,
  projectiles: [], particles: [], popups: [], slashes: [], ghosts: [], bolts: []
};

const player = {
  x: 60, y: GROUND_Y - 16, w: 16, h: 16, vx: 0, vy: 0,
  speed: 2.0, jumpForce: -6.8, grounded: true, facing: 1,
  hp: 100, maxHp: 100,
  atkTimer: 0, atkAnim: 0, swing: false, skillTimer: 0,
  hurt: 0, stun: 0, dmgAcc: 0,
  coyote: 0, jumpBuf: 0,
  dashT: 0, dashId: 0,
  swordAng: -0.52,
  sq: { x: 1, y: 1, vx: 0, vy: 0 }
};

let enemies = [];
const input = { left: false, right: false, jump: false, attack: false };

/* muelle para squash & stretch */
function stepSpring(s) {
  s.vx += (1 - s.x) * 0.22; s.vx *= 0.68; s.x += s.vx;
  s.vy += (1 - s.y) * 0.22; s.vy *= 0.68; s.y += s.vy;
}
function squash(s, x, y) { s.x = x; s.y = y; s.vx = 0; s.vy = 0; }

/* ---------------------------------------------------------------------
   Efectos: partículas, textos flotantes, banner
   --------------------------------------------------------------------- */
function spawnParticles(x, y, color, count, o = {}) {
  const spread = o.spread || 3.5;
  const life = o.life || 16;
  for (let i = 0; i < count; i++) {
    state.particles.push({
      x, y,
      vx: (Math.random() - 0.5) * spread,
      vy: (Math.random() - 0.8) * spread + (o.up || 0),
      life, max: life, color,
      size: o.size || 2,
      grav: o.grav !== undefined ? o.grav : 0.12
    });
  }
}

function spawnDust(x, y, n, dir = 0) {
  for (let i = 0; i < n; i++) {
    const life = Math.floor(rnd(12, 20));
    state.particles.push({
      x: x + rnd(-3, 3), y: y - 1,
      vx: rnd(-0.6, 0.6) + dir * rnd(0.2, 0.9), vy: rnd(-0.6, -0.1),
      life, max: life, color: '#94b0c2', size: rnd(2, 3.5), grav: -0.004
    });
  }
}

function popup(x, y, text, color) {
  state.popups.push({ x, y, text, color, life: 36, max: 36, vy: -0.55 });
}

function showBanner(wave) {
  const type = enemyTypeFor(wave);
  state.banner = {
    text: type === 'boss' ? '¡JEFE DEMONIO!' : 'OLEADA ' + wave,
    sub: type === 'boss' ? 'Esquiva sus saltos' : ENEMIES[type].plural,
    color: type === 'boss' ? '#e43b44' : '#fee761',
    t: 80, max: 80
  };
}

/* ---------------------------------------------------------------------
   HUD
   --------------------------------------------------------------------- */
const hud = {
  hpVal: $('hp-val'), hpFill: $('hp-fill'), wave: $('wave-label'), evo: $('evo-label'),
  gold: $('gold-label'), sword: $('sword-label'), cost: $('cost-label'),
  forge: $('btn-upgrade'), skill: $('btn-skill')
};
const hudCache = {};
function setText(key, el, text) {
  if (el && hudCache[key] !== text) { hudCache[key] = text; el.innerText = text; }
}

function updateHUD() {
  const sw = getSword();
  setText('hp', hud.hpVal, `${Math.ceil(player.hp)}/${player.maxHp}`);
  const w = `${Math.max(0, (player.hp / player.maxHp) * 100).toFixed(1)}%`;
  if (hud.hpFill && hudCache.hpw !== w) { hudCache.hpw = w; hud.hpFill.style.width = w; }
  setText('wave', hud.wave, `OLEADA ${state.wave}`);
  setText('gold', hud.gold, `ORO: ${save.gold}`);
  setText('sword', hud.sword, `${sw.name} Lv.${sw.level}`);
  const cost = upgradeCost(state.swordIdx);
  setText('cost', hud.cost, `${cost}g`);
  if (hud.forge) {
    const poor = save.gold < cost;
    if (hudCache.poor !== poor) { hudCache.poor = poor; hud.forge.classList.toggle('poor', poor); }
  }
  if (hud.skill) {
    const cd = (player.skillTimer / sw.skillCooldown).toFixed(2);
    if (hudCache.cd !== cd) { hudCache.cd = cd; hud.skill.style.setProperty('--cd', cd); }
  }
}

/* ---------------------------------------------------------------------
   Controles
   --------------------------------------------------------------------- */
function bindBtn(id, onDown, onUp) {
  const el = $(id);
  if (!el) return;
  const down = e => { e.preventDefault(); if (onDown) onDown(); };
  const up = e => { e.preventDefault(); if (onUp) onUp(); };
  el.addEventListener('touchstart', down);
  el.addEventListener('touchend', up);
  el.addEventListener('touchcancel', up);
  el.addEventListener('mousedown', down);
  el.addEventListener('mouseup', up);
  el.addEventListener('mouseleave', up);
}

function pressJump() { if (state.mode === 'play') { input.jump = true; player.jumpBuf = 8; } }
function releaseJump() { input.jump = false; }

bindBtn('btn-left', () => { input.left = true; }, () => { input.left = false; });
bindBtn('btn-right', () => { input.right = true; }, () => { input.right = false; });
bindBtn('btn-jump', pressJump, releaseJump);
bindBtn('btn-attack', () => { input.attack = true; }, () => { input.attack = false; });
bindBtn('btn-skill', () => useSkill());
bindBtn('btn-switch', () => switchSword());
bindBtn('btn-upgrade', () => { if (state.mode === 'play' && !state.over) upgradeSword(state.swordIdx, true); });

window.addEventListener('keydown', e => {
  const k = e.key.toLowerCase();
  if (k === 'escape' || k === 'p') { if (!e.repeat) toggleMenu(); return; }
  if (e.repeat) return;
  if (k === 'arrowleft' || k === 'a') input.left = true;
  if (k === 'arrowright' || k === 'd') input.right = true;
  if (k === 'arrowup' || k === 'w' || k === ' ') pressJump();
  if (k === 'j' || k === 'z') input.attack = true;
  if (k === 'k' || k === 'x') useSkill();
  if (k === 'c') switchSword();
});

window.addEventListener('keyup', e => {
  const k = e.key.toLowerCase();
  if (k === 'arrowleft' || k === 'a') input.left = false;
  if (k === 'arrowright' || k === 'd') input.right = false;
  if (k === 'arrowup' || k === 'w' || k === ' ') releaseJump();
  if (k === 'j' || k === 'z') input.attack = false;
});

function releaseAllInput() {
  input.left = input.right = input.jump = input.attack = false;
}

window.addEventListener('blur', releaseAllInput);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    persist();
    if (state.mode === 'play') openMenu(); // pausa automática
  }
});
window.addEventListener('pagehide', persist);
window.addEventListener('beforeunload', persist);

/* ---------------------------------------------------------------------
   Acciones del jugador
   --------------------------------------------------------------------- */
function attack() {
  if (state.mode !== 'play' || state.over > 0) return;
  if (player.atkTimer > 0 || player.dashT > 0) return;
  const sw = getSword();
  player.atkTimer = sw.cooldown;
  player.atkAnim = ATK_DUR;
  player.swing = true;
  player.vx += player.facing * 1.3; // pequeño paso adelante al golpear
}

function swingHit() {
  const p = player;
  const sw = getSword();
  const cx = p.x + 8 + p.facing * (sw.range * 0.75);
  const cy = p.y + 8;
  state.slashes.push({ x: p.x + 8, y: p.y + 8, facing: p.facing, r: sw.range * 0.7, life: 9, max: 9, color: sw.color });
  let hits = 0;
  enemies.forEach(en => {
    if (!en.alive) return;
    if (Math.abs(en.x + en.w / 2 - cx) < sw.range + en.w / 2 && Math.abs(en.y + en.h / 2 - cy) < 22) {
      damageEnemy(en, sw.dmg, { knock: p.facing * 2.8, stun: 9 });
      hits++;
    }
  });
  if (hits) state.shake = Math.max(state.shake, 1.5);
}

function useSkill() {
  if (state.mode !== 'play' || state.over > 0) return;
  if (player.skillTimer > 0 || player.dashT > 0) return;
  const p = player;
  const idx = state.swordIdx;
  const sw = getSword();
  p.skillTimer = sw.skillCooldown;
  save.swordStats[idx].skills++;
  markDirty();

  if (idx === 0) {
    p.dashT = 9;
    p.dashId++;
    spawnParticles(p.x + 8, p.y + 12, '#63c74d', 10, { spread: 3 });
  } else if (idx === 1) {
    state.projectiles.push({
      x: p.x + (p.facing === 1 ? 16 : -10), y: p.y + 5, vx: p.facing * 4.2,
      dmg: sw.dmg * sw.skillMult, life: 60, src: idx
    });
    p.vx -= p.facing * 0.9;
    spawnParticles(p.x + 8 + p.facing * 10, p.y + 8, '#ffcd75', 8, { spread: 3 });
    squash(p.sq, 0.9, 1.1);
  } else {
    let hit = false;
    enemies.forEach(en => {
      if (!en.alive) return;
      if (Math.abs(en.x + en.w / 2 - (p.x + 8)) < 65) {
        hit = true;
        state.bolts.push({ x: en.x + en.w / 2, y: en.y + en.h / 2, life: 10, max: 10, seed: Math.random() * 100 });
        damageEnemy(en, sw.dmg * sw.skillMult, { lift: -3.5, stun: 16, src: idx });
      }
    });
    if (!hit) {
      state.bolts.push({ x: clamp(p.x + 8 - 40, 6, W - 6), y: GROUND_Y - 4, life: 10, max: 10, seed: Math.random() * 100 });
      state.bolts.push({ x: clamp(p.x + 8 + 40, 6, W - 6), y: GROUND_Y - 4, life: 10, max: 10, seed: Math.random() * 100 });
    }
    state.flash = 5;
    state.shake = Math.max(state.shake, 3);
    spawnParticles(p.x + 8, p.y + 8, '#0095e9', 22, { spread: 6 });
    squash(p.sq, 0.85, 1.2);
  }
}

function dashStep() {
  const p = player;
  const sw = getSword(0);
  p.vx = p.facing * 7;
  p.vy = 0;
  state.ghosts.push({ x: p.x, y: p.y, facing: p.facing, life: 10, max: 10 });
  enemies.forEach(en => {
    if (!en.alive || en.dashId === p.dashId) return;
    if (p.x < en.x + en.w + 6 && p.x + p.w > en.x - 6 && Math.abs(p.y - en.y) < 20) {
      en.dashId = p.dashId;
      damageEnemy(en, sw.dmg * sw.skillMult, { knock: p.facing * 3.2, stun: 10, hitstop: 3, src: 0 });
    }
  });
  p.dashT--;
  if (p.dashT === 0) {
    p.vx = p.facing * 2;
    spawnParticles(p.x + 8, p.y + 8, '#63c74d', 10);
  }
}

function switchSword() {
  if (state.mode !== 'play' || state.over > 0) return;
  state.swordIdx = (state.swordIdx + 1) % SWORDS.length;
  save.selected = state.swordIdx;
  markDirty();
  const sw = getSword();
  spawnParticles(player.x + 8, player.y + 8, sw.color, 10);
  popup(player.x + 8, player.y - 6, sw.name, sw.color);
  squash(player.sq, 1.15, 0.88);
  player.swordAng = -1.4; // la espada "salta" a la mano
}

function upgradeSword(idx, inGame) {
  const cost = upgradeCost(idx);
  if (save.gold < cost) {
    if (inGame) popup(player.x + 8, player.y - 6, 'Oro insuficiente', '#ff6b6b');
    return false;
  }
  save.gold -= cost;
  save.levels[idx]++;
  persist();
  if (inGame) {
    player.hp = Math.min(player.maxHp, player.hp + 25);
    spawnParticles(player.x + 8, player.y + 8, '#fee761', 18, { spread: 5 });
    popup(player.x + 8, player.y - 6, '¡NIVEL ' + save.levels[idx] + '!', '#fee761');
    squash(player.sq, 0.85, 1.2);
  }
  return true;
}

function equipSword(idx) {
  state.swordIdx = idx;
  save.selected = idx;
  persist();
}

/* ---------------------------------------------------------------------
   Enemigos
   --------------------------------------------------------------------- */
function spawnWave() {
  const type = enemyTypeFor(state.wave);
  const isBoss = type === 'boss';
  const count = isBoss ? 1 : 2 + Math.floor(state.wave * 0.7);
  const st = enemyStats(type, state.wave);
  setText('evo', hud.evo, ENEMIES[type].plural);
  for (let i = 0; i < count; i++) {
    const fromRight = Math.random() > 0.35;
    const spawnX = fromRight ? W + i * 28 : -20 - i * 28;
    enemies.push({
      x: spawnX, y: GROUND_Y - st.size, w: st.size, h: st.size, vx: 0, vy: 0,
      type, spriteKey: ENEMIES[type].spriteKey, isBoss,
      hp: st.hp, maxHp: st.hp, hpLag: st.hp, speed: st.speed, gold: st.gold,
      facing: fromRight ? -1 : 1, flash: 0, stun: 0, t: 0,
      alive: true, dying: 0, rot: 0, spin: 0,
      sq: { x: 1, y: 1, vx: 0, vy: 0 },
      hopT: 20 + Math.random() * 30 + i * 12, windup: 0, leaping: false,
      dashId: -1, wave: state.wave
    });
  }
  if (isBoss) state.shake = Math.max(state.shake, 5);
  if (state.wave > save.bestWave) { save.bestWave = state.wave; markDirty(); }
}

function damageEnemy(en, dmg, o = {}) {
  if (!en.alive) return;
  dmg = Math.round(dmg);
  const src = o.src !== undefined ? o.src : state.swordIdx;
  save.swordStats[src].damage += Math.min(dmg, Math.max(0, en.hp));
  en.hp -= dmg;
  en.flash = 6;
  squash(en.sq, 1.3, 0.72);
  if (o.knock !== undefined) en.vx = o.knock;
  if (o.lift !== undefined) en.vy = o.lift;
  if (o.stun) en.stun = o.stun;
  state.hitstop = Math.max(state.hitstop, o.hitstop !== undefined ? o.hitstop : 2);
  popup(en.x + en.w / 2, en.y - 2, String(dmg), '#ffffff');
  spawnParticles(en.x + en.w / 2, en.y + en.h / 2, '#ffffff', 5);
  markDirty();
  if (en.hp <= 0) killEnemy(en, src);
}

function killEnemy(en, src) {
  en.hp = 0;
  en.alive = false;
  en.dying = en.isBoss ? 28 : 16;
  en.vy = -3.2;
  en.vx = (en.x + en.w / 2 < player.x + 8 ? -1 : 1) * 1.6;
  en.spin = (Math.random() < 0.5 ? -1 : 1) * 0.25;
  save.gold += en.gold;
  save.totalKills++;
  save.swordStats[src].kills++;
  const b = save.bestiary[en.type];
  b.kills++;
  if (en.wave > b.maxWave) b.maxWave = en.wave;
  markDirty();
  const cx = en.x + en.w / 2;
  const cy = en.y + en.h / 2;
  popup(cx, en.y - 10, '+' + en.gold, '#ffcd75');
  spawnParticles(cx, cy, '#e43b44', en.isBoss ? 30 : 14, { spread: en.isBoss ? 7 : 4.5 });
  spawnParticles(cx, cy, '#ffcd75', en.isBoss ? 14 : 6, { up: -1.5 });
  state.shake = Math.max(state.shake, en.isBoss ? 7 : 2);
  state.hitstop = Math.max(state.hitstop, en.isBoss ? 8 : 3);
}

function hurtPlayer(dmg, src) {
  const p = player;
  if (state.over > 0 || p.dashT > 0) return;
  const fresh = p.hurt <= 0;
  p.hp -= dmg;
  p.dmgAcc += dmg;
  p.hurt = 8;
  if (fresh && src) {
    const d = p.x + 8 < src.x + src.w / 2 ? -1 : 1;
    p.vx = d * 2.8;
    p.vy = -2.6;
    p.stun = 8;
    p.grounded = false;
    squash(p.sq, 1.25, 0.8);
    state.shake = Math.max(state.shake, 2.5);
    spawnParticles(p.x + 8, p.y + 8, '#e43b44', 6);
  }
  if (p.hp <= 0) { p.hp = 0; endRun(); }
}

function landEnemy(en) {
  squash(en.sq, 1.3, 0.7);
  spawnDust(en.x + en.w / 2, GROUND_Y, en.isBoss ? 8 : 3);
  if (en.leaping) {
    en.leaping = false;
    state.shake = Math.max(state.shake, 6);
    spawnDust(en.x + en.w / 2, GROUND_Y, 14);
    if (player.grounded && Math.abs(player.x + 8 - (en.x + en.w / 2)) < 42) hurtPlayer(12, en);
  }
}

function updateEnemies() {
  const p = player;
  enemies.forEach(en => {
    en.t++;
    stepSpring(en.sq);
    if (en.flash > 0) en.flash--;
    en.hpLag = Math.max(en.hp, en.hpLag - en.maxHp * 0.02);

    if (!en.alive) {
      en.dying--;
      en.vy += GRAVITY;
      en.y += en.vy;
      en.x += en.vx;
      en.vx *= 0.96;
      en.rot += en.spin;
      if (en.y > GROUND_Y - en.h) { en.y = GROUND_Y - en.h; en.vy = 0; en.vx *= 0.8; en.spin *= 0.8; }
      return;
    }

    const dir = p.x > en.x ? 1 : -1;
    const grounded = en.y >= GROUND_Y - en.h - 0.01;
    if (en.stun > 0) en.stun--;

    if (en.type === 'slime') {
      if (grounded) {
        en.vx *= en.stun > 0 ? 0.88 : 0.6;
        if (en.stun <= 0) {
          en.facing = dir;
          en.hopT--;
          if (en.hopT <= 0) {
            en.vy = -(3.1 + Math.random() * 0.8);
            en.vx = dir * en.speed * 3.4;
            en.hopT = 40 + Math.random() * 25;
            squash(en.sq, 0.75, 1.35);
          }
        }
      }
    } else if (en.type === 'boss') {
      if (en.windup > 0) {
        en.windup--;
        en.vx *= 0.8;
        en.sq.x = 1.12; en.sq.y = 0.78; en.sq.vx = 0; en.sq.vy = 0;
        if (en.windup === 0) {
          en.vy = -7.5;
          en.vx = dir * 2.6;
          en.leaping = true;
          squash(en.sq, 0.8, 1.3);
        }
      } else if (grounded) {
        if (en.stun > 0) en.vx *= 0.88;
        else {
          en.vx = en.vx * 0.8 + dir * en.speed * 0.2;
          en.facing = dir;
          en.hopT--;
          if (en.hopT <= 0) { en.windup = 22; en.hopT = 170 + Math.random() * 60; }
        }
      }
    } else if (en.stun > 0) {
      en.vx *= 0.88;
    } else {
      en.vx = en.vx * 0.8 + dir * en.speed * 0.2;
      en.facing = dir;
    }

    en.x += en.vx;
    en.vy += GRAVITY;
    en.y += en.vy;
    if (en.y >= GROUND_Y - en.h) {
      if (en.vy > 2.5) landEnemy(en);
      en.y = GROUND_Y - en.h;
      en.vy = 0;
    }

    // contacto con el jugador
    if (!state.over && p.dashT <= 0 &&
        p.x + 2 < en.x + en.w && p.x + p.w - 2 > en.x && p.y < en.y + en.h && p.y + p.h > en.y + 2) {
      hurtPlayer(en.isBoss ? 0.5 : 0.25, en);
    }
  });
  enemies = enemies.filter(en => en.alive || en.dying > 0);
}

function aliveCount() {
  let n = 0;
  enemies.forEach(en => { if (en.alive) n++; });
  return n;
}

function updateWaves() {
  if (state.waveTimer > 0) {
    state.waveTimer--;
    if (state.waveTimer === 0) { state.wave++; spawnWave(); }
  } else if (aliveCount() === 0) {
    state.waveTimer = 70;
    showBanner(state.wave + 1);
  }
}

/* ---------------------------------------------------------------------
   Proyectiles
   --------------------------------------------------------------------- */
function explode(pr, target) {
  const cx = pr.x + (pr.vx > 0 ? 10 : 0);
  const cy = pr.y + 3;
  pr.life = 0;
  damageEnemy(target, pr.dmg, { knock: Math.sign(pr.vx) * 3, stun: 12, hitstop: 4, src: pr.src });
  enemies.forEach(en => {
    if (!en.alive || en === target) return;
    if (Math.hypot(en.x + en.w / 2 - cx, en.y + en.h / 2 - cy) < 26) {
      damageEnemy(en, pr.dmg * 0.5, { knock: Math.sign(en.x - cx) * 2.5, stun: 8, src: pr.src });
    }
  });
  spawnParticles(cx, cy, '#ffcd75', 12, { spread: 5, life: 20 });
  spawnParticles(cx, cy, '#ef7d57', 10, { spread: 4, life: 22 });
  spawnParticles(cx, cy, '#b13e53', 6, { spread: 3, life: 24 });
  state.shake = Math.max(state.shake, 3.5);
}

function updateProjectiles() {
  state.projectiles.forEach(pr => {
    pr.x += pr.vx;
    pr.life--;
    if (state.frame % 2 === 0) {
      spawnParticles(pr.x + (pr.vx > 0 ? 0 : 10), pr.y + 3, Math.random() < 0.5 ? '#ef7d57' : '#ffcd75', 1,
        { life: 12, spread: 0.8, grav: -0.02 });
    }
    for (const en of enemies) {
      if (!en.alive) continue;
      if (pr.x + 10 > en.x && pr.x < en.x + en.w && pr.y + 6 > en.y && pr.y < en.y + en.h) { explode(pr, en); break; }
    }
    if (pr.x < -12 || pr.x > W + 12) pr.life = 0;
  });
  state.projectiles = state.projectiles.filter(pr => pr.life > 0);
}

/* ---------------------------------------------------------------------
   Jugador
   --------------------------------------------------------------------- */
function updatePlayer() {
  const p = player;
  if (p.atkTimer > 0) p.atkTimer--;
  if (p.skillTimer > 0) p.skillTimer--;
  if (p.hurt > 0) p.hurt--;
  if (p.jumpBuf > 0) p.jumpBuf--;
  if (p.atkAnim > 0) {
    p.atkAnim--;
    if (p.atkAnim === HIT_FRAME && p.swing) { p.swing = false; swingHit(); }
  }
  if (input.attack) attack();
  if (p.dmgAcc >= 1 && state.frame % 20 === 0) {
    popup(p.x + 8, p.y - 4, '-' + Math.round(p.dmgAcc), '#ff6b6b');
    p.dmgAcc = 0;
  }

  const wasGrounded = p.grounded;
  if (p.grounded) p.coyote = 6; else if (p.coyote > 0) p.coyote--;

  if (p.dashT > 0) {
    dashStep();
  } else {
    if (p.stun > 0) {
      p.stun--;
      p.vx *= 0.93;
    } else {
      const dir = input.left ? -1 : input.right ? 1 : 0;
      if (dir) {
        p.facing = dir;
        p.vx += (dir * p.speed - p.vx) * (p.grounded ? 0.3 : 0.18);
      } else {
        p.vx += -p.vx * (p.grounded ? 0.3 : 0.05);
        if (Math.abs(p.vx) < 0.05) p.vx = 0;
      }
    }
    // salto variable: si sueltas el botón, la subida se corta
    p.vy = Math.min(9, p.vy + GRAVITY * (p.vy < 0 && !input.jump ? 2.2 : 1));
    if (p.jumpBuf > 0 && (p.grounded || p.coyote > 0)) {
      p.vy = p.jumpForce;
      p.grounded = false;
      p.coyote = 0;
      p.jumpBuf = 0;
      squash(p.sq, 0.72, 1.32);
      spawnDust(p.x + 8, GROUND_Y, 5);
    }
  }

  p.x = clamp(p.x + p.vx, 4, W - p.w - 4);
  p.y += p.vy;
  const floor = GROUND_Y - p.h;
  if (p.y >= floor) {
    if (!wasGrounded && p.vy > 2) {
      squash(p.sq, 1.3, 0.68);
      spawnDust(p.x + 8, GROUND_Y, 6);
    }
    p.y = floor;
    p.vy = 0;
    p.grounded = true;
  } else {
    p.grounded = false;
  }

  if (p.grounded && Math.abs(p.vx) > 1.2 && state.frame % 7 === 0) {
    spawnDust(p.x + 8 - p.facing * 4, GROUND_Y, 1, -p.facing);
  }

  // ángulo de la espada
  let target = -0.52 + Math.sin(state.frame * 0.08) * 0.04;
  if (!p.grounded) target += p.vy < 0 ? -0.25 : 0.2;
  if (p.dashT > 0) target = 1.45;
  if (p.atkAnim > 0) {
    const t = 1 - p.atkAnim / ATK_DUR;
    p.swordAng = t < 0.25 ? lerp(p.swordAng, -1.25, 0.5) : lerp(-1.25, 1.9, easeOut((t - 0.25) / 0.75));
  } else {
    p.swordAng += (target - p.swordAng) * 0.22;
  }

  stepSpring(p.sq);
}

/* ---------------------------------------------------------------------
   Partida: fin, reinicio, menú
   --------------------------------------------------------------------- */
function endRun() {
  state.over = 150;
  save.deaths++;
  persist();
  releaseAllInput();
  state.shake = Math.max(state.shake, 6);
  spawnParticles(player.x + 8, player.y + 8, '#e43b44', 24, { spread: 6 });
}

function resetRun() {
  player.hp = player.maxHp;
  player.x = 60;
  player.y = GROUND_Y - player.h;
  player.vx = 0;
  player.vy = 0;
  player.hurt = 0;
  player.stun = 0;
  player.dmgAcc = 0;
  player.dashT = 0;
  player.atkAnim = 0;
  player.atkTimer = 0;
  player.skillTimer = 0;
  player.swing = false;
  state.wave = 1;
  state.over = 0;
  state.waveTimer = 0;
  state.projectiles = [];
  state.bolts = [];
  state.ghosts = [];
  state.slashes = [];
  state.popups = [];
  state.particles = [];
  enemies = [];
  spawnWave();
  showBanner(1);
}

function update() {
  if (state.hitstop > 0) {
    state.hitstop--;
    state.shake *= 0.85;
    return;
  }
  state.frame++;
  if (state.over > 0) {
    updateFx();
    state.over--;
    if (state.over === 0) { resetRun(); openMenu(); }
    return;
  }
  updatePlayer();
  updateProjectiles();
  updateEnemies();
  updateWaves();
  updateFx();
  if (dirty && state.frame % 90 === 0) persist();
}

function updateFx() {
  state.particles.forEach(pt => {
    pt.x += pt.vx;
    pt.y += pt.vy;
    pt.vy += pt.grav;
    pt.life--;
    if (pt.grav > 0 && pt.y > GROUND_Y) { pt.y = GROUND_Y; pt.vy *= -0.3; pt.vx *= 0.7; }
  });
  state.particles = state.particles.filter(pt => pt.life > 0);
  state.popups.forEach(pp => { pp.y += pp.vy; pp.life--; });
  state.popups = state.popups.filter(pp => pp.life > 0);
  state.slashes.forEach(s => s.life--);
  state.slashes = state.slashes.filter(s => s.life > 0);
  state.ghosts.forEach(g => g.life--);
  state.ghosts = state.ghosts.filter(g => g.life > 0);
  state.bolts.forEach(b => b.life--);
  state.bolts = state.bolts.filter(b => b.life > 0);
  state.shake = state.shake > 0.05 ? state.shake * 0.84 : 0;
  if (state.flash > 0) state.flash--;
  if (state.banner) { state.banner.t--; if (state.banner.t <= 0) state.banner = null; }
}

/* ---------------------------------------------------------------------
   Dibujo
   --------------------------------------------------------------------- */
// Dibuja un sprite con pivote en el centro de la base (para squash & stretch y giros).
function drawSpriteEx(img, x, y, w, h, o = {}) {
  const facing = o.facing || 1;
  const sx = o.sx === undefined ? 1 : o.sx;
  const sy = o.sy === undefined ? 1 : o.sy;
  ctx.save();
  ctx.translate(Math.round(x + w / 2 + (o.dx || 0)), Math.round(y + h + (o.dy || 0)));
  if (o.rot) ctx.rotate(o.rot);
  ctx.scale(facing * sx, sy);
  ctx.globalAlpha = o.alpha === undefined ? 1 : o.alpha;
  if (ready(img)) {
    ctx.drawImage(img, -w / 2, -h, w, h);
    if (o.tint && o.tintAlpha > 0) {
      ctx.globalAlpha = (o.alpha === undefined ? 1 : o.alpha) * o.tintAlpha;
      ctx.drawImage(getTint(img, o.tint), -w / 2, -h, w, h);
    }
  } else {
    ctx.fillStyle = '#ff00ff';
    ctx.fillRect(-w / 2, -h, w, h);
  }
  if (o.after) o.after();
  ctx.restore();
}

function drawShadow(cx, w, heightAbove) {
  const k = clamp(1 - heightAbove / 60, 0.3, 1);
  ctx.fillStyle = 'rgba(13, 14, 21, 0.38)';
  ctx.beginPath();
  ctx.ellipse(Math.round(cx), GROUND_Y + 1, (w * 0.5 * k), 2 * k + 0.5, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawEnemy(en) {
  const img = sprites[en.spriteKey];
  let sx = en.sq.x;
  let sy = en.sq.y;
  let rot = en.rot;
  let dy = 0;
  let dx = 0;
  let alpha = 1;
  if (en.alive) {
    const grounded = en.y >= GROUND_Y - en.h - 0.01;
    if (en.type === 'slime') {
      if (grounded) { sx *= 1 + Math.sin(en.t * 0.15) * 0.04; sy *= 1 - Math.sin(en.t * 0.15) * 0.04; }
    } else if (en.type === 'boss') {
      sy *= 1 + Math.sin(en.t * 0.06) * 0.025;
      if (en.windup > 0) dx = rnd(-0.8, 0.8);
    } else if (grounded && en.stun <= 0) {
      const ph = en.t * 0.22;
      dy = -Math.abs(Math.sin(ph)) * 1.4;
      rot += Math.sin(ph) * 0.05;
    }
  } else {
    alpha = clamp(en.dying / (en.isBoss ? 28 : 16), 0, 1);
  }
  const tintRed = en.alive && en.windup > 0 && state.frame % 6 < 3;
  drawSpriteEx(img, en.x, en.y, en.w, en.h, {
    facing: en.facing, sx, sy, rot, dy, dx, alpha,
    tint: tintRed ? '#ff4d4d' : '#ffffff',
    tintAlpha: en.flash > 0 ? 0.85 : tintRed ? 0.45 : 0
  });
  if (en.alive && en.hp < en.maxHp) {
    const x = Math.round(en.x);
    const y = Math.round(en.y - 6);
    ctx.fillStyle = '#1a1c2c';
    ctx.fillRect(x - 1, y - 1, en.w + 2, 4);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(x, y, Math.max(0, en.w * (en.hpLag / en.maxHp)), 2);
    ctx.fillStyle = '#e43b44';
    ctx.fillRect(x, y, Math.max(0, en.w * (en.hp / en.maxHp)), 2);
  }
}

function drawSwordInHand() {
  const sw = SWORDS[state.swordIdx];
  const img = sprites[sw.spriteKey];
  ctx.save();
  ctx.translate(5, -7);
  ctx.rotate(player.swordAng);
  if (ready(img)) ctx.drawImage(img, -2, -14, 16, 16);
  else { ctx.fillStyle = sw.color; ctx.fillRect(-2, -6, 12, 4); }
  ctx.restore();
}

function drawHero() {
  const p = player;
  const dead = state.over > 0;
  const moving = p.grounded && Math.abs(p.vx) > 0.5 && !dead;
  const img = moving && Math.floor(state.frame / 6) % 2 === 0 ? sprites.heroWalk : sprites.heroIdle;
  const breathe = moving || dead ? 0 : Math.sin(state.frame * 0.08) * 0.03;
  const bob = moving ? -Math.abs(Math.sin(state.frame * 0.5)) * 1.5 : 0;
  let rot = clamp(p.vx / p.speed, -1.5, 1.5) * 0.1;
  let alpha = 1;
  if (dead) {
    const t = 150 - state.over;
    rot = -p.facing * Math.min(1.45, t * 0.14);
    alpha = 0.9;
  }
  const blink = p.hurt > 0 && state.frame % 4 < 2;
  drawSpriteEx(img, p.x, p.y, p.w, p.h, {
    facing: p.facing, sx: p.sq.x, sy: p.sq.y * (1 + breathe), rot, dy: bob, alpha,
    tint: '#ff4d4d', tintAlpha: blink ? 0.6 : 0,
    after: dead ? null : drawSwordInHand
  });
}

function drawBolt(b) {
  const a = b.life / b.max;
  const segs = 7;
  const pts = [[b.x, 0]];
  for (let i = 1; i <= segs; i++) {
    pts.push([b.x + (i === segs ? 0 : Math.sin(b.seed + i * 2.3 + state.frame * 0.7) * 7), b.y * (i / segs)]);
  }
  ctx.save();
  ctx.globalAlpha = a;
  ctx.lineJoin = 'round';
  [['#0095e9', 4], ['#73eff7', 2], ['#ffffff', 1]].forEach(([color, width]) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    pts.forEach(([x, y], i) => { if (i) ctx.lineTo(Math.round(x), Math.round(y)); else ctx.moveTo(Math.round(x), Math.round(y)); });
    ctx.stroke();
  });
  ctx.restore();
}

function drawText(text, x, y, color, font, outline = '#1a1c2c') {
  ctx.font = font;
  ctx.textAlign = 'center';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 3;
  ctx.strokeStyle = outline;
  ctx.strokeText(text, Math.round(x), Math.round(y));
  ctx.fillStyle = color;
  ctx.fillText(text, Math.round(x), Math.round(y));
  ctx.textAlign = 'left';
}

function draw() {
  ctx.clearRect(0, 0, W, H);
  ctx.save();
  if (state.shake > 0.1) {
    ctx.translate(Math.round(rnd(-1, 1) * state.shake), Math.round(rnd(-1, 1) * state.shake));
  }

  const bg = sprites.bg;
  if (ready(bg)) {
    ctx.drawImage(bg, 0, 0, W, H);
  } else {
    ctx.fillStyle = '#1a1c2c';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#3e8948';
    ctx.fillRect(0, GROUND_Y, W, 4);
    ctx.fillStyle = '#3a4466';
    ctx.fillRect(0, GROUND_Y + 4, W, H - GROUND_Y);
  }

  // sombras
  enemies.forEach(en => { if (en.alive) drawShadow(en.x + en.w / 2, en.w, Math.max(0, GROUND_Y - (en.y + en.h))); });
  drawShadow(player.x + 8, 14, Math.max(0, GROUND_Y - (player.y + player.h)));

  enemies.forEach(drawEnemy);

  // estela del Corte Relámpago
  state.ghosts.forEach(g => {
    drawSpriteEx(sprites.heroIdle, g.x, g.y, 16, 16, {
      facing: g.facing, alpha: 0.4 * (g.life / g.max), tint: '#63c74d', tintAlpha: 0.8
    });
  });

  drawHero();

  // tajo de la espada
  state.slashes.forEach(s => {
    const t = 1 - s.life / s.max;
    const end = -1.4 + 2.8 * easeOut(t);
    const start = end - 1.3;
    ctx.save();
    ctx.translate(Math.round(s.x), Math.round(s.y));
    ctx.scale(s.facing, 1);
    ctx.globalAlpha = s.life / s.max;
    ctx.lineCap = 'round';
    ctx.strokeStyle = s.color;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(6, 0, s.r, start, end);
    ctx.stroke();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(6, 0, s.r - 1, start + 0.2, end);
    ctx.stroke();
    ctx.restore();
  });

  state.projectiles.forEach(pr => {
    const img = sprites.fireball;
    const wob = Math.sin(pr.life * 0.5) * 0.6;
    if (ready(img)) drawSpriteEx(img, pr.x, pr.y + wob, 10, 6, { facing: pr.vx < 0 ? -1 : 1 });
    else { ctx.fillStyle = '#feae34'; ctx.fillRect(Math.floor(pr.x), Math.floor(pr.y), 10, 6); }
  });

  state.bolts.forEach(drawBolt);

  state.particles.forEach(pt => {
    const a = pt.life / pt.max;
    const s = Math.max(1, Math.round(pt.size * (0.4 + 0.6 * a)));
    ctx.globalAlpha = Math.min(1, a * 1.5);
    ctx.fillStyle = pt.color;
    ctx.fillRect(Math.round(pt.x - s / 2), Math.round(pt.y - s / 2), s, s);
  });
  ctx.globalAlpha = 1;

  // números de daño
  state.popups.forEach(pp => {
    ctx.globalAlpha = Math.min(1, pp.life / (pp.max * 0.35));
    drawText(pp.text, pp.x, pp.y, pp.color, 'bold 8px "Courier New", monospace');
  });
  ctx.globalAlpha = 1;

  ctx.restore();

  if (state.flash > 0) {
    ctx.fillStyle = `rgba(255, 255, 255, ${(state.flash / 10).toFixed(2)})`;
    ctx.fillRect(0, 0, W, H);
  }

  if (state.banner) {
    const b = state.banner;
    const pr = 1 - b.t / b.max;
    const alpha = pr < 0.15 ? pr / 0.15 : pr > 0.8 ? (1 - pr) / 0.2 : 1;
    const scale = 1 + (1 - easeOut(Math.min(1, pr / 0.2))) * 0.8;
    ctx.save();
    ctx.globalAlpha = clamp(alpha, 0, 1);
    ctx.translate(W / 2, 62);
    ctx.scale(scale, scale);
    drawText(b.text, 0, 0, b.color, 'bold 20px "Courier New", monospace');
    drawText(b.sub, 0, 14, '#ffffff', 'bold 9px "Courier New", monospace');
    ctx.restore();
  }

  if (state.over > 0) {
    ctx.fillStyle = 'rgba(13, 14, 21, 0.72)';
    ctx.fillRect(0, 0, W, H);
    drawText('GAME OVER', W / 2, 84, '#e43b44', 'bold 22px "Courier New", monospace');
    drawText(`Oleada ${state.wave}  -  Récord ${save.bestWave}`, W / 2, 104, '#fee761', 'bold 11px "Courier New", monospace');
    drawText('Tu progreso de armas se conserva', W / 2, 120, '#a7f070', 'bold 8px "Courier New", monospace');
  }
}

/* ---------------------------------------------------------------------
   Menú: pantalla de inicio, armas y bestiario
   --------------------------------------------------------------------- */
const screens = { main: $('menu'), weapons: $('panel-weapons'), bestiary: $('panel-bestiary') };

function fmt(n) { return Math.round(n).toLocaleString('es'); }

function showScreen(name) {
  Object.keys(screens).forEach(k => { if (screens[k]) screens[k].classList.toggle('hidden', k !== name); });
  state.mode = name ? 'menu' : 'play';
  const wrap = $('game-wrapper');
  if (wrap) wrap.classList.toggle('in-menu', !!name);
  releaseAllInput();
  if (name === 'main') renderMain();
  else if (name === 'weapons') renderWeapons();
  else if (name === 'bestiary') renderBestiary();
}

function openMenu() { showScreen('main'); }
function closeMenu() { showScreen(null); }
function toggleMenu() { if (state.mode === 'play') openMenu(); else closeMenu(); }

function renderMain() {
  const sub = $('menu-sub');
  if (sub) {
    sub.innerText = `Récord: oleada ${save.bestWave}   ·   Oro: ${fmt(save.gold)}   ·   Bajas: ${fmt(save.totalKills)}`;
  }
  const play = $('m-play');
  if (play) {
    const started = save.totalKills > 0 || save.levels.some(l => l > 1) || save.deaths > 0;
    play.innerText = started ? '▶ CONTINUAR' : '▶ JUGAR';
  }
}

function statRow(label, value, pct, nextPct) {
  const next = nextPct !== undefined ? `<b style="width:${Math.round(nextPct)}%"></b>` : '';
  return `<div class="stat"><div class="srow"><span class="k">${label}</span><span class="v">${value}</span></div>` +
    `<div class="bar">${next}<i style="width:${Math.round(pct)}%"></i></div></div>`;
}

function renderWeapons() {
  const body = $('weapons-body');
  if (!body) return;
  const gold = $('weapons-gold');
  if (gold) gold.innerText = `ORO: ${fmt(save.gold)}`;

  const all = SWORDS.map((s, i) => getSword(i));
  const maxDmg = Math.max(...all.map((s, i) => swordDmg(i, s.level + 1)));
  const maxRange = Math.max(...SWORDS.map(s => s.range));
  const maxRate = Math.max(...SWORDS.map(s => 60 / s.cooldown));
  const maxDps = Math.max(...all.map((s, i) => swordDmg(i, s.level + 1) * 60 / s.cooldown));

  body.innerHTML = all.map((sw, i) => {
    const st = save.swordStats[i];
    const cost = upgradeCost(i);
    const nextDmg = swordDmg(i, sw.level + 1);
    const dps = sw.dmg * 60 / sw.cooldown;
    const nextDps = nextDmg * 60 / sw.cooldown;
    const equipped = i === state.swordIdx;
    const canBuy = save.gold >= cost;
    return `<div class="card${equipped ? ' equipped' : ''}">
      <div class="card-head">
        <img class="pix" src="${spriteFiles[sw.spriteKey]}" alt="">
        <div>
          <div class="card-title" style="color:${sw.color}">${sw.name}</div>
          <div class="card-sub">Nivel ${sw.level}${equipped ? ' · EQUIPADA' : ''}</div>
        </div>
      </div>
      ${statRow('Daño', `${sw.dmg} <em>→ ${nextDmg}</em>`, sw.dmg / maxDmg * 100, nextDmg / maxDmg * 100)}
      ${statRow('Alcance', `${sw.range} px`, sw.range / maxRange * 100)}
      ${statRow('Velocidad', `${(60 / sw.cooldown).toFixed(1)} golpes/s`, 60 / sw.cooldown / maxRate * 100)}
      ${statRow('DPS', `${dps.toFixed(1)} <em>→ ${nextDps.toFixed(1)}</em>`, dps / maxDps * 100, nextDps / maxDps * 100)}
      <div class="skill"><b>${sw.skillName}</b> · recarga ${(sw.skillCooldown / 60).toFixed(1)} s<br><small>${sw.skillDesc}</small></div>
      <div class="life">Bajas ${fmt(st.kills)} · Daño total ${fmt(st.damage)} · Habilidades ${fmt(st.skills)}</div>
      <div class="card-actions">
        <button class="mbtn small" data-equip="${i}"${equipped ? ' disabled' : ''}>${equipped ? 'EQUIPADA' : 'EQUIPAR'}</button>
        <button class="mbtn small gold" data-upgrade="${i}"${canBuy ? '' : ' disabled'}>MEJORAR · ${fmt(cost)}g</button>
      </div>
    </div>`;
  }).join('');
}

function renderBestiary() {
  const body = $('bestiary-body');
  if (!body) return;
  const known = ENEMY_ORDER.filter(k => save.bestiary[k].kills > 0).length;
  const sum = $('bestiary-sum');
  if (sum) sum.innerText = `Descubiertos ${known}/${ENEMY_ORDER.length} · Bajas ${fmt(save.totalKills)}`;

  body.innerHTML = ENEMY_ORDER.map(key => {
    const e = ENEMIES[key];
    const b = save.bestiary[key];
    const src = spriteFiles[e.spriteKey];
    if (b.kills <= 0) {
      return `<div class="card locked">
        <div class="card-head"><img class="pix big" src="${src}" alt=""><div>
          <div class="card-title">???</div><div class="card-sub">Sin descubrir</div></div></div>
        <div class="skill"><small>Aparece desde la oleada ${e.from}. Derrota uno para ver sus estadísticas.</small></div>
      </div>`;
    }
    const st = enemyStats(key, b.maxWave);
    return `<div class="card">
      <div class="card-head"><img class="pix big" src="${src}" alt=""><div>
        <div class="card-title">${e.name}</div><div class="card-sub">Derrotados: ${fmt(b.kills)}</div></div></div>
      <div class="skill"><small>${e.desc}</small></div>
      <div class="rows">
        <div class="srow"><span class="k">Vida (oleada ${b.maxWave})</span><span class="v">${fmt(st.hp)}</span></div>
        <div class="srow"><span class="k">Vida base</span><span class="v">${e.baseHp}</span></div>
        <div class="srow"><span class="k">Daño por contacto</span><span class="v">${e.dps}/s</span></div>
        <div class="srow"><span class="k">Velocidad</span><span class="v">${Math.round(st.speed * 60)} px/s</span></div>
        <div class="srow"><span class="k">Recompensa</span><span class="v">+${st.gold} oro</span></div>
        <div class="srow"><span class="k">Aparece desde</span><span class="v">oleada ${e.from}</span></div>
      </div>
    </div>`;
  }).join('');
}

function onPanelClick(e) {
  const t = e.target.closest ? e.target.closest('button') : null;
  if (!t || t.disabled) return;
  if (t.dataset.back !== undefined) showScreen('main');
  else if (t.dataset.upgrade !== undefined) { upgradeSword(Number(t.dataset.upgrade), false); renderWeapons(); }
  else if (t.dataset.equip !== undefined) { equipSword(Number(t.dataset.equip)); renderWeapons(); }
}

if (screens.weapons) screens.weapons.addEventListener('click', onPanelClick);
if (screens.bestiary) screens.bestiary.addEventListener('click', onPanelClick);

function on(id, fn) { const el = $(id); if (el) el.addEventListener('click', fn); }
on('m-play', closeMenu);
on('m-weapons', () => showScreen('weapons'));
on('m-bestiary', () => showScreen('bestiary'));
on('btn-menu', () => { if (state.mode === 'play') openMenu(); });
on('m-reset', () => {
  if (!window.confirm || window.confirm('¿Borrar todo el progreso (armas, oro y bestiario)?')) {
    try { localStorage.removeItem(SAVE_KEY); } catch (e) { /* ignorar */ }
    save = defaultSave();
    state.swordIdx = 0;
    resetRun();
    renderMain();
  }
});

/* ---------------------------------------------------------------------
   Bucle principal (paso fijo de 60 updates/s)
   --------------------------------------------------------------------- */
let lastTs = 0;
let acc = 0;

function loop(ts) {
  if (!lastTs) lastTs = ts;
  acc += Math.min(100, ts - lastTs);
  lastTs = ts;
  while (acc >= STEP) {
    if (state.mode === 'play') update();
    acc -= STEP;
  }
  draw();
  updateHUD();
  requestAnimationFrame(loop);
}

showScreen('main');
