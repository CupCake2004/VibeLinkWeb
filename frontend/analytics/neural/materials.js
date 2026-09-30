import { ShaderMaterial, AdditiveBlending, Vector2 } from './vendor/dependencies.js';

export function createMaterials() {
  const uniforms = { uTime: { value: 0 }, uPointer: { value: new Vector2(5000, 5000) } };
  const filaments = new ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, depthTest: false, blending: AdditiveBlending,
    vertexShader: `
      attribute vec4 aData;
      uniform float uTime;
      uniform vec2 uPointer;
      varying vec4 vData;
      varying float vHover;
      varying float vMask;
      void main() {
        vData = aData;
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
      void main() {
        float cycle = mod(vData.x - uTime * vData.w + vData.z, 1100.0);
        float d = min(cycle, 1100.0 - cycle);
        float pulse = exp(-d*d / 400.0);
        float nucleus = exp(-vData.x / 15.0);
        vec3 blue = mix(vec3(0.045, 0.12, 0.78), vec3(0.22, 0.47, 1.0), fract(vData.z * 0.014));
        vec3 color = blue * (0.55 + pulse * 3.5 + vHover * 1.4);
        color += vec3(0.45, 0.85, 1.0) * nucleus * 1.5;
        gl_FragColor = vec4(color, vData.y * vMask);
      }`,
  });
  const halos = new ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, depthTest: false, blending: AdditiveBlending,
    vertexShader: `
      attribute vec3 aCenter;
      attribute float aRadius;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec3 p = aCenter + vec3(position.xy * aRadius, 0.0);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: `
      uniform float uTime;
      varying vec2 vUv;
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
        gl_FragColor = vec4(color * breath, 1.0 - smoothstep(0.65, 1.0, r));
      }`,
  });
  return { filaments, halos, uniforms, dispose() { filaments.dispose(); halos.dispose(); } };
}
