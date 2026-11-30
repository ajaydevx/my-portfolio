import { useEffect, useRef } from 'react';
import { createProgram } from '../utils/webglHelpers';

const VS_SOURCE = `
  attribute vec2 aPos;
  varying vec2 vUv;
  void main() {
    vUv = vec2(aPos.x * 0.5 + 0.5, aPos.y * 0.5 + 0.5);
    gl_Position = vec4(aPos, 0.0, 1.0);
  }
`;

const FS_SOURCE = `
  precision highp float;
  varying vec2 vUv;

  uniform vec2  uResolution;
  uniform float uDpr;
  uniform vec3  uDeepCol;     // Top anchor (exact extracted hex for 0px seam)
  uniform vec3  uMidCol;      // Core mid tone
  uniform vec3  uGlowCol;     // Center halo highlight
  uniform vec3  uBottomCol;   // #FFFFFF (dark image) or #06070A (light/white image)
  uniform vec3  uCursor;      // x, y, strength
  uniform vec2  uVelocity;

  float bayer8x8(vec2 px) {
    vec2 p = floor(px);
    float b0 = mod(mod(floor(p.x / 4.0), 2.0) * 2.0 + mod(floor(p.y / 4.0), 2.0) * 3.0, 4.0);
    float b1 = mod(mod(floor(p.x / 2.0), 2.0) * 2.0 + mod(floor(p.y / 2.0), 2.0) * 3.0, 4.0);
    float b2 = mod(mod(p.x, 2.0) * 2.0 + mod(p.y, 2.0) * 3.0, 4.0);
    return (b2 * 16.0 + b1 * 4.0 + b0 + 0.5) / 64.0;
  }

  void main() {
    vec2 uv = vUv;
    float aspect = uResolution.x / max(uResolution.y, 1.0);

    // 1. Interactive cursor wake displacement
    vec2 dMouse = (uv - uCursor.xy) * vec2(aspect, 1.0);
    float wake = exp(-dot(dMouse, dMouse) * 14.0) * uCursor.z;
    vec2 displacedUv = uv - dMouse * wake * 0.035 - uVelocity * wake * 0.02;

    // 2. Micro-Tile Grid Structure
    float tilePx = 10.0 * uDpr;
    vec2 tileCoord = floor(gl_FragCoord.xy / tilePx);
    vec2 inTile = fract(gl_FragCoord.xy / tilePx) - 0.5;

    float cellStruct = (1.0 - max(abs(inTile.x), abs(inTile.y)) * 1.35) * 0.085;
    float crossAccent = exp(-(abs(inTile.x) + abs(inTile.y)) * 7.5) * 0.075;

    vec2 tileUv = mix(displacedUv, (tileCoord + 0.5) * tilePx / uResolution, 0.65);

    // 3. Architectural Vertical + Radial Spotlight Gradient Curve
    float y = clamp(tileUv.y, 0.0, 1.0); // 1.0 = top, 0.0 = bottom

    float topCurve = smoothstep(1.0, 0.42, y);
    vec3 col = mix(uDeepCol, uMidCol, topCurve);

    vec2 haloDist = (tileUv - vec2(0.5, 0.56)) * vec2(aspect * 0.78, 1.15);
    float centerHalo = exp(-dot(haloDist, haloDist) * 3.2);
    col = mix(col, uGlowCol, centerHalo * 0.58);

    // Cursor hover luminous lift
    col = mix(col, uGlowCol, wake * 0.35);

    // Lower half seamless dissolve into uBottomCol (#ffffff or #06070a)
    float bottomDissolve = smoothstep(0.54, 0.03, y);
    bottomDissolve = pow(bottomDissolve, 1.25);
    col = mix(col, uBottomCol, bottomDissolve);

    // Micro-tile structural modulation (fades cleanly at both top & bottom seams)
    float structFade = (1.0 - smoothstep(0.28, 0.04, y)) * smoothstep(1.0, 0.90, y);
    col += (cellStruct + crossAccent - 0.06) * structFade;

    // 4. Crisp 8x8 Ordered Bayer Dither Quantization
    float pixelScale = 2.0 * uDpr;
    vec2 bayerPx = floor((gl_FragCoord.xy + dMouse * wake * 28.0) / pixelScale);
    float threshold = bayer8x8(bayerPx);

    float levels = 7.0;
    vec3 dithered = clamp(floor(col * levels + threshold) / levels, 0.0, 1.0);

    // Guarantee exact uDeepCol at top edge and exact uBottomCol at bottom edge
    dithered = mix(dithered, uDeepCol, smoothstep(0.95, 1.0, y));
    dithered = mix(dithered, uBottomCol, smoothstep(0.05, 0.0, y));

    gl_FragColor = vec4(dithered, 1.0);
  }
`;

function parseHexNorm(hex) {
  const clean = (hex || '#0E1116').replace('#', '');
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

function buildPalette(hex, isLight) {
  const [r, g, b] = parseHexNorm(hex);

  if (!isLight) {
    // Dark/Saturated Hero -> Seamless #FFFFFF White bottom dissolve
    return {
      deep: [r, g, b],
      mid: [
        Math.min(1, r * 1.45 + 0.12),
        Math.min(1, g * 1.45 + 0.14),
        Math.min(1, b * 1.45 + 0.18),
      ],
      glow: [
        Math.min(1, r * 1.75 + 0.28),
        Math.min(1, g * 1.75 + 0.30),
        Math.min(1, b * 1.75 + 0.36),
      ],
      bottom: [1.0, 1.0, 1.0],
    };
  }

  // Option 1: Light/White Hero -> Seamless #06070A Obsidian Black bottom dissolve
  return {
    deep: [r, g, b],
    mid: [
      Math.max(0.16, r * 0.62),
      Math.max(0.18, g * 0.64),
      Math.max(0.22, b * 0.68),
    ],
    glow: [1.0, 1.0, 1.0],
    bottom: [6 / 255, 7 / 255, 10 / 255],
  };
}

export default function ArchitecturalBayerHero({ hostRef, hex, isLight }) {
  const canvasRef = useRef(null);
  const stateRef = useRef({
    palette: buildPalette(hex, isLight),
    wake: () => {},
  });

  useEffect(() => {
    stateRef.current.palette = buildPalette(hex, isLight);
    stateRef.current.wake();
  }, [hex, isLight]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const host = hostRef?.current;
    if (!canvas || !host) return;

    const gl = canvas.getContext('webgl', {
      alpha: false,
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

    const aPos = gl.getAttribLocation(prog, 'aPos');
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

    const u = {
      res: gl.getUniformLocation(prog, 'uResolution'),
      dpr: gl.getUniformLocation(prog, 'uDpr'),
      deepCol: gl.getUniformLocation(prog, 'uDeepCol'),
      midCol: gl.getUniformLocation(prog, 'uMidCol'),
      glowCol: gl.getUniformLocation(prog, 'uGlowCol'),
      bottomCol: gl.getUniformLocation(prog, 'uBottomCol'),
      cursor: gl.getUniformLocation(prog, 'uCursor'),
      velocity: gl.getUniformLocation(prog, 'uVelocity'),
    };

    let rafId = 0;
    let isSleeping = true;
    const mouse = {
      x: 0.5,
      y: 0.5,
      sx: 0.5,
      sy: 0.5,
      vx: 0,
      vy: 0,
      strength: 0,
      active: false,
    };

    function render() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const pal = stateRef.current.palette;

      mouse.sx += (mouse.x - mouse.sx) * 0.14;
      mouse.sy += (mouse.y - mouse.sy) * 0.14;
      mouse.vx *= 0.85;
      mouse.vy *= 0.85;
      mouse.strength += ((mouse.active ? 1.0 : 0.0) - mouse.strength) * 0.1;

      gl.uniform2f(u.res, canvas.width, canvas.height);
      gl.uniform1f(u.dpr, dpr);
      gl.uniform3fv(u.deepCol, pal.deep);
      gl.uniform3fv(u.midCol, pal.mid);
      gl.uniform3fv(u.glowCol, pal.glow);
      gl.uniform3fv(u.bottomCol, pal.bottom);
      gl.uniform3f(u.cursor, mouse.sx, mouse.sy, mouse.strength);
      gl.uniform2f(u.velocity, mouse.vx, mouse.vy);

      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

      const settled =
        !mouse.active &&
        mouse.strength < 0.004 &&
        Math.abs(mouse.vx) < 0.0005 &&
        Math.abs(mouse.vy) < 0.0005;

      if (settled) {
        isSleeping = true;
        rafId = 0;
        return; // 0% GPU Smart Sleep
      }
      rafId = requestAnimationFrame(render);
    }

    function wake() {
      if (isSleeping) {
        isSleeping = false;
        rafId = requestAnimationFrame(render);
      }
    }
    stateRef.current.wake = wake;

    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.round(host.clientWidth * dpr));
      canvas.height = Math.max(1, Math.round(host.clientHeight * dpr));
      gl.viewport(0, 0, canvas.width, canvas.height);
      wake();
    }

    const handlePointerMove = (e) => {
      const rect = host.getBoundingClientRect();
      const x = (e.clientX - rect.left) / Math.max(1, rect.width);
      const y = 1.0 - (e.clientY - rect.top) / Math.max(1, rect.height);
      if (mouse.active) {
        mouse.vx += (x - mouse.x) * 0.4;
        mouse.vy += (y - mouse.y) * 0.4;
      } else {
        mouse.sx = x;
        mouse.sy = y;
      }
      mouse.x = x;
      mouse.y = y;
      mouse.active = true;
      wake();
    };

    const handlePointerLeave = () => {
      mouse.active = false;
      wake();
    };

    host.addEventListener('pointermove', handlePointerMove);
    host.addEventListener('pointerleave', handlePointerLeave);
    const ro = new ResizeObserver(resize);
    ro.observe(host);
    resize();

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      host.removeEventListener('pointermove', handlePointerMove);
      host.removeEventListener('pointerleave', handlePointerLeave);
      ro.disconnect();
      gl.deleteBuffer(buf);
      gl.deleteProgram(prog);
    };
  }, [hostRef]);

  return <canvas className="arch-bayer-canvas" ref={canvasRef} aria-hidden="true" />;
}
