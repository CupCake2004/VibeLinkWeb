import { ShaderMaterial, AdditiveBlending, Vector2 } from './vendor/dependencies.js';
import { MAX_HUBS, NEUTRAL_PULSE_WIDTH } from './config.js';

export function createMaterials() {
  const uniforms = {
    uTime: { value: 0 },
    uPointer: { value: new Vector2(5000, 5000) },
    uSelectedHub: { value: -2 },
    uHubPulseWidths: { value: new Float32Array(MAX_HUBS).fill(NEUTRAL_PULSE_WIDTH) },
  };
  const filaments = new ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, depthTest: false, blending: AdditiveBlending,
    vertexShader: `
      attribute vec4 aData;
      attribute float aHub;
      uniform float uTime;
      uniform vec2 uPointer;
      uniform float uHubPulseWidths[${MAX_HUBS}];
      varying vec4 vData;
      varying float vHover;
      varying float vMask;
      varying float vHub;
      varying float vPulseWidth;
      void main() {
        vData = aData;
        vHub = aHub;
        vPulseWidth = ${NEUTRAL_PULSE_WIDTH.toFixed(1)};
        if (aHub >= 0.0 && aHub < ${MAX_HUBS.toFixed(1)}) vPulseWidth = uHubPulseWidths[int(aHub)];
        vec3 p = position;
        float anchor = smoothstep(0.0, 80.0, aData.x);
        p.xy += vec2(sin(p.y * 0.012 + uTime * 0.15), cos(p.x * 0.009 + uTime * 0.13)) * 1.9 * anchor;
        vHover = exp(-pow(distance(p.xy, uPointer) / 110.0, 2.0));
        vMask = mix(0.20, 1.0, smoothstep(-690.0, -180.0, p.x));
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: `
      uniform float uTime;
      varying vec4 vData;
      varying float vHover;
      varying float vMask;
      varying float vHub;
      varying float vPulseWidth;
      uniform float uSelectedHub;
      void main() {
        float cycle = mod(vData.x - uTime * vData.w + vData.z, 1100.0);
        float d = min(cycle, 1100.0 - cycle);
        float pulse = exp(-d*d / (vPulseWidth * vPulseWidth));
        float nucleus = exp(-vData.x / 15.0);
        vec3 blue = mix(vec3(0.045, 0.12, 0.78), vec3(0.22, 0.47, 1.0), fract(vData.z * 0.014));
        vec3 color = blue * (0.55 + pulse * 3.5 + vHover * 1.4);
        color += vec3(0.45, 0.85, 1.0) * nucleus * 1.5;
        if (uSelectedHub >= 0.0 && abs(vHub - uSelectedHub) < 0.5) color *= vec3(1.28, 1.52, 1.66);
        gl_FragColor = vec4(color, vData.y * vMask);
      }`,
  });
  const halos = new ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, depthTest: false, blending: AdditiveBlending,
    vertexShader: `
      attribute vec3 aCenter;
      attribute float aRadius;
      attribute float aTone;
      varying vec2 vUv;
      varying float vTone;
      void main() {
        vUv = uv;
        vTone = aTone;
        vec3 p = aCenter + vec3(position.xy * aRadius, 0.0);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: `
      uniform float uTime;
      varying vec2 vUv;
      varying float vTone;
      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p);
        float breath = 0.93 + sin(uTime * 0.7) * 0.07;
        float halo = exp(-r*r * 7.0) * 0.25;
        float core = exp(-r*r * 1200.0);
        float star = exp(-abs(p.x) * 150.0 - abs(p.y) * 14.0)
                   + exp(-abs(p.y) * 150.0 - abs(p.x) * 14.0);
        vec3 color = vec3(0.018, 0.14, 1.0) * halo
                   + vec3(0.48, 1.2, 1.7) * core * 2.8
                   + vec3(0.15, 0.52, 1.0) * star * 0.28;
        if (vTone >= 0.0) color *= 0.5 + vTone * 1.15;
        else if (vTone < -1.5) color = vec3(0.29, 0.41, 0.55) * (halo + core * 0.8);
        gl_FragColor = vec4(color * breath, 1.0 - smoothstep(0.65, 1.0, r));
      }`,
  });
  return { filaments, halos, uniforms, dispose() { filaments.dispose(); halos.dispose(); } };
}
