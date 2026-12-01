import { useEffect, useRef } from 'react';
import { createProgram } from '../utils/webglHelpers';

const VS_SOURCE = `
  attribute vec2 aPos;
  varying vec2 vUv;
  void main() {
    vUv = vec2(aPos.x * 0.5 + 0.5, 0.5 - aPos.y * 0.5);
    gl_Position = vec4(aPos, 0.0, 1.0);
  }
`;

const FS_SOURCE = `
  precision highp float;
  varying vec2 vUv;

  uniform float uBlink;     // 0.0 = open, 1.0 = closed
  uniform float uHappy;     // 0.0 = normal, 1.0 = happy ^ ^ crescent squint
  uniform vec2  uLook;      // -1..+1 cursor direction
  uniform float uPeek;      // 0.0 = 60% peek, 1.0 = hover peek higher
  uniform float uHover;     // 0.0..1.0 hover excitement
  uniform float uSquish;    // click bounce
  uniform float uLightHero; // 1.0 = dark bot on light surface, 0.0 = light bot
  uniform vec3  uThemeTint; // extracted hero color for 20% dynamic tint
  uniform vec2  uGrid;      // 8x8 Bayer pixel grid

  float bayer8x8(vec2 px) {
    vec2 p = floor(px);
    float b0 = mod(mod(floor(p.x / 4.0), 2.0) * 2.0 + mod(floor(p.y / 4.0), 2.0) * 3.0, 4.0);
    float b1 = mod(mod(floor(p.x / 2.0), 2.0) * 2.0 + mod(floor(p.y / 2.0), 2.0) * 3.0, 4.0);
    float b2 = mod(mod(p.x, 2.0) * 2.0 + mod(p.y, 2.0) * 3.0, 4.0);
    return (b2 * 16.0 + b1 * 4.0 + b0 + 0.5) / 64.0;
  }

  float sdRoundBox(vec2 p, vec2 b, float r) {
    vec2 q = abs(p) - b + r;
    return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - r;
  }

  // Upward-curving crescent ^ eye SDF
  float sdHappyArc(vec2 pEye) {
    float sc = 0.72;
    float cc = 0.694;
    vec2 ap = vec2(abs(pEye.x), -pEye.y + 0.055);
    float d = (sc * ap.x > cc * ap.y)
      ? length(ap - vec2(sc, cc) * 0.13)
      : abs(length(ap) - 0.13);
    return d - 0.028;
  }

  // 8-Lobe Scalloped Cloud/Flower Silhouette
  float sdMascotBody(vec2 p) {
    float d = length(p) - 0.53;
    float ringR = 0.44;
    float lobeR = 0.255;

    for (int i = 0; i < 8; i++) {
      float ang = float(i) * 0.78539816;
      vec2 c = vec2(cos(ang), sin(ang)) * ringR;
      d = min(d, length(p - c) - lobeR);
    }
    return d;
  }

  void main() {
    vec2 cellPx = floor(vUv * uGrid);
    vec2 uv = (cellPx + 0.5) / uGrid;

    float peekLift = uPeek * 0.13 - uSquish * 0.06;
    vec2 p = vec2(
      (uv.x - 0.5) * 1.66,
      mix(-0.80, 0.13, uv.y) + peekLift
    );

    float tilt = uLook.x * (0.075 + uHover * 0.04);
    float ct = cos(tilt), st = sin(tilt);
    p = mat2(ct, -st, st, ct) * p;
    p.x *= 1.0 + uSquish * 0.05 - uHover * 0.025;
    p.y *= 1.0 - uSquish * 0.04;

    float dBody = sdMascotBody(p);
    float bodyAlpha = 1.0 - smoothstep(-0.02, 0.03, dBody);
    if (bodyAlpha <= 0.002) {
      gl_FragColor = vec4(0.0);
      return;
    }

    // 3D Dome shading + 20% dynamic hero theme tint
    float dome = clamp(1.0 - length(p - vec2(-0.18, -0.34)) * 0.95, 0.0, 1.0);
    float rim  = smoothstep(-0.14, 0.0, dBody);

    float darkLum  = 0.14 + dome * 0.22 - rim * 0.05;
    float lightLum = 0.76 + dome * 0.20 - rim * 0.09;

    vec3 darkBody  = vec3(darkLum * 0.94, darkLum * 0.98, darkLum * 1.08);
    vec3 lightBody = vec3(lightLum * 0.99, lightLum * 0.99, lightLum * 0.97);
    vec3 col = mix(lightBody, darkBody, uLightHero);

    vec3 tintedShade = uThemeTint * (0.42 + dome * 0.72 - rim * 0.12);
    col = mix(col, tintedShade, 0.20);

    // Twin capsule eyes morphing into happy ^ ^ crescent squint on click
    vec2 eyeShift = vec2(uLook.x * 0.045, -0.15 + uLook.y * 0.035);
    vec2 leftEyeCenter  = vec2(-0.146, 0.0) + eyeShift;
    vec2 rightEyeCenter = vec2( 0.146, 0.0) + eyeShift;

    float eyeHalfH = mix(0.215 + uHover * 0.015, 0.012, uBlink);
    float eyeHalfW = 0.148;
    float eyeRad   = min(eyeHalfW, eyeHalfH) * 0.96;

    float dCapL = sdRoundBox(p - leftEyeCenter,  vec2(eyeHalfW, eyeHalfH), eyeRad);
    float dCapR = sdRoundBox(p - rightEyeCenter, vec2(eyeHalfW, eyeHalfH), eyeRad);
    float dCapEyes = min(dCapL, dCapR);

    float dHappyL = sdHappyArc(p - leftEyeCenter);
    float dHappyR = sdHappyArc(p - rightEyeCenter);
    float dHappyEyes = min(dHappyL, dHappyR);

    float dEyes = mix(dCapEyes, dHappyEyes, uHappy);

    vec2 pupilOffset = vec2(uLook.x * 0.078, uLook.y * 0.095);
    float basePupilR = mix(0.072, 0.082, uHover);
    float pupilHide  = max(smoothstep(0.35, 0.85, uBlink), smoothstep(0.15, 0.6, uHappy));
    float pupilR = mix(basePupilR, 0.0, pupilHide);
    float dPupilL = length(p - (leftEyeCenter  + pupilOffset)) - pupilR;
    float dPupilR = length(p - (rightEyeCenter + pupilOffset)) - pupilR;
    float dPupils = min(dPupilL, dPupilR);

    float eyeMask   = 1.0 - smoothstep(-0.016, 0.016, dEyes);
    float pupilMask = 1.0 - smoothstep(-0.014, 0.014, dPupils);
    float eyeArea   = clamp(eyeMask * (1.0 - pupilMask), 0.0, 1.0);

    vec3 darkBotSclera  = vec3(0.97, 0.99, 1.0);
    vec3 lightBotSclera = vec3(0.07, 0.08, 0.11);
    vec3 scleraCol = mix(lightBotSclera, darkBotSclera, uLightHero);
    col = mix(col, scleraCol, eyeArea);

    // Apply 8x8 ordered Bayer dithering
    float th = bayer8x8(cellPx);
    float levels = 5.0;
    vec3 ditheredCol = clamp(floor(col * levels + th) / levels, 0.0, 1.0);

    float finalAlpha = bodyAlpha < 0.95 ? step(th, bodyAlpha) : 1.0;
    gl_FragColor = vec4(ditheredCol * finalAlpha, finalAlpha);
  }
`;

function parseHexNorm(hex) {
  const clean = (hex || '#1E293B').replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0');
  const num = parseInt(full, 16);
  return [
    ((num >> 16) & 255) / 255,
    ((num >> 8) & 255) / 255,
    (num & 255) / 255,
  ];
}

export default function MascotBot({ isLight, hex, onShuffle }) {
  const dockRef = useRef(null);
  const canvasRef = useRef(null);
  const stateRef = useRef({
    isLight,
    themeTint: parseHexNorm(hex),
    onShuffle,
    wake: () => {},
  });

  useEffect(() => {
    stateRef.current.isLight = isLight;
    stateRef.current.themeTint = parseHexNorm(hex);
    stateRef.current.onShuffle = onShuffle;
    stateRef.current.wake();
  }, [isLight, hex, onShuffle]);

  useEffect(() => {
    const dock = dockRef.current;
    const canvas = canvasRef.current;
    if (!dock || !canvas) return;

    const gl = canvas.getContext('webgl', {
      alpha: true,
      premultipliedAlpha: true,
      antialias: false,
      powerPreference: 'high-performance',
    });
    if (!gl) return;

    const prog = createProgram(gl, VS_SOURCE, FS_SOURCE);
    gl.useProgram(prog);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
      gl.STATIC_DRAW
    );

    const posLoc = gl.getAttribLocation(prog, 'aPos');
    gl.enableVertexAttribArray(posLoc);
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

    const uBlink = gl.getUniformLocation(prog, 'uBlink');
    const uHappy = gl.getUniformLocation(prog, 'uHappy');
    const uLook = gl.getUniformLocation(prog, 'uLook');
    const uPeek = gl.getUniformLocation(prog, 'uPeek');
    const uHover = gl.getUniformLocation(prog, 'uHover');
    const uSquish = gl.getUniformLocation(prog, 'uSquish');
    const uLightHero = gl.getUniformLocation(prog, 'uLightHero');
    const uThemeTint = gl.getUniformLocation(prog, 'uThemeTint');
    const uGrid = gl.getUniformLocation(prog, 'uGrid');

    let blink = 0.0;
    let blinkPhase = 0;
    let doubleBlinkQueued = false;

    let happy = 0.0;
    let targetHappy = 0.0;

    let lookX = 0.25;
    let lookY = -0.15;
    let targetLookX = 0.25;
    let targetLookY = -0.15;

    let peek = 0.0;
    let targetPeek = 0.0;

    let hover = 0.0;
    let targetHover = 0.0;

    let squish = 0.0;
    let squishVel = 0.0;
    let isAnimating = false;
    let rafId = 0;
    let blinkTimer = 0;
    let doubleBlinkTimer = 0;
    let initialBlinkTimer = 0;
    let happyTimer = 0;

    function drawFrame() {
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);

      gl.uniform1f(uBlink, blink);
      gl.uniform1f(uHappy, happy);
      gl.uniform2f(uLook, lookX, lookY);
      gl.uniform1f(uPeek, peek);
      gl.uniform1f(uHover, hover);
      gl.uniform1f(uSquish, squish);
      gl.uniform1f(uLightHero, stateRef.current.isLight ? 1.0 : 0.0);
      gl.uniform3fv(uThemeTint, stateRef.current.themeTint);
      gl.uniform2f(uGrid, 80.0, 46.0);

      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }

    function loop() {
      if (blinkPhase === 1) {
        blink += 0.25;
        if (blink >= 1.0) {
          blink = 1.0;
          blinkPhase = 2;
        }
      } else if (blinkPhase === 2) {
        blink -= 0.18;
        if (blink <= 0.0) {
          blink = 0.0;
          blinkPhase = 0;
          if (doubleBlinkQueued) {
            doubleBlinkQueued = false;
            doubleBlinkTimer = window.setTimeout(() => triggerBlink(false), 110);
          }
        }
      }

      happy += (targetHappy - happy) * 0.22;
      lookX += (targetLookX - lookX) * 0.16;
      lookY += (targetLookY - lookY) * 0.16;
      peek += (targetPeek - peek) * 0.14;
      hover += (targetHover - hover) * 0.15;

      squishVel += -0.18 * squish;
      squishVel *= 0.8;
      squish += squishVel;

      drawFrame();

      const settled =
        blinkPhase === 0 &&
        blink === 0.0 &&
        Math.abs(targetHappy - happy) < 0.003 &&
        Math.abs(targetLookX - lookX) < 0.002 &&
        Math.abs(targetLookY - lookY) < 0.002 &&
        Math.abs(targetPeek - peek) < 0.002 &&
        Math.abs(targetHover - hover) < 0.002 &&
        Math.abs(squish) < 0.002 &&
        Math.abs(squishVel) < 0.002;

      if (settled) {
        isAnimating = false;
        rafId = 0;
        return;
      }

      rafId = requestAnimationFrame(loop);
    }

    function wake() {
      if (!isAnimating) {
        isAnimating = true;
        rafId = requestAnimationFrame(loop);
      }
    }
    stateRef.current.wake = wake;

    function triggerBlink(allowDouble = true) {
      if (blinkPhase === 0 && targetHappy < 0.5) {
        blinkPhase = 1;
        doubleBlinkQueued = allowDouble && Math.random() < 0.28;
        wake();
      }
    }

    function scheduleNextBlink() {
      const delay = 2600 + Math.random() * 2400;
      blinkTimer = window.setTimeout(() => {
        triggerBlink(true);
        scheduleNextBlink();
      }, delay);
    }

    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.round(dock.offsetWidth * dpr));
      canvas.height = Math.max(1, Math.round(dock.offsetHeight * dpr));
      gl.viewport(0, 0, canvas.width, canvas.height);
      drawFrame();
    }

    const handlePointerEnter = () => {
      targetPeek = 1.0;
      targetHover = 1.0;
      triggerBlink(false);
      wake();
    };

    const handlePointerLeave = () => {
      targetPeek = 0.0;
      targetHover = 0.0;
      wake();
    };

    const handleClick = () => {
      squishVel = 0.34;
      targetHappy = 1.0;
      window.clearTimeout(happyTimer);
      happyTimer = window.setTimeout(() => {
        targetHappy = 0.0;
        wake();
      }, 650);

      if (typeof stateRef.current.onShuffle === 'function') {
        stateRef.current.onShuffle();
      }
      wake();
    };

    const handleWindowPointerMove = (e) => {
      const rect = dock.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height * 0.45;
      targetLookX = Math.max(
        -1,
        Math.min(1, (e.clientX - cx) / (window.innerWidth * 0.35))
      );
      targetLookY = Math.max(
        -1,
        Math.min(1, (e.clientY - cy) / (window.innerHeight * 0.45))
      );
      wake();
    };

    dock.addEventListener('pointerenter', handlePointerEnter);
    dock.addEventListener('pointerleave', handlePointerLeave);
    dock.addEventListener('click', handleClick);
    window.addEventListener('pointermove', handleWindowPointerMove);
    window.addEventListener('resize', resize);

    resize();
    scheduleNextBlink();
    initialBlinkTimer = window.setTimeout(() => triggerBlink(false), 800);

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      window.clearTimeout(blinkTimer);
      window.clearTimeout(doubleBlinkTimer);
      window.clearTimeout(initialBlinkTimer);
      window.clearTimeout(happyTimer);
      dock.removeEventListener('pointerenter', handlePointerEnter);
      dock.removeEventListener('pointerleave', handlePointerLeave);
      dock.removeEventListener('click', handleClick);
      window.removeEventListener('pointermove', handleWindowPointerMove);
      window.removeEventListener('resize', resize);
      gl.deleteBuffer(buf);
      gl.deleteProgram(prog);
    };
  }, []);

  return (
    <div
      className="mascot-dock"
      ref={dockRef}
      role="button"
      tabIndex={0}
      aria-label="Click mascot to shuffle hero palette"
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          dockRef.current?.click();
        }
      }}
    >
      <div className="mascot-speech" aria-hidden="true">
        <span>Click to shuffle palette</span>
        <span className="mascot-speech-spark">✦</span>
      </div>
      <canvas ref={canvasRef} />
    </div>
  );
}
