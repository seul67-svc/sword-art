const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

const W = 320;
const H = 180;
canvas.width = W;
canvas.height = H;
ctx.imageSmoothingEnabled = false;

const GROUND_Y = 148;
const GRAVITY = 0.45;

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
  requestAnimationFrame(loop);
}

for (let key in spriteFiles) {
  sprites[key] = new Image();
  sprites[key].onload = () => {
    loadedCount++;
    if (loadedCount === totalSprites && !gameStarted) {
      startGame();
    }
  };
  sprites[key].onerror = () => {
    console.warn("No se pudo cargar: " + spriteFiles[key]);
    loadedCount++;
    if (loadedCount === totalSprites && !gameStarted) {
      startGame();
    }
  };
  sprites[key].src = spriteFiles[key];
}

// Forzar inicio de respaldo a los 0.8 segundos por si alguna ruta de GitHub tarda
setTimeout(() => {
  if (!gameStarted) {
    console.log("Iniciando por seguridad...");
    startGame();
  }
}, 800);

const SWORDS = [
  { name: "Hoja Rápida", spriteKey: "swordFast", color: "#63c74d", baseDmg: 14, range: 24, cooldown: 14, skillCooldown: 150 },
  { name: "Mandoble Ígneo", spriteKey: "swordFire", color: "#e43b44", baseDmg: 30, range: 32, cooldown: 30, skillCooldown: 210 },
  { name: "Katana Rayo", spriteKey: "swordLightning", color: "#0095e9", baseDmg: 20, range: 28, cooldown: 20, skillCooldown: 180 }
];

let state = { gold: 0, wave: 1, upgradeCost: 15, swordIdx: 0, swordLevel: 1, frame: 0, projectiles: [], particles: [], over: 0 };

const player = {
  x: 60, y: GROUND_Y - 16, w: 16, h: 16, vx: 0, vy: 0, speed: 2.0, jumpForce: -6.8, grounded: true, facing: 1, hp: 100, maxHp: 100, atkTimer: 0, atkAnim: 0, skillTimer: 0, hurt: 0
};

let enemies = [];
const input = { left: false, right: false };

function bindBtn(id, prop) {
  const el = document.getElementById(id);
  if (!el) return;
  const on = e => { e.preventDefault(); input[prop] = true; };
  const off = e => { e.preventDefault(); input[prop] = false; };
  el.addEventListener('touchstart', on);
  el.addEventListener('touchend', off);
  el.addEventListener('touchcancel', off);
  el.addEventListener('mousedown', on);
  el.addEventListener('mouseup', off);
  el.addEventListener('mouseleave', off);
}

// Si la ventana pierde el foco, soltar las teclas para que no se quede caminando solo
window.addEventListener('blur', () => { input.left = false; input.right = false; });

bindBtn('btn-left', 'left');
bindBtn('btn-right', 'right');

const jumpBtn = document.getElementById('btn-jump');
if (jumpBtn) {
  jumpBtn.addEventListener('touchstart', e => { e.preventDefault(); jump(); });
  jumpBtn.addEventListener('mousedown', jump);
}
const atkBtn = document.getElementById('btn-attack');
if (atkBtn) {
  atkBtn.addEventListener('touchstart', e => { e.preventDefault(); attack(); });
  atkBtn.addEventListener('mousedown', attack);
}
const skillBtn = document.getElementById('btn-skill');
if (skillBtn) {
  skillBtn.addEventListener('touchstart', e => { e.preventDefault(); useSkill(); });
  skillBtn.addEventListener('mousedown', useSkill);
}
const switchBtn = document.getElementById('btn-switch');
if (switchBtn) {
  switchBtn.addEventListener('touchstart', e => { e.preventDefault(); switchSword(); });
  switchBtn.addEventListener('mousedown', switchSword);
}
const upgBtn = document.getElementById('btn-upgrade');
if (upgBtn) {
  upgBtn.addEventListener('touchstart', e => { e.preventDefault(); upgradeSword(); });
  upgBtn.addEventListener('mousedown', upgradeSword);
}

window.addEventListener('keydown', e => {
  const k = e.key.toLowerCase();
  if (k === 'arrowleft' || k === 'a') input.left = true;
  if (k === 'arrowright' || k === 'd') input.right = true;
  if (k === 'arrowup' || k === 'w' || k === ' ') jump();
  if (k === 'j' || k === 'z') attack();
  if (k === 'k' || k === 'x') useSkill();
  if (k === 'c') switchSword();
});

window.addEventListener('keyup', e => {
  const k = e.key.toLowerCase();
  if (k === 'arrowleft' || k === 'a') input.left = false;
  if (k === 'arrowright' || k === 'd') input.right = false;
});

function getSword() {
  const s = SWORDS[state.swordIdx];
  return { ...s, dmg: Math.floor(s.baseDmg * (1 + (state.swordLevel - 1) * 0.35)) };
}

function jump() {
  if (player.grounded) {
    player.vy = player.jumpForce;
    player.grounded = false;
    spawnParticles(player.x + 8, player.y + 16, "#8b9bb4", 6);
  }
}

function attack() {
  if (player.atkTimer > 0) return;
  const sword = getSword();
  player.atkTimer = sword.cooldown;
  player.atkAnim = 10;
  const hitCenterX = player.x + 8 + player.facing * (sword.range * 0.75);
  const hitCenterY = player.y + 8;
  enemies.forEach(en => {
    if (Math.abs((en.x + en.w/2) - hitCenterX) < sword.range + en.w / 2 && Math.abs((en.y + en.h/2) - hitCenterY) < 22) {
      damageEnemy(en, sword.dmg);
      en.vx = player.facing * 2.5;
    }
  });
}

function useSkill() {
  if (player.skillTimer > 0) return;
  const sword = getSword();
  player.skillTimer = sword.skillCooldown;
  if (state.swordIdx === 0) {
    player.x = Math.max(8, Math.min(W - 24, player.x + player.facing * 55));
    spawnParticles(player.x + 8, player.y + 8, "#63c74d", 14);
    enemies.forEach(en => { if (Math.abs((en.x + en.w/2) - (player.x + 8)) < 35) damageEnemy(en, sword.dmg * 1.6); });
  } else if (state.swordIdx === 1) {
    state.projectiles.push({ x: player.x + (player.facing === 1 ? 16 : -8), y: player.y + 4, vx: player.facing * 4.2, dmg: sword.dmg * 2.2, color: "#feae34", life: 60 });
  } else if (state.swordIdx === 2) {
    spawnParticles(player.x + 8, player.y + 8, "#0095e9", 22);
    enemies.forEach(en => { if (Math.abs((en.x + en.w/2) - (player.x + 8)) < 65) { damageEnemy(en, sword.dmg * 1.9); en.vy = -3.5; } });
  }
}

function switchSword() {
  state.swordIdx = (state.swordIdx + 1) % SWORDS.length;
  spawnParticles(player.x + 8, player.y + 8, getSword().color, 10);
  updateHUD();
}

function upgradeSword() {
  if (state.gold >= state.upgradeCost) {
    state.gold -= state.upgradeCost;
    state.swordLevel++;
    state.upgradeCost = Math.floor(state.upgradeCost * 1.5);
    player.hp = Math.min(player.maxHp, player.hp + 25);
    spawnParticles(player.x + 8, player.y + 8, "#fee761", 16);
    updateHUD();
  }
}

function loadBest() {
  try { return parseInt(localStorage.getItem('swordart_best') || '1', 10) || 1; } catch (e) { return 1; }
}
let bestWave = loadBest();

function endRun() {
  state.over = 150; // ~2.5 s de pantalla Game Over
  if (state.wave > bestWave) {
    bestWave = state.wave;
    try { localStorage.setItem('swordart_best', String(bestWave)); } catch (e) {}
  }
  input.left = false;
  input.right = false;
}

function resetRun() {
  player.hp = player.maxHp;
  player.x = 60;
  player.vx = 0;
  player.vy = 0;
  player.hurt = 0;
  state.wave = 1;
  state.gold = 0;
  state.swordLevel = 1;
  state.upgradeCost = 15;
  state.projectiles = [];
  enemies = [];
  spawnWave();
}

function spawnWave() {
  const isBoss = state.wave % 4 === 0;
  const count = isBoss ? 1 : 2 + Math.floor(state.wave * 0.7);
  const tier = Math.floor((state.wave - 1) / 2);
  for (let i = 0; i < count; i++) {
    const fromRight = Math.random() > 0.35;
    const spawnX = fromRight ? W + i * 28 : -20 - i * 28;
    let spriteKey = 'slime';
    let evoName = 'Slimes';
    if (isBoss) { spriteKey = 'boss'; evoName = 'JEFE DEMONIO'; }
    else if (tier >= 2) { spriteKey = 'knight'; evoName = 'Caballeros Oscuros'; }
    else if (tier === 1) { spriteKey = 'skeleton'; evoName = 'Esqueletos'; }
    const evoLabel = document.getElementById('evo-label');
    if (evoLabel) evoLabel.innerText = evoName;
    const size = isBoss ? 24 : 16;
    enemies.push({
      x: spawnX, y: GROUND_Y - size, w: size, h: size, vx: 0, vy: 0, spriteKey, isBoss,
      hp: (isBoss ? 160 : 28) * (1 + state.wave * 0.3), maxHp: (isBoss ? 160 : 28) * (1 + state.wave * 0.3),
      speed: (isBoss ? 0.55 : 0.85) + Math.min(0.8, tier * 0.12), facing: fromRight ? -1 : 1, hitFlash: 0
    });
  }
}

function damageEnemy(en, dmg) {
  en.hp -= dmg;
  en.hitFlash = 6;
  spawnParticles(en.x + en.w / 2, en.y + en.h / 2, "#fff", 5);
  if (en.hp <= 0) {
    state.gold += en.isBoss ? 35 + state.wave * 5 : 6 + state.wave;
    spawnParticles(en.x + en.w / 2, en.y + en.h / 2, "#e43b44", 14);
  }
}

function spawnParticles(x, y, color, count) {
  for (let i = 0; i < count; i++) {
    state.particles.push({ x, y, vx: (Math.random() - 0.5) * 3.5, vy: (Math.random() - 0.8) * 3.5, life: 16, color });
  }
}

function update() {
  if (state.over > 0) {
    state.over--;
    if (state.over === 0) resetRun();
    return;
  }
  state.frame++;
  if (input.left) { player.vx = -player.speed; player.facing = -1; }
  else if (input.right) { player.vx = player.speed; player.facing = 1; }
  else { player.vx = 0; }

  player.x = Math.max(4, Math.min(W - player.w - 4, player.x + player.vx));
  player.vy += GRAVITY;
  player.y += player.vy;
  if (player.y >= GROUND_Y - player.h) { player.y = GROUND_Y - player.h; player.vy = 0; player.grounded = true; }

  if (player.atkTimer > 0) player.atkTimer--;
  if (player.atkAnim > 0) player.atkAnim--;
  if (player.skillTimer > 0) player.skillTimer--;

  state.projectiles.forEach(p => {
    p.x += p.vx;
    p.life--;
    enemies.forEach(en => {
      if (p.x > en.x && p.x < en.x + en.w && p.y > en.y && p.y < en.y + en.h) { damageEnemy(en, p.dmg); p.life = 0; }
    });
  });
  state.projectiles = state.projectiles.filter(p => p.life > 0);

  enemies.forEach(en => {
    const dir = player.x > en.x ? 1 : -1;
    en.facing = dir;
    en.vx = en.vx * 0.8 + dir * en.speed * 0.2;
    en.x += en.vx;
    en.vy += GRAVITY;
    en.y += en.vy;
    if (en.y >= GROUND_Y - en.h) { en.y = GROUND_Y - en.h; en.vy = 0; }
    if (en.hitFlash > 0) en.hitFlash--;
    if (player.x < en.x + en.w && player.x + player.w > en.x && player.y < en.y + en.h && player.y + player.h > en.y) {
      if (!state.over) {
        player.hp -= en.isBoss ? 0.5 : 0.25;
        player.hurt = 6;
        if (player.hp <= 0) { player.hp = 0; endRun(); }
      }
    }
  });
  if (player.hurt > 0) player.hurt--;

  enemies = enemies.filter(en => en.hp > 0);
  if (enemies.length === 0) { state.wave++; spawnWave(); }
  state.particles.forEach(pt => { pt.x += pt.vx; pt.y += pt.vy; pt.life--; });
  state.particles = state.particles.filter(pt => pt.life > 0);
}

function drawSprite(img, x, y, w, h, facing, flash = false) {
  ctx.save();
  ctx.translate(Math.floor(x + w / 2), Math.floor(y + h / 2));
  if (facing === -1) ctx.scale(-1, 1);
  if (flash) ctx.filter = "brightness(3)";
  if (img && img.complete && img.naturalWidth !== 0) {
    ctx.drawImage(img, -w / 2, -h / 2, w, h);
  } else {
    // Dibujo de respaldo si la imagen no cargó
    ctx.fillStyle = "#ff00ff";
    ctx.fillRect(-w / 2, -h / 2, w, h);
  }
  ctx.restore();
}

function draw() {
  ctx.clearRect(0, 0, W, H);
  const bg = sprites.bg;
  if (bg && bg.complete && bg.naturalWidth !== 0) {
    ctx.drawImage(bg, 0, 0, W, H);
  } else {
    // Fondo de respaldo si la imagen no cargó
    ctx.fillStyle = "#1a1c2c";
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = "#3e8948";
    ctx.fillRect(0, GROUND_Y, W, 4);
    ctx.fillStyle = "#3a4466";
    ctx.fillRect(0, GROUND_Y + 4, W, H - GROUND_Y);
  }

  enemies.forEach(en => {
    drawSprite(sprites[en.spriteKey], en.x, en.y, en.w, en.h, en.facing, en.hitFlash > 0);
    ctx.fillStyle = "#000"; ctx.fillRect(en.x, en.y - 5, en.w, 3);
    ctx.fillStyle = "#e43b44"; ctx.fillRect(en.x, en.y - 5, en.w * (en.hp / en.maxHp), 3);
  });

  const isMoving = Math.abs(player.vx) > 0.1;
  const heroSprite = (isMoving && Math.floor(state.frame / 8) % 2 === 0) ? sprites.heroWalk : sprites.heroIdle;
  ctx.save();
  if (player.hurt > 0 && state.frame % 4 < 2) ctx.globalAlpha = 0.45;
  drawSprite(heroSprite, player.x, player.y, player.w, player.h, player.facing);

  const sword = getSword();
  ctx.save();
  const handX = Math.floor(player.x + 8 + player.facing * 5);
  const handY = Math.floor(player.y + 9);
  ctx.translate(handX, handY);
  if (player.facing === -1) ctx.scale(-1, 1);
  if (player.atkAnim > 0) ctx.rotate(Math.PI / 2.2);
  else ctx.rotate(-Math.PI / 6);
  const swordImg = sprites[sword.spriteKey];
  if (swordImg && swordImg.complete && swordImg.naturalWidth !== 0) {
    ctx.drawImage(swordImg, -2, -14, 16, 16);
  } else {
    ctx.fillStyle = sword.color;
    ctx.fillRect(-2, -6, 12, 4);
  }
  ctx.restore();
  ctx.restore(); // cierra el parpadeo de daño

  if (player.atkAnim > 0) {
    ctx.strokeStyle = sword.color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    const arcX = player.x + 8 + player.facing * 12;
    ctx.arc(arcX, player.y + 8, sword.range * 0.65, -Math.PI/2, Math.PI/2, player.facing === -1);
    ctx.stroke();
  }

  state.projectiles.forEach(p => {
    const img = sprites.fireball;
    if (img && img.complete && img.naturalWidth !== 0) {
      drawSprite(img, p.x, p.y, 10, 6, p.vx < 0 ? -1 : 1);
    } else {
      ctx.fillStyle = p.color;
      ctx.fillRect(Math.floor(p.x), Math.floor(p.y), 10, 6);
    }
  });

  state.particles.forEach(pt => {
    ctx.fillStyle = pt.color;
    ctx.fillRect(Math.floor(pt.x), Math.floor(pt.y), 2, 2);
  });

  if (state.over > 0) {
    ctx.fillStyle = 'rgba(13, 14, 21, 0.72)';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#e43b44';
    ctx.font = 'bold 22px "Courier New", monospace';
    ctx.fillText('GAME OVER', W / 2, 88);
    ctx.fillStyle = '#fee761';
    ctx.font = 'bold 11px "Courier New", monospace';
    ctx.fillText(`Oleada ${state.wave}  -  Récord ${bestWave}`, W / 2, 108);
    ctx.textAlign = 'left';
  }
}

function updateHUD() {
  const sword = getSword();
  const hpVal = document.getElementById('hp-val');
  if (hpVal) hpVal.innerText = `${Math.ceil(player.hp)}/${player.maxHp}`;
  const hpFill = document.getElementById('hp-fill');
  if (hpFill) hpFill.style.width = `${Math.max(0, (player.hp / player.maxHp) * 100)}%`;
  const waveLabel = document.getElementById('wave-label');
  if (waveLabel) waveLabel.innerText = `OLEADA ${state.wave}`;
  const goldLabel = document.getElementById('gold-label');
  if (goldLabel) goldLabel.innerText = `ORO: ${state.gold}`;
  const swordLabel = document.getElementById('sword-label');
  if (swordLabel) swordLabel.innerText = `${sword.name} Lv.${state.swordLevel}`;
  const costLabel = document.getElementById('cost-label');
  if (costLabel) costLabel.innerText = `${state.upgradeCost}g`;
}

// Paso fijo de 60 updates/s: el juego va igual en pantallas de 60, 90 o 120 Hz
const STEP = 1000 / 60;
let lastTs = 0;
let acc = 0;

function loop(ts) {
  if (!lastTs) lastTs = ts;
  acc += Math.min(100, ts - lastTs);
  lastTs = ts;
  while (acc >= STEP) {
    update();
    acc -= STEP;
  }
  draw();
  updateHUD();
  requestAnimationFrame(loop);
}
