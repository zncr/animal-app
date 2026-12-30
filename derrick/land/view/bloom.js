// A soft halo round lamps, windows and flames after dark. It works on a copy of the finished picture: keeps what is
// bright, blurs that at a quarter of the size, and lays it over. Not used by day or with simple graphics.
import * as THREE from '../../vendor/three.module.min.js';

export function makeBloom(gl) {
  const cam = new THREE.Camera(), scene = new THREE.Scene(), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), o = { depthTest: false, depthWrite: false, toneMapped: false }, vertexShader = 'varying vec2 vU; void main(){ vU=uv; gl_Position=vec4(position.xy,0.,1.); }'; quad.frustumCulled = false; scene.add(quad);
  const cut = new THREE.ShaderMaterial({ ...o, uniforms: { t: { value: null }, px: { value: new THREE.Vector2() } }, vertexShader, fragmentShader: 'varying vec2 vU; uniform sampler2D t; uniform vec2 px; vec3 g(vec2 d){ vec3 c=texture2D(t,vU+d*px).rgb; float m=max(c.r,max(c.g,c.b)); return c*smoothstep(.55,.95,m)*(.35+.65*smoothstep(-.05,.25,c.r-c.b)); } void main(){ gl_FragColor=vec4((g(vec2(-1.,-1.))+g(vec2(1.,-1.))+g(vec2(-1.,1.))+g(vec2(1.,1.)))*.25,1.); }' });
  const blur = new THREE.ShaderMaterial({ ...o, uniforms: { t: { value: null }, d: { value: new THREE.Vector2() } }, vertexShader, fragmentShader: 'varying vec2 vU; uniform sampler2D t; uniform vec2 d; void main(){ vec3 c=texture2D(t,vU).rgb*.227; c+=(texture2D(t,vU+d*1.385).rgb+texture2D(t,vU-d*1.385).rgb)*.316; c+=(texture2D(t,vU+d*3.231).rgb+texture2D(t,vU-d*3.231).rgb)*.0703; gl_FragColor=vec4(c,1.); }' });
  const lay = new THREE.ShaderMaterial({ ...o, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, uniforms: { t: { value: null }, u: { value: null }, a: { value: 1 } }, vertexShader, fragmentShader: 'varying vec2 vU; uniform sampler2D t,u; uniform float a; void main(){ gl_FragColor=vec4((texture2D(t,vU).rgb*.55+texture2D(u,vU).rgb*.95)*a,1.); }' });
  const size = new THREE.Vector2(), rt = () => new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false }), A = rt(), B = rt(), C = rt(), D = rt(); let copy = null;
  const pass = (m, to) => { quad.material = m; gl.setRenderTarget(to); gl.render(scene, cam); };
  const soften = (from, a, b, w, h) => { blur.uniforms.t.value = from.texture; blur.uniforms.d.value.set(1 / w, 0); pass(blur, a); blur.uniforms.t.value = a.texture; blur.uniforms.d.value.set(0, 1 / h); pass(blur, b); };
  return strength => {
    gl.getDrawingBufferSize(size); const w = size.x, h = size.y; if (!copy || copy.image.width !== w || copy.image.height !== h) { copy?.dispose(); copy = new THREE.FramebufferTexture(w, h); copy.minFilter = copy.magFilter = THREE.LinearFilter; for (const [t, k] of [[A, 4], [B, 4], [C, 10], [D, 10]]) t.setSize(Math.max(1, w / k | 0), Math.max(1, h / k | 0)); }
    gl.copyFramebufferToTexture(copy); const auto = gl.autoClear; gl.autoClear = false; cut.uniforms.t.value = copy; cut.uniforms.px.value.set(1 / w, 1 / h); pass(cut, A); soften(A, B, A, A.width, A.height); soften(A, D, C, C.width / 1.6, C.height / 1.6); lay.uniforms.t.value = A.texture; lay.uniforms.u.value = C.texture; lay.uniforms.a.value = strength; pass(lay, null); gl.autoClear = auto;
  };
}
