import * as db from './db.js';
import { FILM_SIMS, simById, OPTIONS, fmtSigned, slotLabel, byCameraOrder } from './schema.js';
import { seedIfEmpty } from './seed.js';
import { esc, ICON, hydrateImages, forgetPhoto, scaleHTML, confirmDialog } from './ui.js';
import { showForm } from './form.js';
import { showDataPage } from './backup.js';
import { SETTING_ICONS } from './icons.js';

const app = document.getElementById('app');

const STATE_KEY = 'fuji-recipes:list-state';
const filters = { query: '', sim: '', tag: '', favOnly: false, camOnly: false };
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
let lastRoute = ''; // 바로 전 화면 (폼의 취소 동작에 쓴다)

// ---------- 목록 ----------
function matches(r) {
  if (filters.favOnly && !r.favorite) return false;
  if (filters.camOnly && !r.cameraSlot) return false;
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
        <span class="sim-pill"><i class="swatch"></i>${esc(sim.label)}</span>
        ${r.cameraSlot ? `<span class="slot-badge" aria-label="카메라 ${slotLabel(r.cameraSlot)}">${slotLabel(r.cameraSlot)}</span>` : ''}
      </span>
      <span class="card-body">
        <span class="card-name">${esc(r.name)}</span>
        <span class="card-meta">
          ${(r.tags || []).slice(0, 2).map((t) => `<span class="mini-pill">${esc(t)}</span>`).join('')}
          ${r.favorite ? `<span class="fav-mark" aria-label="즐겨찾기">${ICON.star}</span>` : ''}
        </span>
      </span>
    </a>
  </li>`;
}

function renderGrid() {
  const grid = app.querySelector('.grid-wrap');
  const shown = recipes.filter(matches);
  const filtered = filters.query || filters.sim || filters.tag || filters.favOnly || filters.camOnly;
  app.querySelector('.count').textContent = filtered ? `${shown.length} / ${recipes.length}개` : `${recipes.length}개`;

  if (!recipes.length) {
    grid.innerHTML = `<div class="empty"><p>아직 저장한 레시피가 없어요.</p><p class="muted">인스타그램에서 본 레시피를 사진과 함께 모아 두세요.</p><a class="btn-plain" href="#/new">첫 레시피 추가</a></div>`;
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
      ${recipes.some((r) => r.cameraSlot) ? `<button class="chip" data-filter="cam" aria-pressed="${filters.camOnly}">카메라 C1~C7</button>` : ''}
      <button class="chip chip-fav" data-filter="fav" aria-pressed="${filters.favOnly}">${ICON.star}즐겨찾기</button>
      ${tags.map((t) => `<button class="chip" data-filter="tag" data-tag="${esc(t)}" aria-pressed="${filters.tag === t}">${esc(t)}</button>`).join('')}
    </div>
    <div class="search-row">
      <label class="search">
        ${ICON.search}
        <input type="search" enterkeyhint="search" placeholder="이름이나 필름으로 찾기" value="${esc(filters.query)}" aria-label="레시피 검색">
      </label>
      <a class="btn-add" href="#/new" aria-label="레시피 추가">${ICON.plus}</a>
    </div>`;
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
    if (b.dataset.filter === 'cam') filters.camOnly = !filters.camOnly;
    if (b.dataset.filter === 'tag') filters.tag = filters.tag === b.dataset.tag ? '' : b.dataset.tag;
    refreshDock();
  });
  app.querySelector('.grid-wrap').addEventListener('click', (e) => {
    if (e.target.closest('[data-action=clear]')) {
      Object.assign(filters, { query: '', sim: '', tag: '', favOnly: false, camOnly: false });
      refreshDock();
    }
  });
  app.querySelector('[data-action=clear-samples]')?.addEventListener('click', clearSamples);
}

async function clearSamples() {
  const samples = recipes.filter((r) => r.sample);
  const ok = await confirmDialog({
    title: `예시 레시피 ${samples.length}개를 삭제할까요?`,
    body: '직접 추가하거나 고친 레시피는 그대로 남아요.',
    confirmLabel: '예시 삭제',
    danger: true,
  });
  if (!ok) return;
  await db.deleteRecipes(samples.map((r) => r.id));
  samples.forEach((r) => (r.photoIds || []).forEach(forgetPhoto));
  Object.assign(filters, { sim: '', tag: '' });
  saveFilters();
  showList();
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
  recipes = (await db.getAllRecipes()).sort(byCameraOrder);
  if (!recipes.some((r) => r.cameraSlot)) filters.camOnly = false;
  document.title = '필름 레시피';
  app.innerHTML = `<main class="list">
      <header class="list-head">
        <div class="list-title">
          <h1>필름 레시피</h1>
          <p class="count"></p>
        </div>
        <a class="head-btn" href="#/data" aria-label="백업과 옮기기">${ICON.transfer}</a>
      </header>
      <p class="list-sub">X-T30 III에서 쓰는 내 레시피 모음</p>
      ${
        recipes.some((r) => r.sample)
          ? `<div class="sample-banner">
              <p>둘러보기용 예시 레시피가 들어 있어요.</p>
              <button class="btn-plain" data-action="clear-samples">예시 삭제</button>
            </div>`
          : ''
      }
      <div class="grid-wrap"></div>
    </main>
    <nav class="dock">${renderFilterBar()}</nav>`;
  bindList();
  renderGrid();
  window.scrollTo(0, listScroll);
}

// ---------- 상세 ----------
// 설정 하나 = 아이콘 상자 + 라벨 + 굵은 값
function tileHTML(icon, label, value, tint = '') {
  return `<li class="stile">
      <span class="sicon${tint ? ` sicon-${tint}` : ''}">${icon}</span>
      <span class="stext"><span class="slabel">${label}</span><strong class="sval">${esc(value)}</strong></span>
    </li>`;
}

// 카메라 Q 메뉴 순서에 맞춰 짝수 개로 나열 (2열에 빈칸이 없도록)
function settingTiles(r) {
  const s = r.settings || {};
  const wb = s.wb || {};
  const opt = (group, v) => OPTIONS[group][v] || '—';
  const wbMode = wb.mode === 'kelvin' && wb.kelvin ? `${wb.kelvin}K` : OPTIONS.wb[wb.mode] || '—';
  const I = SETTING_ICONS;
  return [
    tileHTML(I.filmSim, '필름 시뮬레이션', simById(r.filmSim).label),
    tileHTML(I.dr, '다이나믹 레인지', opt('dr', s.dr)),
    tileHTML(I.wb, '화이트밸런스', wbMode),
    tileHTML(I.grain, '그레인', opt('grain', s.grain)),
    tileHTML('R', '시프트 빨강', fmtSigned(wb.r ?? 0), 'r'),
    tileHTML('B', '시프트 파랑', fmtSigned(wb.b ?? 0), 'b'),
    tileHTML(I.colorChrome, '컬러 크롬', opt('effect', s.colorChrome)),
    tileHTML(I.colorChromeFxBlue, '컬러 크롬 FX 블루', opt('effect', s.colorChromeFxBlue)),
    tileHTML(I.highlight, '하이라이트 톤', fmtSigned(s.highlight)),
    tileHTML(I.shadow, '섀도우 톤', fmtSigned(s.shadow)),
    tileHTML(I.color, '컬러', fmtSigned(s.color)),
    tileHTML(I.sharpness, '샤프니스', fmtSigned(s.sharpness)),
    tileHTML(I.noiseReduction, '노이즈 감소', fmtSigned(s.noiseReduction)),
    tileHTML(I.clarity, '클래리티', fmtSigned(s.clarity)),
    tileHTML(I.iso, 'ISO 범위', s.iso || '—'),
    tileHTML(I.exposure, '노출 보정', s.exposure || '—'),
  ];
}

function panelHTML(icon, title, body, aside = '') {
  return `<section class="panel">
      <header class="panel-head"><span class="panel-icon">${icon}</span><h2>${title}</h2>${aside ? `<span class="panel-aside">${aside}</span>` : ''}</header>
      <div class="panel-body">${body}</div>
    </section>`;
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
  return panelHTML(
    SETTING_ICONS.link,
    '출처',
    `${src.text ? `<p>${esc(src.text)}</p>` : ''}
     ${href ? `<a class="source-link" href="${esc(href)}" target="_blank" rel="noopener noreferrer">${esc(src.url)}</a>` : ''}`
  );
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
            ? `<div class="stage">
                <div class="strip" tabindex="0" aria-label="예시 사진, 옆으로 넘기기">
                  ${photos.map((p, i) => `<button class="shot" data-index="${i}" aria-label="사진 ${i + 1} 크게 보기"><img data-photo="${esc(p)}" data-kind="full" alt=""></button>`).join('')}
                </div>
                ${photos.length > 1 ? `<span class="counter" aria-live="polite">1 / ${photos.length}</span>` : ''}
              </div>`
            : `<div class="no-photo">예시 사진 없음</div>`
        }
        ${
          photos.length > 1
            ? `<div class="thumbs" role="tablist" aria-label="사진 고르기">
                ${photos.map((p, i) => `<button class="thumb-btn" role="tab" data-index="${i}" aria-selected="${i === 0}" aria-label="사진 ${i + 1}"><img data-photo="${esc(p)}" alt=""></button>`).join('')}
              </div>`
            : ''
        }
      </div>
      <div class="info">
        <h1>${esc(r.name)}</h1>
        <ul class="pills">
          ${r.cameraSlot ? `<li class="pill pill-slot">카메라 ${slotLabel(r.cameraSlot)}</li>` : ''}
          <li class="pill pill-dark"><i class="swatch"></i>${esc(sim.label)}</li>
          ${(r.tags || []).map((t) => `<li class="pill">${esc(t)}</li>`).join('')}
        </ul>
        ${panelHTML(SETTING_ICONS.settings, '레시피 설정', `<ul class="sgrid">${settingTiles(r).join('')}</ul>`, 'X-T30 III')}
        ${r.memo ? panelHTML(SETTING_ICONS.note, '메모', `<p>${esc(r.memo)}</p>`) : ''}
        ${sourceHTML(r.source)}
        ${r.sample ? `<p class="sample-note">처음 열었을 때 넣어 둔 예시 레시피예요. 사진은 색감을 보여 주는 그림이고, 목록 위의 ‘예시 삭제’로 한 번에 지울 수 있어요.</p>` : ''}
      </div>
    </article>
    <nav class="bar">
      <a class="btn" href="#/">${ICON.back}목록</a>
      <button class="btn btn-edit">${ICON.edit}수정</button>
      <button class="btn btn-icon btn-fav" aria-pressed="${!!r.favorite}" aria-label="즐겨찾기">${ICON.star}</button>
    </nav>`;

  window.scrollTo(0, 0);
  hydrateImages(app);

  const strip = app.querySelector('.strip');
  const counter = app.querySelector('.counter');
  const thumbs = [...app.querySelectorAll('.thumb-btn')];
  if (strip && counter) {
    strip.addEventListener('scroll', () => {
      const i = Math.round(strip.scrollLeft / strip.clientWidth);
      counter.textContent = `${i + 1} / ${photos.length}`;
      thumbs.forEach((t, k) => t.setAttribute('aria-selected', k === i));
    }, { passive: true });
  }
  thumbs.forEach((t) =>
    t.addEventListener('click', () => strip.scrollTo({ left: Number(t.dataset.index) * strip.clientWidth }))
  );
  strip?.addEventListener('click', (e) => {
    const shot = e.target.closest('.shot');
    if (shot) openViewer(photos, Number(shot.dataset.index));
  });

  app.querySelector('.btn-fav').addEventListener('click', async (e) => {
    r.favorite = !r.favorite;
    await db.putRecipe(r);
    const b = e.currentTarget;
    b.setAttribute('aria-pressed', r.favorite);
  });

  // 수정 화면은 상세 화면 자리를 대신해서, 저장 후 뒤로 가기가 목록으로 이어지게 한다
  app.querySelector('.btn-edit').addEventListener('click', () => {
    location.replace(`#/r/${encodeURIComponent(r.id)}/edit`);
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
  const hash = location.hash;
  const cameFromList = lastRoute === 'list';
  if (app.querySelector('.list')) listScroll = window.scrollY;

  let m;
  if (hash === '#/data') {
    lastRoute = 'data';
    showDataPage(app);
  } else if (hash === '#/new') {
    lastRoute = 'form';
    showForm(app, null, { canGoBack: cameFromList });
  } else if ((m = hash.match(/^#\/r\/([^/]+)\/edit$/))) {
    lastRoute = 'form';
    showForm(app, decodeURIComponent(m[1]));
  } else if ((m = hash.match(/^#\/r\/([^/]+)$/))) {
    lastRoute = 'detail';
    showDetail(decodeURIComponent(m[1]));
  } else {
    lastRoute = 'list';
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
