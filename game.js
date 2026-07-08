const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");

const RESOLUTIONS = [
  { label: "640 x 360 16:9", w: 640, h: 360 },
  { label: "800 x 450 16:9", w: 800, h: 450 },
  { label: "960 x 540 16:9", w: 960, h: 540 },
  { label: "1280 x 720 16:9", w: 1280, h: 720 },
  { label: "1920 x 1080 16:9", w: 1920, h: 1080 },
  // Tryb logiczny 21:9. Na monitorze 3440x1440 skalowany x2 daje pełny ultrawide.
  { label: "3440 x 1440 21:9 ULTRAWIDE", w: 1720, h: 720 },
];

let resolutionIndex = Number(localStorage.getItem("pixelPaddleResolutionIndex") || 3);
resolutionIndex = Math.max(0, Math.min(RESOLUTIONS.length - 1, resolutionIndex));

let W = canvas.width;
let H = canvas.height;

const STATE = {
  MENU: "menu",
  MODE: "mode",
  SCORE_LIMIT: "score_limit",
  DIFFICULTY: "difficulty",
  RESOLUTION: "resolution",
  PLAYING: "playing",
  PAUSED: "paused",
  GAME_OVER: "game_over",
};

const keys = {};
let state = STATE.MENU;
let menuIndex = 0;
let previousState = STATE.MENU;

const settings = {
  mode: "ai",
  scoreLimit: 7,
  difficulty: "normal",
  sound: true,
};

const stats = {
  bestRally: Number(localStorage.getItem("pixelPaddleBestRally") || 0),
  lastWinner: localStorage.getItem("pixelPaddleLastWinner") || "-",
};

const audio = {
  ctx: null,
  beep(freq = 440, duration = 0.045, volume = 0.04) {
    if (!settings.sound) return;
    if (!this.ctx) this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.frequency.value = freq;
    osc.type = "square";
    gain.gain.value = volume;
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start();
    osc.stop(this.ctx.currentTime + duration);
  }
};

const paddleW = 14;
const paddleH = 96;

const p1 = {
  x: 36,
  y: H / 2 - paddleH / 2,
  w: paddleW,
  h: paddleH,
  speed: 8,
  score: 0,
};

const p2 = {
  x: W - 36 - paddleW,
  y: H / 2 - paddleH / 2,
  w: paddleW,
  h: paddleH,
  speed: 8,
  score: 0,
};

const ball = {
  x: W / 2,
  y: H / 2,
  size: 13,
  vx: 6,
  vy: 3,
  rally: 0,
};

const particles = [];

document.addEventListener("keydown", (e) => {
  keys[e.key.toLowerCase()] = true;

  if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) e.preventDefault();

  if (e.key.toLowerCase() === "f") {
    toggleFullscreen();
    return;
  }

  if (state === STATE.MENU) handleMenuInput(e);
  else if (state === STATE.MODE) handleModeInput(e);
  else if (state === STATE.SCORE_LIMIT) handleScoreLimitInput(e);
  else if (state === STATE.DIFFICULTY) handleDifficultyInput(e);
  else if (state === STATE.RESOLUTION) handleResolutionInput(e);
  else if (state === STATE.GAME_OVER) handleGameOverInput(e);
  else if (state === STATE.PLAYING || state === STATE.PAUSED) handleGameInput(e);
});

document.addEventListener("keyup", (e) => {
  keys[e.key.toLowerCase()] = false;
});

window.addEventListener("resize", resizeDisplay);
document.addEventListener("fullscreenchange", () => {
  setTimeout(resizeDisplay, 60);
});

function toggleFullscreen() {
  const target = document.documentElement;
  if (!document.fullscreenElement) {
    if (target.requestFullscreen) target.requestFullscreen().catch(() => {});
  } else {
    if (document.exitFullscreen) document.exitFullscreen().catch(() => {});
  }
}

function handleMenuInput(e) {
  const items = ["Start gry", "Tryb gry", "Punkty do wygranej", "Trudność AI", "Rozdzielczość", "Dźwięk"];
  if (e.key === "ArrowUp") menuIndex = wrap(menuIndex - 1, items.length);
  if (e.key === "ArrowDown") menuIndex = wrap(menuIndex + 1, items.length);
  if (e.key === "Enter") {
    audio.beep(740, 0.04);
    if (menuIndex === 0) newGame();
    if (menuIndex === 1) state = STATE.MODE;
    if (menuIndex === 2) state = STATE.SCORE_LIMIT;
    if (menuIndex === 3) state = STATE.DIFFICULTY;
    if (menuIndex === 4) state = STATE.RESOLUTION;
    if (menuIndex === 5) settings.sound = !settings.sound;
  }
}

function handleModeInput(e) {
  if (e.key === "ArrowLeft" || e.key === "ArrowRight" || e.key === "Enter") {
    settings.mode = settings.mode === "ai" ? "2p" : "ai";
    audio.beep(620, 0.04);
  }
  if (e.key.toLowerCase() === "f") toggleFullscreen();
  if (e.key === "Escape") state = STATE.MENU;
}

function handleScoreLimitInput(e) {
  const options = [3, 5, 7, 10, 15, 21];
  let idx = options.indexOf(settings.scoreLimit);
  if (e.key === "ArrowLeft") idx = wrap(idx - 1, options.length);
  if (e.key === "ArrowRight") idx = wrap(idx + 1, options.length);
  settings.scoreLimit = options[idx];
  if (e.key === "Escape" || e.key === "Enter") state = STATE.MENU;
}

function handleDifficultyInput(e) {
  const options = ["easy", "normal", "hard"];
  let idx = options.indexOf(settings.difficulty);
  if (e.key === "ArrowLeft") idx = wrap(idx - 1, options.length);
  if (e.key === "ArrowRight") idx = wrap(idx + 1, options.length);
  settings.difficulty = options[idx];
  if (e.key === "Escape" || e.key === "Enter") state = STATE.MENU;
}

function handleResolutionInput(e) {
  if (e.key === "ArrowLeft") {
    resolutionIndex = wrap(resolutionIndex - 1, RESOLUTIONS.length);
    applyResolution();
    audio.beep(500, 0.035);
  }

  if (e.key === "ArrowRight") {
    resolutionIndex = wrap(resolutionIndex + 1, RESOLUTIONS.length);
    applyResolution();
    audio.beep(560, 0.035);
  }

  if (e.key === "Escape" || e.key === "Enter") state = STATE.MENU;
}

function handleGameInput(e) {
  if (e.key.toLowerCase() === "p") {
    previousState = state;
    state = state === STATE.PLAYING ? STATE.PAUSED : STATE.PLAYING;
    audio.beep(400, 0.04);
  }
  if (e.key === "Escape") state = STATE.MENU;
}

function handleGameOverInput(e) {
  if (e.key === "Enter" || e.code === "Space") newGame();
  if (e.key === "Escape") state = STATE.MENU;
}

function newGame() {
  p1.score = 0;
  p2.score = 0;
  resetPositions();
  resetBall(Math.random() > 0.5 ? 1 : -1);
  state = STATE.PLAYING;
}

function resetPositions() {
  p1.y = H / 2 - p1.h / 2;
  p2.y = H / 2 - p2.h / 2;
}

function resetBall(direction = 1) {
  ball.x = W / 2 - ball.size / 2;
  ball.y = H / 2 - ball.size / 2;
  ball.vx = 6 * direction;
  ball.vy = (Math.random() * 4 - 2) || 2;
  ball.rally = 0;
}

function update() {
  if (state !== STATE.PLAYING) return;

  movePlayers();
  moveBall();
  updateParticles();
}

function movePlayers() {
  if (keys["w"]) p1.y -= p1.speed;
  if (keys["s"]) p1.y += p1.speed;

  if (settings.mode === "2p") {
    if (keys["arrowup"]) p2.y -= p2.speed;
    if (keys["arrowdown"]) p2.y += p2.speed;
  } else {
    moveAi();
  }

  p1.y = clamp(p1.y, 0, H - p1.h);
  p2.y = clamp(p2.y, 0, H - p2.h);
}

function moveAi() {
  const ai = {
    easy: { speed: 4.2, error: 70 },
    normal: { speed: 5.8, error: 35 },
    hard: { speed: 7.4, error: 12 },
  }[settings.difficulty];

  const target = ball.y + ball.size / 2 - p2.h / 2;
  const error = Math.sin(performance.now() / 500) * ai.error;
  const desired = target + error;

  if (p2.y < desired) p2.y += ai.speed;
  if (p2.y > desired) p2.y -= ai.speed;
}

function moveBall() {
  ball.x += ball.vx;
  ball.y += ball.vy;

  if (ball.y <= 0) {
    ball.y = 0;
    ball.vy *= -1;
    hitEffect(ball.x, ball.y);
    audio.beep(520, 0.025);
  }

  if (ball.y + ball.size >= H) {
    ball.y = H - ball.size;
    ball.vy *= -1;
    hitEffect(ball.x, ball.y);
    audio.beep(520, 0.025);
  }

  if (collide(ball, p1) && ball.vx < 0) {
    paddleHit(p1, 1);
  }

  if (collide(ball, p2) && ball.vx > 0) {
    paddleHit(p2, -1);
  }

  if (ball.x + ball.size < 0) pointFor(2);
  if (ball.x > W) pointFor(1);
}

function paddleHit(paddle, direction) {
  const paddleCenter = paddle.y + paddle.h / 2;
  const ballCenter = ball.y + ball.size / 2;
  const diff = ballCenter - paddleCenter;

  ball.vx = direction * Math.min(Math.abs(ball.vx) + 0.35, 13);
  ball.vy = diff * 0.13;
  ball.rally++;

  if (ball.rally > stats.bestRally) {
    stats.bestRally = ball.rally;
    localStorage.setItem("pixelPaddleBestRally", String(stats.bestRally));
  }

  hitEffect(ball.x, ball.y);
  audio.beep(760 + ball.rally * 8, 0.035);
}

function pointFor(player) {
  if (player === 1) p1.score++;
  else p2.score++;

  audio.beep(220, 0.12, 0.06);
  resetPositions();
  resetBall(player === 1 ? 1 : -1);

  if (p1.score >= settings.scoreLimit) endGame("Gracz 1");
  if (p2.score >= settings.scoreLimit) endGame(settings.mode === "ai" ? "AI" : "Gracz 2");
}

function endGame(winner) {
  stats.lastWinner = winner;
  localStorage.setItem("pixelPaddleLastWinner", winner);
  state = STATE.GAME_OVER;
}

function hitEffect(x, y) {
  for (let i = 0; i < 10; i++) {
    particles.push({
      x,
      y,
      vx: Math.random() * 4 - 2,
      vy: Math.random() * 4 - 2,
      life: 18,
    });
  }
}

function updateParticles() {
  for (const p of particles) {
    p.x += p.vx;
    p.y += p.vy;
    p.life--;
  }
  for (let i = particles.length - 1; i >= 0; i--) {
    if (particles[i].life <= 0) particles.splice(i, 1);
  }
}

function draw() {
  ctx.clearRect(0, 0, W, H);
  drawCourt();
  drawParticles();

  if (state === STATE.MENU) drawMenu();
  if (state === STATE.MODE) drawOptionScreen("TRYB GRY", settings.mode === "ai" ? "1 gracz vs AI" : "2 graczy", "← / → zmiana, Esc powrót");
  if (state === STATE.SCORE_LIMIT) drawOptionScreen("PUNKTY DO WYGRANEJ", String(settings.scoreLimit), "← / → zmiana, Enter/Esc powrót");
  if (state === STATE.DIFFICULTY) drawOptionScreen("TRUDNOŚĆ AI", settings.difficulty.toUpperCase(), "← / → zmiana, Enter/Esc powrót");
  if (state === STATE.RESOLUTION) drawOptionScreen("ROZDZIELCZOŚĆ", RESOLUTIONS[resolutionIndex].label, "← / → zmiana, Enter/Esc powrót");

  if ([STATE.PLAYING, STATE.PAUSED, STATE.GAME_OVER].includes(state)) {
    drawScores();
    drawPaddle(p1);
    drawPaddle(p2);
    drawBall();
    drawHud();

    if (state === STATE.PAUSED) overlay("PAUZA", "P = wróć do gry | Esc = menu");
    if (state === STATE.GAME_OVER) overlay(`${stats.lastWinner} wygrywa!`, "Enter/Spacja = rewanż | Esc = menu");
  }
}

function drawCourt() {
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, W, H);

  ctx.fillStyle = "#f2f2f2";
  for (let y = 12; y < H; y += 32) {
    ctx.fillRect(W / 2 - 2, y, 4, 18);
  }

  ctx.strokeStyle = "rgba(255,255,255,0.25)";
  ctx.strokeRect(12, 12, W - 24, H - 24);
}


function fontSize(px) {
  const factor = Math.max(0.75, Math.min(1.6, H / 720));
  return Math.round(px * factor) + "px Arial";
}

function drawMenu() {
  drawTitle("PIXEL PADDLE");

  const items = [
    "Start gry",
    `Tryb gry: ${settings.mode === "ai" ? "1P vs AI" : "2P"}`,
    `Punkty do wygranej: ${settings.scoreLimit}`,
    `Trudność AI: ${settings.difficulty.toUpperCase()}`,
    `Rozdzielczość: ${RESOLUTIONS[resolutionIndex].label}`,
    `Dźwięk: ${settings.sound ? "ON" : "OFF"}`,
  ];

  ctx.font = fontSize(26);
  ctx.textAlign = "center";
  items.forEach((item, i) => {
    ctx.fillStyle = i === menuIndex ? "#fff" : "rgba(255,255,255,0.65)";
    ctx.fillText((i === menuIndex ? "▶ " : "  ") + item, W / 2, 220 + i * 44);
  });

  ctx.font = fontSize(18);
  ctx.fillStyle = "rgba(255,255,255,0.65)";
  ctx.fillText(`Najlepsza wymiana: ${stats.bestRally} | Ostatni zwycięzca: ${stats.lastWinner}`, W / 2, H - 55);
  ctx.fillText("↑/↓ wybór | Enter zatwierdź", W / 2, H - 28);
}

function drawOptionScreen(title, value, hint) {
  drawTitle(title);
  ctx.fillStyle = "#fff";
  ctx.font = fontSize(54);
  ctx.textAlign = "center";
  ctx.fillText(value, W / 2, H / 2 + 10);

  ctx.fillStyle = "rgba(255,255,255,0.65)";
  ctx.font = fontSize(20);
  ctx.fillText(hint, W / 2, H / 2 + 62);
}

function drawTitle(text) {
  ctx.fillStyle = "#fff";
  ctx.font = fontSize(58);
  ctx.textAlign = "center";
  ctx.fillText(text, W / 2, 120);
}

function drawScores() {
  ctx.fillStyle = "#fff";
  ctx.font = fontSize(58);
  ctx.textAlign = "center";
  ctx.fillText(p1.score, W / 2 - 105, 74);
  ctx.fillText(p2.score, W / 2 + 105, 74);
}

function drawHud() {
  ctx.font = fontSize(16);
  ctx.fillStyle = "rgba(255,255,255,0.75)";
  ctx.textAlign = "left";
  ctx.fillText(`Tryb: ${settings.mode === "ai" ? "1P vs AI" : "2P"} | ${RESOLUTIONS[resolutionIndex].label}`, 22, H - 22);
  ctx.textAlign = "right";
  ctx.fillText(`Wymiana: ${ball.rally} | Rekord: ${stats.bestRally}`, W - 22, H - 22);
}

function drawPaddle(p) {
  ctx.fillStyle = "#fff";
  ctx.fillRect(p.x, p.y, p.w, p.h);
}

function drawBall() {
  ctx.fillStyle = "#fff";
  ctx.fillRect(ball.x, ball.y, ball.size, ball.size);
}

function drawParticles() {
  ctx.fillStyle = "rgba(255,255,255,0.7)";
  for (const p of particles) {
    ctx.fillRect(p.x, p.y, 3, 3);
  }
}

function overlay(title, sub) {
  ctx.fillStyle = "rgba(0,0,0,0.78)";
  ctx.fillRect(0, H / 2 - 92, W, 184);
  ctx.fillStyle = "#fff";
  ctx.textAlign = "center";
  ctx.font = fontSize(42);
  ctx.fillText(title, W / 2, H / 2 - 10);
  ctx.font = fontSize(20);
  ctx.fillText(sub, W / 2, H / 2 + 34);
}

function collide(a, b) {
  return a.x < b.x + b.w &&
         a.x + a.size > b.x &&
         a.y < b.y + b.h &&
         a.y + a.size > b.y;
}

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function wrap(v, length) {
  return (v + length) % length;
}

function loop() {
  update();
  draw();
  requestAnimationFrame(loop);
}

function applyResolution() {
  const res = RESOLUTIONS[resolutionIndex];

  canvas.width = res.w;
  canvas.height = res.h;

  W = canvas.width;
  H = canvas.height;

  p1.x = Math.round(W * 0.04);
  p2.x = W - Math.round(W * 0.04) - p2.w;

  resetPositions();
  resetBall(Math.random() > 0.5 ? 1 : -1);

  localStorage.setItem("pixelPaddleResolutionIndex", String(resolutionIndex));
  resizeDisplay();
}

function resizeDisplay() {
  const border = 8; // canvas ma border 4px z każdej strony
  const header = document.querySelector("header");
  const panel = document.querySelector(".panel");

  const fullscreen = !!document.fullscreenElement;
  const headerH = fullscreen ? 0 : (header ? header.offsetHeight : 0);
  const panelH = fullscreen ? 0 : (panel ? panel.offsetHeight : 0);

  const availableW = Math.max(320, window.innerWidth - border);
  const availableH = Math.max(240, window.innerHeight - headerH - panelH - border);

  let scale = Math.min(availableW / W, availableH / H);

  // Nie robimy pixel-perfect integer, bo na 3440x1440 przy 16:9 marnuje miejsce.
  // Dla ultrawide 1720x720 na monitorze 3440x1440 i tak wyjdzie idealne x2.
  scale = Math.max(0.1, scale);

  const displayW = Math.floor(W * scale);
  const displayH = Math.floor(H * scale);

  canvas.style.width = displayW + "px";
  canvas.style.height = displayH + "px";
}

applyResolution();
resizeDisplay();
loop();
