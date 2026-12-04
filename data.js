const W = 320;          // unidades lógicas
const H = 180;
const SCALE = 4;        // el lienzo real es de 1280x720 (héroe 64px, jefes 96px)
const GROUND_Y = 148;

/* ---------------------------------------------------------------------
   Categorías
   --------------------------------------------------------------------- */
const SWORD_CATS = {
  basica:     { name: 'Básica',     color: '#c9d4de', order: 0 },
  elemental:  { name: 'Elemental',  color: '#41a6f6', order: 1 },
  elite:      { name: 'Élite',      color: '#a78bd6', order: 2 },
  mistica:    { name: 'Mística',    color: '#f4f4f4', order: 3 },
  legendaria: { name: 'Legendaria', color: '#ef7d57', order: 4 },
  ancestral:  { name: 'Ancestral',  color: '#b46cff', order: 5 }
};
const ENEMY_CATS = {
  escoria:    { name: 'Escoria',     desc: 'Básicos para las hordas rápidas.', order: 0 },
  vanguardia: { name: 'Vanguardias', desc: 'Retos tácticos de tamaño medio.', order: 1 },
  jefe:       { name: 'Jefes',       desc: 'Colosos que cierran cada fase.', order: 2 },
  elemental:  { name: 'Elementales', desc: 'Naturalezas puras de poder.', order: 3 }
};

/* ---------------------------------------------------------------------
   Armas (10). Solo la Hoja Rápida viene desbloqueada: el resto sale de cofres.
   --------------------------------------------------------------------- */
const SWORDS = [
  {
    id: 'katana', name: 'Hoja Rápida', sprite: 'sword_fast', color: '#dff3ff', cat: 'basica',
    baseDmg: 14, range: 24, cooldown: 14, skillCooldown: 150, skillMult: 1.6, upBase: 15, skill: 'dash',
    skillName: 'Corte Relámpago',
    skillDesc: 'Te lanzas hacia delante atravesando enemigos (160% de daño). Eres invulnerable durante el impulso.'
  },
  {
    id: 'fire', name: 'Mandoble Ígneo', sprite: 'sword_magma', color: '#ef7d57', cat: 'elemental',
    baseDmg: 30, range: 32, cooldown: 30, skillCooldown: 210, skillMult: 2.2, upBase: 30, skill: 'fireball',
    skillName: 'Bola de Fuego',
    skillDesc: 'Lanza una bola de fuego que explota al impactar (220% de daño y explosión en área).'
  },
  {
    id: 'thunder', name: 'Espada Trueno', sprite: 'sword_lightning', color: '#41a6f6', cat: 'elemental',
    baseDmg: 20, range: 28, cooldown: 20, skillCooldown: 180, skillMult: 1.9, upBase: 30, skill: 'storm',
    skillName: 'Tormenta',
    skillDesc: 'Descarga rayos sobre los enemigos cercanos (190% de daño) y los lanza por los aires.'
  },
  {
    id: 'dragon', name: 'Dragón Celeste', sprite: 'sword_dragon', color: '#73eff7', cat: 'elemental',
    baseDmg: 32, range: 34, cooldown: 22, skillCooldown: 230, skillMult: 2.2, upBase: 38, skill: 'dragon',
    skillName: 'Dragón de Agua',
    skillDesc: 'Un dragón de agua recorre la pantalla perforando enemigos (220% de daño a cada uno).'
  },
  {
    id: 'void', name: 'Colmillo del Vacío', sprite: 'sword_void', color: '#a78bd6', cat: 'elite',
    baseDmg: 26, range: 28, cooldown: 22, skillCooldown: 240, skillMult: 2.4, upBase: 55, skill: 'void',
    skillName: 'Singularidad',
    skillDesc: 'Crea una esfera oscura que atrae a los enemigos y los destroza (240% de daño total durante 1.5 s).'
  },
  {
    id: 'dream', name: 'Filo Onírico', sprite: 'sword_dream', color: '#f4f4f4', cat: 'mistica',
    baseDmg: 22, range: 30, cooldown: 15, skillCooldown: 200, skillMult: 1.8, upBase: 70, skill: 'nova',
    skillName: 'Resplandor',
    skillDesc: 'Una onda de luz sale de ti, empuja a los enemigos (180% de daño) y te cura 10 de vida.'
  },
  {
    id: 'solar', name: 'Espada Solar', sprite: 'sword_solar', color: '#ffcd75', cat: 'mistica',
    baseDmg: 34, range: 30, cooldown: 24, skillCooldown: 260, skillMult: 2.6, upBase: 85, skill: 'beam',
    skillName: 'Rayo Solar',
    skillDesc: 'Un haz de luz atraviesa todo lo que tengas delante (260% de daño) y aturde.'
  },
  {
    id: 'frost', name: 'Hoja de Escarcha', sprite: 'sword_frost', color: '#8fb8dc', cat: 'legendaria',
    baseDmg: 38, range: 32, cooldown: 19, skillCooldown: 240, skillMult: 1.7, upBase: 110, skill: 'frost',
    skillName: 'Ventisca',
    skillDesc: 'Congela a los enemigos cercanos durante casi 2 s (170% de daño y reciben +25% de daño mientras estén congelados).'
  },
  {
    id: 'star', name: 'Estrella Ardiente', sprite: 'sword_fire', color: '#ffcd75', cat: 'legendaria',
    baseDmg: 48, range: 34, cooldown: 30, skillCooldown: 250, skillMult: 2.4, upBase: 120, skill: 'quake',
    skillName: 'Estallido Estelar',
    skillDesc: 'Pilares de fuego estallan en línea delante de ti (240% de daño) y dejan el suelo ardiendo.'
  },
  {
    id: 'cosmic', name: 'Espada Estelar', sprite: 'sword_cosmic', color: '#7a6bd6', cat: 'ancestral',
    baseDmg: 44, range: 36, cooldown: 17, skillCooldown: 220, skillMult: 1.1, upBase: 160, skill: 'meteor',
    skillName: 'Lluvia Estelar',
    skillDesc: 'Hace caer 8 estrellas delante de ti. Cada una explota en área (110% de daño).'
  }
];
const MAX_LEVEL = 10;
const swordDmg = (idx, lvl) => Math.floor(SWORDS[idx].baseDmg * (1 + (lvl - 1) * 0.35));
const upgradeCostFor = (idx, lvl) => Math.floor(SWORDS[idx].upBase * Math.pow(1.42, lvl - 1));

/* ---------------------------------------------------------------------
   Cofres y recompensas
   gold: [min,max] monedas · potion: prob. de poción · stones: [min,max] piedras de mejora
   sword: {p, cats:{categoria:peso}} · buff: prob. de mejora temporal
   --------------------------------------------------------------------- */
const CHESTS = {
  wood:   { price: 50, name: 'Cofre de Madera', sprite: 'chest_wood', color: '#b5835a',
            desc: 'Monedas y pociones rápidas.',
            gold: [12, 28], potion: 0.5, stones: [0, 0], sword: null, buff: 0 },
  gold:   { price: 160, name: 'Cofre Dorado', sprite: 'chest_gold', color: '#ffcd75',
            desc: 'Materiales de mejora y espadas Básicas o Elementales.',
            gold: [30, 60], potion: 0.3, stones: [1, 2], sword: { p: 0.4, cats: { basica: 1, elemental: 3 } }, buff: 0 },
  epic:   { price: 420, name: 'Cofre Épico', sprite: 'chest_epic', color: '#c36bff',
            desc: 'Espadas Élite o Místicas y mejoras temporales.',
            gold: [60, 110], potion: 0.3, stones: [2, 3], sword: { p: 0.5, cats: { elite: 1, mistica: 2 } }, buff: 1 },
  legend: { price: 1000, name: 'Cofre Legendario', sprite: 'chest_legend', color: '#e04a5a',
            desc: 'Espadas Legendarias o el arma Ancestral.',
            gold: [120, 200], potion: 0, stones: [3, 5], sword: { p: 1, cats: { legendaria: 4, ancestral: 1 } }, buff: 1 }
};
const BUFFS = {
  rage:  { name: 'Furia', desc: '+50% de daño', time: 1800, color: '#ef7d57' },
  haste: { name: 'Celeridad', desc: 'Ataques 35% más rápidos', time: 1800, color: '#73eff7' },
  aegis: { name: 'Égida', desc: '-40% de daño recibido', time: 1800, color: '#ffcd75' }
};

/* ---------------------------------------------------------------------
   Enemigos: 7 familias x (chico, mediano, jefe) = 21
   tier: 's' chico, 'm' mediano, 'b' jefe
   move: walk | hop | float
   abilities: ver game.js (lunge, spit, lob, leap, stomp, blink, summon, spikes, bolts, sweep, zone)
   --------------------------------------------------------------------- */
const ENEMIES = {
  /* ------------------------ MUNDO 1 ------------------------ */
  ice_s: {
    name: 'Chispa Gélida', family: 'ice', tier: 's', world: 1, hp: 26, speed: 1.1, dps: 10, gold: 3, move: 'walk',
    abilities: [{ t: 'lunge', cd: 170, tele: 22, speed: 4.4, len: 14 }],
    desc: 'Duendecillo de hielo. Se lanza contra ti en embestidas veloces.',
    skills: 'Embestida gélida'
  },
  ice_m: {
    name: 'Golem de Escarcha', family: 'ice', tier: 'm', world: 1, hp: 90, speed: 0.55, dps: 14, gold: 8, move: 'walk', armor: 0.25,
    abilities: [{ t: 'stomp', cd: 260, tele: 24, r: 34, dmg: 10, slow: 90 }],
    desc: 'Armadura de cristal que absorbe parte del daño. Su pisotón te ralentiza.',
    skills: 'Armadura (-25% daño) · Pisotón que ralentiza'
  },
  ice_b: {
    name: 'Coloso de Cristal', family: 'ice', tier: 'b', world: 1, hp: 520, speed: 0.45, dps: 24, gold: 50, move: 'walk', armor: 0.3,
    abilities: [
      { t: 'spikes', cd: 230, tele: 30, n: 5, gap: 15, dmg: 14, kind: 'ice' },
      { t: 'summon', cd: 560, tele: 34, id: 'ice_s', n: 2, max: 4 },
      { t: 'leap', cd: 340, tele: 26, dmg: 16, r: 40, waves: true }
    ],
    desc: 'Guardián del pantano. Las estacas de hielo brotan del suelo en línea.',
    skills: 'Estacas de hielo · Invoca Chispas Gélidas · Salto con onda de choque · Furia al 50%'
  },
  slime_s: {
    name: 'Slime Verde', family: 'slime', tier: 's', world: 1, hp: 24, speed: 0.9, dps: 10, gold: 3, move: 'hop',
    abilities: [],
    desc: 'Gelatina saltarina. Rebota hacia ti.',
    skills: 'Saltos'
  },
  slime_m: {
    name: 'Espectro Viscoso', family: 'slime', tier: 'm', world: 1, hp: 80, speed: 0.55, dps: 14, gold: 8, move: 'walk', keep: 80,
    abilities: [{ t: 'lob', cd: 190, tele: 18, proj: 'goo', dmg: 8, slow: 100 }],
    desc: 'Humanoide de baba. Mantiene la distancia y escupe goo pegajoso.',
    skills: 'Escupe baba que ralentiza'
  },
  slime_b: {
    name: 'Titán Gelatinoso', family: 'slime', tier: 'b', world: 1, hp: 480, speed: 0.8, dps: 24, gold: 55, move: 'hop',
    abilities: [
      { t: 'leap', cd: 260, tele: 24, dmg: 15, r: 44, waves: false },
      { t: 'summon', cd: 520, tele: 34, id: 'slime_s', n: 3, max: 5 }
    ],
    split: { id: 'slime_s', n: 3 },
    desc: 'Masa de baba gigante. Se divide en slimes al caer.',
    skills: 'Salto aplastante · Invoca slimes · Se divide al morir · Furia al 50%'
  },
  mud_s: {
    name: 'Fango', family: 'mud', tier: 's', world: 1, hp: 40, speed: 0.5, dps: 10, gold: 3, move: 'walk', puddle: 110,
    abilities: [],
    desc: 'Charco de barro viviente. Lento y resistente.',
    skills: 'Deja charcos que ralentizan'
  },
  mud_m: {
    name: 'Lodoso', family: 'mud', tier: 'm', world: 1, hp: 110, speed: 0.55, dps: 14, gold: 8, move: 'walk', keep: 90,
    abilities: [{ t: 'lob', cd: 170, tele: 18, proj: 'mud', dmg: 9, slow: 100, zone: true }],
    desc: 'Lanza bolas de barro en arco que dejan charcos.',
    skills: 'Bolas de barro en arco'
  },
  mud_b: {
    name: 'Abominación de Lodo', family: 'mud', tier: 'b', world: 1, hp: 560, speed: 0.45, dps: 24, gold: 60, move: 'walk',
    abilities: [
      { t: 'stomp', cd: 240, tele: 24, r: 48, dmg: 14, waves: true },
      { t: 'lob', cd: 200, tele: 20, proj: 'mud', dmg: 9, slow: 100, zone: true, n: 3 },
      { t: 'summon', cd: 540, tele: 34, id: 'mud_s', n: 2, max: 4 }
    ],
    desc: 'Montaña de barro con muchos rostros. Su pisotón agita el suelo.',
    skills: 'Pisotón con ondas · Lluvia de barro · Invoca Fangos · Furia al 50%'
  },
  wraith_s: {
    name: 'Fuego Fatuo', family: 'wraith', tier: 's', world: 1, hp: 22, speed: 0.9, dps: 10, gold: 3, move: 'float',
    abilities: [],
    desc: 'Llama fantasma que flota y te persigue.',
    skills: 'Vuela'
  },
  wraith_m: {
    name: 'Velo Errante', family: 'wraith', tier: 'm', world: 1, hp: 70, speed: 0.6, dps: 14, gold: 8, move: 'float', keep: 85,
    abilities: [
      { t: 'blink', cd: 300 },
      { t: 'spit', cd: 150, tele: 20, proj: 'bolt', dmg: 9 }
    ],
    desc: 'Hechicero etéreo. Aparece a tu lado y lanza orbes arcanos.',
    skills: 'Teletransporte · Orbes arcanos'
  },
  wraith_b: {
    name: 'Arconte Violeta', family: 'wraith', tier: 'b', world: 1, hp: 520, speed: 0.6, dps: 24, gold: 65, move: 'float', keep: 70,
    abilities: [
      { t: 'bolts', cd: 180, tele: 20, n: 5, spread: 0.9, proj: 'bolt', dmg: 9 },
      { t: 'blink', cd: 320 },
      { t: 'zone', cd: 380, tele: 26, dmg: 'void' },
      { t: 'summon', cd: 560, tele: 34, id: 'wraith_s', n: 2, max: 4 }
    ],
    desc: 'Señor de los velos. Sus tentáculos de luz castigan todo el escenario.',
    skills: 'Abanico de orbes · Teletransporte · Zonas de vacío · Invoca Fuegos Fatuos · Furia al 50%'
  },

  /* ------------------------ MUNDO 2 ------------------------ */
  gul_s: {
    name: 'Mordedor', family: 'gul', tier: 's', world: 0, hp: 42, speed: 1.0, dps: 11, gold: 3, move: 'walk',
    abilities: [{ t: 'lunge', cd: 140, tele: 18, speed: 4.8, len: 14 }],
    desc: 'Criatura encapuchada de colmillos afilados. Muy veloz.',
    skills: 'Embestida'
  },
  gul_m: {
    name: 'Mordedor Acorazado', family: 'gul', tier: 'm', world: 0, hp: 120, speed: 0.85, dps: 15, gold: 8, move: 'walk', armor: 0.2,
    abilities: [{ t: 'lunge', cd: 170, tele: 22, speed: 4.6, len: 22 }],
    desc: 'Con hombrera y púas. Su embestida recorre media pantalla.',
    skills: 'Coraza (-20% daño) · Embestida larga'
  },
  gul_b: {
    name: 'Devastador Sepulcral', family: 'gul', tier: 'b', world: 0, hp: 600, speed: 0.5, dps: 26, gold: 70, move: 'walk', armor: 0.1,
    abilities: [
      { t: 'leap', cd: 250, tele: 26, dmg: 18, r: 46, waves: true },
      { t: 'summon', cd: 540, tele: 34, id: 'gul_s', n: 2, max: 4 }
    ],
    desc: 'Bruto con cráneo y hombrera de acero. Cada salto sacude el suelo.',
    skills: 'Salto con onda de choque · Invoca Mordedores · Furia al 50%'
  },
  skel_s: {
    name: 'Soldado Esquelético', family: 'skel', tier: 's', world: 0, hp: 38, speed: 0.85, dps: 11, gold: 3, move: 'walk', shield: true,
    abilities: [{ t: 'sweep', cd: 150, tele: 18, range: 24, dmg: 8 }],
    desc: 'Muerto armado con escudo y espada.',
    skills: 'Escudo (bloquea 50% salvo al atacar) · Tajo'
  },
  skel_m: {
    name: 'Nigromante Errante', family: 'skel', tier: 'm', world: 0, hp: 90, speed: 0.5, dps: 14, gold: 8, move: 'walk', keep: 90,
    abilities: [{ t: 'spit', cd: 160, tele: 20, proj: 'bone', dmg: 9 }],
    desc: 'Esqueleto con báculo. Mantiene la distancia y lanza huesos.',
    skills: 'Proyectiles de hueso'
  },
  skel_b: {
    name: 'Archilich', family: 'skel', tier: 'b', world: 0, hp: 640, speed: 0.4, dps: 24, gold: 75, move: 'walk', keep: 70,
    abilities: [
      { t: 'bolts', cd: 170, tele: 20, n: 5, spread: 0.8, proj: 'bone', dmg: 9 },
      { t: 'spikes', cd: 260, tele: 30, n: 5, gap: 16, dmg: 14, kind: 'bone' },
      { t: 'summon', cd: 560, tele: 34, id: 'skel_s', n: 3, max: 5 }
    ],
    desc: 'Mago esquelético de túnica azul. Los huesos brotan bajo tus pies.',
    skills: 'Abanico de huesos · Estacas óseas · Invoca Soldados · Furia al 50%'
  },
  orc_s: {
    name: 'Goblin Casco', family: 'orc', tier: 's', world: 0, hp: 50, speed: 0.95, dps: 11, gold: 3, move: 'walk', shield: true,
    abilities: [{ t: 'lunge', cd: 170, tele: 20, speed: 4.0, len: 12 }],
    desc: 'Goblin con yelmo y escudo de madera.',
    skills: 'Escudo (bloquea 50% salvo al atacar) · Embestida con escudo'
  },
  orc_m: {
    name: 'Orco Maza', family: 'orc', tier: 'm', world: 0, hp: 140, speed: 0.55, dps: 15, gold: 8, move: 'walk', armor: 0.2,
    abilities: [{ t: 'stomp', cd: 210, tele: 24, r: 32, dmg: 12, waves: true }],
    desc: 'Orco con maza de pinchos. Cada mazazo lanza ondas por el suelo.',
    skills: 'Coraza (-20% daño) · Mazazo con ondas de choque'
  },
  orc_b: {
    name: 'Señor Orco', family: 'orc', tier: 'b', world: 0, hp: 700, speed: 0.5, dps: 28, gold: 85, move: 'walk', armor: 0.15,
    abilities: [
      { t: 'leap', cd: 230, tele: 26, dmg: 18, r: 46, waves: true },
      { t: 'stomp', cd: 200, tele: 24, r: 50, dmg: 14, waves: true },
      { t: 'summon', cd: 560, tele: 34, id: 'orc_s', n: 2, max: 4 }
    ],
    desc: 'El rey de la horda. Al enfurecerse nadie lo detiene.',
    skills: 'Salto · Mazazo con ondas · Invoca Goblins · Furia al 50%'
  },

  /* ------------------------ MUNDO 3: ELEMENTALES ------------------------ */
  elem_fire_s: { name: 'Ascua', family: 'efire', tier: 's', world: 2, elem: true, hp: 60, speed: 1.0, dps: 12, gold: 3, move: 'float',
    abilities: [{ t: 'lunge', cd: 150, tele: 18, speed: 4.6, len: 14 }], desc: 'Llama traviesa que se lanza contra ti.', skills: 'Embestida ardiente' },
  elem_fire_m: { name: 'Llamarada', family: 'efire', tier: 'm', world: 2, elem: true, hp: 160, speed: 0.6, dps: 16, gold: 8, move: 'float', keep: 85,
    abilities: [{ t: 'lob', cd: 160, tele: 18, proj: 'fire', dmg: 10, zone: true }], desc: 'Espíritu de fuego que lanza bolas incendiarias.', skills: 'Bolas de fuego que dejan brasas' },
  elem_fire_b: { name: 'Coloso Ígneo', family: 'efire', tier: 'b', world: 2, elem: true, hp: 800, speed: 0.55, dps: 30, gold: 90, move: 'walk', keep: 50,
    abilities: [{ t: 'lob', cd: 170, tele: 20, proj: 'fire', dmg: 11, zone: true, n: 3 }, { t: 'leap', cd: 250, tele: 26, dmg: 20, r: 46, waves: true }, { t: 'summon', cd: 540, tele: 34, id: 'elem_fire_s', n: 3, max: 5 }],
    desc: 'Demonio de llamas vivas. Todo lo que toca arde.', skills: 'Lluvia de fuego · Salto con ondas · Invoca Ascuas · Furia al 50%' },
  elem_water_s: { name: 'Gota Errante', family: 'ewater', tier: 's', world: 2, elem: true, hp: 56, speed: 0.9, dps: 12, gold: 3, move: 'hop',
    abilities: [], desc: 'Burbuja de agua que rebota hacia ti.', skills: 'Saltos' },
  elem_water_m: { name: 'Espíritu Marino', family: 'ewater', tier: 'm', world: 2, elem: true, hp: 150, speed: 0.6, dps: 16, gold: 8, move: 'walk', keep: 80,
    abilities: [{ t: 'spit', cd: 150, tele: 18, proj: 'water', dmg: 10, slow: 90 }], desc: 'Humanoide de agua que dispara chorros ralentizantes.', skills: 'Chorros que ralentizan' },
  elem_earth_s: { name: 'Piedra Viva', family: 'eearth', tier: 's', world: 2, elem: true, hp: 80, speed: 0.55, dps: 12, gold: 3, move: 'hop', armor: 0.2,
    abilities: [], desc: 'Roca animada, resistente y lenta.', skills: 'Coraza (-20% daño)' },
  elem_earth_m: { name: 'Gólem Musgoso', family: 'eearth', tier: 'm', world: 2, elem: true, hp: 210, speed: 0.5, dps: 17, gold: 8, move: 'walk', armor: 0.3,
    abilities: [{ t: 'stomp', cd: 230, tele: 24, r: 36, dmg: 12, waves: true }], desc: 'Gólem cubierto de musgo con puñetazos sísmicos.', skills: 'Coraza (-30% daño) · Pisotón con ondas' },
  elem_earth_b: { name: 'Titán de Roca', family: 'eearth', tier: 'b', world: 2, elem: true, hp: 950, speed: 0.45, dps: 32, gold: 95, move: 'walk', armor: 0.35,
    abilities: [{ t: 'stomp', cd: 210, tele: 24, r: 52, dmg: 16, waves: true }, { t: 'spikes', cd: 240, tele: 30, n: 6, gap: 15, dmg: 15, kind: 'rock' }, { t: 'summon', cd: 540, tele: 34, id: 'elem_earth_s', n: 2, max: 4 }],
    desc: 'Coloso de piedra con cuernos. Hace brotar rocas bajo tus pies.', skills: 'Pisotón · Estacas de roca · Invoca Piedras Vivas · Furia al 50%' },
  elem_wind_s: { name: 'Torbellino', family: 'ewind', tier: 's', world: 2, elem: true, hp: 52, speed: 1.2, dps: 11, gold: 3, move: 'float',
    abilities: [{ t: 'lunge', cd: 130, tele: 14, speed: 5.0, len: 16 }], desc: 'Remolino veloz y esquivo.', skills: 'Embestida veloz' },
  elem_wind_m: { name: 'Sílfide', family: 'ewind', tier: 'm', world: 2, elem: true, hp: 140, speed: 0.7, dps: 15, gold: 8, move: 'float', keep: 85,
    abilities: [{ t: 'blink', cd: 240 }, { t: 'spit', cd: 140, tele: 16, proj: 'wind', dmg: 9 }], desc: 'Espíritu del aire que aparece a tu lado.', skills: 'Teletransporte · Cuchillas de viento' },
  elem_thunder_s: { name: 'Chispa Voltaica', family: 'ethunder', tier: 's', world: 2, elem: true, hp: 58, speed: 1.1, dps: 12, gold: 3, move: 'float',
    abilities: [{ t: 'lunge', cd: 140, tele: 16, speed: 5.0, len: 14 }], desc: 'Esfera eléctrica nerviosa.', skills: 'Embestida eléctrica' },
  elem_thunder_m: { name: 'Fulgor', family: 'ethunder', tier: 'm', world: 2, elem: true, hp: 160, speed: 0.75, dps: 16, gold: 8, move: 'walk',
    abilities: [{ t: 'bolts', cd: 170, tele: 18, n: 3, spread: 0.7, proj: 'spark', dmg: 9 }], desc: 'Humanoide de rayos que dispara abanicos de chispas.', skills: 'Abanico de chispas' },
  elem_thunder_b: { name: 'Señor del Rayo', family: 'ethunder', tier: 'b', world: 2, elem: true, hp: 850, speed: 0.6, dps: 30, gold: 100, move: 'walk', keep: 60,
    abilities: [{ t: 'bolts', cd: 160, tele: 18, n: 7, spread: 1.1, proj: 'spark', dmg: 10 }, { t: 'blink', cd: 300 }, { t: 'zone', cd: 360, tele: 26, dmg: 'void' }, { t: 'summon', cd: 540, tele: 34, id: 'elem_thunder_s', n: 3, max: 5 }],
    desc: 'Árbol de relámpagos con forma humana. Castiga todo el escenario.', skills: 'Abanico de chispas · Teletransporte · Zonas de descarga · Invoca Chispas · Furia al 50%' },
  elem_light_s: { name: 'Orbe Lunar', family: 'elight', tier: 's', world: 2, elem: true, hp: 54, speed: 0.8, dps: 11, gold: 3, move: 'float',
    abilities: [], desc: 'Orbe de luz suave que te sigue.', skills: 'Vuela' },
  elem_light_m: { name: 'Dama Radiante', family: 'elight', tier: 'm', world: 2, elem: true, hp: 150, speed: 0.55, dps: 15, gold: 8, move: 'float', keep: 90,
    abilities: [{ t: 'spit', cd: 150, tele: 18, proj: 'light', dmg: 10 }], desc: 'Figura luminosa que dispara rayos de luz.', skills: 'Rayos de luz' },
  elem_shadow_s: { name: 'Orbe Sombrío', family: 'eshadow', tier: 's', world: 2, elem: true, hp: 58, speed: 0.9, dps: 12, gold: 3, move: 'float',
    abilities: [{ t: 'blink', cd: 260 }], desc: 'Esfera oscura que parpadea.', skills: 'Teletransporte' },
  elem_shadow_m: { name: 'Sombra Errante', family: 'eshadow', tier: 'm', world: 2, elem: true, hp: 160, speed: 0.6, dps: 16, gold: 8, move: 'float', keep: 85,
    abilities: [{ t: 'blink', cd: 260 }, { t: 'spit', cd: 150, tele: 18, proj: 'shadow', dmg: 10 }], desc: 'Espectro de sombras que ataca desde lejos.', skills: 'Teletransporte · Orbes sombríos' },
  elem_shadow_b: { name: 'Devorador Umbrío', family: 'eshadow', tier: 'b', world: 2, elem: true, hp: 1000, speed: 0.6, dps: 34, gold: 120, move: 'float', keep: 60,
    abilities: [{ t: 'bolts', cd: 150, tele: 18, n: 7, spread: 1.2, proj: 'shadow', dmg: 11 }, { t: 'blink', cd: 260 }, { t: 'zone', cd: 340, tele: 24, dmg: 'void' }, { t: 'summon', cd: 520, tele: 34, id: 'elem_shadow_s', n: 3, max: 5 }],
    desc: 'La oscuridad hecha monstruo. El guardián final del santuario.', skills: 'Abanico de sombras · Teletransporte · Zonas de vacío · Invoca Orbes · Furia al 50%' }
};

/* Familias por mundo (orden = orden de jefes) */
const FAMILIES = {
  ice: { name: 'Hielo', world: 1 }, slime: { name: 'Slime', world: 1 },
  mud: { name: 'Lodo', world: 1 }, wraith: { name: 'Espectro', world: 1 },
  gul: { name: 'Mordedores', world: 0 }, skel: { name: 'Huesos', world: 0 }, orc: { name: 'Horda', world: 0 },
  efire: { name: 'Fuego', world: 2 }, ewater: { name: 'Agua', world: 2 }, eearth: { name: 'Tierra', world: 2 },
  ewind: { name: 'Viento', world: 2 }, ethunder: { name: 'Rayo', world: 2 }, elight: { name: 'Luz', world: 2 },
  eshadow: { name: 'Sombra', world: 2 }
};

const ENEMY_ORDER_BASE = [
  'ice_s', 'ice_m', 'ice_b', 'slime_s', 'slime_m', 'slime_b', 'mud_s', 'mud_m', 'mud_b',
  'wraith_s', 'wraith_m', 'wraith_b',
  'gul_s', 'gul_m', 'gul_b', 'skel_s', 'skel_m', 'skel_b', 'orc_s', 'orc_m', 'orc_b'
];
const ENEMY_ORDER = ENEMY_ORDER_BASE.concat([
  'elem_fire_s', 'elem_fire_m', 'elem_fire_b', 'elem_water_s', 'elem_water_m',
  'elem_earth_s', 'elem_earth_m', 'elem_earth_b', 'elem_wind_s', 'elem_wind_m',
  'elem_thunder_s', 'elem_thunder_m', 'elem_thunder_b', 'elem_light_s', 'elem_light_m',
  'elem_shadow_s', 'elem_shadow_m', 'elem_shadow_b'
]);
const TIER_CAT = { s: 'escoria', m: 'vanguardia', b: 'jefe' };
ENEMY_ORDER.forEach(k => {
  const e = ENEMIES[k];
  e.id = k;
  e.cat = e.elem ? 'elemental' : TIER_CAT[e.tier];
});

/* ---------------------------------------------------------------------
   Mundos: cada etapa = N oleadas de escoria y vanguardias + 1 jefe
   fam: familias que pueden aparecer (la primera es la principal)
   chest: cofre que suelta el jefe
   --------------------------------------------------------------------- */
const WORLDS = [
  {
    id: 0, name: 'Fortaleza Maldita', bg: 'bg2', color: '#ef7d57',
    desc: 'Ruinas bajo la luna roja: esqueletos, duendes y bestias.',
    stages: [
      { boss: 'skel_b', waves: 5, fam: ['skel'], chest: 'gold' },
      { boss: 'gul_b', waves: 6, fam: ['gul', 'skel'], chest: 'epic' },
      { boss: 'orc_b', waves: 8, fam: ['orc', 'gul', 'skel'], chest: 'legend' }
    ]
  },
  {
    id: 1, name: 'Pantano Cristalino', bg: 'bg1', color: '#73eff7',
    desc: 'Cuevas de hielo, baba y lodo con cuatro gigantes.',
    stages: [
      { boss: 'ice_b', waves: 6, fam: ['ice'], chest: 'gold' },
      { boss: 'slime_b', waves: 8, fam: ['slime', 'ice'], chest: 'gold' },
      { boss: 'mud_b', waves: 10, fam: ['mud', 'slime', 'ice'], chest: 'epic' },
      { boss: 'wraith_b', waves: 12, fam: ['wraith', 'mud', 'slime'], chest: 'legend' }
    ]
  },
  {
    id: 2, name: 'Santuario Elemental', bg: 'bg1', tint: 'elem', color: '#c36bff',
    desc: 'Las fuerzas puras de la naturaleza despiertan.',
    stages: [
      { boss: 'elem_fire_b', waves: 8, fam: ['efire', 'ewater'], chest: 'epic' },
      { boss: 'elem_earth_b', waves: 10, fam: ['eearth', 'efire', 'ewater'], chest: 'epic' },
      { boss: 'elem_thunder_b', waves: 12, fam: ['ethunder', 'ewind', 'eearth'], chest: 'legend' },
      { boss: 'elem_shadow_b', waves: 14, fam: ['eshadow', 'elight', 'ethunder'], chest: 'legend' }
    ]
  }
];

/* Índice global de dificultad de una etapa */
function globalStageIndex(world, stage) {
  let g = 0;
  for (let w = 0; w < world; w++) g += WORLDS[w].stages.length;
  return g + stage;
}

/* ---------------------------------------------------------------------
   Archivos de imagen
   --------------------------------------------------------------------- */
const SPRITE_FILES = {
  heroIdle: 'assets/hero_idle.png',
  heroWalk1: 'assets/hero_walk1.png',
  heroWalk2: 'assets/hero_walk2.png',
  heroJump: 'assets/hero_jump.png',
  heroAttack: 'assets/hero_attack.png',
  heroArmUp: 'assets/hero_arm_upper.png',
  heroArmFore: 'assets/hero_arm_fore.png',
  fireball: 'assets/projectile_fire.png',
  bg1: 'assets/bg_world1.png',
  bg2: 'assets/bg_world2.png',
  heart: 'assets/ui/icon_heart.png'
};
const HERO_FRAMES = ['0_0','0_1','0_2','0_3','0_4','0_5','1_0','1_1','1_2','1_3','1_4','1_5','2_0','2_1','2_2','2_3','2_4','2_5','3_0','3_1','3_2','3_3','3_4','3_5','4_0','4_1','4_2','4_3','4_4','4_5','5_0','5_1','5_2','5_3','5_4','5_5'];
for (let r = 0; r < 3; r++) for (let c = 0; c < (r < 2 ? 8 : 6); c++) SPRITE_FILES['hw_' + r + '_' + c] = 'assets/hero/hero_w_' + r + '_' + c + '.png';
HERO_FRAMES.forEach(f => { SPRITE_FILES['hs_' + f] = 'assets/hero/hero_s_' + f + '.png'; });
SWORDS.forEach(s => { SPRITE_FILES[s.sprite] = 'assets/' + s.sprite + '.png'; });
ENEMY_ORDER.forEach(k => { SPRITE_FILES['enemy_' + k] = 'assets/enemy_' + k + '.png'; });
// Efectos de habilidades (hoja 9 columnas x 10 filas, una fila por espada)
const FX_ROW = { dragon: 0, dream: 1, star: 2, frost: 3, void: 4, fire: 5, thunder: 6, katana: 7, cosmic: 8, solar: 9 };
const FX_SLASH = [[3, 4], [4, 4], [3, 7], [4, 6], [2, 3], [1, 2], [2, 4], [0, 2, 4], [3, 4], [1, 2]];
const FX_IMPACT = [7, 3, 8, 8, 8, 8, 8, 3, 6, 3];
for (let r = 0; r < 10; r++) for (let c = 0; c < 9; c++) SPRITE_FILES['fx_' + r + '_' + c] = 'assets/fx/fx_' + r + '_' + c + '.png';
Object.keys(CHESTS).forEach(k => { SPRITE_FILES[CHESTS[k].sprite] = 'assets/' + CHESTS[k].sprite + '.png'; });

/* Medidas de la caja opaca de cada sprite de enemigo (meta.js); respaldo si falta */
function sprMeta(id) {
  const t = ENEMIES[id].tier;
  const px = t === 'b' ? 96 : 64;
  const m = (typeof SPR_META !== 'undefined' && SPR_META['' + id]) || null;
  return m || { px, w: Math.round(px * 0.7), h: Math.round(px * 0.85) };
}
