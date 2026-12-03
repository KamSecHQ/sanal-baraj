// Sahne: çizici, gökyüzü, güneşin gün içindeki yolu, ışıklar, kamera ve yumuşak kamera uçuşları.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

export const LAT = 41.05;
const DAY_OF_YEAR = 196;   // 15 Temmuz: suyun en çok çekildiği yaz günü

// Güneşin yüksekliği ve yönü (derece). Saat Türkiye saati (UTC+3); Bayrampaşa'da güneş öğlesi ~13.10.
export function sunAt(hour) {
  const r = Math.PI / 180;
  const dec = 23.44 * Math.sin(2 * Math.PI * (284 + DAY_OF_YEAR) / 365) * r;
  const H = 15 * (hour - 13.15) * r, phi = LAT * r;
  const el = Math.asin(Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * Math.cos(dec) * Math.cos(H));
  const az = Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(phi) - Math.tan(dec) * Math.cos(phi)) + Math.PI;
  return { el: el / r, az: az / r };
}
const smooth = (a, b, x) => { const t = Math.min(Math.max((x - a) / (b - a), 0), 1); return t * t * (3 - 2 * t); };

// Kalite: ?kalite=yuksek gölge, parlama ve keskinlik açar. Varsayılan hafif: 8 GB'lık dizüstünde de rahat çalışır.
export const HIGH = new URLSearchParams(location.search).get('kalite') === 'yuksek';

export function createScene(container) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, HIGH ? 2 : 1.5));
  renderer.setSize(container.clientWidth, container.clientHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.55;
  renderer.shadowMap.enabled = HIGH;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(38, container.clientWidth / container.clientHeight, 5, 60000);
  camera.position.set(2600, 2200, 4200);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true; controls.dampingFactor = 0.08;
  controls.screenSpacePanning = false;
  controls.maxPolarAngle = Math.PI * 0.47; controls.minDistance = 40; controls.maxDistance = 14000;
  controls.target.set(0, 60, 0);
  controls.mouseButtons = { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE };
  controls.touches = { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_ROTATE };

  // gökyüzü
  // gökyüzü kubbesi: tepe ve ufuk renkleri günün saatine göre, güneş çevresinde parıltı
  const su = { top: { value: new THREE.Color() }, hor: { value: new THREE.Color() }, sunDir: { value: new THREE.Vector3(0, 1, 0) }, glow: { value: new THREE.Color() } };
  const sky = new THREE.Mesh(new THREE.SphereGeometry(40000, 32, 16), new THREE.ShaderMaterial({
    uniforms: su, side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `uniform vec3 top; uniform vec3 hor; uniform vec3 sunDir; uniform vec3 glow; varying vec3 vD;
      void main(){ float h = max(vD.y, 0.0); vec3 c = mix(hor, top, pow(h, 0.55));
        float s = max(dot(normalize(vD), normalize(sunDir)), 0.0); c += glow * (pow(s, 12.0) * 0.6 + pow(s, 400.0) * 3.0);
        c = mix(c, mix(hor * 0.3, vec3(0.025, 0.05, 0.075), 0.6), smoothstep(0.02, -0.12, vD.y));
        gl_FragColor = vec4(c, 1.0); }`,
  }));
  sky.renderOrder = -10; scene.add(sky);
  const SKY = { dayT: new THREE.Color(0x2f6fb4), dayH: new THREE.Color(0xb9d3e4), duskT: new THREE.Color(0x2a3a68), duskH: new THREE.Color(0xf0a272),
    nightT: new THREE.Color(0x03070f), nightH: new THREE.Color(0x0d2030) };

  // yıldızlar (gece)
  const sp = [];
  for (let i = 0; i < 2500; i++) {
    const t = Math.random() * Math.PI * 2, p = Math.acos(Math.random() * 0.95);
    sp.push(30000 * Math.sin(p) * Math.cos(t), 30000 * Math.cos(p), 30000 * Math.sin(p) * Math.sin(t));
  }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
  const stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xcfe6ff, size: 2.2, sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false, fog: false }));
  scene.add(stars);

  const hemi = new THREE.HemisphereLight(0xbfdcff, 0x3a3326, 0.8); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff1dc, 3);
  sun.castShadow = HIGH; sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -3600, right: 3600, top: 3600, bottom: -3600, near: 10, far: 18000 });
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 1.2;
  scene.add(sun); scene.add(sun.target);
  const moon = new THREE.DirectionalLight(0x8fb4ff, 0.0); moon.position.set(-3000, 5000, 2000); scene.add(moon);

  scene.fog = new THREE.FogExp2(0x9fb8c8, 0.00003);

  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  // Temizleme: tek bir pikselde NaN ya da sonsuz değer (sıfır uzunluklu normal, aşırı yansıma) olursa parlama (bloom)
  // onu küçültülmüş katmanlarda yayıp ekranda gidip gelen siyah kareler yapar. Bozuk pikseli komşularıyla doldur.
  const clean = new ShaderPass({
    uniforms: { tDiffuse: { value: null }, uPx: { value: new THREE.Vector2(1 / container.clientWidth, 1 / container.clientHeight) } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `uniform sampler2D tDiffuse; uniform vec2 uPx; varying vec2 vUv;
      bool bad(vec4 c){ return any(isnan(c)) || any(isinf(c)) || !(c.r + c.g + c.b + c.a > -1.0); }
      vec4 ok(vec4 c){ return bad(c) ? vec4(0.0) : min(c, vec4(32.0)); }
      void main(){ vec4 c = texture2D(tDiffuse, vUv);
        if (bad(c)) { vec4 s = ok(texture2D(tDiffuse, vUv + vec2(uPx.x, 0.0))) + ok(texture2D(tDiffuse, vUv - vec2(uPx.x, 0.0)))
                               + ok(texture2D(tDiffuse, vUv + vec2(0.0, uPx.y))) + ok(texture2D(tDiffuse, vUv - vec2(0.0, uPx.y)));
          c = s * 0.25; }
        gl_FragColor = max(min(c, vec4(32.0)), vec4(0.0)); }`,
  });
  composer.addPass(clean);
  const bloom = new UnrealBloomPass(new THREE.Vector2(container.clientWidth, container.clientHeight), 0.55, 0.6, 0.82);
  if (HIGH) composer.addPass(bloom);
  composer.addPass(new OutputPass());

  const env = { night: 0, sunEl: 0 };
  const fogDay = new THREE.Color(0xa9c0cc), fogNight = new THREE.Color(0x0a1620), fogDusk = new THREE.Color(0xd08c66);

  function setHour(hour) {
    const { el, az } = sunAt(hour);
    const r = Math.PI / 180, d = 9000;
    const pos = new THREE.Vector3(Math.sin(az * r) * Math.cos(el * r), Math.sin(el * r), -Math.cos(az * r) * Math.cos(el * r));
    const night = 1 - smooth(-7, 3, el), dusk = smooth(-4, 4, el) * (1 - smooth(4, 16, el));
    su.sunDir.value.copy(pos);
    su.top.value.copy(SKY.dayT).lerp(SKY.duskT, dusk).lerp(SKY.nightT, night);
    su.hor.value.copy(SKY.dayH).lerp(SKY.duskH, dusk).lerp(SKY.nightH, night);
    su.glow.value.setRGB(1, 0.85, 0.6).multiplyScalar((1 - night) * (0.5 + dusk));
    env.night = night; env.sunEl = el; env.dusk = dusk;
    sunDir.copy(pos); fitShadow();
    sun.intensity = 3.2 * smooth(-1, 12, el);
    sun.shadow.intensity = smooth(3, 12, el);   // alçak güneşte yatay gölge titrer; şafakta ve akşamda yavaşça sönsün
    sun.color.setHSL(0.09, 0.7, 0.62 + 0.3 * smooth(2, 25, el));
    hemi.intensity = 0.25 + 0.75 * smooth(-6, 20, el);
    hemi.color.setHSL(0.58, 0.45, 0.35 + 0.4 * smooth(-6, 20, el));
    moon.intensity = 0.35 * night;
    stars.material.opacity = night;
    renderer.toneMappingExposure = 0.62 + 0.12 * (1 - night) + 0.25 * night;
    scene.fog.color.copy(fogDay).lerp(fogDusk, dusk * 0.6).lerp(fogNight, night);
    bloom.strength = 0.35 + 0.6 * night;
    bloom.threshold = 0.85 - 0.25 * night;
  }

  // Gölge haritası bütün ilçeyi kaplarsa her gölge pikseli ~1,8 m olur; yakın planda ve güneş hareket ederken bu
  // pikseller siyah kareler halinde titrer. Haritayı kameranın baktığı yere ve uzaklığa göre daralt, pikselin katına
  // oturt (kayıp yüzmesin).
  const sunDir = new THREE.Vector3(0, 1, 0), lq = new THREE.Quaternion(), lv = new THREE.Vector3();
  let shHalf = 0;
  function fitShadow() {
    const t = controls.target, D = 9000;
    const want = Math.min(3600, Math.max(45, camera.position.distanceTo(t) * 1.1));
    const half = Math.pow(1.3, Math.ceil(Math.log(want) / Math.log(1.3)));   // basamaklı: her karede değişmesin
    const sc = sun.shadow.camera;
    if (half !== shHalf) { shHalf = half; Object.assign(sc, { left: -half, right: half, top: half, bottom: -half }); sc.updateProjectionMatrix(); }
    const texel = (2 * half) / sun.shadow.mapSize.x;
    sun.shadow.normalBias = Math.max(0.04, texel * 0.9);
    // hedefi ışık uzayında piksel ızgarasına oturt
    lq.setFromUnitVectors(new THREE.Vector3(0, 0, 1), sunDir).invert();
    lv.copy(t).applyQuaternion(lq); lv.x = Math.round(lv.x / texel) * texel; lv.y = Math.round(lv.y / texel) * texel;
    lv.applyQuaternion(lq.invert());
    sun.target.position.copy(lv); sun.position.copy(lv).addScaledVector(sunDir, D);
    sun.target.updateMatrixWorld();
  }

  function resize() {
    const w = container.clientWidth, h = container.clientHeight;
    camera.aspect = w / h; camera.updateProjectionMatrix();
    renderer.setSize(w, h); composer.setSize(w, h); clean.uniforms.uPx.value.set(1 / (w * renderer.getPixelRatio()), 1 / (h * renderer.getPixelRatio()));
  }
  addEventListener('resize', resize);

  // kamera uçuşu: hedef nokta, uzaklık, eğim ve yön (derece)
  let fly = null;
  function flyTo({ target, dist = 2500, tilt = 55, heading = 20, dur = 2.2 }) {
    const r = Math.PI / 180;
    const t = new THREE.Vector3(...target);
    const pos = new THREE.Vector3(
      t.x + dist * Math.sin(tilt * r) * Math.sin(heading * r),
      t.y + dist * Math.cos(tilt * r),
      t.z + dist * Math.sin(tilt * r) * Math.cos(heading * r));
    fly = { t0: performance.now(), dur: dur * 1000, p0: camera.position.clone(), q0: controls.target.clone(), p1: pos, q1: t };
  }
  function stepFly(now) {
    if (!fly) return;
    const k = Math.min((now - fly.t0) / fly.dur, 1), e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
    camera.position.lerpVectors(fly.p0, fly.p1, e);
    // yay çizerek uç: ortada biraz yüksel
    camera.position.y += Math.sin(Math.PI * e) * fly.p0.distanceTo(fly.p1) * 0.12;
    controls.target.lerpVectors(fly.q0, fly.q1, e);
    if (k >= 1) fly = null;
  }
  controls.addEventListener('start', () => { fly = null; });

  let bloomOn = HIGH;
  function enableBloom() { if (bloomOn) return; composer.insertPass(bloom, 2); bloomOn = true; }
  // gölgeler sonradan açılıp kapatılabilir (hızlı bilgisayarda kendiliğinden)
  function setShadows(v) {
    if (renderer.shadowMap.enabled === v) return;
    renderer.shadowMap.enabled = v; sun.castShadow = v;
    if (v && sun.shadow.mapSize.x < 4096) { sun.shadow.mapSize.set(4096, 4096); sun.shadow.map?.dispose(); sun.shadow.map = null; }
    scene.traverse((o) => { if (o.material) [].concat(o.material).forEach((m) => (m.needsUpdate = true)); });
  }
  return { renderer, scene, camera, controls, composer, sun, sky, env, setHour, fitShadow, flyTo, stepFly, resize, enableBloom, setShadows, get flying() { return !!fly; } };
}
