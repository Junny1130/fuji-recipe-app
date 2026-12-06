// 인스타그램 게시물 캡처에서 사진 부분을 잘라 내고, 글자를 읽는다.
// 글자 인식(Tesseract.js)은 처음 쓸 때만 내려받고, 모든 처리는 기기 안에서 한다.
import { decode, encodePhoto, sizeOf } from './images.js';

// ---------- 사진 부분 찾기 ----------
// 캡처 화면은 앱 바탕색(흰색·검은색) 위에 글자와 사진이 놓여 있다.
// 가로줄마다 바탕색과 다른 점이 얼마나 많은지 세면, 사진 줄은 거의 꽉 차고 글자 줄은 듬성듬성하다.
const SAMPLE_W = 360;
const DIFF = 14; // 바탕색과 이만큼 달라야 '다른 점'
const FULL_ROW = 0.6; // 한 줄의 60% 이상이 다른 점이면 사진 줄

export function findPhotoRect(src) {
  const { w, h } = sizeOf(src);
  const sw = Math.min(SAMPLE_W, w);
  const sh = Math.max(1, Math.round((h * sw) / w));
  const c = document.createElement('canvas');
  c.width = sw;
  c.height = sh;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.imageSmoothingEnabled = false; // 글자가 번져 사진처럼 보이지 않게 점을 그대로 뽑는다
  g.drawImage(src, 0, 0, sw, sh);
  const px = g.getImageData(0, 0, sw, sh).data;

  // 바탕색: 왼쪽·오른쪽 가장자리에서 가장 많이 나오는 색
  const counts = new Map();
  for (let y = 0; y < sh; y++) {
    for (const x of [0, 1, 2, sw - 3, sw - 2, sw - 1]) {
      const i = (y * sw + x) * 4;
      const key = ((px[i] >> 3) << 10) | ((px[i + 1] >> 3) << 5) | (px[i + 2] >> 3);
      counts.set(key, (counts.get(key) || 0) + 1);
    }
  }
  const bgKey = [...counts].sort((a, b) => b[1] - a[1])[0][0];
  const bg = [((bgKey >> 10) & 31) * 8 + 4, ((bgKey >> 5) & 31) * 8 + 4, (bgKey & 31) * 8 + 4];
  const differs = (i) =>
    Math.abs(px[i] - bg[0]) > DIFF || Math.abs(px[i + 1] - bg[1]) > DIFF || Math.abs(px[i + 2] - bg[2]) > DIFF;

  const rowFull = new Array(sh);
  for (let y = 0; y < sh; y++) {
    let n = 0;
    for (let x = 0; x < sw; x++) if (differs((y * sw + x) * 4)) n++;
    rowFull[y] = n / sw >= FULL_ROW;
  }

  // 사진 줄이 이어진 가장 긴 구간 (하늘처럼 밝은 몇 줄이 끊겨도 이어 본다)
  const gap = Math.max(2, Math.round(sh * 0.012));
  let best = null;
  let start = -1;
  let lastFull = -1;
  for (let y = 0; y <= sh; y++) {
    const full = y < sh && rowFull[y];
    if (full) {
      if (start < 0 || y - lastFull > gap) {
        if (start >= 0 && (!best || lastFull - start > best.y1 - best.y0)) best = { y0: start, y1: lastFull };
        start = y;
      }
      lastFull = y;
    }
  }
  if (start >= 0 && (!best || lastFull - start > best.y1 - best.y0)) best = { y0: start, y1: lastFull };
  if (!best) return null;
  const runH = best.y1 - best.y0 + 1;
  if (runH < sw * 0.35) return null; // 사진이라기엔 너무 낮다 (글자만 있는 캡처)

  // 같은 구간에서 세로줄도 세어 좌우 여백을 잘라 낸다 (아이패드 캡처 등)
  let x0 = 0;
  let x1 = sw - 1;
  const colFull = (x) => {
    let n = 0;
    for (let y = best.y0; y <= best.y1; y++) if (differs((y * sw + x) * 4)) n++;
    return n / runH >= FULL_ROW;
  };
  while (x0 < x1 && !colFull(x0)) x0++;
  while (x1 > x0 && !colFull(x1)) x1--;
  const pw = x1 - x0 + 1;
  if (pw < sw * 0.3) return null;

  // 하얀 하늘처럼 바탕색과 같은 부분이 사진 끝에 있으면 잘려 나간다.
  // 위아래로 텅 빈 줄이 이어지면, 인스타 사진 비율(4:5, 1:1, 1.91:1 등)에 맞을 때까지 넓힌다
  // '텅 빈 줄' = 바탕색과 크게 다른 점(글자·아이콘)이 없는 줄. 바탕색에 가까운 밝은 하늘은 통과한다
  const blank = (y) => {
    let n = 0;
    for (let x = x0; x <= x1; x++) {
      const i = (y * sw + x) * 4;
      if (Math.abs(px[i] - bg[0]) > 40 || Math.abs(px[i + 1] - bg[1]) > 40 || Math.abs(px[i + 2] - bg[2]) > 40) n++;
    }
    return n <= pw * 0.01;
  };
  let up = 0;
  while (best.y0 - up - 1 >= 0 && blank(best.y0 - up - 1)) up++;
  let down = 0;
  while (best.y1 + down + 1 < sh && blank(best.y1 + down + 1)) down++;
  const tol = 2;
  const ratios = [1.25, 1, 4 / 3, 0.75, 2 / 3, 0.5625, 0.5236];
  const fits = ratios.some((r) => Math.abs(pw * r - (best.y1 - best.y0 + 1)) <= tol);
  if (!fits) {
    const target = ratios
      .map((r) => Math.round(pw * r))
      .filter((hh) => hh > best.y1 - best.y0 + 1 && hh <= best.y1 - best.y0 + 1 + up + down + tol)
      .sort((a, b) => b - a)[0]; // 빈 줄 안에 들어가는 가장 큰 비율 (빈 줄은 머리글·아이콘에서 멈춘다)
    if (target) {
      const extra = target - (best.y1 - best.y0 + 1);
      const takeUp = Math.min(up, extra);
      const takeDown = Math.min(down, extra - takeUp);
      best.y0 -= takeUp;
      best.y1 += takeDown;
    }
  }

  // 원본 크기로 되돌리고, 경계에 바탕색이 끼지 않게 한 점씩 안으로
  const k = w / sw;
  const inset = 1;
  const rx0 = Math.round((x0 + (x0 > 0 ? inset : 0)) * k);
  const rx1 = Math.round((x1 + 1 - (x1 < sw - 1 ? inset : 0)) * k);
  const ry0 = Math.round((best.y0 + (best.y0 > 0 ? inset : 0)) * k);
  const ry1 = Math.round((best.y1 + 1 - (best.y1 < sh - 1 ? inset : 0)) * k);
  return { x: rx0, y: ry0, w: Math.max(1, rx1 - rx0), h: Math.max(1, ry1 - ry0) };
}

// ---------- 글자 인식 ----------
const TESS = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist';
const CORE = 'https://cdn.jsdelivr.net/npm/tesseract.js-core@5.1.1';

let scriptPromise = null;
function loadTesseract() {
  if (window.Tesseract) return Promise.resolve(window.Tesseract);
  scriptPromise ??= new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = `${TESS}/tesseract.min.js`;
    s.onload = () => resolve(window.Tesseract);
    s.onerror = () => {
      scriptPromise = null;
      s.remove();
      reject(new Error('ocr-load'));
    };
    document.head.append(s);
  });
  return scriptPromise;
}

const STATUS_TEXT = {
  'loading tesseract core': '글자 인식 도구 준비 중',
  'loading language traineddata': '글자 인식 데이터 받는 중 (처음 한 번)',
  'initializing api': '글자 인식 준비 중',
  'recognizing text': '글자 읽는 중',
};

/**
 * 캡처 여러 장을 처리한다.
 * @param {File[]} files
 * @param {(msg: string) => void} onProgress
 * @returns {Promise<{ photos: {full: Blob, thumb: Blob}[], text: string, failed: number }>}
 */
export async function readScreenshots(files, onProgress) {
  const photos = [];
  const sources = [];
  let failed = 0;

  // 1) 사진 부분 잘라 내기 (빠름)
  for (const [i, file] of files.entries()) {
    onProgress(`캡처 정리 중… (${i + 1}/${files.length})`);
    try {
      const src = await decode(file);
      try {
        const rect = findPhotoRect(src);
        if (rect) photos.push(await encodePhoto(src, rect));
      } finally {
        src.close?.();
      }
      sources.push(file);
    } catch (err) {
      console.warn(err);
      failed++;
    }
  }
  if (!sources.length) return { photos, text: '', failed };

  // 2) 글자 읽기 (처음엔 데이터를 받느라 오래 걸린다)
  onProgress('글자 인식 도구 불러오는 중…');
  const Tesseract = await loadTesseract();
  let current = 0;
  const worker = await Tesseract.createWorker(['eng', 'kor'], 1, {
    workerPath: `${TESS}/worker.min.js`,
    corePath: CORE,
    logger: (m) => {
      const label = STATUS_TEXT[m.status];
      if (!label) return;
      const pct = m.progress > 0 && m.progress < 1 ? ` ${Math.round(m.progress * 100)}%` : '';
      const n = m.status === 'recognizing text' && sources.length > 1 ? ` (${current + 1}/${sources.length})` : '';
      onProgress(`${label}${n}…${pct}`);
    },
  });
  const texts = [];
  try {
    for (const [i, file] of sources.entries()) {
      current = i;
      const { data } = await worker.recognize(file);
      texts.push(data.text);
    }
  } finally {
    await worker.terminate();
  }
  return { photos, text: texts.join('\n'), failed };
}
