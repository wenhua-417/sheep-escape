(function () {
  'use strict';

  var DIRS = {
    U: { dx: 0, dy: -1, angle: -Math.PI / 2 },
    D: { dx: 0, dy: 1, angle: Math.PI / 2 },
    L: { dx: -1, dy: 0, angle: Math.PI },
    R: { dx: 1, dy: 0, angle: 0 }
  };
  var DIR_KEYS = ['U', 'D', 'L', 'R'];

  // 前 5 关采用数学验证 100% 可解的精选种子，第 6 关起无尽递进
  var LEVEL_SPECS = [
    { name: '迎春热身', cols: 4, rows: 4, count: 6, longRatio: 0.0, gold: 1, seed: 1, hearts: 4 },
    { name: '羊群出栏', cols: 5, rows: 5, count: 11, longRatio: 0.2, gold: 1, seed: 5, hearts: 4 },
    { name: '春运微堵', cols: 5, rows: 6, count: 15, longRatio: 0.3, gold: 2, seed: 63, hearts: 3 },
    { name: '返乡大考', cols: 6, rows: 6, count: 20, longRatio: 0.35, gold: 2, seed: 85, hearts: 3 },
    { name: '除夕团圆', cols: 6, rows: 7, count: 25, longRatio: 0.38, gold: 3, seed: 61, hearts: 3 }
  ];

  /* ---------------- 确定性随机数 & 逆向可解关卡生成器 ---------------- */
  function createRng(seed) {
    var s = seed >>> 0;
    return function () {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  function getLeadCell(sheep) {
    var d = DIRS[sheep.dir];
    var best = sheep.cells[0];
    var bestVal = best[0] * d.dx + best[1] * d.dy;
    for (var i = 1; i < sheep.cells.length; i++) {
      var c = sheep.cells[i];
      var v = c[0] * d.dx + c[1] * d.dy;
      if (v > bestVal) {
        bestVal = v;
        best = c;
      }
    }
    return best;
  }

  function findBlocker(sheep, occMap, cols, rows) {
    var d = DIRS[sheep.dir];
    var head = getLeadCell(sheep);
    var x = head[0] + d.dx;
    var y = head[1] + d.dy;
    var steps = 0;
    while (x >= 0 && x < cols && y >= 0 && y < rows) {
      var key = x + ',' + y;
      if (occMap[key] && occMap[key] !== sheep.id) {
        return { blockerId: occMap[key], distCells: steps };
      }
      x += d.dx;
      y += d.dy;
      steps++;
    }
    return null;
  }

  function generateSolvableLevel(levelNum) {
    var spec;
    if (levelNum <= LEVEL_SPECS.length) {
      spec = LEVEL_SPECS[levelNum - 1];
    } else {
      spec = {
        name: '新春挑战 ' + levelNum,
        cols: 6,
        rows: 7,
        count: Math.min(28, 23 + (levelNum % 5)),
        longRatio: 0.38,
        gold: 3,
        seed: 100 + levelNum * 37,
        hearts: 3
      };
    }

    var rng = createRng(spec.seed);
    var placed = [];
    var occ = {};
    var sid = 1;
    var attempts = 0;

    // 逆向放羊法：每次新加的小羊只要在已有小羊存在时能逃出，就 100% 保证整关绝对有解
    while (placed.length < spec.count && attempts < 4500) {
      attempts++;
      var dir = DIR_KEYS[Math.floor(rng() * 4)];
      var d = DIRS[dir];
      var isLong = rng() < spec.longRatio && placed.length >= 1;
      var x = Math.floor(rng() * spec.cols);
      var y = Math.floor(rng() * spec.rows);
      var cells;

      if (isLong) {
        var tx = x - d.dx;
        var ty = y - d.dy;
        if (tx < 0 || tx >= spec.cols || ty < 0 || ty >= spec.rows) continue;
        cells = [[tx, ty], [x, y]];
      } else {
        cells = [[x, y]];
      }

      var overlap = false;
      for (var i = 0; i < cells.length; i++) {
        if (occ[cells[i][0] + ',' + cells[i][1]]) {
          overlap = true;
          break;
        }
      }
      if (overlap) continue;

      var cand = { id: sid, cells: cells, dir: dir, type: isLong ? 'fat' : 'normal' };
      if (findBlocker(cand, occ, spec.cols, spec.rows)) continue;

      // 优先让新羊挡住已有小羊，制造有趣的剥洋葱解谜顺序
      if (placed.length >= 2 && attempts < 2800) {
        var blocksSomeone = false;
        for (var p = 0; p < placed.length; p++) {
          var old = placed[p];
          var od = DIRS[old.dir];
          var oh = getLeadCell(old);
          var cx = oh[0] + od.dx;
          var cy = oh[1] + od.dy;
          while (cx >= 0 && cx < spec.cols && cy >= 0 && cy < spec.rows) {
            for (var k = 0; k < cells.length; k++) {
              if (cells[k][0] === cx && cells[k][1] === cy) {
                blocksSomeone = true;
                break;
              }
            }
            if (blocksSomeone) break;
            cx += od.dx;
            cy += od.dy;
          }
          if (blocksSomeone) break;
        }
        if (!blocksSomeone && rng() < 0.85) continue;
      }

      placed.push(cand);
      for (var m = 0; m < cells.length; m++) {
        occ[cells[m][0] + ',' + cells[m][1]] = sid;
      }
      sid++;
    }

    // 把最晚脱困（最早放入）的单格小羊指定为“压岁金羊”
    var goldLeft = spec.gold;
    for (var g = 0; g < placed.length && goldLeft > 0; g++) {
      if (placed[g].cells.length === 1) {
        placed[g].type = 'gold';
        goldLeft--;
      }
    }

    return {
      levelNum: levelNum,
      name: spec.name,
      cols: spec.cols,
      rows: spec.rows,
      hearts: spec.hearts,
      sheep: placed
    };
  }

  /* ---------------- Web Audio API 纯代码合成音效 ---------------- */
  var SoundFX = {
    ctx: null,
    muted: false,
    PENTATONIC: [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51],

    unlock: function () {
      if (!this.ctx) {
        var AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) this.ctx = new AudioCtx();
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume();
      }
    },

    playEscape: function (combo, isGold) {
      if (this.muted) return;
      this.unlock();
      if (!this.ctx) return;

      var now = this.ctx.currentTime;
      var note = this.PENTATONIC[Math.min(combo, this.PENTATONIC.length - 1)];

      var osc = this.ctx.createOscillator();
      var gain = this.ctx.createGain();
      osc.type = isGold ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(note * 0.85, now);
      osc.frequency.exponentialRampToValueAtTime(note * 1.25, now + 0.08);
      osc.frequency.exponentialRampToValueAtTime(note, now + 0.22);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.18, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.3);

      if (isGold) {
        // 压岁金羊叠加清脆铃铛和弦
        var osc2 = this.ctx.createOscillator();
        var gain2 = this.ctx.createGain();
        osc2.type = 'sine';
        osc2.frequency.setValueAtTime(note * 1.5, now + 0.06);
        osc2.frequency.exponentialRampToValueAtTime(note * 2.0, now + 0.25);
        gain2.gain.setValueAtTime(0.001, now + 0.06);
        gain2.gain.linearRampToValueAtTime(0.14, now + 0.09);
        gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
        osc2.connect(gain2);
        gain2.connect(this.ctx.destination);
        osc2.start(now + 0.06);
        osc2.stop(now + 0.4);
      }
    },

    playBump: function () {
      if (this.muted) return;
      this.unlock();
      if (!this.ctx) return;

      var now = this.ctx.currentTime;
      // 俏皮“咩~”+软弹撞击咚声
      var osc = this.ctx.createOscillator();
      var lfo = this.ctx.createOscillator();
      var lfoGain = this.ctx.createGain();
      var gain = this.ctx.createGain();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(340, now);
      osc.frequency.exponentialRampToValueAtTime(220, now + 0.22);

      lfo.frequency.setValueAtTime(26, now);
      lfoGain.gain.setValueAtTime(18, now);
      lfo.connect(lfoGain);
      lfoGain.connect(osc.frequency);

      var filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(750, now);
      filter.Q.setValueAtTime(2.5, now);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.16, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);

      lfo.start(now);
      osc.start(now);
      lfo.stop(now + 0.25);
      osc.stop(now + 0.25);
    },

    playWin: function () {
      if (this.muted) return;
      this.unlock();
      if (!this.ctx) return;
      var notes = [523.25, 659.25, 783.99, 1046.5];
      for (var i = 0; i < notes.length; i++) {
        (function (freq, delay, ctx) {
          var t = ctx.currentTime + delay;
          var osc = ctx.createOscillator();
          var g = ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(freq, t);
          g.gain.setValueAtTime(0.001, t);
          g.gain.linearRampToValueAtTime(0.16, t + 0.02);
          g.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
          osc.connect(g);
          g.connect(ctx.destination);
          osc.start(t);
          osc.stop(t + 0.36);
        })(notes[i], i * 0.09, this.ctx);
      }
    }
  };

  /* ---------------- 核心游戏状态与渲染引擎 ---------------- */
  var canvas = document.getElementById('gameCanvas');
  var ctx = canvas.getContext('2d');
  var canvasBox = document.getElementById('canvasBox');

  var save = window.PlatformAdapter.loadProgress();
  var state = {
    levelNum: save.level || 1,
    coins: save.coins || 0,
    bestCombo: save.bestCombo || 0,
    cleared: save.cleared || 0,
    levelData: null,
    sheep: [],
    hearts: 3,
    maxHearts: 3,
    combo: 0,
    maxComboThisLevel: 0,
    mistakesThisLevel: 0,
    earnedThisLevel: 0,
    startTime: 0,
    freeHintUsed: false,
    hintSheepId: null,
    idleTimer: 0,
    shakeTime: 0,
    shakeMag: 0,
    status: 'playing', // 'playing' | 'won' | 'lost'
    rewardClaimed: false,
    particles: [],
    floatTexts: [],
    // 布局参数
    dpr: 1,
    viewW: 360,
    viewH: 480,
    boardX: 0,
    boardY: 0,
    boardW: 0,
    boardH: 0,
    cellSize: 48
  };

  // DOM 缓存
  var elLevelTitle = document.getElementById('levelTitle');
  var elCoinCount = document.getElementById('coinCount');
  var elHeartsBar = document.getElementById('heartsBar');
  var elRemainCount = document.getElementById('remainCount');
  var elTipBanner = document.getElementById('tipBanner');
  var elHintTag = document.getElementById('hintTag');
  var elSoundBtn = document.getElementById('btnSound');

  var elResultModal = document.getElementById('resultModal');
  var elModalBadge = document.getElementById('modalBadge');
  var elModalTitle = document.getElementById('modalTitle');
  var elModalSub = document.getElementById('modalSub');
  var elModalStats = document.getElementById('modalStats');
  var elStatEarned = document.getElementById('statEarned');
  var elStatBeat = document.getElementById('statBeat');
  var elBtnPrimary = document.getElementById('btnModalPrimary');
  var elBtnReward = document.getElementById('btnModalReward');
  var elBtnModalPoster = document.getElementById('btnModalPoster');

  var elPosterModal = document.getElementById('posterModal');
  var elPosterImg = document.getElementById('posterImg');
  var currentPosterUrl = '';

  function persist() {
    window.PlatformAdapter.saveProgress({
      level: state.levelNum,
      coins: state.coins,
      bestCombo: state.bestCombo,
      cleared: state.cleared
    });
  }

  function updateHUD() {
    elLevelTitle.textContent = '第 ' + state.levelNum + ' 关 · ' + state.levelData.name;
    elCoinCount.textContent = String(state.coins);

    var aliveCount = 0;
    for (var i = 0; i < state.sheep.length; i++) {
      if (state.sheep[i].mode !== 'gone') aliveCount++;
    }
    elRemainCount.textContent = String(aliveCount);

    var html = '';
    for (var h = 0; h < state.maxHearts; h++) {
      var cls = h < state.hearts ? 'heart-item' : 'heart-item lost';
      html += '<span class="' + cls + '">❤️</span>';
    }
    elHeartsBar.innerHTML = html;
    elHintTag.textContent = state.freeHintUsed ? '激励' : '免费';
  }

  function buildOccupancy() {
    var occ = {};
    for (var i = 0; i < state.sheep.length; i++) {
      var s = state.sheep[i];
      if (s.mode === 'gone' || s.mode === 'escaping') continue;
      for (var j = 0; j < s.cells.length; j++) {
        occ[s.cells[j][0] + ',' + s.cells[j][1]] = s.id;
      }
    }
    return occ;
  }

  function findFirstFreeSheep() {
    var occ = buildOccupancy();
    for (var i = 0; i < state.sheep.length; i++) {
      var s = state.sheep[i];
      if (s.mode !== 'idle') continue;
      if (!findBlocker(s, occ, state.levelData.cols, state.levelData.rows)) {
        return s;
      }
    }
    return null;
  }

  function loadLevel(num) {
    var data = generateSolvableLevel(num);
    state.levelNum = num;
    state.levelData = data;
    state.maxHearts = data.hearts;
    state.hearts = data.hearts;
    state.combo = 0;
    state.maxComboThisLevel = 0;
    state.mistakesThisLevel = 0;
    state.earnedThisLevel = 0;
    state.startTime = performance.now();
    state.freeHintUsed = false;
    state.hintSheepId = null;
    state.idleTimer = 0;
    state.status = 'playing';
    state.rewardClaimed = false;
    state.particles = [];
    state.floatTexts = [];

    state.sheep = data.sheep.map(function (item, idx) {
      return {
        id: item.id,
        cells: item.cells,
        dir: item.dir,
        type: item.type,
        mode: 'idle', // 'idle' | 'crouch' | 'escaping' | 'bumping' | 'gone'
        phase: idx * 0.77,
        ox: 0,
        oy: 0,
        sx: 1,
        sy: 1,
        timer: 0,
        bumpDist: 0,
        angryTimer: 0,
        hitFlash: 0
      };
    });

    elResultModal.classList.add('hidden');
    if (num === 1) {
      elTipBanner.textContent = '单击前方无遮挡的小羊，放它冲出栅栏回家';
    } else if (num === 3) {
      elTipBanner.textContent = '注意 2 格胖羊与压岁金羊，先放外围再清中间';
    } else {
      elTipBanner.textContent = '连放不失误可触发五声连击 + 双倍金羊烟花';
    }

    resizeCanvas();
    updateHUD();
  }

  function resizeCanvas() {
    var rect = canvasBox.getBoundingClientRect();
    var w = Math.max(240, Math.floor(rect.width));
    var h = Math.max(260, Math.floor(rect.height));
    var dpr = Math.min(window.devicePixelRatio || 1, 2.5);

    state.dpr = dpr;
    state.viewW = w;
    state.viewH = h;
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);

    if (!state.levelData) return;
    var padX = 22;
    var padY = 22;
    var maxCellW = (w - padX * 2) / state.levelData.cols;
    var maxCellH = (h - padY * 2) / state.levelData.rows;
    var cs = Math.floor(Math.min(maxCellW, maxCellH, 68));
    state.cellSize = Math.max(34, cs);
    state.boardW = state.cellSize * state.levelData.cols;
    state.boardH = state.cellSize * state.levelData.rows;
    state.boardX = Math.floor((w - state.boardW) / 2);
    state.boardY = Math.floor((h - state.boardH) / 2);
  }

  /* ---------------- 粒子 & 飘字 ---------------- */
  function spawnBurst(x, y, colors, count, speed) {
    for (var i = 0; i < count; i++) {
      var a = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.5;
      var sp = speed * (0.45 + Math.random() * 0.85);
      state.particles.push({
        x: x,
        y: y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 25,
        size: 3 + Math.random() * 4.5,
        color: colors[i % colors.length],
        life: 0,
        maxLife: 0.45 + Math.random() * 0.35,
        gravity: 240
      });
    }
  }

  function spawnFloatText(x, y, text, color) {
    state.floatTexts.push({
      x: x,
      y: y,
      text: text,
      color: color || '#d93829',
      life: 0,
      maxLife: 0.85
    });
  }

  function getSheepCenterPx(s) {
    var sumX = 0;
    var sumY = 0;
    for (var i = 0; i < s.cells.length; i++) {
      sumX += s.cells[i][0] + 0.5;
      sumY += s.cells[i][1] + 0.5;
    }
    return {
      x: state.boardX + (sumX / s.cells.length) * state.cellSize + s.ox,
      y: state.boardY + (sumY / s.cells.length) * state.cellSize + s.oy
    };
  }

  /* ---------------- 核心单击交互（完全符合抖音首屏单击规范） ---------------- */
  function handleTap(clientX, clientY) {
    if (state.status !== 'playing') return;
    SoundFX.unlock();

    var rect = canvas.getBoundingClientRect();
    var px = clientX - rect.left;
    var py = clientY - rect.top;

    var gx = Math.floor((px - state.boardX) / state.cellSize);
    var gy = Math.floor((py - state.boardY) / state.cellSize);
    if (gx < 0 || gx >= state.levelData.cols || gy < 0 || gy >= state.levelData.rows) {
      return;
    }

    var clicked = null;
    for (var i = 0; i < state.sheep.length; i++) {
      var s = state.sheep[i];
      if (s.mode !== 'idle') continue;
      for (var j = 0; j < s.cells.length; j++) {
        if (s.cells[j][0] === gx && s.cells[j][1] === gy) {
          clicked = s;
          break;
        }
      }
      if (clicked) break;
    }
    if (!clicked) return;

    state.idleTimer = 0;
    state.hintSheepId = null;

    var occ = buildOccupancy();
    var blockInfo = findBlocker(clicked, occ, state.levelData.cols, state.levelData.rows);

    if (!blockInfo) {
      triggerEscape(clicked, false);
    } else {
      triggerBump(clicked, blockInfo);
    }
  }

  function triggerEscape(s, byFirecracker) {
    s.mode = 'crouch';
    s.timer = 0;
    state.combo++;
    if (state.combo > state.maxComboThisLevel) state.maxComboThisLevel = state.combo;
    if (state.combo > state.bestCombo) state.bestCombo = state.combo;

    var isGold = s.type === 'gold';
    var gain = isGold ? 30 : (s.type === 'fat' ? 18 : 10);
    if (state.combo >= 3) gain += 5;
    state.coins += gain;
    state.earnedThisLevel += gain;

    SoundFX.playEscape(state.combo - 1, isGold);

    var center = getSheepCenterPx(s);
    if (byFirecracker) {
      spawnBurst(center.x, center.y, ['#ff4d3d', '#ffd666', '#fff5d6', '#ff8c2b'], 22, 185);
      spawnFloatText(center.x, center.y - 10, '🧨 炮竹清障 +' + gain, '#d93829');
    } else if (isGold) {
      spawnBurst(center.x, center.y, ['#ffd666', '#ff4d3d', '#fff8d6', '#ffa928'], 24, 195);
      spawnFloatText(center.x, center.y - 12, '🧧 压岁金羊 +' + gain, '#d47c00');
    } else {
      spawnBurst(center.x, center.y, ['#ffffff', '#fff2cc', '#a9e37b'], 10, 120);
      var label = state.combo >= 3 ? ('丝滑 ×' + state.combo + ' +' + gain) : ('+' + gain);
      spawnFloatText(center.x, center.y - 8, label, state.combo >= 3 ? '#d93829' : '#3a7d22');
    }

    persist();
    updateHUD();
  }

  function triggerBump(s, blockInfo) {
    s.mode = 'bumping';
    s.timer = 0;
    s.bumpDist = Math.max(0.28, blockInfo.distCells + 0.32) * state.cellSize;
    s.angryTimer = 0.55;

    state.combo = 0;
    state.mistakesThisLevel++;
    state.hearts = Math.max(0, state.hearts - 1);
    state.shakeTime = 0.22;
    state.shakeMag = 5;

    SoundFX.playBump();

    // 找到被撞的小羊让它也果冻晃动+气鼓鼓
    for (var i = 0; i < state.sheep.length; i++) {
      if (state.sheep[i].id === blockInfo.blockerId) {
        state.sheep[i].angryTimer = 0.65;
        state.sheep[i].hitFlash = 0.28;
        var bc = getSheepCenterPx(state.sheep[i]);
        spawnBurst(bc.x, bc.y, ['#ff7058', '#ffd666', '#ffffff'], 9, 110);
        spawnFloatText(bc.x, bc.y - 14, '咩！别挤我', '#c42316');
        break;
      }
    }

    updateHUD();

    if (state.hearts <= 0) {
      setTimeout(function () {
        if (state.status === 'playing' && state.hearts <= 0) {
          showResult(false);
        }
      }, 340);
    }
  }

  function checkLevelClear() {
    if (state.status !== 'playing') return;
    for (var i = 0; i < state.sheep.length; i++) {
      if (state.sheep[i].mode !== 'gone') return;
    }
    state.status = 'won';
    state.cleared++;
    persist();
    SoundFX.playWin();
    spawnBurst(state.viewW * 0.5, state.viewH * 0.35, ['#ff4d3d', '#ffd666', '#5ad16f', '#ff98b5'], 36, 230);
    setTimeout(function () {
      showResult(true);
    }, 360);
  }

  function showResult(isWin) {
    state.status = isWin ? 'won' : 'lost';
    var elapsed = ((performance.now() - state.startTime) / 1000).toFixed(1);
    var beatPct = Math.min(99.4, Math.max(76.2, 88 + state.levelNum * 1.9 - state.mistakesThisLevel * 2.4)).toFixed(1);

    if (isWin) {
      elModalBadge.textContent = '2027 羊年大吉 · 第 ' + state.levelNum + ' 关清空';
      elModalTitle.textContent = state.mistakesThisLevel === 0 ? '零失误丝滑清屏！' : '全员平安回家！';
      elModalSub.textContent = '用时 ' + elapsed + ' 秒 · 最高连放 ×' + state.maxComboThisLevel;
      elModalStats.style.display = 'grid';
      elStatEarned.textContent = '+' + state.earnedThisLevel;
      elStatBeat.textContent = beatPct + '%';
      elBtnPrimary.textContent = '下一关（第 ' + (state.levelNum + 1) + ' 关）';
      elBtnReward.style.display = state.rewardClaimed ? 'none' : 'block';
      elBtnReward.textContent = '🧧 看视频领 3 倍压岁钱（+' + (state.earnedThisLevel * 2) + '）';
      elBtnModalPoster.style.display = 'block';
    } else {
      elModalBadge.textContent = '只差一点点！';
      elModalTitle.textContent = '羊群堵车啦';
      elModalSub.textContent = '小羊们挤成一团了，满血复活顺便炸飞一只拦路羊？';
      elModalStats.style.display = 'none';
      elBtnPrimary.textContent = '↺ 1 秒重开本关';
      elBtnReward.style.display = 'block';
      elBtnReward.textContent = '🧧 满血复活 + 免费放飞 1 只羊';
      elBtnModalPoster.style.display = 'none';
    }
    elResultModal.classList.remove('hidden');
  }

  /* ---------------- 3:4 国潮新春战绩海报生成 ---------------- */
  function generatePoster() {
    var pw = 750;
    var ph = 1000;
    var pc = document.createElement('canvas');
    pc.width = pw;
    pc.height = ph;
    var pctx = pc.getContext('2d');

    // 红金国潮底色
    var grad = pctx.createLinearGradient(0, 0, 0, ph);
    grad.addColorStop(0, '#c8231a');
    grad.addColorStop(0.55, '#a81812');
    grad.addColorStop(1, '#6f0d0c');
    pctx.fillStyle = grad;
    pctx.fillRect(0, 0, pw, ph);

    // 祥云光晕
    var rg = pctx.createRadialGradient(pw / 2, 300, 30, pw / 2, 300, 360);
    rg.addColorStop(0, 'rgba(255, 224, 128, 0.35)');
    rg.addColorStop(1, 'rgba(255, 224, 128, 0)');
    pctx.fillStyle = rg;
    pctx.fillRect(0, 0, pw, ph);

    // 金色双框
    pctx.strokeStyle = '#f6cc68';
    pctx.lineWidth = 6;
    roundRect(pctx, 28, 28, pw - 56, ph - 56, 28);
    pctx.stroke();
    pctx.strokeStyle = 'rgba(246, 204, 104, 0.45)';
    pctx.lineWidth = 2;
    roundRect(pctx, 42, 42, pw - 84, ph - 84, 20);
    pctx.stroke();

    // 顶部徽标
    pctx.fillStyle = '#ffe599';
    pctx.font = 'bold 26px "PingFang SC", "Microsoft YaHei", sans-serif';
    pctx.textAlign = 'center';
    pctx.fillText('2027 丁未羊年 · 春运轻解压战报', pw / 2, 108);

    // 标题
    pctx.fillStyle = '#ffffff';
    pctx.font = '900 58px "PingFang SC", "Microsoft YaHei", sans-serif';
    pctx.fillText('别堵我回家', pw / 2, 185);

    // 中央画一只超萌吉祥金羊
    pctx.save();
    pctx.translate(pw / 2, 375);
    pctx.fillStyle = 'rgba(255, 245, 214, 0.16)';
    pctx.beginPath();
    pctx.arc(0, 0, 140, 0, Math.PI * 2);
    pctx.fill();
    drawSheepFigure(pctx, 0, 10, 168, 168, 'D', 'gold', 0, 0);
    pctx.restore();

    // 称号牌
    var titles = ['迎春放羊新秀', '丝滑清障能手', '春运解堵大师', '丁未放羊天花板', '全场财神总司令'];
    var titleText = titles[Math.min(titles.length - 1, Math.floor((state.levelNum - 1) / 1))];
    pctx.fillStyle = '#ffd666';
    roundRect(pctx, 135, 540, pw - 270, 68, 34);
    pctx.fill();
    pctx.fillStyle = '#73180c';
    pctx.font = '900 32px "PingFang SC", "Microsoft YaHei", sans-serif';
    pctx.fillText('称号：' + titleText, pw / 2, 586);

    // 数据卡
    pctx.fillStyle = 'rgba(255, 250, 236, 0.96)';
    roundRect(pctx, 72, 642, pw - 144, 200, 24);
    pctx.fill();

    var colsX = [190, 375, 560];
    var vals = ['第 ' + state.levelNum + ' 关', '×' + Math.max(1, state.bestCombo), String(state.coins)];
    var labs = ['当前进度', '最高连放', '累计压岁钱'];
    for (var i = 0; i < 3; i++) {
      pctx.fillStyle = '#c8231a';
      pctx.font = '900 44px "PingFang SC", "Microsoft YaHei", sans-serif';
      pctx.fillText(vals[i], colsX[i], 732);
      pctx.fillStyle = '#7a5841';
      pctx.font = 'bold 22px "PingFang SC", "Microsoft YaHei", sans-serif';
      pctx.fillText(labs[i], colsX[i], 780);
    }

    // 底部钩子文案
    pctx.fillStyle = '#ffe599';
    pctx.font = 'bold 26px "PingFang SC", "Microsoft YaHei", sans-serif';
    pctx.fillText('“ 第 3 关开始专治强迫症，你能零失误通关吗？ ”', pw / 2, 912);

    currentPosterUrl = pc.toDataURL('image/png');
    elPosterImg.src = currentPosterUrl;
    elPosterModal.classList.remove('hidden');
  }

  /* ---------------- 绘制辅助：精致 Q 弹羊群与国潮牧场 ---------------- */
  function roundRect(c, x, y, w, h, r) {
    var rad = Math.min(r, w / 2, h / 2);
    c.beginPath();
    c.moveTo(x + rad, y);
    c.arcTo(x + w, y, x + w, y + h, rad);
    c.arcTo(x + w, y + h, x, y + h, rad);
    c.arcTo(x, y + h, x, y, rad);
    c.arcTo(x, y, x + w, y, rad);
    c.closePath();
  }

  function drawBoard() {
    var bx = state.boardX;
    var by = state.boardY;
    var bw = state.boardW;
    var bh = state.boardH;
    var cs = state.cellSize;

    // 木质栅栏外框阴影
    ctx.save();
    ctx.fillStyle = 'rgba(92, 46, 15, 0.22)';
    roundRect(ctx, bx - 10, by - 4, bw + 20, bh + 22, 22);
    ctx.fill();

    // 木质外框
    var frameGrad = ctx.createLinearGradient(bx, by - 12, bx, by + bh + 12);
    frameGrad.addColorStop(0, '#c77a42');
    frameGrad.addColorStop(1, '#8c4b23');
    ctx.fillStyle = frameGrad;
    roundRect(ctx, bx - 10, by - 10, bw + 20, bh + 20, 20);
    ctx.fill();

    // 嫩绿草坪底
    ctx.save();
    roundRect(ctx, bx, by, bw, bh, 12);
    ctx.clip();

    for (var r = 0; r < state.levelData.rows; r++) {
      for (var c = 0; c < state.levelData.cols; c++) {
        ctx.fillStyle = (r + c) % 2 === 0 ? '#87d463' : '#79c956';
        ctx.fillRect(bx + c * cs, by + r * cs, cs, cs);
      }
    }

    // 微弱高光与内阴影
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.lineWidth = 2;
    roundRect(ctx, bx + 1, by + 1, bw - 2, bh - 2, 11);
    ctx.stroke();
    ctx.restore();

    // 四角木桩 + 小红结装饰
    var corners = [
      [bx - 7, by - 7],
      [bx + bw + 7, by - 7],
      [bx - 7, by + bh + 7],
      [bx + bw + 7, by + bh + 7]
    ];
    for (var k = 0; k < corners.length; k++) {
      ctx.fillStyle = '#6c3415';
      ctx.beginPath();
      ctx.arc(corners[k][0], corners[k][1], 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f2be4c';
      ctx.beginPath();
      ctx.arc(corners[k][0], corners[k][1], 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawSheepFigure(c, cx, cy, w, h, dir, type, time, angryTimer) {
    var d = DIRS[dir];
    var isGold = type === 'gold';
    var isFat = type === 'fat';
    var isHoriz = dir === 'L' || dir === 'R';
    var baseLen = isHoriz ? w : h;
    var baseThick = isHoriz ? h : w;

    c.save();
    c.translate(cx, cy);

    // 地面软阴影
    c.fillStyle = 'rgba(42, 78, 22, 0.24)';
    c.beginPath();
    c.ellipse(0, baseThick * 0.24, w * 0.41, h * 0.34, 0, 0, Math.PI * 2);
    c.fill();

    // 旋转到朝向右侧为正方向来统一绘制身体、方向箭与头
    c.rotate(d.angle);

    var bodyL = baseLen * (isFat ? 0.78 : 0.72);
    var bodyT = baseThick * 0.68;

    // 蓬松羊毛身体（多层圆弧拼接出软萌云朵轮廓）
    var woolMain = isGold ? '#ffe074' : '#fffdf7';
    var woolShade = isGold ? '#ebb032' : '#e6dfd0';
    var woolStroke = isGold ? '#b87209' : '#6c513e';

    c.fillStyle = woolShade;
    c.strokeStyle = woolStroke;
    c.lineWidth = Math.max(1.8, baseThick * 0.045);

    roundRect(c, -bodyL * 0.52, -bodyT * 0.48, bodyL, bodyT, bodyT * 0.45);
    c.fill();
    c.stroke();

    // 云朵蓬松高光团
    c.fillStyle = woolMain;
    var puffs = isFat ? [-0.34, -0.1, 0.14, 0.3] : [-0.2, 0.05, 0.22];
    for (var i = 0; i < puffs.length; i++) {
      var px = puffs[i] * bodyL;
      c.beginPath();
      c.arc(px, -bodyT * 0.22, bodyT * 0.26, 0, Math.PI * 2);
      c.arc(px, bodyT * 0.18, bodyT * 0.24, 0, Math.PI * 2);
      c.fill();
    }
    roundRect(c, -bodyL * 0.44, -bodyT * 0.38, bodyL * 0.86, bodyT * 0.76, bodyT * 0.35);
    c.fill();

    // 新春小红围巾 / 胖羊背带
    c.fillStyle = isGold ? '#e03124' : '#e84938';
    if (isFat) {
      roundRect(c, -bodyL * 0.14, -bodyT * 0.46, bodyL * 0.24, bodyT * 0.92, 4);
      c.fill();
      c.fillStyle = '#ffd666';
      c.beginPath();
      c.arc(-bodyL * 0.02, 0, bodyT * 0.13, 0, Math.PI * 2);
      c.fill();
    } else {
      roundRect(c, bodyL * 0.12, -bodyT * 0.38, bodyL * 0.14, bodyT * 0.76, 3);
      c.fill();
    }

    // 清晰方向光箭（让玩家 0.3 秒看清朝向！）
    var pulse = 0.72 + 0.28 * Math.sin(time * 5.2);
    c.save();
    c.translate(-bodyL * (isFat ? 0.24 : 0.14), 0);
    c.strokeStyle = isGold ? 'rgba(184, 62, 12, ' + pulse + ')' : 'rgba(217, 56, 41, ' + pulse + ')';
    c.lineWidth = Math.max(2.6, baseThick * 0.075);
    c.lineCap = 'round';
    c.lineJoin = 'round';
    var aw = bodyT * 0.2;
    c.beginPath();
    c.moveTo(-aw * 0.8, 0);
    c.lineTo(aw * 0.7, 0);
    c.moveTo(aw * 0.05, -aw * 0.65);
    c.lineTo(aw * 0.8, 0);
    c.lineTo(aw * 0.05, aw * 0.65);
    c.stroke();
    c.restore();

    // 小羊头部（位于朝向最前端）
    var headX = bodyL * 0.36;
    var headR = bodyT * 0.31;

    // 两只粉嫩小耳朵
    c.fillStyle = isGold ? '#d48b1c' : '#523a2c';
    c.beginPath();
    c.ellipse(headX - headR * 0.22, -headR * 0.95, headR * 0.28, headR * 0.48, -0.35, 0, Math.PI * 2);
    c.ellipse(headX - headR * 0.22, headR * 0.95, headR * 0.28, headR * 0.48, 0.35, 0, Math.PI * 2);
    c.fill();

    // 羊脸
    c.fillStyle = isGold ? '#fff0c2' : '#573d2e';
    c.strokeStyle = woolStroke;
    c.lineWidth = Math.max(1.4, baseThick * 0.035);
    c.beginPath();
    c.ellipse(headX, 0, headR * 1.05, headR * 0.92, 0, 0, Math.PI * 2);
    c.fill();
    c.stroke();

    // 豆豆眼 + 高光（被撞时变成气鼓鼓表情）
    if (angryTimer > 0) {
      c.strokeStyle = isGold ? '#8f2414' : '#fff7eb';
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(headX + headR * 0.1, -headR * 0.45);
      c.lineTo(headX + headR * 0.45, -headR * 0.22);
      c.moveTo(headX + headR * 0.1, headR * 0.45);
      c.lineTo(headX + headR * 0.45, headR * 0.22);
      c.stroke();
    } else {
      c.fillStyle = isGold ? '#40200b' : '#ffffff';
      c.beginPath();
      c.arc(headX + headR * 0.26, -headR * 0.33, headR * 0.18, 0, Math.PI * 2);
      c.arc(headX + headR * 0.26, headR * 0.33, headR * 0.18, 0, Math.PI * 2);
      c.fill();
      if (!isGold) {
        c.fillStyle = '#24140b';
        c.beginPath();
        c.arc(headX + headR * 0.31, -headR * 0.33, headR * 0.1, 0, Math.PI * 2);
        c.arc(headX + headR * 0.31, headR * 0.33, headR * 0.1, 0, Math.PI * 2);
        c.fill();
      }
    }

    // 腮红
    c.fillStyle = 'rgba(255, 118, 128, 0.55)';
    c.beginPath();
    c.arc(headX + headR * 0.08, -headR * 0.55, headR * 0.15, 0, Math.PI * 2);
    c.arc(headX + headR * 0.08, headR * 0.55, headR * 0.15, 0, Math.PI * 2);
    c.fill();

    // 压岁金羊专属财神金帽
    if (isGold) {
      c.fillStyle = '#d92b1e';
      roundRect(c, headX - headR * 0.48, -headR * 0.55, headR * 0.52, headR * 1.1, 4);
      c.fill();
      c.fillStyle = '#ffd666';
      c.beginPath();
      c.arc(headX - headR * 0.22, 0, headR * 0.22, 0, Math.PI * 2);
      c.fill();
    }

    c.restore();
  }

  /* ---------------- 主循环（60 FPS 更新与绘制） ---------------- */
  var lastTs = performance.now();

  function tick(ts) {
    var dt = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;
    var sec = ts / 1000;

    update(dt);
    render(sec);
    requestAnimationFrame(tick);
  }

  function update(dt) {
    if (state.status === 'playing') {
      state.idleTimer += dt;
      // 第 1 关若 2.8 秒未点，自动轻微闪烁一只可放出的羊（无文字新手引导）
      if (state.levelNum === 1 && state.idleTimer > 2.8 && !state.hintSheepId) {
        var autoFree = findFirstFreeSheep();
        if (autoFree) state.hintSheepId = autoFree.id;
      }
    }

    if (state.shakeTime > 0) {
      state.shakeTime = Math.max(0, state.shakeTime - dt);
    }

    var escapedFinished = false;
    for (var i = 0; i < state.sheep.length; i++) {
      var s = state.sheep[i];
      if (s.angryTimer > 0) s.angryTimer = Math.max(0, s.angryTimer - dt);
      if (s.hitFlash > 0) s.hitFlash = Math.max(0, s.hitFlash - dt);

      if (s.mode === 'crouch') {
        s.timer += dt;
        var t = Math.min(1, s.timer / 0.075);
        s.sx = 1 + 0.16 * Math.sin(t * Math.PI);
        s.sy = 1 - 0.16 * Math.sin(t * Math.PI);
        if (s.timer >= 0.075) {
          s.mode = 'escaping';
          s.timer = 0;
          s.sx = 1;
          s.sy = 1;
        }
      } else if (s.mode === 'escaping') {
        s.timer += dt;
        var d = DIRS[s.dir];
        var speed = 720 + s.timer * 1500;
        s.ox += d.dx * speed * dt;
        s.oy += d.dy * speed * dt;
        // 冲刺拉伸感
        if (s.dir === 'L' || s.dir === 'R') {
          s.sx = 1.18;
          s.sy = 0.86;
        } else {
          s.sx = 0.86;
          s.sy = 1.18;
        }
        var c = getSheepCenterPx(s);
        if (Math.random() < 0.45) {
          state.particles.push({
            x: c.x - d.dx * 16,
            y: c.y - d.dy * 16,
            vx: (Math.random() - 0.5) * 35,
            vy: (Math.random() - 0.5) * 35,
            size: 3 + Math.random() * 3.5,
            color: s.type === 'gold' ? '#ffe074' : '#ffffff',
            life: 0,
            maxLife: 0.28,
            gravity: 0
          });
        }
        if (c.x < -90 || c.x > state.viewW + 90 || c.y < -90 || c.y > state.viewH + 90) {
          s.mode = 'gone';
          escapedFinished = true;
        }
      } else if (s.mode === 'bumping') {
        s.timer += dt;
        var dur = 0.28;
        var p = Math.min(1, s.timer / dur);
        var curve = Math.sin(p * Math.PI);
        var bd = DIRS[s.dir];
        s.ox = bd.dx * s.bumpDist * curve;
        s.oy = bd.dy * s.bumpDist * curve;
        var squash = Math.sin(p * Math.PI * 2) * 0.16;
        s.sx = 1 + squash;
        s.sy = 1 - squash;
        if (p >= 1) {
          s.mode = 'idle';
          s.ox = 0;
          s.oy = 0;
          s.sx = 1;
          s.sy = 1;
        }
      }
    }

    if (escapedFinished) {
      updateHUD();
      checkLevelClear();
    }

    // 粒子更新
    for (var pi = state.particles.length - 1; pi >= 0; pi--) {
      var pt = state.particles[pi];
      pt.life += dt;
      if (pt.life >= pt.maxLife) {
        state.particles.splice(pi, 1);
        continue;
      }
      pt.vy += pt.gravity * dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
    }

    // 飘字更新
    for (var fi = state.floatTexts.length - 1; fi >= 0; fi--) {
      var ft = state.floatTexts[fi];
      ft.life += dt;
      if (ft.life >= ft.maxLife) {
        state.floatTexts.splice(fi, 1);
        continue;
      }
      ft.y -= 42 * dt;
    }
  }

  function render(sec) {
    ctx.save();
    ctx.scale(state.dpr, state.dpr);
    ctx.clearRect(0, 0, state.viewW, state.viewH);

    if (state.shakeTime > 0) {
      var mag = state.shakeMag * (state.shakeTime / 0.22);
      ctx.translate((Math.random() - 0.5) * mag * 2, (Math.random() - 0.5) * mag * 2);
    }

    drawBoard();

    // 绘制所有小羊
    var cs = state.cellSize;
    for (var i = 0; i < state.sheep.length; i++) {
      var s = state.sheep[i];
      if (s.mode === 'gone') continue;

      var minX = s.cells[0][0], maxX = s.cells[0][0];
      var minY = s.cells[0][1], maxY = s.cells[0][1];
      for (var j = 1; j < s.cells.length; j++) {
        if (s.cells[j][0] < minX) minX = s.cells[j][0];
        if (s.cells[j][0] > maxX) maxX = s.cells[j][0];
        if (s.cells[j][1] < minY) minY = s.cells[j][1];
        if (s.cells[j][1] > maxY) maxY = s.cells[j][1];
      }

      var w = (maxX - minX + 1) * cs;
      var h = (maxY - minY + 1) * cs;
      var cx = state.boardX + minX * cs + w / 2 + s.ox;
      var cy = state.boardY + minY * cs + h / 2 + s.oy;

      // 呼吸律动
      var bob = s.mode === 'idle' ? Math.sin(sec * 3.4 + s.phase) * 1.8 : 0;
      var hitScale = s.hitFlash > 0 ? 1 + Math.sin((s.hitFlash / 0.28) * Math.PI) * 0.14 : 1;

      // 提示高亮圈
      if (state.hintSheepId === s.id && s.mode === 'idle') {
        var rPulse = 0.55 + 0.45 * Math.sin(sec * 7);
        ctx.save();
        ctx.strokeStyle = 'rgba(255, 214, 70, ' + rPulse + ')';
        ctx.lineWidth = 4;
        roundRect(ctx, cx - w * 0.48, cy - h * 0.48, w * 0.96, h * 0.96, 16);
        ctx.stroke();
        ctx.restore();
      }

      ctx.save();
      ctx.translate(cx, cy + bob);
      ctx.scale(s.sx * hitScale, s.sy * (2 - hitScale));
      drawSheepFigure(ctx, 0, 0, w, h, s.dir, s.type, sec + s.phase, s.angryTimer);
      ctx.restore();
    }

    // 绘制粒子
    for (var pi = 0; pi < state.particles.length; pi++) {
      var pt = state.particles[pi];
      var alpha = 1 - pt.life / pt.maxLife;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size * (0.5 + 0.5 * alpha), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 绘制飘字
    for (var fi = 0; fi < state.floatTexts.length; fi++) {
      var ft = state.floatTexts[fi];
      var fAlpha = 1 - Math.pow(ft.life / ft.maxLife, 1.8);
      ctx.save();
      ctx.globalAlpha = fAlpha;
      ctx.font = '900 15px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = 'rgba(255, 252, 242, 0.95)';
      ctx.strokeText(ft.text, ft.x, ft.y);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    }

    ctx.restore();
  }

  /* ---------------- 事件绑定 ---------------- */
  canvas.addEventListener('pointerdown', function (e) {
    e.preventDefault();
    handleTap(e.clientX, e.clientY);
  });

  elSoundBtn.addEventListener('click', function () {
    SoundFX.muted = !SoundFX.muted;
    elSoundBtn.textContent = SoundFX.muted ? '🔇' : '🔊';
  });

  document.getElementById('btnRestart').addEventListener('click', function () {
    loadLevel(state.levelNum);
  });

  document.getElementById('btnHint').addEventListener('click', function () {
    if (state.status !== 'playing') return;
    var applyHint = function () {
      var free = findFirstFreeSheep();
      if (free) {
        state.hintSheepId = free.id;
        elTipBanner.textContent = '已用金框标出可直接放走的小羊，快点它！';
      }
      updateHUD();
    };
    if (!state.freeHintUsed) {
      state.freeHintUsed = true;
      applyHint();
    } else {
      window.PlatformAdapter.showRewarded('hint', applyHint);
    }
  });

  function findBestFirecrackerTarget() {
    var occ = buildOccupancy();
    var blocked = [];
    var free = [];
    for (var i = 0; i < state.sheep.length; i++) {
      var s = state.sheep[i];
      if (s.mode !== 'idle') continue;
      if (findBlocker(s, occ, state.levelData.cols, state.levelData.rows)) {
        blocked.push(s);
      } else {
        free.push(s);
      }
    }
    // 优先爆破拦路的 2 格胖羊，其次任意被堵小羊，最后任意可走小羊
    for (var b = 0; b < blocked.length; b++) {
      if (blocked[b].type === 'fat') return blocked[b];
    }
    if (blocked.length > 0) return blocked[0];
    return free.length > 0 ? free[0] : null;
  }

  document.getElementById('btnFirecracker').addEventListener('click', function () {
    if (state.status !== 'playing') return;
    window.PlatformAdapter.showRewarded('bomb', function () {
      var target = findBestFirecrackerTarget();
      if (target) triggerEscape(target, true);
    });
  });

  document.getElementById('btnPosterQuick').addEventListener('click', generatePoster);
  elBtnModalPoster.addEventListener('click', generatePoster);

  elBtnPrimary.addEventListener('click', function () {
    if (state.status === 'won') {
      state.levelNum++;
      persist();
      loadLevel(state.levelNum);
    } else {
      loadLevel(state.levelNum);
    }
  });

  elBtnReward.addEventListener('click', function () {
    if (state.status === 'won') {
      window.PlatformAdapter.showRewarded('triple_coins', function () {
        if (!state.rewardClaimed) {
          state.rewardClaimed = true;
          state.coins += state.earnedThisLevel * 2;
          persist();
          updateHUD();
          elStatEarned.textContent = '+' + (state.earnedThisLevel * 3) + ' (3倍!)';
          elBtnReward.style.display = 'none';
        }
      });
    } else {
      window.PlatformAdapter.showRewarded('revive', function () {
        state.hearts = state.maxHearts;
        state.status = 'playing';
        elResultModal.classList.add('hidden');
        updateHUD();
        var free = findFirstFreeSheep();
        if (free) triggerEscape(free, true);
      });
    }
  });

  document.getElementById('btnClosePoster').addEventListener('click', function () {
    elPosterModal.classList.add('hidden');
  });

  document.getElementById('btnSavePoster').addEventListener('click', function () {
    window.PlatformAdapter.savePosterDataUrl(currentPosterUrl, '别堵我回家_第' + state.levelNum + '关战报.png');
  });

  window.addEventListener('resize', resizeCanvas);

  // 启动游戏
  loadLevel(state.levelNum);
  requestAnimationFrame(tick);
})();
