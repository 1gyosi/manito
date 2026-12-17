// 1교시에듀 마니또 뽑기 「산타 우체국」 — 본체.
// 자료톡에서 내려받는 html 은 껍데기(three 가져오기 지도 + 이 파일 주소)뿐이고, 화면·동작·그림은 모두 이 저장소에서 불러온다.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { load, save, clear, draw } from './shared.js';


const ASSET = (name) => new URL(`./assets/${name}`, import.meta.url).href;

// 글꼴·화면 모양 — 다 불러온 뒤에 화면을 그린다(크기 맞추기가 모양에 기대므로)
{
  const font = document.createElement('link');
  font.rel = 'stylesheet';
  font.href = 'https://fonts.googleapis.com/css2?family=Jua&family=Noto+Sans+KR:wght@400;700;900&display=swap';
  const css = document.createElement('link');
  css.rel = 'stylesheet';
  css.href = new URL('./app.css', import.meta.url).href;
  const ready = new Promise((r) => { css.onload = r; css.onerror = r; });
  document.head.append(font, css);
  await ready;
}

// 자료톡 「바로 해 보기」 격리 틀(sandbox 에 allow-forms 없음)에서도 폼이 돌게 —
// 제출 버튼 클릭·Enter 를 가로채 브라우저 제출은 막고 submit 이벤트만 직접 보낸다.
{
  const fire = (f) => f.dispatchEvent(new Event('submit', { cancelable: true }));
  document.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('button');
    if (b && b.form && (b.getAttribute('type') || 'submit') === 'submit') { e.preventDefault(); fire(b.form); }
  }, true);
  document.addEventListener('keydown', (e) => {
    const t = e.target;
    if (e.key === 'Enter' && !e.isComposing && t && t.tagName === 'INPUT' && t.form) { e.preventDefault(); fire(t.form); }
  }, true);
}

document.getElementById('boot')?.remove();
document.body.insertAdjacentHTML('afterbegin', `<div id="app">
  <div id="stage"></div>
  <div class="ui" id="ui">
    <div class="brand"><img src="${ASSET('logo.webp')}" alt="">1교시에듀</div>
    <div class="abs title puffy"><small>우리 반 마니또</small>산타 우체국</div>

    <!-- 처음(설정) -->
    <div id="vSetup" class="hide">
      <form class="abs setup on" id="setupForm" autocomplete="off">
        <h3>📮 마니또 뽑기 준비</h3>
        <div class="field"><label for="fCount">우리 반 인원<small>2~40명</small></label><input id="fCount" type="number" min="2" max="40" value="30"></div>
        <div class="field"><label for="fSkip">빠지는 번호<small>쉼표로 (선택)</small></label><input id="fSkip" type="text" placeholder="예) 7, 12" inputmode="numeric"></div>
        <div class="field"><label for="fCls">반 이름<small>(선택)</small></label><input id="fCls" type="text" placeholder="예) 3-2" maxlength="10" title="10자까지 입력할 수 있어요"></div>
        <div class="field"><label for="fPin">선생님 암호<small>숫자 4자리</small></label><input id="fPin" type="password" inputmode="numeric" maxlength="4" placeholder="••••" title="숫자 4자리"></div>
        <div class="err" id="setupErr"></div>
        <button class="btn main" type="submit">🎁 마니또 뽑기</button>
      </form>
    </div>

    <button class="abs btn subbtn music on" id="btnMusic" type="button" title="배경 캐럴 켜기·끄기">🔊 캐럴</button>

    <!-- 사서함 -->
    <div id="vBox" class="hide">
      <div class="abs sub">1번부터 차례로 나와<br>마음에 드는 사서함을 열어요<br>마니또는 3초만 보여요</div>
      <div class="abs turn" id="turnCard"><div class="t1">지금 차례</div><div class="t2 puffy" id="turnNum"></div></div>
      <div class="abs card"><h4>🎁 마니또를 확인한 친구</h4><div class="bar"><i id="pBar"></i></div><p id="pText">0명 <span>/ 0명</span></p><div class="clsTag" id="clsTag"></div></div>
      <button class="abs btn subbtn teacher on" id="btnTeacher" type="button">🔒 선생님</button>
      <div class="abs hint2" id="turnHint"></div>
    </div>

    <!-- 공개 -->
    <div id="vReveal" class="hide">
      <div class="abs envtitle" id="envTitle"></div>
      <div class="abs count" id="countNum">3</div>
      <div class="abs hint2">혼자만 보고, 아무에게도 말하지 마세요 🤫</div>
    </div>

    <div id="modal" class="hide"></div>
    <div id="toast"></div>
  </div>
</div>
<div id="printSheet"></div>`);

const $ = (id) => document.getElementById(id);
const FONT = '"Noto Sans KR"';
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* ---------- 화면 크기 맞추기 (1920×1080 무대를 창에 맞게) ---------- */
let renderer;
function fit() {
  const s = Math.min(innerWidth / 1920, innerHeight / 1080);
  const app = $('app');
  app.style.transform = `translate(${(innerWidth - 1920 * s) / 2}px, ${(innerHeight - 1080 * s) / 2}px) scale(${s})`;
  if (renderer) { renderer.setPixelRatio(Math.min(1.25, s * (devicePixelRatio || 1))); renderer.setSize(1920, 1080, false); need(); }
}
addEventListener('resize', fit);

/* ---------- 3D 도구 ---------- */
function clay(color, { rough = 0.55, coat = 0.25 } = {}) {
  return new THREE.MeshPhysicalMaterial({ color, roughness: rough, metalness: 0, clearcoat: coat, clearcoatRoughness: 0.4 });
}
function rbox(w, h, d, r, mat) { const m = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 4, r), mat); m.castShadow = true; m.receiveShadow = true; return m; }
function labelPlane(text, { w = 1, h = 0.6, bg = '#fff', fg = '#582C1D', font = `900 260px ${FONT}`, radius = 0.18, px = 512 } = {}) {
  const cw = px, ch = Math.round(px * h / w);
  const c = document.createElement('canvas'); c.width = cw; c.height = ch;
  const x = c.getContext('2d');
  if (bg) { x.fillStyle = bg; x.beginPath(); x.roundRect(4, 4, cw - 8, ch - 8, radius * ch); x.fill(); }
  x.fillStyle = fg; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = font;
  const tw = x.measureText(text).width, maxw = cw * 0.9;
  if (tw > maxw) { const m = font.match(/(\d+)px/); x.font = font.replace(m[0], Math.floor(+m[1] * maxw / tw) + 'px'); }
  x.fillText(text, cw / 2, ch / 2 + ch * 0.04);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false }));
}
const texLoader = new THREE.TextureLoader();
async function standee(url, height) {
  const tex = await texLoader.loadAsync(url); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const w = height * tex.image.width / tex.image.height;
  const g = new THREE.Group();
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(w, height), new THREE.MeshBasicMaterial({ map: tex, alphaTest: 0.5, side: THREE.DoubleSide, toneMapped: false }));
  plane.position.y = height / 2 + 0.06; plane.castShadow = true;
  plane.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: tex, alphaTest: 0.5 });
  g.add(plane);
  const b = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.32, w * 0.34, 0.08, 48), new THREE.MeshPhysicalMaterial({ color: '#fff', roughness: 0.08, transmission: 0.6, thickness: 0.6, clearcoat: 1 }));
  b.position.y = 0.04; b.scale.z = 0.55; g.add(b);
  g.userData.video = useMotion(url, plane, w, height);
  return g;
}
// 움직이는 캐릭터 — 그림 옆 motion/{이름}.webm(투명 VP9)이 재생되면 그림 대신 영상을 붙인다.
// 영상 틀은 그림보다 좌우 10%·위 6%·아래 1% 넓다(팔·귀가 그림 밖으로 나가는 자리). 재생 못 하면 그림 그대로.
const MOTION_PAD = { side: 0.10, top: 0.06, bottom: 0.01 };
const CAN_ALPHA_WEBM = (() => {
  const ua = navigator.userAgent;
  const safari = /Safari\//.test(ua) && !/Chrome|Chromium|CriOS|Edg|Android/.test(ua); // 사파리는 VP9 투명을 못 그린다
  return !safari && !!document.createElement('video').canPlayType('video/webm; codecs="vp9"');
})();
function useMotion(url, plane, w, height) {
  if (!CAN_ALPHA_WEBM) return null;
  const v = document.createElement('video');
  v.crossOrigin = 'anonymous'; v.muted = true; v.loop = true; v.playsInline = true; v.autoplay = true; v.preload = 'auto';
  v.setAttribute('muted', ''); v.setAttribute('playsinline', '');
  v.src = url.replace(/([\w-]+)\.(png|webp)$/, 'motion/$1.webm');
  v.addEventListener('playing', () => {
    if (plane.userData.motion) return;
    const tex = new THREE.VideoTexture(v); tex.colorSpace = THREE.SRGBColorSpace;
    const P = MOTION_PAD, pw = w * (1 + 2 * P.side), ph = height * (1 + P.top + P.bottom);
    plane.geometry.dispose(); plane.geometry = new THREE.PlaneGeometry(pw, ph);
    plane.position.y = 0.06 - height * P.bottom + ph / 2;
    plane.material.map = tex; plane.material.transparent = true; plane.material.alphaTest = 0.02; plane.material.needsUpdate = true; // 테두리를 부드럽게 섞는다
    plane.castShadow = false; shadowDirty = true; // 움직이는 그림자를 매 장면 다시 그리지 않게
    plane.customDepthMaterial.map = tex; plane.customDepthMaterial.needsUpdate = true;
    plane.userData.motion = tex; window.__motion = (window.__motion || 0) + 1;
    const tick = () => { dirty = true; v.requestVideoFrameCallback(tick); };
    if (v.requestVideoFrameCallback) v.requestVideoFrameCallback(tick); else setInterval(() => { dirty = true; }, 40);
  });
  v.play().catch(() => {});
  return v;
}
// 선물상자 — 뚜껑은 뒤쪽 모서리 경첩(userData.lid)에 달려 있어 열 수 있다
function giftBox(s, color, ribbon) {
  const g = new THREE.Group();
  const body = rbox(s, s * 0.82, s, s * 0.08, clay(color)); body.position.y = s * 0.41; g.add(body);
  const rb = clay(ribbon, { rough: 0.3, coat: 0.8 });
  const r1 = rbox(s * 0.18, s * 0.83, s * 1.01, s * 0.03, rb); r1.position.y = s * 0.41; g.add(r1);
  const r2 = rbox(s * 1.01, s * 0.83, s * 0.18, s * 0.03, rb); r2.position.y = s * 0.41; g.add(r2);
  const lid = new THREE.Group();
  lid.add(rbox(s * 1.1, s * 0.22, s * 1.1, s * 0.07, clay(color)));
  lid.add(rbox(s * 0.18, s * 0.23, s * 1.11, s * 0.03, rb));
  lid.add(rbox(s * 1.11, s * 0.23, s * 0.18, s * 0.03, rb));
  const loopGeo = new THREE.TorusGeometry(s * 0.17, s * 0.06, 16, 32);
  for (const sgn of [-1, 1]) {
    const loop = new THREE.Mesh(loopGeo, rb); loop.scale.set(1, 0.8, 0.6);
    loop.position.set(sgn * s * 0.15, s * 0.22, 0); loop.rotation.z = sgn * 0.5; loop.castShadow = true; lid.add(loop);
  }
  const knot = new THREE.Mesh(new THREE.SphereGeometry(s * 0.08, 24, 16), rb); knot.position.y = s * 0.14; lid.add(knot);
  const hinge = new THREE.Group();
  hinge.position.set(0, s * 0.82 + s * 0.11, -s * 0.55);
  lid.position.set(0, 0, s * 0.55);
  hinge.add(lid); g.add(hinge);
  g.userData = { lid: hinge };
  return g;
}
function rng(seed) { let s = seed; return () => ((s = (s * 16807) % 2147483647) / 2147483647); }

/* ---------- 상태 ---------- */
// 저장 모양: { cls, count, skip, pin, pairs:{'1':17,…}, queue:[남은 차례 번호], turn:다음 차례 번호|null, log:[{ n, box, at }], createdAt }
let state = load();
function numsOf(s) { return Object.keys(s.pairs).map(Number).sort((a, b) => a - b); }
if (state && !state.pairs) state = null;
if (state && !Array.isArray(state.log)) {
  // 예전 저장(seen: 번호 칸)에서 옮겨 오기
  const list = numsOf(state), seen = Array.isArray(state.seen) ? state.seen : [];
  state.log = seen.map((n) => ({ n, box: list.indexOf(n), at: null })).filter((e) => e.box >= 0);
  state.queue = list.filter((n) => !seen.includes(n));
  delete state.seen;
}
if (state && !Array.isArray(state.queue)) { const done = state.log.map((e) => e.n); state.queue = numsOf(state).filter((n) => !done.includes(n)); }
if (state) state.turn = state.queue[0] ?? null;
let view = '';
let busy = false; // 공개 화면이 도는 동안 클릭 막기

/* ---------- 장면 ---------- */
const WOOD = '#b5774b', WOOD2 = '#9a5f38', RED = '#c8483f', GREEN = '#2f7a55', CREAM = '#f7ecd6', BRASS = '#e2b85c';
const ROOM_BG = new THREE.Color('#f3e7d3'), REVEAL_BG = new THREE.Color('#183d31');
const RO = new THREE.Vector3(200, 0, 0); // 공개 무대 자리 — 우체국 방과 멀리 떨어뜨려 서로 안 보이게
let scene, camera, room, cab, revealG, giftG, lidH, lidBase, cardG, cardNum, confG;
let doorMap = {}; // 칸 index → { hinge, door, x, y, extra:[] }
let pickables = [];
let dirty = true, shadowDirty = true;
const need = () => { dirty = true; shadowDirty = true; };
const tweens = [];
function tween(dur, fn, delay = 0) {
  return new Promise((res) => tweens.push({ t0: performance.now() + delay, dur, fn, res }));
}
const ease = (t) => 1 - Math.pow(1 - t, 3);
const easeBack = (t) => { const c = 1.7; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };

async function initScene() {
  renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false; // 그림자는 무대가 바뀔 때만 다시 계산(영상 장면마다 계산하면 끊긴다)
  $('stage').appendChild(renderer.domElement);
  fit();
  scene = new THREE.Scene(); scene.background = ROOM_BG.clone();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.8;
  camera = new THREE.PerspectiveCamera(30, 1920 / 1080, 0.1, 200);
  const hemi = new THREE.HemisphereLight('#fff4e0', '#d9b892', 0.6); scene.add(hemi);
  const sun = new THREE.DirectionalLight('#fff6e8', 2.4); sun.position.set(-8, 14, 12); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14 });
  sun.shadow.radius = 6; sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.03; scene.add(sun);

  room = new THREE.Group(); room.rotation.y = 0.16; scene.add(room);
  const floor = rbox(17, 0.7, 10, 0.25, clay('#d9a56f', { rough: 0.8, coat: 0.1 })); floor.position.set(0, -0.35, 0); room.add(floor);
  for (let i = -4; i <= 4; i++) { const l = rbox(0.03, 0.01, 9.8, 0.005, clay('#b98552')); l.position.set(i * 1.9, 0.005, 0); room.add(l); }
  const back = rbox(17, 10, 0.6, 0.2, clay('#a8382f', { rough: 0.9, coat: 0 })); back.position.set(0, 5, -4.7); room.add(back);
  const wain = rbox(17, 2.2, 0.7, 0.15, clay(CREAM, { rough: 0.8 })); wain.position.set(0, 1.1, -4.6); room.add(wain);
  for (let i = 0; i < 26; i++) {
    const t = i / 25, x = -7.6 + t * 15.6, y = 9.2 - Math.sin(t * Math.PI * 3) ** 2 * 0.5;
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.14, 16, 12), new THREE.MeshStandardMaterial({ color: ['#ffd76a', '#ff9b84', '#bfeccf'][i % 3], emissive: ['#ffcf4a', '#ff7a62', '#9be3b8'][i % 3], emissiveIntensity: 1.2 }));
    bulb.position.set(x, y, -4.25); room.add(bulb);
  }
  const counter = rbox(5.2, 1.7, 1.6, 0.18, clay(CREAM)); counter.position.set(4.6, 0.85, 1.6); room.add(counter);
  const ctop = rbox(5.5, 0.25, 1.9, 0.1, clay(WOOD2)); ctop.position.set(4.6, 1.8, 1.6); room.add(ctop);
  const ctag = labelPlane('📮 마니또 접수', { w: 2.6, h: 0.5, bg: GREEN, fg: '#fff', font: `800 120px ${FONT}`, px: 1024, radius: 0.5 }); ctag.position.set(4.6, 1.0, 2.42); room.add(ctag);
  const tree = new THREE.Group();
  for (let i = 0; i < 3; i++) { const cone = new THREE.Mesh(new THREE.ConeGeometry((1.1 - i * 0.25) * 1.15, 1.3 * 1.15, 7), clay('#3f8f62', { rough: 0.7 })); cone.position.y = (0.9 + i * 0.75) * 1.15; cone.castShadow = true; tree.add(cone); }
  const pot = rbox(0.92, 0.58, 0.92, 0.08, clay(RED)); pot.position.y = 0.29; tree.add(pot);
  const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.25), clay('#ffd76a', { rough: 0.3, coat: 1 })); star.position.y = 3.5; tree.add(star);
  tree.position.set(-6.6, 0, -2.6); room.add(tree);
  const gb = giftBox(0.7, GREEN, '#ffd76a'); gb.position.set(-5.3, 0, -1.6); room.add(gb);
  const gb2 = giftBox(0.5, RED, '#ffffff'); gb2.position.set(-4.6, 0, -1.0); room.add(gb2);
  const box = new THREE.Group();
  const body = rbox(1.1, 1.8, 1.0, 0.35, clay(RED, { rough: 0.5 })); body.position.y = 1.3; box.add(body);
  const leg = rbox(0.4, 0.6, 0.4, 0.08, clay('#7a2621')); leg.position.y = 0.3; box.add(leg);
  const slot = rbox(0.7, 0.08, 0.05, 0.02, clay('#3a1a14')); slot.position.set(0, 1.75, 0.5); box.add(slot);
  box.position.set(-6.0, 0, 2.6); room.add(box);

  const [t1, d1, c1, t2, d2, c2] = await Promise.all([
    standee(ASSET('tiger.webp'), 3.4), standee(ASSET('dog-cards.webp'), 1.9), standee(ASSET('cat-reach.webp'), 1.85),
    standee(ASSET('tiger-raise.webp'), 3.0), standee(ASSET('dog-cheer.webp'), 2.0), standee(ASSET('cat-surprised.webp'), 1.9),
  ]);
  t1.position.set(5.0, 0.5, 0.35); room.add(t1);
  d1.position.set(-3.6, 0, 2.6); d1.rotation.y = 0.15; room.add(d1);
  c1.position.set(1.2, 0, 2.9); c1.rotation.y = -0.1; room.add(c1);

  // 공개 무대(선물상자·카드·축하 캐릭터) — 평소에는 숨김
  revealG = new THREE.Group(); revealG.position.copy(RO); revealG.visible = false; scene.add(revealG);
  const rground = new THREE.Mesh(new THREE.PlaneGeometry(80, 60), clay('#1f4a3c', { rough: 0.95, coat: 0 }));
  rground.rotation.x = -Math.PI / 2; revealG.add(rground);
  const warm = new THREE.PointLight('#fff1d6', 90, 0, 2); warm.position.set(0, 9, 7); revealG.add(warm);
  giftG = giftBox(2.6, '#d9534a', '#f3d27a'); giftG.rotation.y = -0.18; revealG.add(giftG);
  lidH = giftG.userData.lid; lidBase = lidH.position.clone();
  cardG = new THREE.Group();
  cardG.add(rbox(2.9, 3.5, 0.12, 0.18, clay('#fff8ea', { rough: 0.85, coat: 0 })));
  const cl1 = labelPlane('나의 마니또는', { w: 2.6, h: 0.5, bg: null, fg: '#8a5a3c', font: `700 120px ${FONT}`, px: 1024 }); cl1.position.set(0, 1.2, 0.07); cardG.add(cl1);
  const cl3 = labelPlane('번', { w: 1, h: 0.5, bg: null, fg: '#8a5a3c', font: `800 140px ${FONT}`, px: 512 }); cl3.position.set(0, -1.25, 0.07); cardG.add(cl3);
  cardG.rotation.set(-0.04, 0.08, -0.05); revealG.add(cardG);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.1, 7, 48, 1, true), new THREE.MeshBasicMaterial({ color: '#fff3c4', transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false }));
  beam.position.set(0, 4.5, 0); revealG.add(beam);
  confG = new THREE.Group(); revealG.add(confG);
  const R = rng(11), ccols = ['#f6c85f', '#d9534a', '#8fd1b4', '#ffffff', '#2f8a5e'];
  for (let i = 0; i < 90; i++) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.08, 0.02), clay(ccols[i % 5], { rough: 0.3 }));
    m.position.set((R() - 0.5) * 12, 1 + R() * 8, (R() - 0.5) * 5); m.rotation.set(R() * 6, R() * 6, R() * 6); confG.add(m);
  }
  const snowMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.6 });
  for (let i = 0; i < 90; i++) {
    const s = new THREE.Mesh(new THREE.SphereGeometry(0.05 + R() * 0.07, 10, 8), snowMat);
    s.position.set((R() - 0.5) * 20, 1 + R() * 9, (R() - 0.5) * 10); confG.add(s);
  }
  t2.position.set(-4.6, 0, 0.6); t2.rotation.y = 0.3; revealG.add(t2);
  d2.position.set(4.3, 0, 0.9); d2.rotation.y = -0.3; revealG.add(d2);
  c2.position.set(5.9, 0, -0.6); c2.rotation.y = -0.35; revealG.add(c2);

  renderer.setAnimationLoop(loop);
}

function loop(now) {
  for (let i = tweens.length - 1; i >= 0; i--) {
    const tw = tweens[i];
    if (now < tw.t0) continue;
    const p = Math.min(1, Math.max(0, (now - tw.t0) / tw.dur));
    tw.fn(p); dirty = true; shadowDirty = true;
    if (p >= 1) { tweens.splice(i, 1); tw.res(); }
  }
  if (dirty) { dirty = false; if (shadowDirty) { renderer.shadowMap.needsUpdate = true; shadowDirty = false; } renderer.render(scene, camera); window.__frames = (window.__frames || 0) + 1; }
}

function setRoomCamera() {
  scene.background = ROOM_BG;
  camera.fov = 30; camera.position.set(-1.2, 7.6, 24); camera.lookAt(-2.4, 4.2, -1); camera.updateProjectionMatrix(); need();
}
function setRevealCamera() {
  scene.background = REVEAL_BG;
  camera.fov = 31; camera.position.set(RO.x, 4.4, 13.5); camera.lookAt(RO.x, 3.0, 0); camera.updateProjectionMatrix(); need();
}

/* ---------- 사서함 장 ---------- */
const COLS = 6, CW = 1.62, CH = 1.25;
// 열린 칸: 문을 연 채 두고, 번호판 자리에 「3번 ✓」(누가 열었는지)
function addOpenedLook(i, n) {
  const d = doorMap[i]; if (!d || d.extra.length) return;
  d.hinge.rotation.y = -1.9;
  const tag = labelPlane(`${n}번 ✓`, { w: 1.2, h: 0.56, bg: '#cfe8dc', fg: '#1f5a3f', font: `900 200px ${FONT}`, radius: 0.4 });
  tag.position.set(d.x, d.y, 0.5); tag.userData.box = i;
  cab.add(tag); pickables.push(tag); d.extra.push(tag); need();
}
function closeLook(i) {
  const d = doorMap[i]; if (!d) return;
  d.hinge.rotation.y = 0;
  d.extra.forEach((m) => { cab.remove(m); pickables = pickables.filter((p) => p !== m); m.material.map?.dispose(); });
  d.extra = []; need();
}
function buildCabinet(total, log) {
  if (cab) { room.remove(cab); }
  doorMap = {}; pickables = [];
  const rows = Math.max(1, Math.ceil(total / COLS));
  cab = new THREE.Group();
  const sc = Math.min(1, 5 / rows);
  cab.scale.setScalar(sc);
  cab.position.set(0.6, 2.45, -4.1 + (1 - sc) * 0.3); room.add(cab);
  const frame = rbox(COLS * CW + 0.5, rows * CH + 0.5, 0.9, 0.18, clay(WOOD, { rough: 0.7 })); frame.position.set(0, rows * CH / 2, 0); cab.add(frame);
  const crown = rbox(COLS * CW + 1.0, 0.45, 1.1, 0.15, clay(WOOD2)); crown.position.set(0, rows * CH + 0.4, 0.05); cab.add(crown);
  const sign = labelPlane('산타 우체국 사서함', { w: 4.6, h: 0.7, bg: GREEN, fg: '#fff8ea', font: '400 150px Jua', px: 1024, radius: 0.5 }); sign.position.set(0, rows * CH + 1.15, 0.2); cab.add(sign);
  const cols3 = [RED, GREEN, CREAM];
  const holeMat = clay('#4a2a1a', { rough: 1, coat: 0 });
  const knobMat = clay(BRASS, { rough: 0.25, coat: 1 });
  const star = labelPlane('★', { w: 0.74, h: 0.46, bg: BRASS, fg: '#fff8ea', font: `900 220px ${FONT}`, radius: 0.35 });
  for (let i = 0; i < total; i++) {
    const r = Math.floor(i / COLS), c = i % COLS;
    const x = (c - (COLS - 1) / 2) * CW, y = (rows - 1 - r) * CH + CH / 2 + 0.25;
    const hole = rbox(CW - 0.16, CH - 0.16, 0.2, 0.06, holeMat); hole.position.set(x, y, 0.37); cab.add(hole);
    const hinge = new THREE.Group(); hinge.position.set(x - (CW - 0.2) / 2, y, 0.5); cab.add(hinge);
    const door = rbox(CW - 0.2, CH - 0.2, 0.12, 0.08, clay(cols3[(r + c) % 3], { rough: 0.6 })); door.position.x = (CW - 0.2) / 2; hinge.add(door);
    const plate = new THREE.Mesh(star.geometry, star.material); plate.position.set((CW - 0.2) / 2 - 0.12, 0.08, 0.07); hinge.add(plate);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.07, 16, 12), knobMat); knob.position.set(CW - 0.42, -0.25, 0.1); hinge.add(knob);
    door.userData.box = i; plate.userData.box = i; hole.userData.box = i;
    pickables.push(door, plate, hole);
    doorMap[i] = { hinge, door, x, y, extra: [] };
  }
  log.forEach((e) => addOpenedLook(e.box, e.n));
  need();
}

/* ---------- 클릭 판정 ---------- */
const ray = new THREE.Raycaster();
function pickAt(clientX, clientY) {
  const rect = renderer.domElement.getBoundingClientRect();
  const v = new THREE.Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
  ray.setFromCamera(v, camera);
  const hit = ray.intersectObjects(pickables, false)[0];
  return hit ? hit.object.userData.box : null;
}
// 시험용: 칸(index) 가운데의 화면 좌표
window.__doorPoint = (i) => {
  const d = doorMap[i]; if (!d) return null;
  scene.updateMatrixWorld(true);
  const p = new THREE.Vector3(d.x, d.y, 0.5); cab.localToWorld(p); p.project(camera);
  const rect = renderer.domElement.getBoundingClientRect();
  return { x: rect.left + (p.x + 1) / 2 * rect.width, y: rect.top + (1 - p.y) / 2 * rect.height };
};

/* ---------- 알림 띠·창 ---------- */
let toastT;
function notify(msg) {
  const t = $('toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2600);
}
function openModal(html, onClose) {
  const m = $('modal');
  m.className = 'veil';
  m.innerHTML = `<div class="dlg"><button class="x" type="button" aria-label="닫기" data-close>×</button>${html}</div>`;
  m._onClose = onClose || null;
  m.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', closeModal));
  return m;
}
function closeModal() { const m = $('modal'); m.className = 'hide'; m.innerHTML = ''; const f = m._onClose; m._onClose = null; if (f) f(); }
addEventListener('keydown', (e) => { if (e.key === 'Escape' && $('modal').className !== 'hide' && !busy) closeModal(); });

/* ---------- 화면 바꾸기 ---------- */
function show(v) {
  view = v;
  $('vSetup').classList.toggle('hide', v !== 'setup');
  $('vBox').classList.toggle('hide', v !== 'box');
  $('vReveal').classList.toggle('hide', v !== 'reveal');
  document.querySelector('.title').classList.toggle('hide', v === 'reveal');
  document.body.dataset.view = v;
}
function nums() { return numsOf(state); }
function syncTurn() { state.turn = state.queue[0] ?? null; }
function updateProgress() {
  const total = nums().length, got = state.log.length;
  $('pBar').style.width = (total ? got / total * 100 : 0) + '%';
  $('pText').innerHTML = `${got}명 <span>/ ${total}명</span>`;
  $('clsTag').textContent = state.cls ? `${state.cls} 마니또` : '';
  const t = state.turn, done = t == null;
  $('turnCard').classList.toggle('done', done);
  $('turnCard').querySelector('.t1').textContent = done ? '마니또 뽑기 끝' : '지금 차례';
  $('turnNum').innerHTML = done ? '모두 뽑았어요! 🎄' : `${t}번<small>친구</small>`;
  $('turnHint').textContent = done ? '모두 뽑았어요! 🎄 즐거운 마니또 되세요' : `${t}번 친구, 교탁으로 나와 원하는 사서함을 골라 주세요`;
}
function goSetup() {
  show('setup');
  buildCabinet(30, []);
  setRoomCamera();
}
function goBox() {
  show('box'); updateProgress(); setRoomCamera();
}

/* ---------- 설정 → 뽑기 ---------- */
$('setupForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const err = $('setupErr');
  const count = Number($('fCount').value);
  if (!Number.isInteger(count) || count < 2 || count > 40) { err.textContent = '인원은 2~40명으로 입력해 주세요'; return; }
  const skipRaw = $('fSkip').value.trim();
  const skip = [];
  if (skipRaw) {
    for (const part of skipRaw.split(/[,\s]+/).filter(Boolean)) {
      const k = Number(part);
      if (!Number.isInteger(k) || k < 1 || k > count) { err.textContent = `빠지는 번호는 1~${count} 사이 숫자로 입력해 주세요`; return; }
      if (!skip.includes(k)) skip.push(k);
    }
  }
  const list = Array.from({ length: count }, (_, i) => i + 1).filter((k) => !skip.includes(k));
  if (list.length < 2) { err.textContent = '참여하는 친구가 2명 이상이어야 해요'; return; }
  const pin = $('fPin').value.trim();
  if (!/^\d{4}$/.test(pin)) { err.textContent = '선생님 암호는 숫자 4자리로 입력해 주세요'; return; }
  err.textContent = '';
  state = { cls: $('fCls').value.trim().slice(0, 10), count, skip: skip.sort((a, b) => a - b), pin, pairs: draw(list), queue: [...list], turn: list[0], log: [], createdAt: new Date().toISOString() };
  save(state);
  buildCabinet(list.length, []);
  goBox();
  notify(`마니또를 뽑았어요! 사서함 ${list.length}칸이 준비됐어요`);
});

/* ---------- 사서함 누르기 ---------- */
document.addEventListener('pointerup', (e) => {
  if (view !== 'box' || busy || $('modal').className !== 'hide') return;
  if (!renderer || e.target !== renderer.domElement) return;
  const i = pickAt(e.clientX, e.clientY);
  if (i == null) return;
  if (state.turn == null) { notify('모두 뽑았어요! 🎄'); return; }
  if (state.log.some((x) => x.box === i)) { notify('이미 열린 칸이에요. 다른 칸을 골라 주세요'); return; }
  const n = state.turn;
  const m = openModal(`<h2>📮 사서함을 골랐어요</h2><p>${n}번 친구만 화면 앞에 있나요?</p>
    <div class="acts"><button class="btn subbtn" type="button" data-close>취소</button><button class="btn greenbtn" type="button" id="btnAlone">혼자 볼게요</button></div>`);
  m.querySelector('#btnAlone').addEventListener('click', () => { closeModal(); reveal(n, i); });
});

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function reveal(n, i) {
  if (busy) return; busy = true;
  const m = state.pairs[String(n)];
  // 먼저 저장 — 공개 도중 새로고침해도 다시 못 연다
  state.log.push({ n, box: i, at: new Date().toISOString() });
  state.queue = state.queue.filter((k) => k !== n); syncTurn(); save(state);
  window.__lastReveal = { n, m, box: i };
  if (cardNum) { cardG.remove(cardNum); cardNum.material.map.dispose(); }
  cardNum = labelPlane(String(m), { w: 2.4, h: 1.8, bg: null, fg: '#c94b3f', font: `900 560px ${FONT}`, px: 1024 }); cardNum.position.set(0, -0.05, 0.07); cardG.add(cardNum);
  $('envTitle').textContent = `${n}번 친구의 선물상자가 열렸어요!`;
  $('countNum').textContent = '3';
  addOpenedLook(i, n);
  show('reveal'); revealG.visible = true; setRevealCamera();
  revealG.children.forEach((o) => { const v = o.userData.video; if (v) { v.currentTime = 0; v.play().catch(() => {}); } }); // 축하 캐릭터는 처음부터
  // 상자가 올라오고(0~0.45초) → 뚜껑이 튀어 날아가고(0.35~0.85초) → 카드가 솟는다(0.45~1.0초)
  giftG.position.y = -3; lidH.position.copy(lidBase); lidH.rotation.set(0, 0, 0);
  cardG.visible = false; cardG.position.set(0, 0.8, 0.3); cardG.scale.setScalar(0.4); confG.position.y = 2;
  tween(450, (p) => { giftG.position.y = -3 + 3 * ease(p); });
  tween(500, (p) => { const q = ease(p); lidH.rotation.x = -0.9 * q; lidH.rotation.z = 0.7 * q; lidH.position.set(lidBase.x - 4.7 * q, lidBase.y + 1.7 * q + Math.sin(p * Math.PI) * 0.8, lidBase.z - 1.5 * q); }, 350);
  tween(550, (p) => { cardG.visible = true; cardG.position.y = 0.8 + 3.1 * easeBack(p); cardG.scale.setScalar(0.4 + 0.6 * ease(p)); }, 450);
  tween(3000, (p) => { confG.position.y = 2 - 3 * p; });
  await wait(1000); $('countNum').textContent = '2';
  await wait(1000); $('countNum').textContent = '1';
  await wait(1000);
  revealG.visible = false; window.__lastReveal = null;
  goBox(); busy = false;
}

/* ---------- 선생님 메뉴 ---------- */
// 배경 캐럴 — 브라우저가 소리를 막으므로 첫 클릭 때 켠다. 끄면 이 브라우저에 기억(We Wish You a Merry Christmas, FreePD CC0)
const carol = new Audio(ASSET('carol.mp3')); carol.loop = true; carol.volume = 0.35;
let musicOn = true; try { musicOn = localStorage.getItem('manito-music') !== 'off'; } catch {}
const musicLabel = () => { $('btnMusic').textContent = musicOn ? '🔊 캐럴' : '🔇 캐럴 꺼짐'; };
const playCarol = () => { if (musicOn) carol.play().catch(() => {}); };
musicLabel();
document.addEventListener('pointerdown', playCarol, { once: true });
$('btnMusic').addEventListener('click', (e) => {
  e.stopPropagation();
  musicOn = !musicOn;
  try { localStorage.setItem('manito-music', musicOn ? 'on' : 'off'); } catch {}
  if (musicOn) carol.play().catch(() => {}); else carol.pause();
  musicLabel();
});

$('btnTeacher').addEventListener('click', () => {
  const m = openModal(`<h2>🔒 선생님 메뉴</h2><p>선생님 암호 4자리를 입력해 주세요</p>
    <form id="pinForm"><input class="pinIn" id="pinIn" type="password" inputmode="numeric" maxlength="4" autocomplete="off" title="숫자 4자리">
    <div class="err" id="pinErr"></div>
    <div class="acts"><button class="btn subbtn" type="button" data-close>취소</button><button class="btn greenbtn" type="submit">열기</button></div></form>`);
  const inp = m.querySelector('#pinIn'); inp.focus();
  m.querySelector('#pinForm').addEventListener('submit', (e) => {
    e.preventDefault();
    if (inp.value.trim() !== state.pin) { m.querySelector('#pinErr').textContent = '암호가 맞지 않아요'; inp.select(); return; }
    teacherPanel();
  });
});
const hhmm = (iso) => { if (!iso) return ''; const d = new Date(iso); return isNaN(d) ? '' : `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
function resultTableHtml() {
  const list = nums();
  const per = Math.ceil(list.length / Math.min(3, Math.ceil(list.length / 14)));
  const chunks = [];
  for (let i = 0; i < list.length; i += per) chunks.push(list.slice(i, i + per));
  const cell = (n) => {
    const k = state.log.findIndex((e) => e.n === n); if (k < 0) return '';
    const t = hhmm(state.log[k].at);
    return `✓ ${k + 1}번째${t ? ' · ' + t : ''}`;
  };
  return `<div class="cols">${chunks.map((ch) => `<table class="tbl"><thead><tr><th>번호</th><th>마니또</th><th>뽑은 순서·시각</th></tr></thead><tbody>${ch.map((n) => `<tr><td>${n}번</td><td>${state.pairs[String(n)]}번</td><td>${cell(n)}</td></tr>`).join('')}</tbody></table>`).join('')}</div>`;
}
function teacherPanel() {
  const doneNums = state.log.map((e) => e.n).sort((a, b) => a - b);
  const opts = doneNums.map((n) => `<option value="${n}">${n}번</option>`).join('');
  const canSkip = state.queue.length > 1;
  const m = openModal(`<h2>${state.cls ? esc(state.cls) + ' ' : ''}마니또 전체 결과</h2>
    <div id="resTable">${resultTableHtml()}</div>
    <div class="tools">
      <button class="btn subbtn" type="button" id="tPrint">🖨 결과 인쇄</button>
      <select id="tReSel" ${opts ? '' : 'disabled'} title="${opts ? '' : '아직 뽑은 친구가 없어요'}">${opts || '<option>뽑은 친구 없음</option>'}</select>
      <button class="btn subbtn" type="button" id="tRe" ${opts ? '' : 'disabled title="아직 뽑은 친구가 없어요"'}>${opts ? doneNums[0] + '번 다시 뽑게 하기' : '다시 뽑게 하기'}</button>
      <button class="btn subbtn" type="button" id="tSkip" ${canSkip ? '' : 'disabled title="남은 차례가 1명 이하라 건너뛸 수 없어요"'}>${state.turn != null ? `차례 건너뛰기 (${state.turn}번 → 맨 뒤로)` : '차례 건너뛰기'}</button>
      <button class="btn subbtn" type="button" id="tReset">처음부터 다시 뽑기</button>
    </div>
    <div class="acts"><button class="btn greenbtn" type="button" data-close>닫기</button></div>`);
  m.querySelector('#tPrint').addEventListener('click', () => {
    $('printSheet').innerHTML = `<h1>${state.cls ? esc(state.cls) + ' ' : ''}마니또 결과</h1>${resultTableHtml()}`;
    window.print();
  });
  const sel = m.querySelector('#tReSel');
  sel.addEventListener('change', () => { m.querySelector('#tRe').textContent = `${sel.value}번 다시 뽑게 하기`; });
  m.querySelector('#tRe').addEventListener('click', () => {
    const n = Number(sel.value);
    const e = state.log.find((x) => x.n === n); if (!e) return;
    state.log = state.log.filter((x) => x.n !== n);
    state.queue = [n, ...state.queue.filter((k) => k !== n)]; syncTurn(); save(state);
    closeLook(e.box); updateProgress();
    notify(`${n}번 친구가 다시 뽑을 차례예요`);
    teacherPanel();
  });
  m.querySelector('#tSkip').addEventListener('click', () => {
    if (state.queue.length < 2) return;
    const n = state.queue.shift(); state.queue.push(n); syncTurn(); save(state);
    updateProgress();
    notify(`${n}번 차례를 맨 뒤로 미뤘어요 · 지금 차례 ${state.turn}번`);
    teacherPanel();
  });
  m.querySelector('#tReset').addEventListener('click', () => {
    const c = openModal(`<h2>처음부터 다시 뽑을까요?</h2><p>지금 뽑은 마니또가 모두 지워져요</p>
      <div class="acts"><button class="btn subbtn" type="button" id="cNo">취소</button><button class="btn main" style="width:auto;font-size:28px" type="button" id="cYes">다시 뽑기</button></div>`);
    c.querySelector('#cNo').addEventListener('click', teacherPanel);
    c.querySelector('#cYes').addEventListener('click', () => { clear(); state = null; closeModal(); goSetup(); notify('저장한 결과를 지웠어요'); });
  });
}

/* ---------- 시작 ---------- */
fit();
try { await Promise.all([document.fonts.load('100px Jua'), document.fonts.load(`900 100px ${FONT}`), document.fonts.load(`700 100px ${FONT}`), document.fonts.load(`800 100px ${FONT}`)]); } catch {}
await initScene();
if (state) { save(state); buildCabinet(nums().length, state.log); goBox(); } else goSetup();
window.__ready = true;
