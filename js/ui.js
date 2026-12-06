// 여러 화면이 같이 쓰는 작은 도구들
import * as db from './db.js';

export const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export const newId = () =>
  globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

export const ICON = {
  star: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.2l2.6 5.5 6 .8-4.4 4.2 1.1 6-5.3-2.9-5.3 2.9 1.1-6L3.4 9.5l6-.8z"/></svg>',
  back: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  left: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 6l-6 6 6 6" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  search: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M15.5 15.5L20 20" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>',
  plus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>',
  close: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>',
  transfer: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 4v13M4.5 13.5L8 17l3.5-3.5M16 20V7M12.5 10.5L16 7l3.5 3.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  edit: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16v4z" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/></svg>',
};

// 사진 Blob → 화면용 URL (같은 사진은 한 번만 만든다)
const urlCache = new Map();

export async function photoURL(id, kind) {
  const key = `${id}:${kind}`;
  if (urlCache.has(key)) return urlCache.get(key);
  const p = await db.getPhoto(id);
  const blob = p?.[kind] ?? p?.full;
  if (!blob) return '';
  const url = URL.createObjectURL(blob);
  urlCache.set(key, url);
  return url;
}

export function forgetPhoto(id) {
  for (const kind of ['thumb', 'full']) {
    const key = `${id}:${kind}`;
    if (urlCache.has(key)) {
      URL.revokeObjectURL(urlCache.get(key));
      urlCache.delete(key);
    }
  }
}

export function hydrateImages(root) {
  root.querySelectorAll('img[data-photo]').forEach(async (img) => {
    if (!img.dataset.photo) return;
    const url = await photoURL(img.dataset.photo, img.dataset.kind || 'thumb');
    if (url) img.src = url;
  });
}

// 범위 안에서 값의 위치를 보여 주는 눈금 (상세 화면과 입력 폼이 같이 쓴다)
export function scaleHTML(value, range) {
  const v = Number(value);
  if (Number.isNaN(v)) return '';
  const span = range.max - range.min;
  const pct = (x) => ((Math.min(range.max, Math.max(range.min, x)) - range.min) / span) * 100;
  const pos = pct(v);
  const zero = pct(0);
  const ticks = [];
  for (let t = range.min; t <= range.max; t++) ticks.push(`<span${t === 0 ? ' class="zero"' : ''}></span>`);
  return `<span class="scale" aria-hidden="true">
      <span class="ticks">${ticks.join('')}</span>
      <span class="fill" style="left:${Math.min(pos, zero)}%;width:${Math.abs(pos - zero)}%"></span>
      <span class="mark" style="left:${pos}%"></span>
    </span>`;
}

// 확인 창. 취소가 기본 포커스라서 실수로 눌러도 안전하다.
export function confirmDialog({ title, body = '', confirmLabel, danger = false }) {
  return new Promise((resolve) => {
    const d = document.createElement('dialog');
    d.className = 'dialog';
    d.innerHTML = `<h2>${esc(title)}</h2>
      ${body ? `<p>${esc(body)}</p>` : ''}
      <div class="dialog-actions">
        <button class="btn" value="cancel">취소</button>
        <button class="btn ${danger ? 'btn-danger' : 'btn-primary'}" value="ok">${esc(confirmLabel)}</button>
      </div>`;
    d.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (b) d.close(b.value);
    });
    d.addEventListener('close', () => {
      resolve(d.returnValue === 'ok');
      d.remove();
    });
    document.body.append(d);
    d.showModal();
  });
}
