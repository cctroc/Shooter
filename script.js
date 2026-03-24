const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const hpPlayerEl = document.getElementById("playerHealth");
const hpEnemyEl = document.getElementById("enemyHealth");
const messageEl = document.getElementById("message");
const startButton = document.getElementById("startButton");

const map = [
  "111111111111",
  "100000000001",
  "100011000001",
  "100000000001",
  "100000110001",
  "100000000001",
  "100011000001",
  "100000000001",
  "100000000001",
  "111111111111"
];

const world = {
  width: map[0].length,
  height: map.length,
  tileSize: 1
};

const player = {
  x: 2.2,
  y: 2.2,
  angle: 0,
  hp: 100,
  shootCooldown: 0
};

const enemy = {
  x: 8.5,
  y: 7.2,
  angle: Math.PI,
  hp: 100,
  shootCooldown: 0
};

const config = {
  fov: Math.PI / 3,
  maxDepth: 18,
  moveSpeed: 2.25,
  turnSpeed: 2.2,
  playerShotDamage: 16,
  enemyShotDamage: 10
};

const keys = {
  ArrowLeft: false,
  ArrowRight: false,
  ArrowUp: false,
  ArrowDown: false,
  Space: false
};

let lastTime = 0;
let running = false;
let audioStarted = false;
let audioContext = null;
const mouse = {
  sensitivity: 0.0028
};

function isWall(x, y) {
  const mx = Math.floor(x);
  const my = Math.floor(y);
  if (mx < 0 || my < 0 || mx >= world.width || my >= world.height) {
    return true;
  }
  return map[my][mx] === "1";
}

function tryMove(actor, nx, ny) {
  if (!isWall(nx, actor.y)) {
    actor.x = nx;
  }
  if (!isWall(actor.x, ny)) {
    actor.y = ny;
  }
}

function normalizeAngle(v) {
  let angle = v % (Math.PI * 2);
  if (angle < 0) angle += Math.PI * 2;
  return angle;
}

function castRay(rayAngle) {
  const angle = normalizeAngle(rayAngle);
  const sin = Math.sin(angle);
  const cos = Math.cos(angle);

  let distance = 0;
  let hit = false;
  let hitX = player.x;
  let hitY = player.y;

  while (!hit && distance < config.maxDepth) {
    distance += 0.02;
    hitX = player.x + cos * distance;
    hitY = player.y + sin * distance;
    if (isWall(hitX, hitY)) {
      hit = true;
    }
  }

  const verticalShade = Math.abs(Math.sin(hitY * 3.5)) > Math.abs(Math.sin(hitX * 3.5));
  return {
    distance,
    hitX,
    hitY,
    verticalShade
  };
}

function lineOfSight(x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const steps = Math.ceil(Math.hypot(dx, dy) / 0.05);
  for (let i = 1; i <= steps; i += 1) {
    const t = i / steps;
    const x = x1 + dx * t;
    const y = y1 + dy * t;
    if (isWall(x, y)) return false;
  }
  return true;
}

function shootPlayer() {
  if (player.shootCooldown > 0 || !running) return;
  player.shootCooldown = 0.35;

  const dx = enemy.x - player.x;
  const dy = enemy.y - player.y;
  const dist = Math.hypot(dx, dy);
  const targetAngle = Math.atan2(dy, dx);
  const delta = Math.atan2(Math.sin(targetAngle - player.angle), Math.cos(targetAngle - player.angle));

  if (Math.abs(delta) < 0.09 && dist < config.maxDepth && lineOfSight(player.x, player.y, enemy.x, enemy.y)) {
    enemy.hp = Math.max(0, enemy.hp - config.playerShotDamage);
    messageEl.textContent = "Direct hit!";
  } else {
    messageEl.textContent = "Missed shot.";
  }
}

function shootEnemy() {
  if (enemy.shootCooldown > 0 || !running) return;
  enemy.shootCooldown = 0.8 + Math.random() * 0.6;

  const dx = player.x - enemy.x;
  const dy = player.y - enemy.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 8.5 && lineOfSight(enemy.x, enemy.y, player.x, player.y)) {
    const accuracy = 0.6;
    if (Math.random() < accuracy) {
      player.hp = Math.max(0, player.hp - config.enemyShotDamage);
      messageEl.textContent = "You were hit!";
    } else {
      messageEl.textContent = "Enemy missed.";
    }
  }
}

function updatePlayer(dt) {
  if (keys.ArrowLeft) player.angle -= config.turnSpeed * dt;
  if (keys.ArrowRight) player.angle += config.turnSpeed * dt;
  player.angle = normalizeAngle(player.angle);

  const forward = (keys.ArrowUp ? 1 : 0) - (keys.ArrowDown ? 1 : 0);
  if (forward !== 0) {
    const speed = config.moveSpeed * dt * forward;
    const nx = player.x + Math.cos(player.angle) * speed;
    const ny = player.y + Math.sin(player.angle) * speed;
    tryMove(player, nx, ny);
  }

  if (keys.Space) {
    shootPlayer();
  }

  player.shootCooldown = Math.max(0, player.shootCooldown - dt);
}

function updateEnemy(dt) {
  const dx = player.x - enemy.x;
  const dy = player.y - enemy.y;
  const dist = Math.hypot(dx, dy);
  const desiredAngle = Math.atan2(dy, dx);
  const diff = Math.atan2(Math.sin(desiredAngle - enemy.angle), Math.cos(desiredAngle - enemy.angle));
  enemy.angle = normalizeAngle(enemy.angle + Math.max(-1.3 * dt, Math.min(1.3 * dt, diff)));

  if (dist > 2.8) {
    const move = 1.4 * dt;
    const nx = enemy.x + Math.cos(enemy.angle) * move;
    const ny = enemy.y + Math.sin(enemy.angle) * move;
    if (lineOfSight(enemy.x, enemy.y, nx, ny)) {
      tryMove(enemy, nx, ny);
    } else {
      const strafe = enemy.angle + Math.PI / 2;
      tryMove(enemy, enemy.x + Math.cos(strafe) * move, enemy.y + Math.sin(strafe) * move);
    }
  } else {
    const back = -0.8 * dt;
    tryMove(enemy, enemy.x + Math.cos(enemy.angle) * back, enemy.y + Math.sin(enemy.angle) * back);
  }

  enemy.shootCooldown = Math.max(0, enemy.shootCooldown - dt);

  if (lineOfSight(enemy.x, enemy.y, player.x, player.y) && Math.abs(diff) < 0.22) {
    shootEnemy();
  }
}

function drawBackground() {
  const w = canvas.width;
  const h = canvas.height;
  const sky = ctx.createLinearGradient(0, 0, 0, h / 2);
  sky.addColorStop(0, "#18294d");
  sky.addColorStop(1, "#334b7d");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h / 2);

  const floor = ctx.createLinearGradient(0, h / 2, 0, h);
  floor.addColorStop(0, "#2f2d31");
  floor.addColorStop(1, "#151517");
  ctx.fillStyle = floor;
  ctx.fillRect(0, h / 2, w, h / 2);
}

function render3D() {
  drawBackground();

  const w = canvas.width;
  const h = canvas.height;
  const depthBuffer = new Array(w);

  for (let x = 0; x < w; x += 1) {
    const cameraX = (2 * x) / w - 1;
    const rayAngle = player.angle + cameraX * (config.fov / 2);
    const hit = castRay(rayAngle);
    const correctedDist = hit.distance * Math.cos(rayAngle - player.angle);
    depthBuffer[x] = correctedDist;

    const wallHeight = Math.min(h, (h / Math.max(correctedDist, 0.001)) * 0.9);
    const top = (h - wallHeight) / 2;
    const shade = Math.max(0.15, 1 - correctedDist / config.maxDepth);
    const tone = hit.verticalShade ? 120 : 150;
    const red = Math.floor(tone * shade);
    const green = Math.floor((tone + 20) * shade);
    const blue = Math.floor((tone + 40) * shade);
    ctx.fillStyle = `rgb(${red}, ${green}, ${blue})`;
    ctx.fillRect(x, top, 1, wallHeight);
  }

  renderEnemySprite(depthBuffer);
  renderCrosshair();
}

function renderEnemySprite(depthBuffer) {
  if (enemy.hp <= 0) return;

  const dx = enemy.x - player.x;
  const dy = enemy.y - player.y;
  const dist = Math.hypot(dx, dy);
  const angleToEnemy = Math.atan2(dy, dx);
  const rel = Math.atan2(Math.sin(angleToEnemy - player.angle), Math.cos(angleToEnemy - player.angle));

  if (Math.abs(rel) > config.fov / 1.6) return;
  if (!lineOfSight(player.x, player.y, enemy.x, enemy.y)) return;

  const w = canvas.width;
  const h = canvas.height;
  const xOnScreen = ((rel / (config.fov / 2)) * 0.5 + 0.5) * w;
  const spriteHeight = Math.min(h * 0.75, (h / Math.max(dist, 0.01)) * 1.2);
  const spriteWidth = spriteHeight * 0.45;
  const top = h / 2 - spriteHeight / 2;
  const left = xOnScreen - spriteWidth / 2;

  const sampleX = Math.max(0, Math.min(w - 1, Math.floor(xOnScreen)));
  if (depthBuffer[sampleX] < dist) return;

  const headSize = spriteWidth * 0.36;
  const headX = left + spriteWidth * 0.32;
  const headY = top + spriteHeight * 0.08;
  const torsoX = left + spriteWidth * 0.22;
  const torsoY = top + spriteHeight * 0.26;
  const torsoW = spriteWidth * 0.56;
  const torsoH = spriteHeight * 0.42;
  const legW = spriteWidth * 0.18;
  const legH = spriteHeight * 0.26;
  const armY = top + spriteHeight * 0.34;

  // Soldier sprite: helmet, vest, arms/rifle, and legs.
  ctx.fillStyle = "#2e3f2f";
  ctx.fillRect(headX - headSize * 0.12, headY - headSize * 0.18, headSize * 1.22, headSize * 0.45);
  ctx.fillStyle = "#d8c1a6";
  ctx.fillRect(headX, headY, headSize, headSize);
  ctx.fillStyle = "#3f5a3f";
  ctx.fillRect(torsoX, torsoY, torsoW, torsoH);
  ctx.fillStyle = "#1f2b1f";
  ctx.fillRect(torsoX + torsoW * 0.15, torsoY + torsoH * 0.22, torsoW * 0.7, torsoH * 0.35);
  ctx.fillStyle = "#4f6b4f";
  ctx.fillRect(left + spriteWidth * 0.08, armY, spriteWidth * 0.18, spriteHeight * 0.2);
  ctx.fillRect(left + spriteWidth * 0.74, armY, spriteWidth * 0.18, spriteHeight * 0.2);
  ctx.fillStyle = "#242424";
  ctx.fillRect(left + spriteWidth * 0.58, armY + spriteHeight * 0.06, spriteWidth * 0.34, spriteHeight * 0.08);
  ctx.fillStyle = "#2f4030";
  ctx.fillRect(left + spriteWidth * 0.26, top + spriteHeight * 0.7, legW, legH);
  ctx.fillRect(left + spriteWidth * 0.56, top + spriteHeight * 0.7, legW, legH);
}

function renderCrosshair() {
  const cx = canvas.width / 2;
  const cy = canvas.height / 2;
  ctx.strokeStyle = "#f8faff";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx - 12, cy);
  ctx.lineTo(cx - 4, cy);
  ctx.moveTo(cx + 4, cy);
  ctx.lineTo(cx + 12, cy);
  ctx.moveTo(cx, cy - 12);
  ctx.lineTo(cx, cy - 4);
  ctx.moveTo(cx, cy + 4);
  ctx.lineTo(cx, cy + 12);
  ctx.stroke();
}

function updateHud() {
  hpPlayerEl.textContent = `Player HP: ${player.hp}`;
  hpEnemyEl.textContent = `Soldier HP: ${enemy.hp}`;
}

function resetGame() {
  player.x = 2.2;
  player.y = 2.2;
  player.angle = 0;
  player.hp = 100;
  player.shootCooldown = 0;

  enemy.x = 8.5;
  enemy.y = 7.2;
  enemy.angle = Math.PI;
  enemy.hp = 100;
  enemy.shootCooldown = 0;

  messageEl.textContent = "Defeat the soldier in the arena.";
  updateHud();
}

function gameLoop(timestamp) {
  if (!running) return;
  if (!lastTime) lastTime = timestamp;

  const dt = Math.min(0.04, (timestamp - lastTime) / 1000);
  lastTime = timestamp;

  updatePlayer(dt);
  updateEnemy(dt);
  render3D();
  updateHud();

  if (enemy.hp <= 0) {
    running = false;
    messageEl.textContent = "You win! Press Play to restart.";
    startButton.disabled = false;
    return;
  }

  if (player.hp <= 0) {
    running = false;
    messageEl.textContent = "You were defeated. Press Play to restart.";
    startButton.disabled = false;
    return;
  }

  requestAnimationFrame(gameLoop);
}

function startMusic() {
  if (audioStarted) return;
  audioStarted = true;
  audioContext = new AudioContext();

  const master = audioContext.createGain();
  master.gain.value = 0.05;
  master.connect(audioContext.destination);

  const bass = audioContext.createOscillator();
  bass.type = "triangle";
  bass.frequency.value = 110;
  const bassGain = audioContext.createGain();
  bassGain.gain.value = 0.25;
  bass.connect(bassGain);
  bassGain.connect(master);
  bass.start();

  const lead = audioContext.createOscillator();
  lead.type = "square";
  const leadGain = audioContext.createGain();
  leadGain.gain.value = 0.0;
  lead.connect(leadGain);
  leadGain.connect(master);
  lead.start();

  const notes = [220, 247, 196, 262, 220, 294, 196, 247];
  let i = 0;

  setInterval(() => {
    if (!running) return;
    const now = audioContext.currentTime;
    lead.frequency.setValueAtTime(notes[i % notes.length], now);
    leadGain.gain.cancelScheduledValues(now);
    leadGain.gain.setValueAtTime(0, now);
    leadGain.gain.linearRampToValueAtTime(0.25, now + 0.02);
    leadGain.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
    i += 1;
  }, 210);
}

window.addEventListener("keydown", (event) => {
  if (event.code === "ArrowLeft" || event.code === "ArrowRight" || event.code === "ArrowUp" || event.code === "ArrowDown") {
    keys[event.code] = true;
    event.preventDefault();
  }
  if (event.code === "Space") {
    keys.Space = true;
    event.preventDefault();
  }
});

window.addEventListener("keyup", (event) => {
  if (event.code === "ArrowLeft" || event.code === "ArrowRight" || event.code === "ArrowUp" || event.code === "ArrowDown") {
    keys[event.code] = false;
  }
  if (event.code === "Space") {
    keys.Space = false;
  }
});

document.addEventListener("pointerlockchange", () => {
  const locked = document.pointerLockElement === canvas;
  if (running && !locked) {
    messageEl.textContent = "Click the game view to enable mouse look.";
  }
});

window.addEventListener("mousemove", (event) => {
  if (!running) return;
  if (document.pointerLockElement !== canvas) return;
  player.angle = normalizeAngle(player.angle + event.movementX * mouse.sensitivity);
});

canvas.addEventListener("click", () => {
  if (!running) return;
  if (document.pointerLockElement !== canvas) {
    canvas.requestPointerLock();
  }
});

startButton.addEventListener("click", () => {
  startMusic();
  if (audioContext && audioContext.state === "suspended") {
    audioContext.resume();
  }
  resetGame();
  running = true;
  lastTime = 0;
  startButton.disabled = true;
  if (document.pointerLockElement !== canvas) {
    canvas.requestPointerLock();
  }
  requestAnimationFrame(gameLoop);
});

render3D();
