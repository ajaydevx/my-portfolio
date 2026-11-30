/*  Bayer Pixel Flood Portfolio Shader (webgl.html Plush + 8×8 Bayer + Scroll Flood)
    ─────────────────────────────────────────────────────────────────────────────────
    • 180-cell 3-level 8×8 Bayer ordered dithering (64-step halftone gradients)
    • Exact webgl.html 3D Plush heightfield: cursor dome + 20-node trail + 4 ripples
    • Velocity-coupled optical lens refraction & chromatic dispersion
    • Studio key + rim + Fresnel + micro-velvet grain + vignette lighting
    • Scroll-driven 8×8 Bayer pixel flood from focal seed into solid theme color */

#ifdef GL_FRAGMENT_PRECISION_HIGH
  precision highp float;
#else
  precision mediump float;
#endif

varying vec2 vUv;

uniform sampler2D uTex;
uniform vec2  uResolution;   // canvas physical pixels
uniform vec2  uImgRes;       // loaded image dimensions
uniform float uDpr;          // device pixel ratio (capped at 2)
uniform float uTime;         // elapsed seconds for micro-velvet grain
uniform float uScroll;       // 0.0 = hero, 1.0 = fully flooded
uniform float uPlushOn;      // 1.0 = plush hover enabled
uniform vec2  uOrigin;       // focal seed pixel UV [0..1]
uniform vec3  uMainColor;    // dominant extracted color [0..1]
uniform vec4  uCursor;       // xy, strength, press depth
uniform vec2  uVelocity;     // smoothed pointer velocity
uniform vec4  uTrail[20];    // xy, strength, radius ×20
uniform vec4  uRipples[4];   // xy, radius, strength ×4

/* ─── Procedural 8×8 Bayer Matrix (64 thresholds) ─── */
float bayer2(vec2 p) {
  vec2 c = mod(floor(p), 2.0);
  if (c.y < 0.5) {
    return c.x < 0.5 ? 0.0 : 2.0;
  }
  return c.x < 0.5 ? 3.0 : 1.0;
}

float bayer8x8(vec2 px) {
  vec2 p = mod(floor(px), 8.0);
  float b0 = bayer2(p);
  float b1 = bayer2(floor(p * 0.5));
  float b2 = bayer2(floor(p * 0.25));
  return (16.0 * b0 + 4.0 * b1 + b2 + 0.5) / 64.0;
}

/* ─── Micro-fabric tactile grain ─── */
float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}

/* ─── Responsive Cover-Fit UV (no stretch on any aspect) ─── */
vec2 coverUv(vec2 uv) {
  float screenAspect = uResolution.x / max(uResolution.y, 1.0);
  float imgAspect    = uImgRes.x    / max(uImgRes.y, 1.0);
  vec2 scale = vec2(1.0);
  if (screenAspect > imgAspect) {
    scale.y = imgAspect / screenAspect;
  } else {
    scale.x = screenAspect / imgAspect;
  }
  return (uv - 0.5) * scale + 0.5;
}

vec3 sampleCover(vec2 uv) {
  return texture2D(uTex, clamp(coverUv(uv), 0.001, 0.999)).rgb;
}

void main() {
  vec2 uv = vUv;
  float aspect = uResolution.x / max(uResolution.y, 1.0);

  /* ─── 1. ANALYTICAL 3D PLUSH HEIGHTFIELD & GRADIENT ─── */
  float plushFade = (1.0 - smoothstep(0.0, 0.35, uScroll)) * uPlushOn;
  float height = 0.0;
  vec2 grad = vec2(0.0);

  if (plushFade > 0.001) {
    // Live Plush Dome under cursor (swells on hover, indents softly on click/press)
    if (uCursor.z > 0.001) {
      vec2  d     = (uv - uCursor.xy) * vec2(aspect, 1.0);
      float r     = 0.19;
      float invR2 = 1.0 / (r * r);
      float g     = exp(-dot(d, d) * invR2);
      float signDir = mix(1.0, -0.85, uCursor.w);
      float amp   = uCursor.z * 0.85 * signDir * plushFade;
      height     += amp * g;
      grad       += amp * (-2.0 * d * invR2) * g;
    }

    // 20-Node Fluid Memory-Foam Wake Trail
    for (int i = 0; i < 20; i++) {
      float w = uTrail[i].z * plushFade;
      if (w > 0.002) {
        vec2  d     = (uv - uTrail[i].xy) * vec2(aspect, 1.0);
        float r     = uTrail[i].w;
        float invR2 = 1.0 / (r * r);
        float g     = exp(-dot(d, d) * invR2);
        height     += w * g * 0.42;
        grad       += w * (-2.0 * d * invR2) * g * 0.42;
      }
    }

    // Tactile Click Ripples (real 3D surface waves)
    for (int r = 0; r < 4; r++) {
      float str = uRipples[r].w * plushFade;
      if (str > 0.002) {
        vec2  d     = (uv - uRipples[r].xy) * vec2(aspect, 1.0);
        float dist  = length(d) + 0.0001;
        float diff  = dist - uRipples[r].z;
        float sigma = 0.0042;
        float env   = exp(-(diff * diff) / sigma) * str;
        float freq  = 36.0;
        float wave  = cos(diff * freq) * env;
        float dWave = (-sin(diff * freq) * freq - cos(diff * freq) * (2.0 * diff / sigma)) * env;
        height     += wave * 0.25;
        grad       += (d / dist) * dWave * 0.014;
      }
    }
  }

  vec3 normal = normalize(vec3(-grad.x * 0.085, -grad.y * 0.085, 1.0));

  /* ─── 2. ACCELERATING ZOOM-INTO-PIXEL + CHROMATIC DISPERSION ─── */
  float zoom   = 1.0 + pow(uScroll, 2.2) * 2.6;
  vec2  zoomUv = uOrigin + (uv - uOrigin) / zoom;

  float refractAmt = 0.032;
  float dispAmt    = 0.09;
  vec2 baseOffset  = grad * (refractAmt * 0.24)
                   - uVelocity * (clamp(abs(height), 0.0, 1.2) * 0.015);
  vec2 uvG = zoomUv + baseOffset;

  /* ─── 3. CSS-LOCKED 8×8 BAYER PRINT (Exact 1:2 Ratio with Flood Grid) ─── */
  float baseFloodPx = (uResolution.x < 900.0 ? 6.0 : 8.0) * uDpr;
  float heroCellPx  = baseFloodPx * 0.4;
  vec2  cellPx      = floor((uvG * uResolution) / heroCellPx);
  vec2  cellUv      = (cellPx + 0.5) * heroCellPx / uResolution;

  // Chromatic dispersion across refracted Bayer cells
  vec3 cR = sampleCover(cellUv + baseOffset * dispAmt);
  vec3 cG = sampleCover(cellUv);
  vec3 cB = sampleCover(cellUv - baseOffset * dispAmt);
  vec3 c  = vec3(cR.r, cG.g, cB.b);

  // Subtle contrast curve + plush heightfield bias so dots react to hover/press
  c = clamp((c - 0.5) * 1.12 + 0.5 + clamp(height, -0.5, 1.0) * 0.14, 0.0, 1.0);

  float th         = bayer8x8(cellPx);
  float levels     = 3.0;
  vec3  quantized  = clamp(floor(c * levels + th) / levels, 0.0, 1.0);
  vec3  shadowTint = uMainColor * 0.22;
  vec3  heroCol    = mix(shadowTint, vec3(1.0), quantized);

  /* ─── 4. STUDIO PLUSH LIGHTING (Key + Rim + Fresnel + Grain) ─── */
  if (plushFade > 0.001) {
    vec3 lightDir = normalize(vec3(-0.45, -0.55, 0.88));
    vec3 rimDir   = normalize(vec3( 0.55,  0.45, 0.55));
    vec3 viewDir  = vec3(0.0, 0.0, 1.0);

    float diff    = dot(normal, lightDir);
    vec3 halfKey  = normalize(lightDir + viewDir);
    vec3 halfRim  = normalize(rimDir + viewDir);

    float specKey = pow(max(dot(normal, halfKey), 0.0), 16.0);
    float specRim = pow(max(dot(normal, halfRim), 0.0), 10.0);

    float slope   = 1.0 - clamp(normal.z, 0.0, 1.0);
    float fresnel = pow(slope, 1.35);

    float shading = 1.0 + (diff - 0.85) * 0.42;
    heroCol      *= shading;

    float specStrength = 0.24;
    heroCol += vec3(1.0, 0.98, 0.95) * specKey * specStrength * smoothstep(0.0, 0.12, slope);
    heroCol += vec3(0.85, 0.92, 1.0) * specRim * (specStrength * 0.45) * smoothstep(0.0, 0.12, slope);
    heroCol += vec3(1.0) * fresnel * 0.10;
  }

  // Micro-velvet tactile grain & subtle studio vignette
  float grain = (hash(uv * 900.0 + fract(uTime * 0.1)) - 0.5) * 0.022;
  heroCol    += grain * 0.3;

  float vig   = smoothstep(0.92, 0.35, length(vUv - 0.5));
  heroCol    *= mix(0.92, 1.0, vig);

  /* ─── 5. SCROLL-DRIVEN BAYER PIXEL FLOOD ─── */
  float floodCellPx  = baseFloodPx * zoom;
  vec2  pxCoord      = uv * uResolution;
  vec2  cellIdx      = floor(pxCoord / floodCellPx);
  vec2  cellLocal    = fract(pxCoord / floodCellPx) - 0.5;
  vec2  cellCenterUv = (cellIdx + 0.5) * floodCellPx / uResolution;

  float distCell = length((cellCenterUv - uOrigin) * vec2(aspect, 1.0));
  float d00 = length((vec2(0.0)      - uOrigin) * vec2(aspect, 1.0));
  float d10 = length((vec2(1.0, 0.0) - uOrigin) * vec2(aspect, 1.0));
  float d01 = length((vec2(0.0, 1.0) - uOrigin) * vec2(aspect, 1.0));
  float d11 = length((vec2(1.0)      - uOrigin) * vec2(aspect, 1.0));
  float maxDist  = max(max(d00, d10), max(d01, d11));
  float normDist = distCell / max(maxDist, 0.001);

  float floodBayer = bayer8x8(cellIdx);
  float spread     = 0.36;
  float threshold  = normDist + floodBayer * spread;

  float progress  = smoothstep(0.0, 0.96, uScroll);
  float waveFront = -0.02 + progress * (1.0 + spread + 0.24);

  float cellStage = clamp((waveFront - threshold) / 0.16, 0.0, 1.0);

  vec3 finalCol = heroCol;
  if (cellStage > 0.001) {
    float dotRadius = mix(0.24, 0.52, smoothstep(0.0, 0.65, cellStage));
    float sqShape   = max(abs(cellLocal.x), abs(cellLocal.y));
    float circShape = length(cellLocal);
    float shapeDist = mix(circShape, sqShape, smoothstep(0.45, 0.9, cellStage));

    float mask = 1.0 - smoothstep(dotRadius - 0.04, dotRadius + 0.04, shapeDist);
    mask = mix(mask, 1.0, smoothstep(0.82, 1.0, cellStage));

    float igniteFlash = sin(cellStage * 3.14159) * 0.09
                      * (1.0 - smoothstep(0.85, 1.0, uScroll));
    vec3 pixelCol = clamp(uMainColor + vec3(igniteFlash), 0.0, 1.0);

    finalCol = mix(heroCol, pixelCol, mask);
  }

  finalCol = mix(finalCol, uMainColor, smoothstep(0.95, 1.0, uScroll));

  gl_FragColor = vec4(clamp(finalCol, 0.0, 1.0), 1.0);
}
