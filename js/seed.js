// 처음 실행할 때 넣는 예시 레시피. 사진은 캔버스로 그린 자리표시 이미지다.
import * as db from './db.js';
import { simById } from './schema.js';

const SEED_FLAG = 'fuji-recipes:seeded';

const SAMPLES = [
  {
    name: '늦은 오후 골목',
    filmSim: 'classic-chrome',
    tags: ['거리', '풍경'],
    favorite: true,
    settings: {
      grain: 'weak-small', colorChrome: 'strong', colorChromeFxBlue: 'weak',
      wb: { mode: 'daylight', r: 2, b: -5 }, dr: 'DR400',
      highlight: -1, shadow: 1.5, color: -2, sharpness: -2, noiseReduction: -4, clarity: 0,
      iso: '오토, 최대 6400', exposure: '+1/3 ~ +2/3',
    },
    memo: '역광일 때 노출 +1까지 올려도 하이라이트가 잘 버틴다.',
    source: { text: '예시 데이터', url: '' },
    palette: { sky: ['#E9C98F', '#9DB3B8'], ground: ['#6E6A5C', '#3D3B35'], sun: '#FFE7B0' },
  },
  {
    name: '따뜻한 인물',
    filmSim: 'nostalgic-neg',
    tags: ['인물'],
    favorite: false,
    settings: {
      grain: 'weak-large', colorChrome: 'weak', colorChromeFxBlue: 'off',
      wb: { mode: 'auto-ambience', r: 1, b: -3 }, dr: 'DR200',
      highlight: -1.5, shadow: 0, color: 1, sharpness: -3, noiseReduction: -4, clarity: -2,
      iso: '오토, 최대 3200', exposure: '+2/3',
    },
    memo: '피부 톤이 붉어지면 화이트밸런스 빨강을 0으로.',
    source: { text: '예시 데이터', url: '' },
    palette: { sky: ['#F2B88B', '#D98C6A'], ground: ['#8A5A44', '#4A2F25'], sun: '#FFD9A8' },
  },
  {
    name: '맑은 날 바다',
    filmSim: 'velvia',
    tags: ['풍경', '여행'],
    favorite: true,
    settings: {
      grain: 'off', colorChrome: 'strong', colorChromeFxBlue: 'strong',
      wb: { mode: 'auto', r: 0, b: 0 }, dr: 'DR100',
      highlight: 0, shadow: 1, color: 2, sharpness: 1, noiseReduction: -2, clarity: 2,
      iso: 'ISO 160 ~ 800', exposure: '−1/3',
    },
    memo: '하늘이 진하게 나오니 노출은 살짝 내리기.',
    source: { text: '예시 데이터', url: '' },
    palette: { sky: ['#5DA8E0', '#B9E2F2'], ground: ['#1F6E9A', '#0E3B5C'], sun: '#FFFFFF' },
  },
  {
    name: '비 오는 밤거리',
    filmSim: 'eterna',
    tags: ['야경', '거리'],
    favorite: false,
    settings: {
      grain: 'strong-small', colorChrome: 'off', colorChromeFxBlue: 'weak',
      wb: { mode: 'kelvin', kelvin: 4200, r: -1, b: 2 }, dr: 'DR400',
      highlight: -2, shadow: -1, color: -1, sharpness: -1, noiseReduction: -3, clarity: -1,
      iso: '오토, 최대 12800', exposure: '0',
    },
    memo: '네온 간판이 많을 때 좋다. 셔터 속도 1/60 이상 유지.',
    source: { text: '예시 데이터', url: '' },
    palette: { sky: ['#1C2333', '#3B3550'], ground: ['#2B2F3D', '#11131A'], sun: '#F06C9B' },
  },
  {
    name: '흑백 스냅',
    filmSim: 'acros-r',
    tags: ['거리', '흑백'],
    favorite: false,
    settings: {
      grain: 'strong-large', colorChrome: 'off', colorChromeFxBlue: 'off',
      wb: { mode: 'auto', r: 0, b: 0 }, dr: 'DR200',
      highlight: 1, shadow: 2.5, color: 0, sharpness: 0, noiseReduction: -4, clarity: 3,
      iso: '오토, 최대 6400', exposure: '−2/3',
    },
    memo: '그림자를 진하게. 정오의 강한 햇빛에서 쓰기 좋다.',
    source: { text: '예시 데이터', url: '' },
    palette: { sky: ['#C9C9C9', '#8E8E8E'], ground: ['#4A4A4A', '#1E1E1E'], sun: '#FFFFFF' },
  },
  {
    name: '초록 산책길',
    filmSim: 'reala-ace',
    tags: ['풍경', '일상'],
    favorite: false,
    settings: {
      grain: 'weak-small', colorChrome: 'weak', colorChromeFxBlue: 'weak',
      wb: { mode: 'shade', r: -1, b: -2 }, dr: 'auto',
      highlight: -0.5, shadow: 0.5, color: 1, sharpness: -1, noiseReduction: -3, clarity: 1,
      iso: '오토, 최대 3200', exposure: '+1/3',
    },
    memo: '',
    source: { text: '예시 데이터', url: '' },
    palette: { sky: ['#D5E6C3', '#9CC59A'], ground: ['#4E7A45', '#24401F'], sun: '#FBFFE8' },
  },
];

// 같은 결과를 내는 간단한 난수
function mulberry32(seed) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const ch = (v) => Math.max(0, Math.min(255, Math.round(v * f)));
  return `rgb(${ch(n >> 16)},${ch((n >> 8) & 255)},${ch(n & 255)})`;
}

function drawScene(w, h, palette, rand, mono) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');

  const horizon = h * (0.5 + rand() * 0.15);
  const sky = g.createLinearGradient(0, 0, 0, horizon);
  sky.addColorStop(0, palette.sky[1]);
  sky.addColorStop(1, palette.sky[0]);
  g.fillStyle = sky;
  g.fillRect(0, 0, w, h);

  // 해 또는 빛
  const sx = w * (0.2 + rand() * 0.6);
  const sy = horizon - h * (0.08 + rand() * 0.2);
  const sr = w * (0.06 + rand() * 0.06);
  const glow = g.createRadialGradient(sx, sy, 0, sx, sy, sr * 4);
  glow.addColorStop(0, palette.sun);
  glow.addColorStop(0.25, palette.sun + 'AA');
  glow.addColorStop(1, palette.sun + '00');
  g.fillStyle = glow;
  g.fillRect(0, 0, w, h);

  // 겹쳐진 능선 세 겹
  for (let layer = 0; layer < 3; layer++) {
    const base = horizon + layer * h * 0.12;
    const amp = h * (0.05 + rand() * 0.06);
    g.beginPath();
    g.moveTo(0, h);
    for (let x = 0; x <= w; x += w / 24) {
      const y = base - amp * Math.sin(x / w * Math.PI * (1 + rand() * 2) + layer * 2) - rand() * amp * 0.3;
      g.lineTo(x, y);
    }
    g.lineTo(w, h);
    g.closePath();
    g.fillStyle = shade(palette.ground[layer === 2 ? 1 : 0], 1 - layer * 0.18);
    g.fill();
  }

  // 그레인과 흑백 변환
  const img = g.getImageData(0, 0, w, h);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (rand() - 0.5) * 22;
    let r = d[i] + n;
    let gg = d[i + 1] + n;
    let b = d[i + 2] + n;
    if (mono) r = gg = b = 0.3 * r + 0.59 * gg + 0.11 * b;
    d[i] = r;
    d[i + 1] = gg;
    d[i + 2] = b;
  }
  g.putImageData(img, 0, 0);
  return c;
}

const toBlob = (canvas, q) => new Promise((res) => canvas.toBlob(res, 'image/jpeg', q));

async function makePhoto(recipeId, index, palette, mono, seed) {
  const rand = mulberry32(seed);
  const full = drawScene(960, 1200, palette, rand, mono);
  const thumb = document.createElement('canvas');
  thumb.width = 400;
  thumb.height = 500;
  thumb.getContext('2d').drawImage(full, 0, 0, 400, 500);
  const photo = {
    id: `${recipeId}-p${index}`,
    recipeId,
    full: await toBlob(full, 0.86),
    thumb: await toBlob(thumb, 0.8),
  };
  await db.putPhoto(photo);
  return photo.id;
}

export async function seedIfEmpty() {
  let flagged = false;
  try {
    flagged = localStorage.getItem(SEED_FLAG) === '1';
  } catch {
    /* 저장소 접근 불가 */
  }
  if (flagged || (await db.countRecipes()) > 0) return false;

  const now = Date.now();
  for (const [i, s] of SAMPLES.entries()) {
    const id = `sample-${i + 1}`;
    const mono = simById(s.filmSim).mono;
    const photoIds = [];
    for (let p = 0; p < 3; p++) {
      photoIds.push(await makePhoto(id, p, s.palette, mono, (i + 1) * 101 + p * 7));
    }
    const { palette, ...rest } = s;
    await db.putRecipe({
      ...rest,
      id,
      sample: true,
      photoIds,
      createdAt: now - i * 60000,
      updatedAt: now - i * 60000,
    });
  }
  try {
    localStorage.setItem(SEED_FLAG, '1');
  } catch {
    /* 저장소 접근 불가 */
  }
  return true;
}
