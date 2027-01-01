import * as THREE from 'three';

/**
 * Custom procedural Day / Evening / Night sky dome with sun disk, Rayleigh gradient,
 * soft FBM cloud wisps, and twinkling starfield.
 */
export function createSkyDome() {
  const geo = new THREE.SphereGeometry(320, 48, 32);
  const uniforms = {
    uTime: { value: 0 },
    uSunDir: { value: new THREE.Vector3(0.45, 0.58, -0.68).normalize() },
    uZenith: { value: new THREE.Color('#3b73b5') },
    uHorizon: { value: new THREE.Color('#d7e6f4') },
    uGround: { value: new THREE.Color('#9ea9ae') },
    uSunColor: { value: new THREE.Color('#fff5e0') },
    uCloudColor: { value: new THREE.Color('#ffffff') },
    uCloudOpacity: { value: 0.42 },
    uStarIntensity: { value: 0.0 },
  };

  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms,
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uZenith;
      uniform vec3 uHorizon;
      uniform vec3 uGround;
      uniform vec3 uSunColor;
      uniform vec3 uCloudColor;
      uniform float uCloudOpacity;
      uniform float uStarIntensity;
      varying vec3 vDir;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }
      float fbm(vec2 p) {
        float v = 0.0, a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p *= 2.06;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 d = normalize(vDir);
        float h = d.y;
        vec3 col = h >= 0.0
          ? mix(uHorizon, uZenith, pow(max(h, 0.0), 0.55))
          : mix(uHorizon, uGround, pow(max(-h, 0.0), 0.45));

        // Sun disk & Mie forward scattering halo
        float sunAmt = max(dot(d, normalize(uSunDir)), 0.0);
        col += uSunColor * pow(sunAmt, 12.0) * 0.28;
        col += uSunColor * smoothstep(0.9985, 0.9996, sunAmt) * 2.2;

        // Soft drifting clouds
        if (h > 0.03 && uCloudOpacity > 0.01) {
          vec2 uv = d.xz / (h + 0.18) * 1.45 + vec2(uTime * 0.008, uTime * 0.003);
          float cl = smoothstep(0.46, 0.78, fbm(uv));
          float fade = smoothstep(0.03, 0.22, h) * (1.0 - smoothstep(0.85, 1.0, h));
          col = mix(col, mix(uCloudColor, uSunColor, pow(sunAmt, 3.0) * 0.45), cl * fade * uCloudOpacity);
        }

        // Twinkling stars at night
        if (h > 0.06 && uStarIntensity > 0.01) {
          vec2 sp = floor(d.xz / (h + 0.05) * 190.0);
          float s = hash(sp);
          if (s > 0.9945) {
            float twinkle = 0.65 + 0.35 * sin(uTime * 2.4 + s * 310.0);
            col += vec3(0.9, 0.94, 1.0) * twinkle * uStarIntensity * smoothstep(0.06, 0.25, h);
          }
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  return { mesh, uniforms };
}

/**
 * Custom GLSL animated water shader for infinity pool & distant sea horizon.
 */
export function createWaterMaterial({
  shallowColor = '#53bcc7',
  deepColor = '#0c4f66',
  opacity = 0.84,
  scale = 1.0,
  isPool = true,
} = {}) {
  const uniforms = {
    uTime: { value: 0 },
    uSunDir: { value: new THREE.Vector3(0.45, 0.58, -0.68).normalize() },
    uSunColor: { value: new THREE.Color('#fff5e0') },
    uSkyColor: { value: new THREE.Color('#9dc3e2') },
    uShallow: { value: new THREE.Color(shallowColor) },
    uDeep: { value: new THREE.Color(deepColor) },
    uNightGlow: { value: 0.0 },
    uOpacity: { value: opacity },
    uScale: { value: scale },
    uIsPool: { value: isPool ? 1.0 : 0.0 },
  };

  return new THREE.ShaderMaterial({
    transparent: true,
    uniforms,
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uScale;
      varying vec3 vWorldPos;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        float w = sin(wp.x * 1.4 * uScale + uTime * 1.35) * 0.014
                + cos(wp.z * 1.9 * uScale - uTime * 1.15) * 0.011;
        wp.y += w;
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform vec3 uSkyColor;
      uniform vec3 uShallow;
      uniform vec3 uDeep;
      uniform float uNightGlow;
      uniform float uOpacity;
      uniform float uScale;
      uniform float uIsPool;
      varying vec3 vWorldPos;
      varying vec2 vUv;

      float wave(vec2 p) {
        return sin(p.x * 1.63 + p.y * 0.87 + uTime * 1.15) * 0.35
             + cos(p.x * -0.94 + p.y * 2.13 - uTime * 0.92) * 0.28
             + sin(p.x * 3.11 - p.y * 1.47 + uTime * 1.48) * 0.20
             + cos(p.x * 2.27 + p.y * 3.63 - uTime * 1.32) * 0.17;
      }

      void main() {
        vec2 p = vWorldPos.xz * (uIsPool > 0.5 ? uScale : uScale * 1.65);
        float e = uIsPool > 0.5 ? 0.08 : 0.14;
        float h0 = wave(p);
        float hx = wave(p + vec2(e, 0.0));
        float hz = wave(p + vec2(0.0, e));
        float bumpScale = uIsPool > 0.5 ? 1.35 : 0.65;
        vec3 n = normalize(vec3((h0 - hx) * bumpScale, 1.0, (h0 - hz) * bumpScale));

        vec3 V = normalize(cameraPosition - vWorldPos);
        float dist = length(cameraPosition - vWorldPos);
        float fres = pow(1.0 - max(dot(n, V), 0.0), 4.0);
        fres = mix(0.06, 0.90, fres);

        float edgeDist = min(min(vUv.x, 1.0 - vUv.x), min(vUv.y, 1.0 - vUv.y));
        float caustic = pow(max(0.0, wave(p * 1.65 + uTime * 0.2) * 0.5 + 0.5), 3.0);

        vec3 body = mix(uDeep, uShallow, uIsPool > 0.5 ? (0.48 + 0.34 * (1.0 - smoothstep(0.0, 0.28, edgeDist))) : 0.26);
        body += vec3(0.28, 0.45, 0.48) * caustic * (uIsPool > 0.5 ? 0.42 : 0.06);

        // Pool underwater lamp glow at Evening/Night
        if (uIsPool > 0.5 && uNightGlow > 0.01) {
          float d1 = length(vWorldPos.xz - vec2(-2.1, -8.1));
          float d2 = length(vWorldPos.xz - vec2(2.1, -8.1));
          float glow = exp(-d1 * 0.45) + exp(-d2 * 0.45);
          body += vec3(0.22, 0.85, 0.96) * glow * uNightGlow * 0.95;
        }

        // Specular sun sparkle
        vec3 H = normalize(normalize(uSunDir) + V);
        float spec = pow(max(dot(n, H), 0.0), uIsPool > 0.5 ? 160.0 : 220.0);

        vec3 col = mix(body, uSkyColor, fres * (uIsPool > 0.5 ? 0.72 : 0.78)) + uSunColor * spec * (uIsPool > 0.5 ? 1.4 : 0.9);

        // Atmospheric horizon haze blend for sea
        if (uIsPool < 0.5) {
          float haze = smoothstep(45.0, 230.0, dist);
          col = mix(col, uSkyColor, haze * 0.82);
        }

        // Soft pool coping foam rim
        if (uIsPool > 0.5) {
          float rim = 1.0 - smoothstep(0.0, 0.045, edgeDist);
          col = mix(col, vec3(0.88, 0.95, 0.96), rim * 0.32);
        }

        gl_FragColor = vec4(col, mix(uOpacity, 0.96, fres));
      }
    `,
  });
}

/**
 * Patch a MeshStandardMaterial to decode RGBM-packed linear lightmaps cleanly on UV1.
 * Matches dilate_and_pack_rgbm.py MAX_RANGE = 4.5.
 */
export function applyRgbMLightmapDecode(material, maxRange = 4.5) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uLmRange = { value: maxRange };
    shader.fragmentShader =
      `uniform float uLmRange;\n` +
      shader.fragmentShader.replace(
        '#include <lights_fragment_maps>',
        /* glsl */ `
        #if defined( RE_IndirectDiffuse )
          #ifdef USE_LIGHTMAP
            vec4 lightMapTexel = texture2D( lightMap, vLightMapUv );
            vec3 lightMapIrradiance = (lightMapTexel.rgb * lightMapTexel.a * uLmRange) * lightMapIntensity;
            irradiance += lightMapIrradiance;
          #endif
          #ifdef USE_ENVMAP
            iblIrradiance += getIBLIrradiance( geometryNormal );
          #endif
        #endif
        #if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )
          radiance += getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );
          #ifdef USE_CLEARCOAT
            clearcoatRadiance += getIBLRadiance( geometryViewDir, geometryNormal, material.clearcoatRoughness );
          #endif
        #endif
        `
      );
  };
  material.customProgramCacheKey = () => `rgbm-lm-${maxRange}`;
  material.needsUpdate = true;
}
