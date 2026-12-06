import * as db from './db.js';
import { FILM_SIMS, simById, OPTIONS, NUMERIC, SPEC_GROUPS, fmtSigned } from './schema.js';
import { seedIfEmpty } from './seed.js';

const app = document.getElementById('app');

// ---------- 공용 ----------
const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const STATE_KEY = 'fuji-recipes:list-state';
const filters = { query: '', sim: '', tag: '', favOnly: false };
try {
  Object.assign(filters, JSON.parse(sessionStorage.getItem(STATE_KEY) || '{}'));
} catch {
  /* 저장된 필터 없음 */
}
const saveFilters = () => {
  try {
    sessionStorage.setItem(STATE_KEY, JSON.stringify(filters));
  } catch {
    /* 무시 */
  }
};

let recipes = [];
let listScroll = 0;

// 사진 Blob → 화면용 URL (같은 사진은 한 번만 만든다)
const urlCache = new Map();
async function photoURL(id, kind) {
  const key = `${id}:${kind}`;
  if (urlCache.has(key)) return urlCache.get(key);
  const p = await db.getPhoto(id);
  const blob = p?.[kind] ?? p?.full;
  if (!blob) return '';
  const url = URL.createObjectURL(blob);
  urlCache.set(key, url);
  return url;
}

function hydrateImages(root) {
  root.querySelectorAll('img[data-photo]').forEach(async (img) => {
    const url = await photoURL(img.dataset.photo, img.dataset.kind || 'thumb');
    if (url) img.src = url;
  });
}

const ICON = {
  star: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.2l2.6 5.5 6 .8-4.4 4.2 1.1 6-5.3-2.9-5.3 2.9 1.1-6L3.4 9.5l6-.8z"/></svg>',
  back: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  search: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M15.5 15.5L20 20" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>',
};

// ---------- 목록 ----------
function matches(r) {
  if (filters.favOnly && !r.favorite) return false;
  if (filters.sim && r.filmSim !== filters.sim) return false;
  if (filters.tag && !(r.tags || []).includes(filters.tag)) return false;
  const q = filters.query.trim().toLowerCase();
  if (q) {
    const hay = `${r.name} ${simById(r.filmSim).label}`.toLowerCase();
    if (!hay.includes(q)) return false;
  }
  return true;
}

function cardHTML(r) {
  const sim = simById(r.filmSim);
  const cover = r.photoIds?.[0];
  return `<li>
    <a class="card" href="#/r/${encodeURIComponent(r.id)}" style="--sim:${sim.color}">
      <span class="thumb">
        ${cover ? `<img data-photo="${esc(cover)}" alt="" loading="lazy">` : ''}
        ${r.favorite ? `<span class="fav-mark" aria-label="즐겨찾기">${ICON.star}</span>` : ''}
      </span>
      <span class="card-body">
        <span class="card-name">${esc(r.name)}</span>
        <span class="card-sim">${esc(sim.label)}</span>
      </span>
    </a>
  </li>`;
}

function renderGrid() {
  const grid = app.querySelector('.grid-wrap');
  const shown = recipes.filter(matches);
  const filtered = filters.query || filters.sim || filters.tag || filters.favOnly;
  app.querySelector('.count').textContent = filtered ? `${shown.length} / ${recipes.length}개` : `${recipes.length}개`;

  if (!recipes.length) {
    grid.innerHTML = `<div class="empty"><p>아직 저장한 레시피가 없어요.</p><p class="muted">레시피를 추가하면 여기에 사진과 함께 보여요.</p></div>`;
    return;
  }
  if (!shown.length) {
    grid.innerHTML = `<div class="empty"><p>조건에 맞는 레시피가 없어요.</p><button class="btn-plain" data-action="clear">필터 지우기</button></div>`;
    return;
  }
  grid.innerHTML = `<ul class="grid">${shown.map(cardHTML).join('')}</ul>`;
  hydrateImages(grid);
}

function renderFilterBar() {
  const usedSims = FILM_SIMS.filter((s) => recipes.some((r) => r.filmSim === s.id));
  const tags = [...new Set(recipes.flatMap((r) => r.tags || []))].sort((a, b) => a.localeCompare(b, 'ko'));
  const simSel = filters.sim ? simById(filters.sim) : null;

  return `<div class="chips" role="toolbar" aria-label="필터">
      <label class="chip chip-select${simSel ? ' on' : ''}" ${simSel ? `style="--sim:${simSel.color}"` : ''}>
        ${simSel ? '<i class="swatch"></i>' : ''}<span>${esc(simSel ? simSel.label : '모든 필름')}</span>
        <select data-filter="sim" aria-label="필름 시뮬레이션">
          <option value="">모든 필름</option>
          ${usedSims.map((s) => `<option value="${s.id}"${s.id === filters.sim ? ' selected' : ''}>${esc(s.label)}</option>`).join('')}
        </select>
      </label>
      <button class="chip chip-fav" data-filter="fav" aria-pressed="${filters.favOnly}">${ICON.star}즐겨찾기</button>
      ${tags.map((t) => `<button class="chip" data-filter="tag" data-tag="${esc(t)}" aria-pressed="${filters.tag === t}">${esc(t)}</button>`).join('')}
    </div>
    <label class="search">
      ${ICON.search}
      <input type="search" enterkeyhint="search" placeholder="이름이나 필름으로 찾기" value="${esc(filters.query)}" aria-label="레시피 검색">
    </label>`;
}

function bindList() {
  const dock = app.querySelector('.dock');
  dock.querySelector('input[type=search]').addEventListener('input', (e) => {
    filters.query = e.target.value;
    saveFilters();
    renderGrid();
  });
  dock.addEventListener('change', (e) => {
    if (e.target.matches('select[data-filter=sim]')) {
      filters.sim = e.target.value;
      refreshDock();
    }
  });
  dock.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-filter]');
    if (!b) return;
    if (b.dataset.filter === 'fav') filters.favOnly = !filters.favOnly;
    if (b.dataset.filter === 'tag') filters.tag = filters.tag === b.dataset.tag ? '' : b.dataset.tag;
    refreshDock();
  });
  app.querySelector('.grid-wrap').addEventListener('click', (e) => {
    if (e.target.closest('[data-action=clear]')) {
      Object.assign(filters, { query: '', sim: '', tag: '', favOnly: false });
      refreshDock();
    }
  });
}

// 필터 칩만 다시 그리고 입력창 포커스는 유지
function refreshDock() {
  saveFilters();
  const dock = app.querySelector('.dock');
  const chipsScroll = dock.querySelector('.chips')?.scrollLeft ?? 0;
  const tmp = document.createElement('div');
  tmp.innerHTML = renderFilterBar();
  dock.querySelector('.chips').replaceWith(tmp.querySelector('.chips'));
  dock.querySelector('.chips').scrollLeft = chipsScroll;
  dock.querySelector('input[type=search]').value = filters.query;
  renderGrid();
}

async function showList() {
  recipes = (await db.getAllRecipes()).sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0));
  document.title = '필름 레시피';
  app.innerHTML = `<main class="list">
      <header class="list-head">
        <h1>필름 레시피</h1>
        <p class="count"></p>
      </header>
      <div class="grid-wrap"></div>
    </main>
    <nav class="dock">${renderFilterBar()}</nav>`;
  bindList();
  renderGrid();
  window.scrollTo(0, listScroll);
}

// ---------- 상세 ----------
function scaleHTML(value, range) {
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

function specRow(row, settings) {
  const v = settings?.[row.key];
  if (row.kind === 'num') {
    return `<div class="spec">
        <dt>${row.label}</dt><dd class="val">${fmtSigned(v)}</dd>
        ${scaleHTML(v, NUMERIC[row.key])}
      </div>`;
  }
  if (row.kind === 'wb') {
    const wb = v || {};
    const mode = wb.mode === 'kelvin' && wb.kelvin ? `${wb.kelvin}K` : OPTIONS.wb[wb.mode] || '—';
    return `<div class="spec">
        <dt>${row.label}</dt><dd class="val val-text">${esc(mode)}</dd>
      </div>
      <div class="spec spec-sub">
        <dt>시프트 빨강</dt><dd class="val">${fmtSigned(wb.r ?? 0)}</dd>${scaleHTML(wb.r ?? 0, NUMERIC.wbShift)}
      </div>
      <div class="spec spec-sub">
        <dt>시프트 파랑</dt><dd class="val">${fmtSigned(wb.b ?? 0)}</dd>${scaleHTML(wb.b ?? 0, NUMERIC.wbShift)}
      </div>`;
  }
  const text = row.kind === 'opt' ? OPTIONS[row.options][v] : v;
  return `<div class="spec"><dt>${row.label}</dt><dd class="val val-text">${esc(text || '—')}</dd></div>`;
}

function safeURL(u) {
  try {
    const url = new URL(u);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : '';
  } catch {
    return '';
  }
}

function sourceHTML(src) {
  if (!src?.text && !src?.url) return '';
  const href = safeURL(src.url);
  return `<section class="group">
      <h2>출처</h2>
      <div class="note">
        ${src.text ? `<p>${esc(src.text)}</p>` : ''}
        ${href ? `<a href="${esc(href)}" target="_blank" rel="noopener noreferrer">${esc(src.url)}</a>` : ''}
      </div>
    </section>`;
}

async function showDetail(id) {
  const r = await db.getRecipe(id);
  if (!r) {
    app.innerHTML = `<main class="list"><div class="empty"><p>레시피를 찾을 수 없어요.</p><a class="btn-plain" href="#/">목록으로</a></div></main>`;
    return;
  }
  const sim = simById(r.filmSim);
  const photos = r.photoIds || [];
  document.title = `${r.name} · 필름 레시피`;

  app.innerHTML = `<article class="detail" style="--sim:${sim.color}">
      <div class="gallery">
        ${
          photos.length
            ? `<div class="strip" tabindex="0" aria-label="예시 사진, 옆으로 넘기기">
                ${photos.map((p, i) => `<button class="shot" data-index="${i}" aria-label="사진 ${i + 1} 크게 보기"><img data-photo="${esc(p)}" data-kind="full" alt=""></button>`).join('')}
              </div>
              ${photos.length > 1 ? `<span class="counter" aria-live="polite">1 / ${photos.length}</span>` : ''}`
            : `<div class="no-photo">예시 사진 없음</div>`
        }
      </div>
      <div class="info">
        <h1>${esc(r.name)}</h1>
        <p class="sim-badge"><i class="swatch"></i>${esc(sim.label)}</p>
        ${r.tags?.length ? `<ul class="tags">${r.tags.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}
        ${SPEC_GROUPS.map(
          (g) => `<section class="group"><h2>${g.title}</h2><dl class="specs">${g.rows.map((row) => specRow(row, r.settings)).join('')}</dl></section>`
        ).join('')}
        ${r.memo ? `<section class="group"><h2>메모</h2><div class="note"><p>${esc(r.memo)}</p></div></section>` : ''}
        ${sourceHTML(r.source)}
        ${r.sample ? `<p class="sample-note">처음 열었을 때 넣어 둔 예시 레시피예요. 사진은 색감을 보여 주는 그림이에요.</p>` : ''}
      </div>
    </article>
    <nav class="bar">
      <a class="btn" href="#/">${ICON.back}목록</a>
      <button class="btn btn-fav" aria-pressed="${!!r.favorite}">${ICON.star}<span>${r.favorite ? '즐겨찾기됨' : '즐겨찾기'}</span></button>
    </nav>`;

  window.scrollTo(0, 0);
  hydrateImages(app);

  const strip = app.querySelector('.strip');
  const counter = app.querySelector('.counter');
  if (strip && counter) {
    strip.addEventListener('scroll', () => {
      const i = Math.round(strip.scrollLeft / strip.clientWidth);
      counter.textContent = `${i + 1} / ${photos.length}`;
    }, { passive: true });
  }
  strip?.addEventListener('click', (e) => {
    const shot = e.target.closest('.shot');
    if (shot) openViewer(photos, Number(shot.dataset.index));
  });

  app.querySelector('.btn-fav').addEventListener('click', async (e) => {
    r.favorite = !r.favorite;
    await db.putRecipe(r);
    const b = e.currentTarget;
    b.setAttribute('aria-pressed', r.favorite);
    b.querySelector('span').textContent = r.favorite ? '즐겨찾기됨' : '즐겨찾기';
  });
}

// 사진 크게 보기
function openViewer(photos, start) {
  const prevFocus = document.activeElement;
  const v = document.createElement('div');
  v.className = 'viewer';
  v.setAttribute('role', 'dialog');
  v.setAttribute('aria-modal', 'true');
  v.setAttribute('aria-label', '사진 크게 보기');
  v.innerHTML = `<div class="viewer-strip">${photos.map((p) => `<div class="viewer-item"><img data-photo="${esc(p)}" data-kind="full" alt=""></div>`).join('')}</div>
    <button class="btn viewer-close">닫기</button>`;
  document.body.append(v);
  document.body.classList.add('locked');
  hydrateImages(v);
  const s = v.querySelector('.viewer-strip');
  requestAnimationFrame(() => (s.scrollLeft = start * s.clientWidth));
  const close = () => {
    v.remove();
    document.body.classList.remove('locked');
    document.removeEventListener('keydown', onKey);
    window.removeEventListener('hashchange', close);
    prevFocus?.focus();
  };
  const onKey = (e) => e.key === 'Escape' && close();
  v.querySelector('.viewer-close').addEventListener('click', close);
  v.querySelector('.viewer-close').focus();
  document.addEventListener('keydown', onKey);
  window.addEventListener('hashchange', close);
}

// ---------- 라우터 ----------
function route() {
  const m = location.hash.match(/^#\/r\/(.+)$/);
  if (m) {
    if (app.querySelector('.list')) listScroll = window.scrollY;
    showDetail(decodeURIComponent(m[1]));
  } else {
    showList();
  }
}

async function start() {
  db.requestPersistence();
  try {
    await seedIfEmpty();
  } catch (err) {
    console.error('예시 데이터를 넣지 못했습니다', err);
  }
  window.addEventListener('hashchange', route);
  route();

  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('./sw.js').catch((err) => console.warn('오프라인 기능을 켜지 못했습니다', err));
  }
}

start();
