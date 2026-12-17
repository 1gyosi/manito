// 산타 우체국 — 마니또 뽑기 공용 저장·뽑기 (이 브라우저 안에서만, 서버 없음)
export const KEY = 'manito-santa-post-v1';
// 저장 모양: { cls:'3-2', count:30, skip:[7], pin:'1234', pairs:{ '1':17, ... }, queue:[남은 차례], turn:3, log:[{ n:1, box:4, at:'ISO' }], createdAt:'ISO' }
export function load() { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } }
export function save(s) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch {} }
export function clear() { try { localStorage.removeItem(KEY); } catch {} }

function randInt(n) {
  try { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] % n; } catch { return Math.floor(Math.random() * n); }
}
// 섞어서 한 바퀴로 잇는다: 섞은 순서에서 각자 다음 사람이 마니또, 마지막은 첫 사람 → 자기 자신은 걸리지 않음
export function draw(nums) {
  const a = [...nums];
  for (let i = a.length - 1; i > 0; i--) { const j = randInt(i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  const pairs = {};
  a.forEach((n, i) => { pairs[String(n)] = a[(i + 1) % a.length]; });
  return pairs;
}
