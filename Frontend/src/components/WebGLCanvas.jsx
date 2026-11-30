import { useEffect, useRef } from 'react';
import vertexSource from '../shaders/vertex.glsl?raw';
import fragmentSource from '../shaders/fragment.glsl?raw';
import {
  applyAdaptiveTheme,
  extractDominantColorAndSeed,
  generateFallbackArtwork,
  prepareTextureCanvas,
} from '../utils/colorEngine';
import { createImageTexture, createProgram } from '../utils/webglHelpers';
import './WebGLCanvas.css';

const TRAIL_LEN = 20;
const RIPPLE_LEN = 4;

export default function WebGLCanvas({
  plushOn,
  shuffleCount,
  runwayRef,
  heroUiRef,
  onThemeChange,
  onHudUpdate,
}) {
  const stageRef = useRef(null);
  const canvasRef = useRef(null);
  const cursorRingRef = useRef(null);

  const latestRef = useRef({
    runwayRef,
    heroUiRef,
    onThemeChange,
    onHudUpdate,
  });
  useEffect(() => {
    latestRef.current = {
      runwayRef,
      heroUiRef,
      onThemeChange,
      onHudUpdate,
    };
  });

  const engineRef = useRef({
    plushOn: true,
    targetScroll: 0,
    smoothScroll: 0,
    isSleeping: false,
    imgW: 1024,
    imgH: 1024,
    mainRgb: [14 / 255, 17 / 255, 22 / 255],
    originUv: [0.5, 0.48],
    currentHex: '#0E1116',
    isLight: false,
    lastPct: -1,
    lastSleeping: false,
    wake: () => {},
    loadRandom: () => {},
  });

  useEffect(() => {
    engineRef.current.plushOn = plushOn;
    const stage = stageRef.current;
    if (stage) {
      stage.classList.toggle('plush-cursor', plushOn);
    }
    engineRef.current.wake();
  }, [plushOn]);

  useEffect(() => {
    if (shuffleCount > 0) {
      engineRef.current.loadRandom();
    }
  }, [shuffleCount]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const stage = stageRef.current;
    const cursorRing = cursorRingRef.current;
    const eng = engineRef.current;

    const gl = canvas.getContext('webgl', {
      alpha: false,
      antialias: true,
      powerPreference: 'high-performance',
    });

    if (!gl) {
      return;
    }

    const program = createProgram(gl, vertexSource, fragmentSource);
    gl.useProgram(program);

    const quadBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
      gl.STATIC_DRAW
    );
    const locPos = gl.getAttribLocation(program, 'aPos');
    gl.enableVertexAttribArray(locPos);
    gl.vertexAttribPointer(locPos, 2, gl.FLOAT, false, 0, 0);

    const u = {
      tex: gl.getUniformLocation(program, 'uTex'),
      resolution: gl.getUniformLocation(program, 'uResolution'),
      imgRes: gl.getUniformLocation(program, 'uImgRes'),
      dpr: gl.getUniformLocation(program, 'uDpr'),
      time: gl.getUniformLocation(program, 'uTime'),
      scroll: gl.getUniformLocation(program, 'uScroll'),
      plushOn: gl.getUniformLocation(program, 'uPlushOn'),
      origin: gl.getUniformLocation(program, 'uOrigin'),
      mainColor: gl.getUniformLocation(program, 'uMainColor'),
      cursor: gl.getUniformLocation(program, 'uCursor'),
      velocity: gl.getUniformLocation(program, 'uVelocity'),
      trail: gl.getUniformLocation(program, 'uTrail'),
      ripples: gl.getUniformLocation(program, 'uRipples'),
    };

    const texture = createImageTexture(gl);
    gl.uniform1i(u.tex, 0);

    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    let rafId = 0;
    const startTime = performance.now();

    const mouse = {
      x: 0.5,
      y: 0.5,
      sx: 0.5,
      sy: 0.5,
      vx: 0,
      vy: 0,
      strength: 0,
      press: 0,
      active: false,
      down: false,
    };

    const trailData = new Float32Array(TRAIL_LEN * 4);
    let trailHead = 0;
    let lastStampX = -1;
    let lastStampY = -1;

    const rippleData = new Float32Array(RIPPLE_LEN * 4);
    let rippleHead = 0;

    function wake() {
      if (eng.isSleeping) {
        eng.isSleeping = false;
        if (eng.lastSleeping !== false) {
          eng.lastSleeping = false;
          latestRef.current.onHudUpdate({
            scrollPct: Math.max(0, eng.lastPct),
            isSleeping: false,
          });
        }
        rafId = requestAnimationFrame(animate);
      }
    }
    eng.wake = wake;

    function resize() {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(window.innerWidth * dpr);
      canvas.height = Math.round(window.innerHeight * dpr);
      gl.viewport(0, 0, canvas.width, canvas.height);
      wake();
    }

    function uploadTextureFromImage(img) {
      const { canvas: off, width, height } = prepareTextureCanvas(img, 1440);
      eng.imgW = width;
      eng.imgH = height;

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, off);

      const { r, g, b, hex, originUv } = extractDominantColorAndSeed(off);
      eng.originUv = originUv;
      eng.currentHex = hex;
      const theme = applyAdaptiveTheme(r, g, b);
      eng.mainRgb = theme.rgbNorm;
      eng.isLight = theme.isLight;

      latestRef.current.onThemeChange({
        hex,
        seedLabel: `SEED PIXEL · ${hex}`,
        isLight: theme.isLight,
      });
      wake();
    }

    function loadRandom() {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => uploadTextureFromImage(img);
      img.onerror = () => uploadTextureFromImage(generateFallbackArtwork());
      img.src = `https://picsum.photos/1200/1200?random=${Date.now()}`;
    }
    eng.loadRandom = loadRandom;

    function computeScrollProgress() {
      const runwayEl = latestRef.current.runwayRef?.current;
      const runwayHeight = runwayEl ? runwayEl.offsetHeight : window.innerHeight * 1.75;
      const maxScroll = Math.max(1, (runwayHeight - window.innerHeight) * 0.85);
      return Math.max(0, Math.min(1, window.scrollY / maxScroll));
    }

    function isTouchDevice() {
      return window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    }

    const handleScroll = () => {
      eng.targetScroll = computeScrollProgress();
      wake();
    };

    const handlePointerMove = (e) => {
      if (eng.smoothScroll > 0.45) return;
      const x = Math.max(0, Math.min(1, e.clientX / window.innerWidth));
      const y = Math.max(0, Math.min(1, e.clientY / window.innerHeight));

      if (mouse.active) {
        mouse.vx += (x - mouse.x) * 0.45;
        mouse.vy += (y - mouse.y) * 0.45;
      } else {
        mouse.sx = x;
        mouse.sy = y;
      }
      mouse.x = x;
      mouse.y = y;
      mouse.active = true;

      if (cursorRing && eng.plushOn) {
        cursorRing.style.left = `${e.clientX}px`;
        cursorRing.style.top = `${e.clientY}px`;
        cursorRing.classList.add('visible');
      }

      const dist = Math.hypot(x - lastStampX, y - lastStampY);
      if (dist > 0.018) {
        const i4 = trailHead * 4;
        trailData[i4] = x;
        trailData[i4 + 1] = y;
        trailData[i4 + 2] = Math.min(1.0, 0.55 + dist * 6.0);
        trailData[i4 + 3] = 0.085;
        trailHead = (trailHead + 1) % TRAIL_LEN;
        lastStampX = x;
        lastStampY = y;
      }
      wake();
    };

    const handlePointerDown = (e) => {
      if (eng.smoothScroll > 0.35) return;
      const x = Math.max(0, Math.min(1, e.clientX / window.innerWidth));
      const y = Math.max(0, Math.min(1, e.clientY / window.innerHeight));

      if (!mouse.active) {
        mouse.sx = x;
        mouse.sy = y;
      }
      mouse.x = x;
      mouse.y = y;
      mouse.active = true;
      mouse.down = true;

      if (cursorRing && eng.plushOn) {
        cursorRing.style.left = `${e.clientX}px`;
        cursorRing.style.top = `${e.clientY}px`;
        cursorRing.classList.add('visible', 'pressed');
      }

      // Stamp tactile 3D surface ripple
      const r4 = rippleHead * 4;
      rippleData[r4] = x;
      rippleData[r4 + 1] = y;
      rippleData[r4 + 2] = 0.01;
      rippleData[r4 + 3] = 1.0;
      rippleHead = (rippleHead + 1) % RIPPLE_LEN;

      // Update focal seed pixel for scroll flood
      eng.originUv = [
        Math.max(0.08, Math.min(0.92, x)),
        Math.max(0.08, Math.min(0.92, y)),
      ];
      latestRef.current.onThemeChange({
        hex: eng.currentHex,
        seedLabel: `CUSTOM SEED · ${eng.currentHex}`,
        isLight: eng.isLight,
      });
      wake();
    };

    const handlePointerUp = () => {
      mouse.down = false;
      if (cursorRing) {
        cursorRing.classList.remove('pressed');
      }
      if (isTouchDevice()) {
        mouse.active = false;
      }
      wake();
    };

    const handlePointerLeave = () => {
      mouse.active = false;
      mouse.down = false;
      if (cursorRing) {
        cursorRing.classList.remove('visible', 'pressed');
      }
      wake();
    };

    function animate(now) {
      const t = (now - startTime) * 0.001;

      eng.smoothScroll += (eng.targetScroll - eng.smoothScroll) * 0.14;
      if (Math.abs(eng.targetScroll - eng.smoothScroll) < 0.0005) {
        eng.smoothScroll = eng.targetScroll;
      }

      const heroUiEl = latestRef.current.heroUiRef?.current;
      if (heroUiEl) {
        const uiAlpha = Math.max(0, 1 - eng.smoothScroll * 5.2);
        heroUiEl.style.opacity = uiAlpha.toFixed(3);
        heroUiEl.style.transform = `translateY(${(-eng.smoothScroll * 28).toFixed(1)}px)`;
        heroUiEl.style.visibility = uiAlpha < 0.01 ? 'hidden' : 'visible';
      }

      if (eng.smoothScroll > 0.02 || !eng.plushOn) {
        stage.classList.add('scrollable');
        if (cursorRing) cursorRing.classList.remove('visible', 'pressed');
      } else {
        stage.classList.remove('scrollable');
      }

      const pct = Math.round(eng.smoothScroll * 100);
      if (pct !== eng.lastPct) {
        eng.lastPct = pct;
        latestRef.current.onHudUpdate({ scrollPct: pct, isSleeping: eng.isSleeping });
      }

      if (eng.smoothScroll >= 0.996) {
        stage.classList.add('passed');
        eng.isSleeping = true;
        if (eng.lastSleeping !== true) {
          eng.lastSleeping = true;
          latestRef.current.onHudUpdate({ scrollPct: pct, isSleeping: true });
        }
        return;
      } else {
        stage.classList.remove('passed');
      }

      // Smooth velvety cursor follow & press physics (exact webgl.html tuning)
      mouse.sx += (mouse.x - mouse.sx) * 0.14;
      mouse.sy += (mouse.y - mouse.sy) * 0.14;
      mouse.vx *= 0.86;
      mouse.vy *= 0.86;
      mouse.strength += ((mouse.active ? 1.0 : 0.0) - mouse.strength) * 0.10;
      mouse.press += ((mouse.down ? 1.0 : 0.0) - mouse.press) * 0.18;

      let maxEnergy = mouse.strength + mouse.press + (1.0 - eng.smoothScroll) * 0.0;

      // Decay memory-foam trail (expands softly as it flattens)
      for (let i = 0; i < TRAIL_LEN; i++) {
        const i4 = i * 4;
        if (trailData[i4 + 2] > 0.001) {
          trailData[i4 + 2] *= 0.935;
          trailData[i4 + 3] += 0.0016;
          if (trailData[i4 + 2] > maxEnergy) maxEnergy = trailData[i4 + 2];
        } else {
          trailData[i4 + 2] = 0;
        }
      }

      // Expand & decay tactile ripples
      for (let r = 0; r < RIPPLE_LEN; r++) {
        const r4 = r * 4;
        if (rippleData[r4 + 3] > 0.002) {
          rippleData[r4 + 2] += 0.015;
          rippleData[r4 + 3] *= 0.945;
          if (rippleData[r4 + 3] > maxEnergy) maxEnergy = rippleData[r4 + 3];
        } else {
          rippleData[r4 + 3] = 0;
        }
      }

      gl.uniform2f(u.resolution, canvas.width, canvas.height);
      gl.uniform2f(u.imgRes, eng.imgW, eng.imgH);
      gl.uniform1f(u.dpr, dpr);
      gl.uniform1f(u.time, t);
      gl.uniform1f(u.scroll, eng.smoothScroll);
      gl.uniform1f(u.plushOn, eng.plushOn ? 1.0 : 0.0);
      gl.uniform2f(u.origin, eng.originUv[0], eng.originUv[1]);
      gl.uniform3f(u.mainColor, eng.mainRgb[0], eng.mainRgb[1], eng.mainRgb[2]);
      gl.uniform4f(u.cursor, mouse.sx, mouse.sy, mouse.strength, mouse.press);
      gl.uniform2f(u.velocity, mouse.vx, mouse.vy);
      gl.uniform4fv(u.trail, trailData);
      gl.uniform4fv(u.ripples, rippleData);

      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

      const scrollMoving = Math.abs(eng.targetScroll - eng.smoothScroll) > 0.0005;
      const pointerMoving = mouse.active || maxEnergy > 0.004;

      if (!scrollMoving && !pointerMoving) {
        eng.isSleeping = true;
        if (eng.lastSleeping !== true) {
          eng.lastSleeping = true;
          latestRef.current.onHudUpdate({ scrollPct: pct, isSleeping: true });
        }
        return;
      }

      rafId = requestAnimationFrame(animate);
    }

    window.addEventListener('scroll', handleScroll, { passive: true });
    window.addEventListener('resize', resize);
    window.addEventListener('pointerup', handlePointerUp);
    stage.addEventListener('pointermove', handlePointerMove);
    stage.addEventListener('pointerdown', handlePointerDown);
    stage.addEventListener('pointerleave', handlePointerLeave);
    stage.addEventListener('pointercancel', handlePointerLeave);

    resize();
    loadRandom();
    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', handleScroll);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointerup', handlePointerUp);
      stage.removeEventListener('pointermove', handlePointerMove);
      stage.removeEventListener('pointerdown', handlePointerDown);
      stage.removeEventListener('pointerleave', handlePointerLeave);
      stage.removeEventListener('pointercancel', handlePointerLeave);
      gl.deleteTexture(texture);
      gl.deleteBuffer(quadBuf);
      gl.deleteProgram(program);
    };
  }, []);

  return (
    <div className="stage plush-cursor" ref={stageRef}>
      <canvas className="gl-canvas" ref={canvasRef} />
      <div className="cursor-ring" ref={cursorRingRef} />
    </div>
  );
}
