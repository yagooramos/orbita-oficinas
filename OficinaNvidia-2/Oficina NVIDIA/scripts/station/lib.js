/**
 * lib.js - the drawing kit of the office (scripts/station/build.mjs).
 *
 * Small three.js helpers (boxes, cylinders, glass, canvas textures), the
 * robot, and the renderer: an orthographic isometric camera at art-pixel
 * resolution with a post pass that adds the outline, the edge highlight and
 * the contact shading that make it read as pixel art.
 * Runs in a browser page; nothing in here is loaded by the office itself.
 */
import * as T from 'three'
export { T }

let cur, rnd
export const seed = n => { let s = n; rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647 } }
export const R = (a = 0, b = 1) => a + (b - a) * rnd()
export const pick = a => a[Math.floor(rnd() * a.length)]
/** Draw into `group` from now on */
export const into = group => { cur = group }
export const at = (x, y, z, rot, fn) => {
  const old = cur, g = new T.Group()
  g.position.set(x, y, z); g.rotation.y = rot
  old.add(g); cur = g; fn(g); cur = old
  return g
}
export const mat = (c, o = {}) => c?.isMaterial ? c : new T.MeshLambertMaterial({ color: c, ...o })
export const glow = (c, k = 1) => new T.MeshLambertMaterial({ color: 0x111111, emissive: c, emissiveIntensity: k })
const put = (geo, m, x, y, z) => { const o = new T.Mesh(geo, mat(m)); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; cur.add(o); return o }
// Boxes and cylinders stand on y
export const box = (x, y, z, w, h, d, c) => put(new T.BoxGeometry(w, h, d), c, x, y + h / 2, z)
export const cyl = (x, y, z, r, h, c, r2 = r, n = 16) => put(new T.CylinderGeometry(r2, r, h, n), c, x, y + h / 2, z)
export const ball = (x, y, z, r, c, sy = 1, d = 1) => { const o = put(new T.IcosahedronGeometry(r, d), c, x, y, z); o.scale.y = sy; return o }
export const ring = (x, y, z, r, t, c) => put(new T.TorusGeometry(r, t, 6, 26), c, x, y, z)
/** See-through things are left out of the outline pass and cast no shadow */
export const clear = o => { o.castShadow = false; o.userData.glass = true; return o }
export const glass = (x, y, z, w, h, d, c, o = .25) =>
  clear(box(x, y, z, w, h, d, new T.MeshLambertMaterial({ color: c, transparent: true, opacity: o, emissive: c, emissiveIntensity: .25, depthWrite: false })))
let haloT
/** A soft light in the air. Only ever part of the backdrop: a sprite cannot carry additive light */
export const halo = (x, y, z, s, c, o = .5) => {
  if (!haloT) {
    const k = document.createElement('canvas'); k.width = k.height = 64
    const g = k.getContext('2d'), q = g.createRadialGradient(32, 32, 0, 32, 32, 32)
    q.addColorStop(0, '#fff'); q.addColorStop(.35, 'rgba(255,255,255,.35)'); q.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = q; g.fillRect(0, 0, 64, 64); haloT = new T.CanvasTexture(k)
  }
  const m = new T.Sprite(new T.SpriteMaterial({ map: haloT, color: c, blending: T.AdditiveBlending, transparent: true, opacity: o, depthWrite: false, depthTest: false }))
  m.position.set(x, y, z); m.scale.setScalar(s); m.userData.glass = true; cur.add(m)
}
export const lamp = (x, y, z, c, i = 8, d = 7) => { const l = new T.PointLight(c, i, d, 1.6); l.position.set(x, y, z); cur.add(l); return l }
/** A canvas texture, `ppu` pixels per unit */
export const tex = (w, h, fn, ppu = 24) => {
  const k = document.createElement('canvas'); k.width = Math.round(w * ppu); k.height = Math.round(h * ppu)
  const g = k.getContext('2d'); fn(g, k.width, k.height)
  const t = new T.CanvasTexture(k); t.magFilter = t.minFilter = T.NearestFilter; t.colorSpace = T.SRGBColorSpace; t.generateMipmaps = false
  return t
}
export const lit = t => new T.MeshBasicMaterial({ map: t })
export const plane = (x, y, z, w, h, ry, m) => { const o = new T.Mesh(new T.PlaneGeometry(w, h), m); o.position.set(x, y, z); o.rotation.y = ry; o.receiveShadow = true; cur.add(o); return o }
const leafy = {}
const leaf = c => leafy[c] ??= (() => {
  const k = new T.Color(c), h = f => '#' + k.clone().multiplyScalar(f).getHexString()
  return new T.MeshLambertMaterial({ map: tex(5, 3, (g, w, H) => { g.fillStyle = h(1); g.fillRect(0, 0, w, H); for (let i = 0; i < 340; i++) { g.fillStyle = h(pick([.78, .86, 1.18, 1.3])); g.fillRect(Math.floor(R(0, w)), Math.floor(R(0, H)), pick([2, 3, 3]), pick([1, 2])) } }) })
})()
export const bush = (x, y, z, r, cs, n = 7) => { for (let i = 0; i < n; i++) ball(x + R(-r, r) * .7, y + R(-r, r) * .45, z + R(-r, r) * .7, r * R(.45, .75), leaf(pick(cs)), .85, 2) }
export const mug = (x, y, z, c) => cyl(x, y, z, .08, .16, c)

// ---------------------------------------------------------------------------
// The robot
// ---------------------------------------------------------------------------

/**
 * A graphics card on legs, its two fans for eyes; a helper is the short model, with one.
 * @param o.step null standing, else 0..3: left foot down, passing, right foot down, passing
 * @param o.light the colour it glows in (its model's family)
 * @param o.wear draws what it wears, in its own space (feet at y 0, facing +z)
 */
export function robot({ step = null, light = 0x76ff5c, body = 0x3a4252, small = false, wear } = {}) {
  const PI = Math.PI, shell = mat(body, { emissive: new T.Color(body), emissiveIntensity: .2 }), steel = 0x9aa6b8
  const w = small ? .96 : 1.3, h = small ? .74 : .88, r = small ? .31 : .29
  const swing = step === 0 ? 1 : step === 2 ? -1 : 0, up = step === 1 || step === 3 ? .06 : 0
  for (const s of [-1, 1]) box(s * w * .26, step === 1 && s < 0 || step === 3 && s > 0 ? .1 : 0, s * swing * .17, .18, .24, .3, steel)
  at(0, up, 0, 0, () => {
    box(0, .2, -.04, w, h, .4, shell)
    box(0, .16, .16, w + .04, .06, .06, glow(light, 1.4)); box(0, .18 + h, -.02, w + .04, .07, .46, glow(light, 1.2))
    for (const x of small ? [0] : [-.32, .32]) {
      const y = .2 + h / 2, turned = (o, z) => { o.position.set(x, y, z); o.rotation.x = PI / 2 }
      turned(cyl(0, 0, 0, r, .06, 0x11151c, r, 18), .18); ring(x, y, .21, r - .01, .035, steel)
      for (let i = 0; i < 4; i++) { const b = box(0, 0, 0, r * 1.7, .05, .03, 0x4a5466); b.position.set(x, y, .21); b.rotation.z = i * PI / 4 }
      turned(cyl(0, 0, 0, .12, .05, glow(light, 1.7), .12, 12), .25)
    }
    // Behind: the backplate's slots, and the contacts along the bottom
    for (let i = 0; i < 3; i++) box(0, .4 + i * .18, -.25, w * .6, .06, .03, i === 1 ? glow(light, 1.1) : 0x161b24)
    for (let i = 0; i < 6; i++) box((i - 2.5) * w * .1, .12, -.2, .07, .1, .04, 0xffd05c)
    wear?.(.25 + h)
  })
}
/** The boss's */
export const crown = y => { cyl(0, y, 0, .3, .12, glow(0xffc93c, .9), .32, 10); for (let i = 0; i < 5; i++) { const a = i * 2 * Math.PI / 5; box(Math.sin(a) * .28, y + .1, Math.cos(a) * .28, .09, .16, .09, glow(0xffc93c, .9)) } }

// ---------------------------------------------------------------------------
// The renderer
// ---------------------------------------------------------------------------

const SHADER = `varying vec2 u;uniform sampler2D a,n,d;uniform vec2 px,v;uniform float ink,ao,sky;uniform vec3 b0,b1;
 float Z(vec2 p){return texture2D(d,p).r*89.;} vec3 N(vec2 p){return texture2D(n,p).rgb*2.-1.;}
 float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
 vec3 S(vec3 c){return mix(c*12.92,1.055*pow(max(c,0.),vec3(1./2.4))-.055,step(.0031308,c));}
 vec3 T(vec3 c){c=S(min(c,vec3(1.6)));return c/max(1.,max(c.r,max(c.g,c.b))*.98);}
 void main(){vec4 t=texture2D(a,u);float z=Z(u);
  if(z>=88.9){
   if(sky<.5){float al=clamp(t.a,0.,1.);gl_FragColor=vec4(T(t.rgb/max(al,.001))*al,al);return;}
   vec3 back=mix(b1,b0,floor(u.y*40.+.5*mod(floor(gl_FragCoord.x)+floor(gl_FragCoord.y),2.))/40.);
   float s=h(gl_FragCoord.xy);if(s>.9976)back+=.25+.5*h(gl_FragCoord.yx);
   gl_FragColor=vec4(back+T(t.rgb)*t.a,1.);return;}
  vec3 c=T(t.rgb);vec3 nn=normalize(N(u));float o=0.;
  for(int i=0;i<28;i++){float f=float(i);vec3 r=normalize(vec3(h(vec2(f,1.))*2.-1.,h(vec2(f,2.))*2.-1.,h(vec2(f,3.))*2.-1.));if(dot(r,nn)<0.)r=-r;r*=mix(.08,.85,h(vec2(f,4.)));float df=z-r.z-Z(u+r.xy/v);o+=step(.05,df)*smoothstep(1.6,.3,df);}
  c*=1.-ao*.62*o/28.;
  float e=0.,k=0.;vec2 dd[4];dd[0]=vec2(1,0);dd[1]=vec2(-1,0);dd[2]=vec2(0,1);dd[3]=vec2(0,-1);
  for(int i=0;i<4;i++){vec2 p=u+dd[i]*px;float df=Z(p)-z;e=max(e,smoothstep(.28,.42,df));vec3 m=N(p);k=max(k,step(.35,1.-dot(m,nn))*step(abs(df),.2)*step(nn.y,m.y+.0)*step(0.,-df+.12));}
  c=mix(c,c*c*.35,e*ink*1.6);c=mix(c,min(c*1.22+.03,vec3(1.)),k*.55*(1.-e));
  gl_FragColor=vec4(c,1.);}`

/** A drawing surface of `w` x `h` art pixels, `scale` art pixels to a unit */
export class Stage {
  constructor(w, h, scale) {
    Object.assign(this, { w, h, scale })
    const r = this.rdr = new T.WebGLRenderer({ antialias: false, alpha: true, preserveDrawingBuffer: true })
    r.setSize(w, h, false); r.shadowMap.enabled = true; r.shadowMap.type = T.PCFShadowMap; r.toneMapping = T.NoToneMapping
    r.setClearColor(0x000000, 0)
    const vw = w / scale, vh = h / scale
    this.cam = new T.OrthographicCamera(-vw / 2, vw / 2, vh / 2, -vh / 2, 1, 90)
    const mk = () => { const t = new T.WebGLRenderTarget(w, h, { minFilter: T.NearestFilter, magFilter: T.NearestFilter, type: T.HalfFloatType }); t.depthTexture = new T.DepthTexture(w, h, T.FloatType); t.depthTexture.minFilter = t.depthTexture.magFilter = T.NearestFilter; return t }
    this.A = mk(); this.B = mk()
    this.u = {
      a: { value: this.A.texture }, n: { value: this.B.texture }, d: { value: this.B.depthTexture }, px: { value: new T.Vector2(1 / w, 1 / h) }, v: { value: new T.Vector2(vw, vh) },
      ink: { value: .45 }, ao: { value: 1 }, sky: { value: 0 }, b0: { value: new T.Color() }, b1: { value: new T.Color() },
    }
    this.post = new T.Scene()
    this.post.add(new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({ uniforms: this.u, transparent: true, blending: T.NoBlending, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: SHADER })))
    this.flat = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1)
    this.normals = new T.MeshNormalMaterial()
  }
  /** Look at a point from the front corner, 30 degrees down */
  look(x, y, z) {
    const e = Math.PI / 6, c = new T.Vector3(x, y, z), k = 40 * Math.cos(e) * Math.SQRT1_2
    this.cam.position.set(x + k, y + 40 * Math.sin(e), z + k); this.cam.lookAt(c); this.cam.updateMatrixWorld()
  }
  /** Where a point of the scene lands, in art pixels from the top left */
  project(x, y, z) { const p = new T.Vector3(x, y, z).project(this.cam); return [(p.x + 1) / 2 * this.w, (1 - p.y) / 2 * this.h] }
  /**
   * @param scene what to draw
   * @param sky two colours behind it, or nothing for a transparent ground
   * @param ghosts objects that only cast their shadow
   */
  draw(scene, sky, ghosts = []) {
    const { rdr, A, B, cam, u } = this, off = []
    rdr.outputColorSpace = T.LinearSRGBColorSpace
    rdr.setRenderTarget(A); rdr.clear(); rdr.render(scene, cam)
    const hide = o => { if (o.visible) { o.visible = false; off.push(o) } }
    scene.traverse(o => { if (o.userData.glass) hide(o) }); ghosts.forEach(hide)
    scene.overrideMaterial = this.normals; rdr.setRenderTarget(B); rdr.clear(); rdr.render(scene, cam); scene.overrideMaterial = null
    off.forEach(o => { o.visible = true })
    u.sky.value = sky ? 1 : 0
    if (sky) { u.b0.value.set(sky[0]).convertLinearToSRGB(); u.b1.value.set(sky[1]).convertLinearToSRGB() }
    rdr.setRenderTarget(null); rdr.clear(); rdr.render(this.post, this.flat)
    scene.traverse(o => o.isLight && o.shadow?.map && (o.shadow.map.dispose(), o.shadow.map = null)) // or a few hundred pictures fill the memory
    return rdr.domElement
  }
}

const ghost = new T.MeshBasicMaterial({ colorWrite: false, depthWrite: false })
/** Run `fn` while these groups are invisible but still cast their shadow */
export function asGhosts(groups, fn) {
  const mats = [], glassy = [], meshes = []
  for (const g of groups) g.traverse(o => {
    if (o.userData.glass) { glassy.push(o); o.visible = false } else if (o.isMesh) { mats.push([o, o.material]); o.material = ghost; meshes.push(o) }
  })
  try { return fn(meshes) } finally { mats.forEach(([o, m]) => { o.material = m }); glassy.forEach(o => { o.visible = true }) }
}
