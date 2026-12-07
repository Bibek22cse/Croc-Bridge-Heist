(() => {
  const canvas = document.getElementById('gameCanvas');
  const ctx = canvas.getContext('2d');

  const overlay = document.getElementById('overlay');
  const overlayTitle = document.getElementById('overlayTitle');
  const overlaySubtitle = document.getElementById('overlaySubtitle');
  const outcomeRules = document.getElementById('outcomeRules');
  const startBtn = document.getElementById('startBtn');
  const nextLevelBtn = document.getElementById('nextLevelBtn');
  const levelBadge = document.getElementById('levelBadge');
  const phaseLabel = document.getElementById('phaseLabel');
  const progressFill = document.getElementById('progressFill');
  const policeDistLabel = document.getElementById('policeDistLabel');
  const muteBtn = document.getElementById('muteBtn');
  const btnSlow = document.getElementById('btnSlow');
  const btnSprint = document.getElementById('btnSprint');
  const btnJump = document.getElementById('btnJump');

  const W = canvas.width;
  const H = canvas.height;
  const GROUND_Y = 390;
  const WATER_Y = 408;
  const GRAVITY = 1550;

  // --- Web Audio API Sound Effects ---
  let audioCtx = null;
  let muted = false;

  function ensureAudio() {
    if (!audioCtx && !muted) {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (AudioContext) audioCtx = new AudioContext();
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume();
    }
  }

  function playTone(freq, duration, type = 'sine', volume = 0.14, slideTo = null) {
    if (muted) return;
    ensureAudio();
    if (!audioCtx) return;
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), now + duration);
    }
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(now);
    osc.stop(now + duration);
  }

  function sfxJump() {
    playTone(260, 0.16, 'triangle', 0.15, 520);
  }
  function sfxBounce() {
    playTone(190, 0.1, 'sine', 0.12, 310);
  }
  function sfxStumble() {
    playTone(140, 0.18, 'sawtooth', 0.12, 70);
  }
  function sfxSplash() {
    playTone(320, 0.35, 'sawtooth', 0.16, 65);
  }
  function sfxChomp() {
    playTone(110, 0.22, 'square', 0.18, 45);
    setTimeout(() => playTone(90, 0.18, 'sawtooth', 0.15, 40), 70);
  }
  function sfxCaught() {
    playTone(620, 0.16, 'square', 0.12, 480);
    setTimeout(() => playTone(480, 0.22, 'square', 0.12, 320), 150);
  }
  function sfxWin() {
    [440, 554, 659, 880].forEach((f, i) => {
      setTimeout(() => playTone(f, 0.22, 'triangle', 0.15), i * 95);
    });
  }

  muteBtn.addEventListener('click', () => {
    muted = !muted;
    muteBtn.textContent = muted ? '🔇 Muted' : '🔊 Sound On';
  });

  // --- Input State ---
  const keys = {
    right: false,
    left: false,
    jumpPressed: false,
  };

  const touchState = {
    right: false,
    left: false,
  };

  let jumpBufferTimer = 0;

  function triggerJump() {
    jumpBufferTimer = 0.14;
  }

  function bindHoldButton(btn, keyName) {
    if (!btn) return;
    const activePointers = new Set();

    const release = (e) => {
      activePointers.delete(e.pointerId);
      if (activePointers.size === 0) {
        touchState[keyName] = false;
        btn.classList.remove('active');
      }
    };

    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      activePointers.add(e.pointerId);
      if (btn.setPointerCapture) {
        try { btn.setPointerCapture(e.pointerId); } catch (_) {}
      }
      touchState[keyName] = true;
      btn.classList.add('active');
    });

    btn.addEventListener('pointerup', release);
    btn.addEventListener('pointercancel', release);
    btn.addEventListener('lostpointercapture', release);
    btn.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  bindHoldButton(btnSlow, 'left');
  bindHoldButton(btnSprint, 'right');

  if (btnJump) {
    btnJump.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      btnJump.classList.add('active');
      if (state.mode === 'playing') {
        triggerJump();
      }
    });
    const clearJumpStyle = () => btnJump.classList.remove('active');
    btnJump.addEventListener('pointerup', clearJumpStyle);
    btnJump.addEventListener('pointercancel', clearJumpStyle);
    btnJump.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  window.addEventListener('keydown', (e) => {
    if (['Space', 'ArrowUp', 'ArrowRight', 'ArrowLeft', 'KeyW', 'KeyD', 'KeyA'].includes(e.code)) {
      e.preventDefault();
    }
    if (e.code === 'ArrowRight' || e.code === 'KeyD') keys.right = true;
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') keys.left = true;
    if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
      if (!e.repeat) triggerJump();
    }
    if (e.code === 'Enter' && state.mode !== 'playing') {
      if (!nextLevelBtn.classList.contains('hidden')) {
        startLevel(state.level + 1);
      } else {
        startLevel(state.level);
      }
    }
  });

  window.addEventListener('keyup', (e) => {
    if (e.code === 'ArrowRight' || e.code === 'KeyD') keys.right = false;
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') keys.left = false;
  });

  canvas.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (state.mode === 'playing') {
      triggerJump();
    }
  });

  // --- Game State ---
  const state = {
    mode: 'menu', // 'menu' | 'playing' | 'won' | 'lost'
    level: 1,
    time: 0,
    cameraX: 0,
    riverStart: 1650,
    riverEnd: 2950,
    finishX: 3260,
    lossReason: '',
    thief: null,
    police: [],
    obstacles: [],
    crocodiles: [],
    particles: [],
    clouds: [],
    buildings: [],
    floatingTexts: [],
    coyoteTimer: 0,
  };

  function createParticles(x, y, color, count, speed = 160) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const mag = (0.3 + Math.random() * 0.7) * speed;
      state.particles.push({
        x,
        y,
        vx: Math.cos(angle) * mag,
        vy: Math.sin(angle) * mag - 60,
        life: 0.45 + Math.random() * 0.4,
        maxLife: 0.85,
        size: 3 + Math.random() * 5,
        color,
      });
    }
  }

  function addFloatingText(x, y, text, color = '#ffffff') {
    state.floatingTexts.push({
      x,
      y,
      text,
      color,
      life: 1.0,
    });
  }

  function buildLevel(level) {
    state.level = level;
    state.time = 0;
    state.cameraX = 0;
    state.particles = [];
    state.floatingTexts = [];
    state.coyoteTimer = 0;
    jumpBufferTimer = 0;

    const roadLen = 1550 + Math.min(level - 1, 4) * 180;
    state.riverStart = roadLen;

    // Thief
    state.thief = {
      x: 290,
      y: GROUND_Y,
      vx: 250,
      vy: 0,
      w: 32,
      h: 48,
      onGround: true,
      onCroc: null,
      stumbleTimer: 0,
      runCycle: 0,
      status: 'running', // 'running' | 'drowned' | 'eaten' | 'caught' | 'escaped'
    };

    // 3 Police officers chasing behind
    const policeBaseSpeed = 232 + Math.min(level - 1, 5) * 14;
    state.police = [
      { x: 110, y: GROUND_Y, speed: policeBaseSpeed, runCycle: 0, stoppedAtBank: false },
      { x: 62, y: GROUND_Y, speed: policeBaseSpeed - 3, runCycle: 1.2, stoppedAtBank: false },
      { x: 16, y: GROUND_Y, speed: policeBaseSpeed - 6, runCycle: 2.4, stoppedAtBank: false },
    ];

    // Road obstacles (crates / cones)
    state.obstacles = [];
    let ox = 620;
    while (ox < state.riverStart - 220) {
      const kind = Math.random() < 0.5 ? 'crate' : 'barrier';
      state.obstacles.push({
        x: ox,
        y: GROUND_Y,
        w: kind === 'crate' ? 34 : 28,
        h: kind === 'crate' ? 34 : 40,
        kind,
        hit: false,
      });
      ox += 260 + Math.random() * 190 - Math.min(level * 12, 70);
    }

    // Crocodile-made bridge across the river
    state.crocodiles = [];
    const crocCount = 7 + Math.min(level, 5);
    let cx = state.riverStart + 58;
    for (let i = 0; i < crocCount; i++) {
      const width = 128 - Math.min(level * 3, 18) + (Math.random() * 14 - 7);
      const gap = 52 + Math.random() * (24 + Math.min(level * 4, 24));
      let behavior = 'steady';
      if (i > 0 && i < crocCount - 1) {
        const r = Math.random();
        if (r < 0.38 + Math.min(level * 0.04, 0.2)) {
          behavior = 'snapper';
        } else if (r < 0.62 + Math.min(level * 0.03, 0.15)) {
          behavior = 'diver';
        }
      }
      state.crocodiles.push({
        id: i,
        x: cx,
        y: WATER_Y - 14,
        w: width,
        h: 30,
        behavior,
        phase: Math.random() * Math.PI * 2,
        cycleSpeed: 1.35 + Math.min(level * 0.12, 0.7),
        jawOpen: 0, // 0 = closed, 1 = snapping open
        submerged: 0, // 0 = surface, 1 = underwater
        steppedOn: false,
      });
      cx += width + gap;
    }

    state.riverEnd = cx + 25;
    state.finishX = state.riverEnd + 280;

    // Background buildings & clouds
    state.clouds = Array.from({ length: 10 }, (_, i) => ({
      x: i * 380 + Math.random() * 150,
      y: 45 + Math.random() * 90,
      scale: 0.7 + Math.random() * 0.6,
    }));

    state.buildings = [];
    for (let bx = 0; bx < state.riverStart - 100; bx += 130) {
      state.buildings.push({
        x: bx,
        w: 90 + Math.random() * 50,
        h: 110 + Math.random() * 120,
        color: ['#1e293b', '#263449', '#1b2638'][Math.floor(Math.random() * 3)],
      });
    }

    levelBadge.textContent = `LEVEL ${level}`;
    phaseLabel.textContent = 'City Chase';
    progressFill.style.width = '0%';
  }

  function startLevel(level) {
    ensureAudio();
    touchState.right = false;
    touchState.left = false;
    if (btnSlow) btnSlow.classList.remove('active');
    if (btnSprint) btnSprint.classList.remove('active');
    buildLevel(level);
    state.mode = 'playing';
    overlay.classList.add('hidden');
    nextLevelBtn.classList.add('hidden');
  }

  function endMatch(won, title, subtitle, thiefStatus) {
    state.mode = won ? 'won' : 'lost';
    state.thief.status = thiefStatus;

    overlayTitle.textContent = title;
    overlayTitle.className = won ? 'win' : 'lose';
    overlaySubtitle.textContent = subtitle;

    if (won) {
      outcomeRules.classList.add('hidden');
      startBtn.textContent = 'Replay Level';
      nextLevelBtn.classList.remove('hidden');
      sfxWin();
    } else {
      outcomeRules.classList.remove('hidden');
      startBtn.textContent = 'Try Again';
      nextLevelBtn.classList.add('hidden');
    }

    setTimeout(() => {
      overlay.classList.remove('hidden');
    }, 450);
  }

  startBtn.addEventListener('click', () => startLevel(state.level));
  nextLevelBtn.addEventListener('click', () => startLevel(state.level + 1));

  // --- Update Loop ---
  function update(dt) {
    state.time += dt;

    // Update particles & floating texts even after match ends for polish
    for (let i = state.particles.length - 1; i >= 0; i--) {
      const p = state.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 420 * dt;
      p.life -= dt;
      if (p.life <= 0) state.particles.splice(i, 1);
    }

    for (let i = state.floatingTexts.length - 1; i >= 0; i--) {
      const ft = state.floatingTexts[i];
      ft.y -= 42 * dt;
      ft.life -= dt;
      if (ft.life <= 0) state.floatingTexts.splice(i, 1);
    }

    // Animate crocodiles
    for (const croc of state.crocodiles) {
      const wave = Math.sin(state.time * croc.cycleSpeed + croc.phase);
      if (croc.behavior === 'snapper') {
        // Snaps when wave > 0.55
        croc.jawOpen = wave > 0.52 ? Math.min(1, (wave - 0.52) / 0.25) : 0;
        croc.submerged = 0;
      } else if (croc.behavior === 'diver') {
        // Submerges when wave > 0.6
        croc.submerged = wave > 0.58 ? Math.min(1, (wave - 0.58) / 0.25) : 0;
        croc.jawOpen = 0;
      } else {
        croc.jawOpen = 0;
        croc.submerged = 0;
      }
      croc.y = WATER_Y - 14 + Math.sin(state.time * 2.4 + croc.phase) * 3 + croc.submerged * 28;
    }

    if (state.mode !== 'playing') return;

    const thief = state.thief;
    if (thief.stumbleTimer > 0) thief.stumbleTimer -= dt;

    // Horizontal speed control
    let targetVx = 262 + Math.min(state.level - 1, 5) * 10;
    if (keys.right || touchState.right) targetVx += 62;
    if (keys.left || touchState.left) targetVx -= 75;
    if (thief.stumbleTimer > 0) targetVx *= 0.48;

    thief.vx += (targetVx - thief.vx) * Math.min(1, dt * 10);
    thief.x += thief.vx * dt;

    // Coyote time & jump buffer
    if (thief.onGround) {
      state.coyoteTimer = 0.11;
    } else {
      state.coyoteTimer = Math.max(0, state.coyoteTimer - dt);
    }
    if (jumpBufferTimer > 0) {
      jumpBufferTimer = Math.max(0, jumpBufferTimer - dt);
    }

    if (jumpBufferTimer > 0 && state.coyoteTimer > 0) {
      thief.vy = -575;
      thief.onGround = false;
      thief.onCroc = null;
      state.coyoteTimer = 0;
      jumpBufferTimer = 0;
      sfxJump();
      createParticles(thief.x, thief.y, '#cbd5e1', 6, 90);
    }

    // Gravity
    const prevY = thief.y;
    thief.vy += GRAVITY * dt;
    thief.y += thief.vy * dt;
    thief.onGround = false;
    thief.onCroc = null;

    // Ground / River collision
    const inRiverZone = thief.x > state.riverStart + 8 && thief.x < state.riverEnd - 8;

    if (!inRiverZone) {
      // Solid ground on left bank or far bank
      if (thief.y >= GROUND_Y) {
        thief.y = GROUND_Y;
        thief.vy = 0;
        thief.onGround = true;
      }
    } else {
      // Over the river: check crocodile bridge!
      for (const croc of state.crocodiles) {
        const onCrocX = thief.x + 10 >= croc.x && thief.x - 10 <= croc.x + croc.w;
        if (!onCrocX) continue;

        // If croc is submerged, thief cannot stand on it
        if (croc.submerged > 0.55) continue;

        const crocTop = croc.y - 4;
        // Landing on top of crocodile ("Drop over the crocodile")
        if (thief.vy >= 0 && prevY <= crocTop + 16 && thief.y >= crocTop) {
          // Check if crocodile is snapping with open jaws!
          const nearHead = thief.x >= croc.x + croc.w * 0.52;
          if (croc.jawOpen > 0.55 && nearHead) {
            // Condition 3: Crocodile eats the thief!
            sfxChomp();
            createParticles(thief.x, crocTop, '#ef4444', 18, 220);
            endMatch(
              false,
              'EATEN BY CROCODILE!',
              'You landed right in a snapping crocodile’s jaws!',
              'eaten'
            );
            return;
          }

          // Safe landing on crocodile back!
          thief.y = crocTop;
          thief.vy = 0;
          thief.onGround = true;
          thief.onCroc = croc;

          if (!croc.steppedOn) {
            croc.steppedOn = true;
            sfxBounce();
            addFloatingText(thief.x, thief.y - 54, 'SAFE STEP!', '#4ade80');
            createParticles(thief.x, crocTop, '#4ade80', 5, 80);
          }
          break;
        }
      }

      // If thief is standing on a croc that starts snapping its jaws
      if (thief.onCroc && thief.onCroc.jawOpen > 0.72) {
        const croc = thief.onCroc;
        if (thief.x >= croc.x + croc.w * 0.45) {
          sfxChomp();
          createParticles(thief.x, thief.y - 10, '#ef4444', 18, 220);
          endMatch(
            false,
            'EATEN BY CROCODILE!',
            'You lingered on a snapping crocodile and got chomped!',
            'eaten'
          );
          return;
        }
      }

      // Condition 1: Drop into water!
      if (thief.y > WATER_Y + 14) {
        sfxSplash();
        createParticles(thief.x, WATER_Y, '#38bdf8', 22, 230);
        endMatch(
          false,
          'DROPPED INTO WATER!',
          'You missed the crocodile bridge and fell into the river!',
          'drowned'
        );
        return;
      }
    }

    // Road obstacle collisions
    for (const obs of state.obstacles) {
      if (obs.hit) continue;
      const overlapX = Math.abs(thief.x - obs.x) < (thief.w * 0.45 + obs.w * 0.45);
      const overlapY = thief.y > obs.y - obs.h + 6;
      if (overlapX && overlapY) {
        obs.hit = true;
        thief.stumbleTimer = 0.65;
        sfxStumble();
        addFloatingText(thief.x, thief.y - 58, 'STUMBLED!', '#facc15');
        createParticles(obs.x, obs.y - 15, '#f59e0b', 10, 140);
      }
    }

    // Update Police pursuit
    let leadPoliceX = -Infinity;
    for (const cop of state.police) {
      if (cop.x < state.riverStart - 34) {
        cop.x += cop.speed * dt;
        cop.runCycle += dt * 11;
      } else {
        cop.stoppedAtBank = true;
      }
      if (cop.x > leadPoliceX) leadPoliceX = cop.x;
    }

    // Condition 4: Caught by Police!
    if (leadPoliceX + 26 >= thief.x && thief.x <= state.riverStart + 10) {
      sfxCaught();
      createParticles(thief.x, thief.y - 24, '#3b82f6', 16, 170);
      endMatch(
        false,
        'CAUGHT BY POLICE!',
        'The police caught up to you before you could cross the river!',
        'caught'
      );
      return;
    }

    // Win Condition: Crossed the crocodile bridge and reached getaway car!
    if (thief.x >= state.finishX) {
      createParticles(thief.x, thief.y - 30, '#4ade80', 26, 260);
      endMatch(
        true,
        'MATCH WON! ESCAPED!',
        `You crossed the crocodile bridge and escaped the police on Level ${state.level}!`,
        'escaped'
      );
      return;
    }

    // Animation & Camera
    if (thief.onGround) {
      thief.runCycle += dt * (thief.vx * 0.045);
    }

    const targetCam = Math.max(0, thief.x - 320);
    state.cameraX += (targetCam - state.cameraX) * Math.min(1, dt * 8);

    // HUD updates
    const progress = Math.max(0, Math.min(100, ((thief.x - 290) / (state.finishX - 290)) * 100));
    progressFill.style.width = `${progress.toFixed(1)}%`;

    if (thief.x < state.riverStart) {
      phaseLabel.textContent = 'City Chase';
    } else if (thief.x < state.riverEnd) {
      phaseLabel.textContent = 'Crocodile Bridge!';
    } else {
      phaseLabel.textContent = 'Final Sprint!';
    }

    const gap = Math.round(thief.x - leadPoliceX);
    if (thief.x > state.riverStart + 20) {
      policeDistLabel.textContent = 'Stranded!';
      policeDistLabel.style.color = '#4ade80';
    } else if (gap < 90) {
      policeDistLabel.textContent = `${gap}m (DANGER!)`;
      policeDistLabel.style.color = '#f87171';
    } else if (gap < 170) {
      policeDistLabel.textContent = `${gap}m (Close)`;
      policeDistLabel.style.color = '#facc15';
    } else {
      policeDistLabel.textContent = `${gap}m (Safe)`;
      policeDistLabel.style.color = '#4ade80';
    }
  }

  // --- Rendering ---
  function drawSkyAndBackdrop() {
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, '#0f2544');
    grad.addColorStop(0.65, '#1e3a5f');
    grad.addColorStop(1, '#0c192c');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // Moon
    ctx.fillStyle = '#fef3c7';
    ctx.beginPath();
    ctx.arc(840 - state.cameraX * 0.03, 82, 34, 0, Math.PI * 2);
    ctx.fill();

    // Clouds
    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    for (const c of state.clouds) {
      const sx = c.x - state.cameraX * 0.15;
      if (sx < -160 || sx > W + 160) continue;
      ctx.beginPath();
      ctx.arc(sx, c.y, 26 * c.scale, 0, Math.PI * 2);
      ctx.arc(sx + 24 * c.scale, c.y - 8 * c.scale, 30 * c.scale, 0, Math.PI * 2);
      ctx.arc(sx + 52 * c.scale, c.y, 24 * c.scale, 0, Math.PI * 2);
      ctx.fill();
    }

    // City buildings
    for (const b of state.buildings) {
      const sx = b.x - state.cameraX * 0.45;
      if (sx + b.w < 0 || sx > W) continue;
      ctx.fillStyle = b.color;
      ctx.fillRect(sx, GROUND_Y - b.h, b.w, b.h);
      ctx.fillStyle = 'rgba(250, 204, 21, 0.25)';
      for (let wy = GROUND_Y - b.h + 16; wy < GROUND_Y - 24; wy += 24) {
        for (let wx = sx + 12; wx < sx + b.w - 16; wx += 22) {
          ctx.fillRect(wx, wy, 10, 12);
        }
      }
    }
  }

  function drawTerrainAndRiver() {
    const cam = state.cameraX;

    // Left bank road
    const leftBankW = state.riverStart - cam;
    if (leftBankW > 0) {
      ctx.fillStyle = '#334155';
      ctx.fillRect(0, GROUND_Y, leftBankW, H - GROUND_Y);
      ctx.fillStyle = '#475569';
      ctx.fillRect(0, GROUND_Y, leftBankW, 10);
      // Road dashed lines
      ctx.fillStyle = '#facc15';
      for (let rx = 20; rx < state.riverStart - 40; rx += 70) {
        const sx = rx - cam;
        if (sx < -40 || sx > W) continue;
        ctx.fillRect(sx, GROUND_Y + 34, 38, 5);
      }
    }

    // River water
    const riverScreenStart = state.riverStart - cam;
    const riverScreenEnd = state.riverEnd - cam;
    if (riverScreenEnd > 0 && riverScreenStart < W) {
      const waterGrad = ctx.createLinearGradient(0, WATER_Y, 0, H);
      waterGrad.addColorStop(0, '#0284c7');
      waterGrad.addColorStop(1, '#082f49');
      ctx.fillStyle = waterGrad;
      ctx.fillRect(riverScreenStart, WATER_Y, riverScreenEnd - riverScreenStart, H - WATER_Y);

      // Animated water ripples
      ctx.strokeStyle = 'rgba(186, 230, 253, 0.45)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let x = riverScreenStart; x <= riverScreenEnd; x += 18) {
        const wy = WATER_Y + Math.sin(state.time * 4 + x * 0.05) * 3;
        if (x === riverScreenStart) ctx.moveTo(x, wy);
        else ctx.lineTo(x, wy);
      }
      ctx.stroke();

      // "NO BRIDGE" warning sign on left bank
      const signX = state.riverStart - 72 - cam;
      if (signX > -80 && signX < W + 40) {
        ctx.fillStyle = '#78350f';
        ctx.fillRect(signX + 18, GROUND_Y - 56, 6, 56);
        ctx.fillStyle = '#facc15';
        ctx.fillRect(signX, GROUND_Y - 76, 46, 26);
        ctx.fillStyle = '#7f1d1d';
        ctx.font = 'bold 9px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('NO BRIDGE', signX + 23, GROUND_Y - 60);
      }
    }

    // Far bank (safe ground)
    if (riverScreenEnd < W) {
      ctx.fillStyle = '#14532d';
      ctx.fillRect(riverScreenEnd, GROUND_Y, W - riverScreenEnd + 200, H - GROUND_Y);
      ctx.fillStyle = '#22c55e';
      ctx.fillRect(riverScreenEnd, GROUND_Y, W - riverScreenEnd + 200, 10);
    }

    // Getaway Car at Finish
    const carX = state.finishX - cam;
    if (carX > -120 && carX < W + 120) {
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.roundRect(carX, GROUND_Y - 38, 86, 28, 6);
      ctx.fill();
      ctx.fillStyle = '#fca5a5';
      ctx.beginPath();
      ctx.roundRect(carX + 16, GROUND_Y - 54, 48, 20, 5);
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(carX + 18, GROUND_Y - 8, 10, 0, Math.PI * 2);
      ctx.arc(carX + 66, GROUND_Y - 8, 10, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#4ade80';
      ctx.font = 'bold 12px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('ESCAPE!', carX + 43, GROUND_Y - 64);
    }
  }

  function drawObstacles() {
    const cam = state.cameraX;
    for (const obs of state.obstacles) {
      const sx = obs.x - cam;
      if (sx < -60 || sx > W + 60) continue;
      ctx.save();
      if (obs.hit) ctx.globalAlpha = 0.45;
      if (obs.kind === 'crate') {
        ctx.fillStyle = '#b45309';
        ctx.fillRect(sx - obs.w / 2, obs.y - obs.h, obs.w, obs.h);
        ctx.strokeStyle = '#78350f';
        ctx.lineWidth = 3;
        ctx.strokeRect(sx - obs.w / 2, obs.y - obs.h, obs.w, obs.h);
      } else {
        ctx.fillStyle = '#f97316';
        ctx.beginPath();
        ctx.moveTo(sx - obs.w / 2, obs.y);
        ctx.lineTo(sx, obs.y - obs.h);
        ctx.lineTo(sx + obs.w / 2, obs.y);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(sx - 6, obs.y - 20, 12, 6);
      }
      ctx.restore();
    }
  }

  function drawCrocodiles() {
    const cam = state.cameraX;
    for (const croc of state.crocodiles) {
      const sx = croc.x - cam;
      if (sx + croc.w < -40 || sx > W + 40) continue;

      ctx.save();
      if (croc.submerged > 0.3) {
        ctx.globalAlpha = Math.max(0.25, 1 - croc.submerged * 0.7);
      }

      const bodyY = croc.y;
      // Crocodile body
      ctx.fillStyle = croc.behavior === 'snapper' ? '#15803d' : croc.behavior === 'diver' ? '#0f766e' : '#166534';
      ctx.beginPath();
      ctx.roundRect(sx, bodyY, croc.w * 0.76, croc.h, 10);
      ctx.fill();

      // Tail on left
      ctx.beginPath();
      ctx.moveTo(sx + 4, bodyY + 6);
      ctx.lineTo(sx - 16, bodyY + 14);
      ctx.lineTo(sx + 4, bodyY + 24);
      ctx.closePath();
      ctx.fill();

      // Scales on back (visual safe platform indicator)
      ctx.fillStyle = '#4ade80';
      for (let rx = sx + 14; rx < sx + croc.w * 0.68; rx += 18) {
        ctx.beginPath();
        ctx.arc(rx, bodyY + 2, 5, Math.PI, 0);
        ctx.fill();
      }

      // Head & Jaws on right
      const headX = sx + croc.w * 0.72;
      const headW = croc.w * 0.3;
      const openAngle = croc.jawOpen * 0.55;

      // Upper jaw
      ctx.save();
      ctx.translate(headX, bodyY + 12);
      ctx.rotate(-openAngle);
      ctx.fillStyle = '#166534';
      ctx.fillRect(0, -10, headW, 11);
      // Eye
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(8, -11, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#000';
      ctx.fillRect(7, -13, 2, 4);
      // Teeth
      ctx.fillStyle = '#ffffff';
      for (let tx = 6; tx < headW - 4; tx += 7) {
        ctx.beginPath();
        ctx.moveTo(tx, 1);
        ctx.lineTo(tx + 3, 6);
        ctx.lineTo(tx + 6, 1);
        ctx.fill();
      }
      ctx.restore();

      // Lower jaw
      ctx.save();
      ctx.translate(headX, bodyY + 14);
      ctx.rotate(openAngle);
      ctx.fillStyle = '#14532d';
      ctx.fillRect(0, 0, headW, 9);
      ctx.restore();

      // Danger indicator for snapper
      if (croc.jawOpen > 0.25) {
        ctx.fillStyle = '#ef4444';
        ctx.font = 'bold 14px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('⚠️ CHOMP!', headX + headW / 2, bodyY - 16);
      }

      ctx.restore();
    }
  }

  function drawThief() {
    const t = state.thief;
    if (t.status === 'drowned' || t.status === 'eaten') return;

    const sx = t.x - state.cameraX;
    const sy = t.y;
    const legSwing = t.onGround ? Math.sin(t.runCycle) * 8 : 5;

    ctx.save();
    ctx.translate(sx, sy);

    // Legs
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-4, -18);
    ctx.lineTo(-4 + legSwing, 0);
    ctx.moveTo(4, -18);
    ctx.lineTo(4 - legSwing, 0);
    ctx.stroke();

    // Loot bag on back
    ctx.fillStyle = '#a16207';
    ctx.beginPath();
    ctx.arc(-13, -28, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#facc15';
    ctx.font = 'bold 10px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('$', -13, -25);

    // Striped thief torso
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(-10, -38, 20, 22);
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(-10, -34, 20, 4);
    ctx.fillRect(-10, -26, 20, 4);

    // Head & mask
    ctx.fillStyle = '#fed7aa';
    ctx.beginPath();
    ctx.arc(0, -46, 9, 0, Math.PI * 2);
    ctx.fill();
    // Black bandit mask & beanie
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(-9, -49, 18, 5);
    ctx.beginPath();
    ctx.arc(0, -50, 9, Math.PI, 0);
    ctx.fill();

    ctx.restore();
  }

  function drawPolice() {
    const cam = state.cameraX;
    for (let i = 0; i < state.police.length; i++) {
      const cop = state.police[i];
      const sx = cop.x - cam;
      if (sx < -60 || sx > W + 60) continue;

      const legSwing = cop.stoppedAtBank ? 0 : Math.sin(cop.runCycle) * 8;
      ctx.save();
      ctx.translate(sx, cop.y);

      // Legs
      ctx.strokeStyle = '#1e3a8a';
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-4, -18);
      ctx.lineTo(-4 + legSwing, 0);
      ctx.moveTo(4, -18);
      ctx.lineTo(4 - legSwing, 0);
      ctx.stroke();

      // Police uniform torso
      ctx.fillStyle = '#1d4ed8';
      ctx.fillRect(-10, -38, 20, 22);
      ctx.fillStyle = '#facc15';
      ctx.fillRect(2, -35, 5, 5); // badge

      // Head & Police Cap
      ctx.fillStyle = '#fed7aa';
      ctx.beginPath();
      ctx.arc(0, -46, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1e3a8a';
      ctx.fillRect(-10, -55, 20, 6);
      ctx.fillRect(-6, -59, 12, 5);

      // Flashing siren glow above lead officer
      if (i === 0) {
        const flashRed = Math.floor(state.time * 8) % 2 === 0;
        ctx.fillStyle = flashRed ? 'rgba(239, 68, 68, 0.85)' : 'rgba(59, 130, 246, 0.85)';
        ctx.beginPath();
        ctx.arc(0, -68, 5, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    }
  }

  function drawParticlesAndTexts() {
    const cam = state.cameraX;
    for (const p of state.particles) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x - cam, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    for (const ft of state.floatingTexts) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, ft.life);
      ctx.fillStyle = ft.color;
      ctx.font = 'bold 14px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(ft.text, ft.x - cam, ft.y);
      ctx.restore();
    }
  }

  function render() {
    drawSkyAndBackdrop();
    drawTerrainAndRiver();
    drawObstacles();
    drawCrocodiles();
    drawPolice();
    drawThief();
    drawParticlesAndTexts();
  }

  // --- Main Loop ---
  let lastTs = performance.now();
  function loop(ts) {
    const dt = Math.min(0.033, (ts - lastTs) / 1000);
    lastTs = ts;
    update(dt);
    render();
    requestAnimationFrame(loop);
  }

  buildLevel(1);
  requestAnimationFrame(loop);
})();
