/* ==========================================================================
   STAGE-01 · DMX 舞台光影实验室核心引擎 (v2)
   - 1/5 分辨率离屏 Canvas 柔焦光学引擎（零硬边体积光束 + 60fps 轻量）
   - 钨丝灯非对称热惯性（亮快 420ms / 灭慢 1150ms）+ 亮度-色温物理耦合
   - 二阶弹簧阻尼追光 (stiffness 68, damping 18, mass 1.6)
   - 10s 渡轮视频首尾交叉呼吸无缝循环
   - GO 三段式自动演出 (蓄力 1.4s → 驻留 6.8s → 呼吸交接 1.8s)
   - Web Audio 声画咬合引擎 (默认静音，Limiter -6dBFS + High-Shelf 6kHz -4dB)
   - 12Hz 精密仪表读数刷新 + 键盘微调与快捷键 (1-4 / Space / B / M)
   ========================================================================== */
(function () {
  "use strict";

  var CUES = [
    {
      id: "01",
      key: "ferry",
      type: "video",
      src: "assets/video/ferry-blue-hour.mp4",
      poster: "assets/img/asset-17-5557dc.webp",
      mood: "蓝调时刻，她回头看了一眼",
      spec: "10s · 16:9 · Flow Veo 3.1-Lite",
      primaryHex: "#1E3548",
      secondaryHex: "#FAF6EE",
      secondaryWeight: 0.14,
      dimmer: 0.68,
      kelvin: 5600,
      haze: 0.28,
      pace: 0.92,
      beamDeg: 72,
      penumbra: 0.85,
      breathSec: 8.0,
      breathAmp: 0.045,
      sweepAmp: 0.10,
      baseAmbient: 0.24,
    },
    {
      id: "02",
      key: "honey-box",
      type: "image",
      src: "assets/img/asset-01-dc8e00.webp",
      alt: "阳意百花蜜提手盒包装成图",
      mood: "一盒阳光，提着就能走",
      spec: "百花蜜 500g · 提手盒包装成图",
      primaryHex: "#E3A008",
      secondaryHex: "#E67E22",
      secondaryWeight: 0.30,
      dimmer: 0.86,
      kelvin: 3100,
      haze: 0.14,
      pace: 1.0,
      beamDeg: 40,
      penumbra: 0.50,
      breathSec: 6.4,
      breathAmp: 0.04,
      sweepAmp: 0.08,
      baseAmbient: 0.20,
    },
    {
      id: "03",
      key: "dark-poster",
      type: "image",
      src: "assets/img/asset-08-e5cc3f.webp",
      alt: "阳意深色底产品宣传海报成图",
      mood: "深色里，蜜是唯一的光",
      spec: "产品海报 · 深色底成图",
      primaryHex: "#FAF6EE",
      secondaryHex: "#E3A008",
      secondaryWeight: 0.20,
      dimmer: 0.94,
      kelvin: 4200,
      haze: 0.22,
      pace: 1.0,
      beamDeg: 22,
      penumbra: 0.32,
      breathSec: 5.2,
      breathAmp: 0.035,
      sweepAmp: 0.05,
      baseAmbient: 0.10,
    },
    {
      id: "04",
      key: "exhibition",
      type: "image",
      src: "assets/img/asset-15-fbcd89.webp",
      alt: "毕业设计展出现场布展实拍",
      mood: "从纸面到现场，它立住了",
      spec: "毕业展布展 · 现场实拍",
      primaryHex: "#FAF6EE",
      secondaryHex: "#2F5D3A",
      secondaryWeight: 0.16,
      dimmer: 0.78,
      kelvin: 3600,
      haze: 0.18,
      pace: 1.0,
      beamDeg: 48,
      penumbra: 0.62,
      breathSec: 9.6,
      breathAmp: 0.035,
      sweepAmp: 0.24,
      baseAmbient: 0.18,
    },
  ];

  function clamp(v, min, max) {
    return v < min ? min : v > max ? max : v;
  }

  function hexToRgb(hex) {
    var n = parseInt(hex.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  function kelvinToRgb(k) {
    var temp = clamp(k, 1800, 6500) / 100;
    var r, g, b;
    if (temp <= 66) {
      r = 255;
      g = 99.4708025861 * Math.log(temp) - 161.1195681661;
      b = temp <= 19 ? 0 : 138.5177312231 * Math.log(temp - 10) - 305.0447927307;
    } else {
      r = 329.698727446 * Math.pow(temp - 60, -0.1332047592);
      g = 288.1221695283 * Math.pow(temp - 60, -0.0755148492);
      b = 255;
    }
    return [clamp(r, 0, 255), clamp(g, 0, 255), clamp(b, 0, 255)];
  }

  function mixRgb(a, b, t) {
    return [
      Math.round(a[0] + (b[0] - a[0]) * t),
      Math.round(a[1] + (b[1] - a[1]) * t),
      Math.round(a[2] + (b[2] - a[2]) * t),
    ];
  }

  function formatTimecode(sec) {
    var s = Math.max(0, sec);
    var hh = Math.floor(s / 3600);
    var mm = Math.floor((s % 3600) / 60);
    var ss = Math.floor(s % 60);
    var ff = Math.floor((s - Math.floor(s)) * 24);
    var pad = function (n) {
      return n < 10 ? "0" + n : "" + n;
    };
    return pad(hh) + ":" + pad(mm) + ":" + pad(ss) + ":" + pad(ff);
  }

  // ---------- Web Audio 声画咬合引擎 ----------
  function StageAudioEngine() {
    this.ctx = null;
    this.enabled = false;
    this.masterGain = null;
    this.roomGain = null;
    this.roomLpf = null;
    this.noiseBuffer = null;
    this.pinkBuffer = null;
    this.lastFrictionAt = 0;
  }

  StageAudioEngine.prototype.init = function () {
    if (this.ctx) return;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    var ctx = new AC();
    this.ctx = ctx;

    var highShelf = ctx.createBiquadFilter();
    highShelf.type = "highshelf";
    highShelf.frequency.value = 6000;
    highShelf.gain.value = -4;

    var limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -6;
    limiter.knee.value = 4;
    limiter.ratio.value = 12;
    limiter.attack.value = 0.003;
    limiter.release.value = 0.12;

    var master = ctx.createGain();
    master.gain.value = 0.0001;

    highShelf.connect(limiter);
    limiter.connect(master);
    master.connect(ctx.destination);

    this.bus = highShelf;
    this.masterGain = master;

    var sr = ctx.sampleRate;
    var len = sr * 2;
    var whiteBuf = ctx.createBuffer(1, len, sr);
    var pinkBuf = ctx.createBuffer(1, len, sr);
    var wData = whiteBuf.getChannelData(0);
    var pData = pinkBuf.getChannelData(0);
    var b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (var i = 0; i < len; i++) {
      var w = Math.random() * 2 - 1;
      wData[i] = w;
      b0 = 0.99886 * b0 + w * 0.0555179;
      b1 = 0.99332 * b1 + w * 0.0750759;
      b2 = 0.96900 * b2 + w * 0.1538520;
      b3 = 0.86650 * b3 + w * 0.3104856;
      b4 = 0.55000 * b4 + w * 0.5329522;
      b5 = -0.7616 * b5 - w * 0.0168980;
      pData[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.04;
      b6 = w * 0.115926;
    }
    this.noiseBuffer = whiteBuf;
    this.pinkBuffer = pinkBuf;

    var roomLpf = ctx.createBiquadFilter();
    roomLpf.type = "lowpass";
    roomLpf.frequency.value = 260;
    roomLpf.Q.value = 0.7;

    var roomGain = ctx.createGain();
    roomGain.gain.value = 0.04;

    var osc1 = ctx.createOscillator();
    osc1.type = "sine";
    osc1.frequency.value = 55;
    var g1 = ctx.createGain();
    g1.gain.value = 0.85;
    osc1.connect(g1);
    g1.connect(roomLpf);

    var osc2 = ctx.createOscillator();
    osc2.type = "triangle";
    osc2.frequency.value = 110;
    var g2 = ctx.createGain();
    g2.gain.value = 0.15;
    osc2.connect(g2);
    g2.connect(roomLpf);

    var pinkSrc = ctx.createBufferSource();
    pinkSrc.buffer = pinkBuf;
    pinkSrc.loop = true;
    var gPink = ctx.createGain();
    gPink.gain.value = 0.02;
    pinkSrc.connect(gPink);
    gPink.connect(roomLpf);

    roomLpf.connect(roomGain);
    roomGain.connect(this.bus);

    osc1.start();
    osc2.start();
    pinkSrc.start();

    this.roomLpf = roomLpf;
    this.roomGain = roomGain;
  };

  StageAudioEngine.prototype.setEnabled = function (on) {
    if (on) {
      this.init();
      if (this.ctx && this.ctx.state === "suspended") this.ctx.resume();
      this.enabled = true;
      if (this.masterGain && this.ctx) {
        this.masterGain.gain.setTargetAtTime(1.0, this.ctx.currentTime, 0.12);
      }
    } else {
      this.enabled = false;
      if (this.masterGain && this.ctx) {
        this.masterGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.08);
      }
    }
  };

  StageAudioEngine.prototype.updateAmbient = function (dimmer, effectiveKelvin) {
    if (!this.enabled || !this.ctx || !this.roomGain || !this.roomLpf) return;
    var now = this.ctx.currentTime;
    var targetGain = dimmer < 0.05 ? 0.0001 : clamp(0.03 + dimmer * 0.06, 0.01, 0.09);
    var cutoff = clamp(140 + ((effectiveKelvin - 1800) / 4200) * 320, 140, 520);
    this.roomGain.gain.setTargetAtTime(targetGain, now, 0.09);
    this.roomLpf.frequency.setTargetAtTime(cutoff, now, 0.09);
  };

  StageAudioEngine.prototype.playRelayClick = function () {
    if (!this.enabled || !this.ctx) return;
    var ctx = this.ctx;
    var now = ctx.currentTime;

    var osc = ctx.createOscillator();
    var g = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(1800, now);
    osc.frequency.exponentialRampToValueAtTime(320, now + 0.004);
    g.gain.setValueAtTime(0.14, now);
    g.gain.exponentialRampToValueAtTime(0.0008, now + 0.006);
    osc.connect(g);
    g.connect(this.bus);
    osc.start(now);
    osc.stop(now + 0.008);

    var sub = ctx.createOscillator();
    var sg = ctx.createGain();
    sub.type = "sine";
    sub.frequency.setValueAtTime(120, now);
    sub.frequency.exponentialRampToValueAtTime(68, now + 0.012);
    sg.gain.setValueAtTime(0.12, now);
    sg.gain.exponentialRampToValueAtTime(0.0008, now + 0.016);
    sub.connect(sg);
    sg.connect(this.bus);
    sub.start(now);
    sub.stop(now + 0.018);
  };

  StageAudioEngine.prototype.playFaderFriction = function (speedPx) {
    if (!this.enabled || !this.ctx || !this.noiseBuffer) return;
    var nowMs = performance.now();
    if (nowMs - this.lastFrictionAt < 45) return;
    this.lastFrictionAt = nowMs;

    var ctx = this.ctx;
    var now = ctx.currentTime;
    var src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    var bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = 1200;
    bp.Q.value = 4.5;

    var peak = clamp(0.008 + speedPx * 0.0014, 0.008, 0.04);
    var g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(peak, now + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0005, now + 0.048);

    src.connect(bp);
    bp.connect(g);
    g.connect(this.bus);
    src.start(now, Math.random() * 1.2, 0.06);
  };

  StageAudioEngine.prototype.playGoSweep = function () {
    if (!this.enabled || !this.ctx || !this.pinkBuffer) return;
    var ctx = this.ctx;
    var now = ctx.currentTime;

    var src = ctx.createBufferSource();
    src.buffer = this.pinkBuffer;

    var bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.Q.value = 1.8;
    bp.frequency.setValueAtTime(220, now);
    bp.frequency.exponentialRampToValueAtTime(680, now + 0.55);
    bp.frequency.exponentialRampToValueAtTime(340, now + 1.4);

    var g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.05, now + 0.42);
    g.gain.exponentialRampToValueAtTime(0.0005, now + 1.42);

    src.connect(bp);
    bp.connect(g);
    g.connect(this.bus);
    src.start(now, Math.random() * 0.5, 1.5);
  };

  function initTeaser() {
    var teaser = document.getElementById("stageTeaser");
    if (!teaser) return;
    teaser.addEventListener("pointermove", function (e) {
      var rect = teaser.getBoundingClientRect();
      var x = ((e.clientX - rect.left) / rect.width) * 100;
      var y = ((e.clientY - rect.top) / rect.height) * 100;
      teaser.style.setProperty("--spot-x", clamp(x, 5, 95).toFixed(1) + "%");
      teaser.style.setProperty("--spot-y", clamp(y, 5, 95).toFixed(1) + "%");
    });
    teaser.addEventListener("click", function (e) {
      if (e.target.closest("a")) return;
      location.hash = "#/case/stage";
    });
  }

  function initStageLab() {
    var shell = document.getElementById("stageShell");
    if (!shell) return;

    var viewport = document.getElementById("stageViewport");
    var mediaLayer = document.getElementById("stageMediaLayer");
    var videoEl = document.getElementById("stageVideo");
    var imgEl = document.getElementById("stageImg");
    var canvas = document.getElementById("stageLightCanvas");
    var ctx2d = canvas.getContext("2d");

    // 1/5 分辨率离屏柔焦光场 Canvas（彻底消灭多边形硬边，稳 60fps）
    var lightOff = document.createElement("canvas");
    lightOff.width = 240;
    lightOff.height = 135;
    var lightCtx = lightOff.getContext("2d");

    var cueNumEl = document.getElementById("stageCueNum");
    var cueMoodEl = document.getElementById("stageCueMood");
    var cueSpecEl = document.getElementById("stageCueSpec");
    var tcEl = document.getElementById("stageTimecode");
    var hudModeEl = document.getElementById("stageHudMode");
    var progressEl = document.getElementById("stageProgress");

    var btnGo = document.getElementById("btnStageGo");
    var btnBlackout = document.getElementById("btnStageBlackout");
    var btnAudio = document.getElementById("btnStageAudio");
    var tabBtns = Array.prototype.slice.call(shell.querySelectorAll(".stage-tab"));

    var telKelvin = document.getElementById("telKelvin");
    var telDmx = document.getElementById("telDmx");
    var telBeam = document.getElementById("telBeam");
    var telPhase = document.getElementById("telPhase");

    var audio = new StageAudioEngine();

    var state = {
      active: false,
      cueIndex: 0,
      autoGo: false,
      blackout: false,
      cueElapsed: 0,
      totalElapsed: 0,
      transitioning: false,
      targetDimmer: CUES[0].dimmer,
      targetKelvin: CUES[0].kelvin,
      targetHaze: CUES[0].haze,
      targetPace: CUES[0].pace,
      curDimmer: 0.04,
      curKelvin: CUES[0].kelvin,
      curHaze: CUES[0].haze,
      curPace: CUES[0].pace,
      spotX: 0.5,
      spotY: 0.44,
      spotVx: 0,
      spotVy: 0,
      pointerActive: false,
      pointerX: 0.5,
      pointerY: 0.44,
      lastPointerAt: 0,
      lastHudUpdate: 0,
    };

    var particles = [];
    for (var i = 0; i < 36; i++) {
      particles.push({
        x: Math.random(),
        y: Math.random(),
        r: 0.7 + Math.random() * 1.6,
        vx: (Math.random() - 0.5) * 0.007,
        vy: -0.003 - Math.random() * 0.008,
        phase: Math.random() * Math.PI * 2,
      });
    }

    var faderSpecs = [
      { key: "dimmer", id: "faderDimmer", min: 0, max: 1, fmt: function (v) { return Math.round(v * 100) + "%"; } },
      { key: "kelvin", id: "faderKelvin", min: 2200, max: 6200, fmt: function (v) { return Math.round(v) + "K"; } },
      { key: "haze", id: "faderHaze", min: 0, max: 0.65, fmt: function (v) { return Math.round((v / 0.65) * 100) + "%"; } },
      { key: "pace", id: "faderPace", min: 0.5, max: 1.4, fmt: function (v) { return v.toFixed(2) + "x"; } },
    ];

    var faderEls = {};
    faderSpecs.forEach(function (spec) {
      var col = document.getElementById(spec.id);
      if (!col) return;
      var track = col.querySelector(".fader-track-wrap");
      var fill = col.querySelector(".fader-fill");
      var thumb = col.querySelector(".fader-thumb");
      var readout = col.querySelector(".fader-readout");
      faderEls[spec.key] = { col: col, track: track, fill: fill, thumb: thumb, readout: readout, spec: spec };

      var dragging = false;
      var lastY = 0;

      function applyFromClientY(clientY) {
        var rect = track.getBoundingClientRect();
        var norm = clamp(1 - (clientY - rect.top) / rect.height, 0, 1);
        var val = spec.min + norm * (spec.max - spec.min);
        setTargetParam(spec.key, val);
        var dy = Math.abs(clientY - lastY);
        if (dy > 2) {
          audio.playFaderFriction(dy);
          lastY = clientY;
        }
      }

      track.addEventListener("pointerdown", function (e) {
        dragging = true;
        lastY = e.clientY;
        col.classList.add("is-dragging");
        try { track.setPointerCapture(e.pointerId); } catch (err) {}
        applyFromClientY(e.clientY);
      });
      track.addEventListener("pointermove", function (e) {
        if (!dragging) return;
        applyFromClientY(e.clientY);
      });
      function endDrag() {
        if (!dragging) return;
        dragging = false;
        col.classList.remove("is-dragging");
      }
      track.addEventListener("pointerup", endDrag);
      track.addEventListener("pointercancel", endDrag);

      track.addEventListener("wheel", function (e) {
        e.preventDefault();
        var cur = getTargetParam(spec.key);
        var step = (spec.max - spec.min) * 0.05 * (e.deltaY < 0 ? 1 : -1);
        setTargetParam(spec.key, clamp(cur + step, spec.min, spec.max));
        audio.playFaderFriction(6);
      }, { passive: false });

      track.addEventListener("keydown", function (e) {
        if (e.key === "ArrowUp" || e.key === "ArrowRight") {
          e.preventDefault();
          var cur = getTargetParam(spec.key);
          setTargetParam(spec.key, clamp(cur + (spec.max - spec.min) * 0.05, spec.min, spec.max));
          audio.playFaderFriction(5);
        } else if (e.key === "ArrowDown" || e.key === "ArrowLeft") {
          e.preventDefault();
          var cur2 = getTargetParam(spec.key);
          setTargetParam(spec.key, clamp(cur2 - (spec.max - spec.min) * 0.05, spec.min, spec.max));
          audio.playFaderFriction(5);
        }
      });
    });

    function getTargetParam(key) {
      if (key === "dimmer") return state.targetDimmer;
      if (key === "kelvin") return state.targetKelvin;
      if (key === "haze") return state.targetHaze;
      return state.targetPace;
    }

    function setTargetParam(key, val) {
      if (key === "dimmer") {
        state.targetDimmer = val;
        if (state.blackout && val > 0.05) setBlackout(false, true);
      } else if (key === "kelvin") {
        state.targetKelvin = val;
      } else if (key === "haze") {
        state.targetHaze = val;
      } else if (key === "pace") {
        state.targetPace = val;
        if (videoEl && !videoEl.hidden) {
          try { videoEl.playbackRate = clamp(val, 0.5, 1.4); } catch (e) {}
        }
      }
      syncFaderUI();
    }

    function syncFaderUI() {
      faderSpecs.forEach(function (spec) {
        var el = faderEls[spec.key];
        if (!el) return;
        var val = getTargetParam(spec.key);
        var norm = clamp((val - spec.min) / (spec.max - spec.min), 0, 1);
        var pct = (norm * 100).toFixed(1) + "%";
        el.fill.style.height = pct;
        el.thumb.style.bottom = pct;
        el.readout.textContent = spec.fmt(val);
        el.track.setAttribute("aria-valuenow", String(Math.round(norm * 100)));
      });
    }

    var switchTimer = null;
    function loadCue(index, opts) {
      opts = opts || {};
      var nextIdx = ((index % CUES.length) + CUES.length) % CUES.length;
      var cue = CUES[nextIdx];
      state.cueIndex = nextIdx;
      state.cueElapsed = 0;

      tabBtns.forEach(function (b, idx) {
        b.classList.toggle("is-active", idx === nextIdx);
        b.setAttribute("aria-selected", idx === nextIdx ? "true" : "false");
      });

      if (!opts.silent) {
        audio.playRelayClick();
        if (opts.withSweep) audio.playGoSweep();
      }

      clearTimeout(switchTimer);
      if (opts.instant) {
        applyCueAsset(cue);
        state.targetDimmer = cue.dimmer;
        state.targetKelvin = cue.kelvin;
        state.targetHaze = cue.haze;
        state.targetPace = cue.pace;
        syncFaderUI();
        return;
      }

      // 680ms 黑场呼吸过渡（情绪光影先于信息）
      state.transitioning = true;
      mediaLayer.classList.add("is-fading");
      cueMoodEl.style.opacity = "0";

      switchTimer = setTimeout(function () {
        applyCueAsset(cue);
        state.targetDimmer = cue.dimmer;
        state.targetKelvin = cue.kelvin;
        state.targetHaze = cue.haze;
        state.targetPace = cue.pace;
        syncFaderUI();

        setTimeout(function () {
          mediaLayer.classList.remove("is-fading");
          cueMoodEl.style.opacity = "1";
          state.transitioning = false;
        }, 180);
      }, 460);
    }

    function applyCueAsset(cue) {
      cueNumEl.textContent = cue.id;
      cueMoodEl.textContent = cue.mood;
      cueSpecEl.textContent = cue.spec;

      if (cue.type === "video") {
        imgEl.hidden = true;
        videoEl.hidden = false;
        if (videoEl.getAttribute("data-src") !== cue.src) {
          videoEl.src = cue.src;
          videoEl.poster = cue.poster || "";
          videoEl.setAttribute("data-src", cue.src);
        }
        videoEl.muted = true;
        videoEl.loop = true;
        try {
          videoEl.playbackRate = clamp(state.targetPace, 0.5, 1.4);
          var p = videoEl.play();
          if (p && p.catch) p.catch(function () {});
        } catch (e) {}
      } else {
        if (!videoEl.hidden) {
          videoEl.pause();
          videoEl.hidden = true;
        }
        imgEl.hidden = false;
        imgEl.src = cue.src;
        imgEl.alt = cue.alt || cue.mood;
      }
    }

    function setBlackout(on, silent) {
      state.blackout = !!on;
      shell.classList.toggle("is-blackout", state.blackout);
      btnBlackout.classList.toggle("is-active", state.blackout);
      btnBlackout.querySelector(".st-state").textContent = state.blackout ? "ACTIVE" : "OFF";
      if (!silent) audio.playRelayClick();
    }

    function setAutoGo(on) {
      state.autoGo = !!on;
      btnGo.classList.toggle("is-active", state.autoGo);
      btnGo.querySelector(".st-state").textContent = state.autoGo ? "RUNNING" : "STANDBY";
      hudModeEl.textContent = state.autoGo ? "AUTO CUE STACK · 40S" : "MANUAL DMX";
      audio.playRelayClick();
      if (state.autoGo) {
        if (state.blackout) setBlackout(false, true);
        state.cueElapsed = 0;
        audio.playGoSweep();
      }
    }

    tabBtns.forEach(function (btn, idx) {
      btn.addEventListener("click", function () {
        if (state.blackout) setBlackout(false, true);
        loadCue(idx, { withSweep: true });
      });
    });

    btnGo.addEventListener("click", function () { setAutoGo(!state.autoGo); });
    btnBlackout.addEventListener("click", function () { setBlackout(!state.blackout); });
    btnAudio.addEventListener("click", function () {
      var next = !audio.enabled;
      audio.setEnabled(next);
      btnAudio.classList.toggle("is-active", next);
      btnAudio.querySelector(".st-state").textContent = next ? "ON · -6dB" : "MUTED";
      if (next) audio.playRelayClick();
    });

    // 键盘舞台快捷键（仅在激活舞台视图时生效）
    document.addEventListener("keydown", function (e) {
      if (!state.active) return;
      if (e.target && (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA")) return;
      if (e.key >= "1" && e.key <= "4") {
        loadCue(parseInt(e.key, 10) - 1, { withSweep: true });
      } else if (e.key === " " && !e.target.closest("button")) {
        e.preventDefault();
        setAutoGo(!state.autoGo);
      } else if (e.key === "b" || e.key === "B") {
        setBlackout(!state.blackout);
      } else if (e.key === "m" || e.key === "M") {
        btnAudio.click();
      }
    });

    viewport.addEventListener("pointermove", function (e) {
      var rect = viewport.getBoundingClientRect();
      state.pointerX = clamp((e.clientX - rect.left) / rect.width, 0.08, 0.92);
      state.pointerY = clamp((e.clientY - rect.top) / rect.height, 0.14, 0.86);
      state.pointerActive = true;
      state.lastPointerAt = performance.now();
    });
    viewport.addEventListener("pointerleave", function () {
      state.pointerActive = false;
    });

    function resizeCanvas() {
      var rect = viewport.getBoundingClientRect();
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      var w = Math.max(320, Math.round(rect.width * dpr));
      var h = Math.max(180, Math.round(rect.height * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
    }
    window.addEventListener("resize", resizeCanvas);

    var lastFrame = performance.now();
    var rafId = null;

    function tick(now) {
      rafId = requestAnimationFrame(tick);
      if (!state.active) return;

      var dt = Math.min((now - lastFrame) / 1000, 0.05);
      lastFrame = now;
      state.totalElapsed += dt;

      var cue = CUES[state.cueIndex];
      var pace = state.curPace;

      var goDimmerMult = 1.0;
      var goPhaseLabel = "MANUAL";
      if (state.autoGo && !state.blackout) {
        state.cueElapsed += dt * pace;
        var t = state.cueElapsed;
        if (t < 1.4) {
          goPhaseLabel = "ATTACK";
          var u = t / 1.4;
          goDimmerMult = 0.45 + 0.55 * (1 - Math.pow(1 - u, 3));
        } else if (t < 8.2) {
          goPhaseLabel = "HOLD";
          goDimmerMult = 1.0;
        } else if (t < 10.0) {
          goPhaseLabel = "HANDOFF";
          var v = (t - 8.2) / 1.8;
          goDimmerMult = 1.0 - 0.38 * (v * v * (3 - 2 * v));
        } else {
          loadCue(state.cueIndex + 1, { withSweep: true });
        }
        progressEl.style.width = clamp((state.cueElapsed / 10.0) * 100, 0, 100).toFixed(1) + "%";
      } else {
        progressEl.style.width = "0%";
      }

      var breathPhase = (state.totalElapsed * pace * Math.PI * 2) / cue.breathSec;
      var breathDelta = Math.sin(breathPhase) * cue.breathAmp;

      // 渡轮视频首尾 0.85s 呼吸交叉淡化无缝循环
      var videoLoopEnv = 1.0;
      if (cue.type === "video" && videoEl && !videoEl.hidden && videoEl.duration > 2) {
        var ct = videoEl.currentTime;
        var dur = videoEl.duration;
        var edge = 0.85;
        if (ct < edge) {
          videoLoopEnv = 0.35 + 0.65 * Math.sin((ct / edge) * Math.PI * 0.5);
        } else if (dur - ct < edge) {
          videoLoopEnv = 0.35 + 0.65 * Math.sin(((dur - ct) / edge) * Math.PI * 0.5);
        }
      }

      // 钨丝灯非对称热惯性（点亮快、余辉慢）
      var desiredDim = state.blackout || state.transitioning
        ? 0.0
        : clamp((state.targetDimmer + breathDelta) * goDimmerMult * videoLoopEnv, 0, 1);

      var tau = desiredDim > state.curDimmer ? 0.14 : 0.42;
      state.curDimmer += (desiredDim - state.curDimmer) * (1 - Math.exp(-dt / tau));
      state.curKelvin += (state.targetKelvin - state.curKelvin) * (1 - Math.exp(-dt / 0.22));
      state.curHaze += (state.targetHaze - state.curHaze) * (1 - Math.exp(-dt / 0.25));
      state.curPace += (state.targetPace - state.curPace) * (1 - Math.exp(-dt / 0.25));

      var effectiveKelvin = Math.max(
        1800,
        state.curKelvin - (1 - Math.pow(Math.max(0.001, state.curDimmer), 0.45)) * 1400
      );

      // 二阶弹簧阻尼追光
      var usePointer = state.pointerActive && now - state.lastPointerAt < 2800;
      var targetX = usePointer
        ? state.pointerX
        : 0.5 + Math.sin((state.totalElapsed * pace * Math.PI * 2) / cue.breathSec) * cue.sweepAmp;
      var targetY = usePointer
        ? state.pointerY
        : 0.46 + Math.cos((state.totalElapsed * pace * Math.PI * 2) / (cue.breathSec * 1.3)) * 0.04;

      var k = 68, c = 18, m = 1.6;
      var ax = (k * (targetX - state.spotX) - c * state.spotVx) / m;
      var ay = (k * (targetY - state.spotY) - c * state.spotVy) / m;
      state.spotVx = clamp(state.spotVx + ax * dt, -1.5, 1.5);
      state.spotVy = clamp(state.spotVy + ay * dt, -1.5, 1.5);
      state.spotX = clamp(state.spotX + state.spotVx * dt, 0.05, 0.95);
      state.spotY = clamp(state.spotY + state.spotVy * dt, 0.1, 0.9);

      var litCurve = Math.pow(clamp(state.curDimmer, 0, 1), 1.45);
      var mediaBright = clamp(cue.baseAmbient * 0.65 + litCurve * 0.96, 0.04, 1.08);
      var warmth = clamp((4200 - effectiveKelvin) / 2400, -0.35, 0.45);
      var sepia = warmth > 0 ? warmth * 0.26 : 0;
      var sat = 0.88 + litCurve * 0.18;
      mediaLayer.style.filter =
        "brightness(" + mediaBright.toFixed(3) + ") contrast(1.04) saturate(" + sat.toFixed(3) + ") sepia(" + sepia.toFixed(3) + ")";

      audio.updateAmbient(state.curDimmer, effectiveKelvin);
      drawLightStage(cue, effectiveKelvin, litCurve, dt);

      // 12Hz 精密仪表读数刷新
      if (now - state.lastHudUpdate >= 83) {
        state.lastHudUpdate = now;
        tcEl.textContent = formatTimecode(state.totalElapsed);
        telKelvin.textContent = Math.round(effectiveKelvin) + "K";
        telDmx.textContent = Math.round(state.curDimmer * 255) + "/255";
        telBeam.textContent = cue.beamDeg + "° · " + Math.round((state.spotX - 0.5) * 36) + "°";
        telPhase.textContent = state.blackout ? "BLACKOUT" : goPhaseLabel;
      }
    }

    function drawLightStage(cue, effectiveKelvin, litCurve, dt) {
      resizeCanvas();
      var w = canvas.width;
      var h = canvas.height;
      ctx2d.clearRect(0, 0, w, h);

      var kRgb = kelvinToRgb(effectiveKelvin);
      var pRgb = hexToRgb(cue.primaryHex);
      var sRgb = hexToRgb(cue.secondaryHex);
      var beamRgb = mixRgb(pRgb, kRgb, 0.52);
      var rimRgb = mixRgb(sRgb, kRgb, 0.35);

      var sx = state.spotX * w;
      var sy = state.spotY * h;
      var beamRadius = (cue.beamDeg / 90) * Math.max(w, h) * 0.62 + Math.sin(state.totalElapsed * 1.1) * w * 0.01;
      var innerR = beamRadius * (1 - cue.penumbra * 0.68);
      var darkAlpha = clamp(0.84 - litCurve * (0.50 - cue.baseAmbient * 0.35), 0.20, 0.94);

      // 1. 柔和舞台暗场遮罩（无硬边）
      var maskGrad = ctx2d.createRadialGradient(sx, sy, Math.max(8, innerR * 0.3), sx, sy, beamRadius * 1.45);
      maskGrad.addColorStop(0, "rgba(0,0,0,0)");
      maskGrad.addColorStop(0.55, "rgba(0,0,0," + (darkAlpha * 0.34).toFixed(3) + ")");
      maskGrad.addColorStop(1, "rgba(0,0,0," + darkAlpha.toFixed(3) + ")");
      ctx2d.fillStyle = maskGrad;
      ctx2d.fillRect(0, 0, w, h);

      // 2. 1/5 离屏 Canvas 柔焦光学体积光束（沿光轴 12 级柔雾球体叠加，彻底零硬边）
      if (litCurve > 0.015) {
        var ow = lightOff.width;
        var oh = lightOff.height;
        lightCtx.clearRect(0, 0, ow, oh);
        lightCtx.globalCompositeOperation = "lighter";

        var osx = state.spotX * ow;
        var osy = state.spotY * oh;
        var oSrcX = ow * 0.5 + (state.spotX - 0.5) * ow * 0.32;
        var oSrcY = -oh * 0.14;
        var oBeamR = (beamRadius / w) * ow;
        var hazeFactor = 0.045 + state.curHaze * 0.22;

        var steps = 12;
        for (var s = 0; s < steps; s++) {
          var t = s / (steps - 1);
          var cx = oSrcX + (osx - oSrcX) * t;
          var cy = oSrcY + (osy - oSrcY) * t;
          var rad = oBeamR * (0.18 + t * 0.95);
          var falloff = (1 - t * 0.55) * litCurve * hazeFactor * 0.22;
          var g = lightCtx.createRadialGradient(cx, cy, 0, cx, cy, rad);
          g.addColorStop(0, "rgba(" + beamRgb[0] + "," + beamRgb[1] + "," + beamRgb[2] + "," + falloff.toFixed(4) + ")");
          g.addColorStop(0.5, "rgba(" + rimRgb[0] + "," + rimRgb[1] + "," + rimRgb[2] + "," + (falloff * 0.42).toFixed(4) + ")");
          g.addColorStop(1, "rgba(0,0,0,0)");
          lightCtx.fillStyle = g;
          lightCtx.fillRect(0, 0, ow, oh);
        }

        // 中心主光斑暖晕
        var centerGrad = lightCtx.createRadialGradient(osx, osy, 0, osx, osy, oBeamR * 1.15);
        centerGrad.addColorStop(0, "rgba(" + beamRgb[0] + "," + beamRgb[1] + "," + beamRgb[2] + "," + (litCurve * 0.19).toFixed(4) + ")");
        centerGrad.addColorStop(0.6, "rgba(" + rimRgb[0] + "," + rimRgb[1] + "," + rimRgb[2] + "," + (litCurve * cue.secondaryWeight * 0.22).toFixed(4) + ")");
        centerGrad.addColorStop(1, "rgba(0,0,0,0)");
        lightCtx.fillStyle = centerGrad;
        lightCtx.fillRect(0, 0, ow, oh);

        ctx2d.save();
        ctx2d.globalCompositeOperation = "screen";
        ctx2d.imageSmoothingEnabled = true;
        ctx2d.imageSmoothingQuality = "high";
        ctx2d.drawImage(lightOff, 0, 0, w, h);

        // 3. 丁达尔空气微尘粒子
        if (state.curHaze > 0.03) {
          for (var i = 0; i < particles.length; i++) {
            var pt = particles[i];
            pt.x += pt.vx * dt * state.curPace;
            pt.y += pt.vy * dt * state.curPace;
            if (pt.y < -0.02) { pt.y = 1.02; pt.x = Math.random(); }
            if (pt.x < -0.02) pt.x = 1.02;
            if (pt.x > 1.02) pt.x = -0.02;

            var px = pt.x * w;
            var py = pt.y * h;
            var dist = Math.hypot(px - sx, py - sy);
            var inBeam = clamp(1 - dist / (beamRadius * 1.15), 0, 1);
            if (inBeam > 0.06) {
              var alpha = inBeam * litCurve * state.curHaze * (0.42 + 0.32 * Math.sin(state.totalElapsed * 1.7 + pt.phase));
              ctx2d.fillStyle = "rgba(" + rimRgb[0] + "," + rimRgb[1] + "," + rimRgb[2] + "," + clamp(alpha, 0, 0.48).toFixed(3) + ")";
              ctx2d.beginPath();
              ctx2d.arc(px, py, pt.r * (w / 720), 0, Math.PI * 2);
              ctx2d.fill();
            }
          }
        }
        ctx2d.restore();
      }
    }

    window.__stageLab = {
      activate: function () {
        if (state.active) return;
        state.active = true;
        state.curDimmer = 0.04;
        lastFrame = performance.now();
        loadCue(state.cueIndex, { instant: true, silent: true });
        if (!rafId) rafId = requestAnimationFrame(tick);
      },
      deactivate: function () {
        state.active = false;
        if (videoEl) videoEl.pause();
        if (audio.enabled) {
          audio.setEnabled(false);
          btnAudio.classList.remove("is-active");
          btnAudio.querySelector(".st-state").textContent = "MUTED";
        }
      },
      getState: function () {
        return {
          cueIndex: state.cueIndex,
          cueId: CUES[state.cueIndex].id,
          dimmer: Number(state.curDimmer.toFixed(3)),
          targetDimmer: Number(state.targetDimmer.toFixed(3)),
          kelvin: Math.round(state.curKelvin),
          haze: Number(state.curHaze.toFixed(3)),
          autoGo: state.autoGo,
          blackout: state.blackout,
          audioEnabled: audio.enabled,
        };
      },
    };
  }

  document.addEventListener("DOMContentLoaded", function () {
    initTeaser();
    initStageLab();
    if (location.hash === "#/case/stage" && window.__stageLab) {
      window.__stageLab.activate();
    }
  });
})();
