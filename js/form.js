// 레시피 추가·수정 화면
import * as db from './db.js';
import { FILM_SIMS, simById, OPTIONS, NUMERIC, SPEC_GROUPS, fmtSigned, CAMERA_SLOTS, slotLabel } from './schema.js';
import { esc, ICON, newId, hydrateImages, forgetPhoto, scaleHTML, confirmDialog } from './ui.js';
import { processImage } from './images.js';
import { parseRecipeText, FIELD_LABELS } from './recipe-parser.js';

const DEFAULT_TAGS = ['인물', '풍경', '야경', '거리', '일상', '여행', '흑백'];

const SUGGEST = {
  iso: ['오토, 최대 3200', '오토, 최대 6400', '오토, 최대 12800', 'ISO 160 ~ 800'],
  exposure: ['−1', '−2/3', '−1/3', '0', '+1/3', '+2/3', '+1', '+1/3 ~ +2/3'],
};

function blankRecipe() {
  return {
    id: newId(),
    name: '',
    filmSim: 'provia',
    cameraSlot: null,
    tags: [],
    favorite: false,
    settings: {
      grain: 'off',
      colorChrome: 'off',
      colorChromeFxBlue: 'off',
      wb: { mode: 'auto', kelvin: 5500, r: 0, b: 0 },
      dr: 'DR100',
      highlight: 0,
      shadow: 0,
      color: 0,
      sharpness: 0,
      noiseReduction: 0,
      clarity: 0,
      iso: '',
      exposure: '',
    },
    memo: '',
    source: { text: '', url: '' },
    photoIds: [],
  };
}

const getPath = (obj, path) => path.split('.').reduce((o, k) => o?.[k], obj);
function setPath(obj, path, value) {
  const keys = path.split('.');
  const last = keys.pop();
  keys.reduce((o, k) => (o[k] ??= {}), obj)[last] = value;
}

// ---------- 입력 칸 만들기 ----------
function stepperHTML(label, path, rangeKey, value) {
  const r = NUMERIC[rangeKey];
  const v = Number(value) || 0;
  return `<div class="spec stepper" data-path="${path}" data-range="${rangeKey}">
      <span class="field-label">${label}</span>
      <span class="stepper-ctrl">
        <button type="button" class="step" data-step="-1" aria-label="${label} 낮추기"${v <= r.min ? ' disabled' : ''}>−</button>
        <output class="val" aria-live="polite">${fmtSigned(v)}</output>
        <button type="button" class="step" data-step="1" aria-label="${label} 높이기"${v >= r.max ? ' disabled' : ''}>+</button>
      </span>
      ${scaleHTML(v, r)}
    </div>`;
}

function segmentedHTML(label, path, options, value) {
  return `<fieldset class="spec seg">
      <legend class="field-label">${label}</legend>
      <span class="seg-row">
        ${Object.entries(options)
          .map(
            ([k, text]) =>
              `<label><input type="radio" name="${path}" value="${k}" data-path="${path}"${k === value ? ' checked' : ''}><span>${esc(text)}</span></label>`
          )
          .join('')}
      </span>
    </fieldset>`;
}

function selectHTML(label, path, options, value) {
  return `<label class="spec field-select">
      <span class="field-label">${label}</span>
      <span class="select-wrap">
        <select data-path="${path}">
          ${Object.entries(options).map(([k, text]) => `<option value="${k}"${k === value ? ' selected' : ''}>${esc(text)}</option>`).join('')}
        </select>
      </span>
    </label>`;
}

function textHTML(label, path, value, { list, placeholder = '', type = 'text', inputmode } = {}) {
  return `<label class="spec field-text">
      <span class="field-label">${label}</span>
      <input type="${type}" data-path="${path}" value="${esc(value)}" placeholder="${esc(placeholder)}"
        ${list ? `list="dl-${list}"` : ''} ${inputmode ? `inputmode="${inputmode}"` : ''} autocomplete="off">
    </label>`;
}

function fieldHTML(row, s) {
  const path = `settings.${row.key}`;
  if (row.kind === 'num') return stepperHTML(row.label, path, row.key, s[row.key]);
  if (row.kind === 'opt') {
    const opts = OPTIONS[row.options];
    return Object.keys(opts).length <= 3
      ? segmentedHTML(row.label, path, opts, s[row.key])
      : selectHTML(row.label, path, opts, s[row.key]);
  }
  if (row.kind === 'text') return textHTML(row.label, path, s[row.key], { list: row.key, placeholder: SUGGEST[row.key]?.[0] });
  if (row.kind === 'wb') {
    return `${selectHTML(row.label, 'settings.wb.mode', OPTIONS.wb, s.wb.mode)}
      <label class="spec field-text spec-sub kelvin-field"${s.wb.mode === 'kelvin' ? '' : ' hidden'}>
        <span class="field-label">색온도 (K)</span>
        <input type="number" data-path="settings.wb.kelvin" value="${esc(s.wb.kelvin ?? 5500)}" min="2500" max="10000" step="10" inputmode="numeric">
      </label>
      ${stepperHTML('시프트 빨강', 'settings.wb.r', 'wbShift', s.wb.r)}
      ${stepperHTML('시프트 파랑', 'settings.wb.b', 'wbShift', s.wb.b)}`;
  }
  return '';
}

// ---------- 캡처로 채우기 ----------
// 찾은 항목 → 표시할 입력 칸
const FILLED_PATHS = {
  filmSim: ['filmSim'],
  wb: ['settings.wb.mode'],
  wbShift: ['settings.wb.r', 'settings.wb.b'],
};
const pathsOf = (key) => FILLED_PATHS[key] ?? [`settings.${key}`];

// 읽어 낸 값을 초안에 합친다. 못 찾은 칸은 지금 값을 그대로 둔다
function applyParsed(draft, p) {
  if (p.filmSim) draft.filmSim = p.filmSim;
  const { wb, ...rest } = p.settings;
  Object.assign(draft.settings, rest);
  if (wb) draft.settings.wb = { ...draft.settings.wb, ...wb };
  if (!draft.name.trim()) draft.name = p.name || (p.filmSim ? `${simById(p.filmSim).label} 레시피` : '');
  if (p.source && !draft.source.text.trim()) draft.source.text = p.source;
  const tags = [...p.tags];
  if (p.filmSim && simById(p.filmSim).mono) tags.push('흑백');
  draft.tags = [...new Set([...draft.tags, ...tags])];
}

function importCardHTML(report) {
  const body = report
    ? `<p class="import-result">${
        report.found.length
          ? `설정 ${report.found.length}개${report.photoCount ? `와 사진 ${report.photoCount}장` : ''}을 채웠어요. <b>빨간 점</b>이 붙은 칸을 확인하고 저장해 주세요.`
          : `설정값을 찾지 못했어요${report.photoCount ? ` (사진 ${report.photoCount}장은 넣었어요)` : ''}. 캡션이 보이는 화면을 캡처해 다시 골라 주세요.`
      }</p>
      ${report.found.length && report.missing.length ? `<p class="hint">못 찾은 항목: ${report.missing.map((k) => FIELD_LABELS[k]).join(', ')}</p>` : ''}
      ${report.text.trim() ? `<details class="import-text"><summary>읽은 글자 보기</summary><pre>${esc(report.text.trim())}</pre></details>` : ''}`
    : `<p>게시물의 <b>사진 화면</b>과 <b>캡션 화면</b>을 캡처해서 함께 골라 주세요. 글자를 읽어 설정값을 채우고, 사진 부분만 잘라 예시 사진으로 넣어요.</p>`;
  return `<section class="import-card" aria-labelledby="import-title">
      <h2 id="import-title">인스타 캡처로 채우기</h2>
      ${body}
      <label class="btn btn-wide ${report ? '' : 'btn-primary'} import-btn">
        <span>${report ? '캡처 더 고르기' : '캡처 고르기'}</span>
        <input type="file" accept="image/*" multiple class="visually-hidden">
      </label>
      <p class="hint import-status" aria-live="polite" hidden></p>
    </section>`;
}

// ---------- 화면 ----------
// prefill: 캡처로 채운 뒤 다시 그릴 때 넘기는 지금까지의 초안·사진·결과
export async function showForm(app, id, { canGoBack = false, prefill = null } = {}) {
  const existing = id ? await db.getRecipe(id) : null;
  if (id && !existing) {
    app.innerHTML = `<main class="list"><div class="empty"><p>레시피를 찾을 수 없어요.</p><a class="btn-plain" href="#/">목록으로</a></div></main>`;
    return;
  }

  const base = blankRecipe();
  const draft = structuredClone(prefill?.draft ?? existing ?? base);
  draft.settings = { ...base.settings, ...draft.settings, wb: { ...base.settings.wb, ...draft.settings?.wb } };
  draft.source = { ...base.source, ...draft.source };
  draft.tags = [...(draft.tags || [])];

  // 사진: saved=이미 저장된 것, 아니면 이번에 새로 올린 것(저장 전까지 메모리에만 있음)
  let photos = prefill?.photos ?? (draft.photoIds || []).map((pid) => ({ id: pid, saved: true }));
  const removedIds = [];
  const allRecipes = await db.getAllRecipes();
  const tagPool = [...new Set([...DEFAULT_TAGS, ...allRecipes.flatMap((r) => r.tags || []), ...draft.tags])];
  let dirty = !!prefill;
  let busy = false;

  const sim = simById(draft.filmSim);
  document.title = `${existing ? '레시피 수정' : '새 레시피'} · 필름 레시피`;

  // 화면을 떠나면 이 컨테이너가 통째로 사라지므로 이벤트도 같이 정리된다
  app.innerHTML = `<div class="form-root" style="--sim:${sim.color}"><main class="form-page">
      <header class="form-head"><h1>${existing ? '레시피 수정' : '새 레시피'}</h1></header>

      ${existing ? '' : importCardHTML(prefill?.report)}

      <section class="group">
        <div class="specs">
          <label class="spec field-text">
            <span class="field-label">이름</span>
            <input type="text" data-path="name" value="${esc(draft.name)}" maxlength="60" placeholder="예: 늦은 오후 골목" autocomplete="off" aria-describedby="name-error">
            <span class="field-error" id="name-error" hidden>이름을 입력해 주세요.</span>
          </label>
        </div>
      </section>

      <section class="group">
        <h2>예시 사진</h2>
        <ul class="photo-grid"></ul>
        <label class="btn btn-wide add-photo">
          ${ICON.plus}<span>사진 추가</span>
          <input type="file" accept="image/*" multiple class="visually-hidden">
        </label>
        <p class="hint photo-hint" aria-live="polite">첫 번째 사진이 목록의 대표 사진이 돼요.</p>
      </section>

      <section class="group">
        <h2>필름과 태그</h2>
        <div class="specs">
          <label class="spec field-select field-sim">
            <span class="field-label">필름 시뮬레이션</span>
            <span class="select-wrap sim-select">
              <i class="swatch"></i>
              <select data-path="filmSim">
                ${FILM_SIMS.map((s) => `<option value="${s.id}"${s.id === draft.filmSim ? ' selected' : ''}>${esc(s.label)}</option>`).join('')}
              </select>
            </span>
          </label>
          <fieldset class="spec seg field-slot">
            <legend class="field-label">카메라 자리</legend>
            <span class="seg-row seg-slots">
              ${[null, ...CAMERA_SLOTS]
                .map(
                  (n) =>
                    `<label><input type="radio" name="cameraSlot" value="${n ?? ''}" data-path="cameraSlot"${(draft.cameraSlot ?? null) === n ? ' checked' : ''}><span>${n ? slotLabel(n) : '없음'}</span></label>`
                )
                .join('')}
            </span>
            <span class="hint slot-hint" aria-live="polite"></span>
          </fieldset>
          <div class="spec field-tags">
            <span class="field-label" id="tags-label">태그</span>
            <div class="tag-picker" role="group" aria-labelledby="tags-label"></div>
            <div class="tag-add">
              <input type="text" placeholder="새 태그" maxlength="12" aria-label="새 태그 이름" enterkeyhint="done">
              <button type="button" class="btn-plain">추가</button>
            </div>
          </div>
          <label class="spec field-switch">
            <span class="field-label">즐겨찾기</span>
            <input type="checkbox" class="switch" data-path="favorite"${draft.favorite ? ' checked' : ''}>
          </label>
        </div>
      </section>

      ${SPEC_GROUPS.map(
        (g) => `<section class="group"><h2>${g.title}</h2><div class="specs">${g.rows.map((row) => fieldHTML(row, draft.settings)).join('')}</div></section>`
      ).join('')}

      <section class="group">
        <h2>메모</h2>
        <div class="specs">
          <label class="spec field-text">
            <span class="visually-hidden">메모</span>
            <textarea data-path="memo" rows="4" placeholder="촬영 팁이나 어울리는 상황">${esc(draft.memo)}</textarea>
          </label>
        </div>
      </section>

      <section class="group">
        <h2>출처</h2>
        <div class="specs">
          ${textHTML('계정이나 설명', 'source.text', draft.source.text, { placeholder: '@인스타그램계정' })}
          ${textHTML('링크', 'source.url', draft.source.url, { type: 'url', inputmode: 'url', placeholder: 'https://www.instagram.com/p/…' })}
        </div>
      </section>

      ${existing ? `<button type="button" class="btn btn-wide btn-danger-outline" data-act="delete">레시피 삭제</button>` : ''}

      ${Object.entries(SUGGEST).map(([k, vals]) => `<datalist id="dl-${k}">${vals.map((v) => `<option value="${esc(v)}">`).join('')}</datalist>`).join('')}
    </main>
    <nav class="bar">
      <p class="save-error" role="alert" hidden></p>
      <button type="button" class="btn" data-act="cancel">취소</button>
      <button type="button" class="btn btn-primary" data-act="save">저장</button>
    </nav></div>`;

  window.scrollTo(0, 0);
  const root = app.querySelector('.form-root');
  const $ = (sel) => root.querySelector(sel);

  // 캡처에서 채운 칸 표시
  for (const key of prefill?.report?.found ?? []) {
    for (const path of pathsOf(key)) root.querySelector(`[data-path="${path}"]`)?.closest('.spec')?.classList.add('is-filled');
  }

  // ----- 캡처로 채우기 -----
  $('.import-btn input')?.addEventListener('change', async (e) => {
    const files = [...e.target.files];
    e.target.value = '';
    if (!files.length || busy) return;
    const status = $('.import-status');
    const btn = $('.import-btn');
    const say = (msg) => {
      status.hidden = false;
      status.textContent = msg;
    };
    busy = true;
    btn.classList.add('is-busy');
    try {
      const { readScreenshots } = await import('./capture.js');
      const { photos: shots, text, failed } = await readScreenshots(files, say);
      if (failed === files.length) throw new Error('decode');
      const parsed = parseRecipeText(text);
      applyParsed(draft, parsed);
      const added = shots.map(({ full, thumb }) => ({ id: newId(), full, thumb, preview: URL.createObjectURL(thumb) }));
      // 이미 채운 항목은 다시 골랐을 때도 표시를 남긴다
      const found = [...new Set([...(prefill?.report?.found ?? []), ...parsed.found])];
      const report = {
        found,
        missing: Object.keys(FIELD_LABELS).filter((k) => !found.includes(k)),
        photoCount: (prefill?.report?.photoCount ?? 0) + added.length,
        text: [prefill?.report?.text, text].filter(Boolean).join('\n\n'),
      };
      await showForm(app, null, { canGoBack, prefill: { draft, photos: [...photos, ...added], report } });
    } catch (err) {
      console.error(err);
      busy = false;
      btn.classList.remove('is-busy');
      say(
        err?.message === 'ocr-load' || err?.name === 'NetworkError' || /fetch|network|load/i.test(String(err?.message))
          ? '글자 인식 데이터를 받지 못했어요. 처음 한 번은 인터넷이 필요해요. 연결을 확인하고 다시 골라 주세요.'
          : err?.message === 'decode'
            ? '캡처를 열지 못했어요. 사진 앱에 있는 캡처 이미지인지 확인해 주세요.'
            : '캡처를 읽지 못했어요. 다시 골라 주세요.'
      );
    }
  });

  // ----- 사진 -----
  function renderPhotos() {
    const grid = $('.photo-grid');
    grid.innerHTML = photos
      .map(
        (p, i) => `<li class="ph">
          <img ${p.saved ? `data-photo="${esc(p.id)}"` : `src="${p.preview}"`} alt="사진 ${i + 1}">
          ${i === 0 ? '<span class="ph-badge">대표</span>' : ''}
          <span class="ph-actions">
            ${i > 0 ? `<button type="button" data-ph="left" data-i="${i}" aria-label="사진 ${i + 1}을 앞으로">${ICON.left}</button>` : ''}
            <button type="button" data-ph="remove" data-i="${i}" aria-label="사진 ${i + 1} 빼기">${ICON.close}</button>
          </span>
        </li>`
      )
      .join('');
    grid.hidden = !photos.length;
    hydrateImages(grid);
  }

  $('.add-photo input').addEventListener('change', async (e) => {
    const files = [...e.target.files];
    e.target.value = '';
    if (!files.length) return;
    const hint = $('.photo-hint');
    let failed = 0;
    busy = true;
    for (const [i, file] of files.entries()) {
      hint.textContent = `사진 처리 중… (${i + 1}/${files.length})`;
      try {
        const { full, thumb } = await processImage(file);
        photos.push({ id: newId(), full, thumb, preview: URL.createObjectURL(thumb) });
        dirty = true;
        renderPhotos();
      } catch (err) {
        console.warn(err);
        failed++;
      }
    }
    busy = false;
    hint.textContent = failed
      ? `사진 ${failed}장을 열지 못했어요. 사진 앱에 있는 JPEG·HEIC 사진인지 확인해 주세요.`
      : '첫 번째 사진이 목록의 대표 사진이 돼요.';
  });

  $('.photo-grid').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-ph]');
    if (!b) return;
    const i = Number(b.dataset.i);
    if (b.dataset.ph === 'left' && i > 0) {
      [photos[i - 1], photos[i]] = [photos[i], photos[i - 1]];
    }
    if (b.dataset.ph === 'remove') {
      const [p] = photos.splice(i, 1);
      if (p.saved) removedIds.push(p.id);
      else URL.revokeObjectURL(p.preview);
    }
    dirty = true;
    renderPhotos();
  });

  // ----- 태그 -----
  function renderTags() {
    $('.tag-picker').innerHTML = tagPool
      .map((t) => `<button type="button" class="chip" data-tag="${esc(t)}" aria-pressed="${draft.tags.includes(t)}">${esc(t)}</button>`)
      .join('');
  }

  $('.tag-picker').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-tag]');
    if (!b) return;
    const t = b.dataset.tag;
    draft.tags = draft.tags.includes(t) ? draft.tags.filter((x) => x !== t) : [...draft.tags, t];
    b.setAttribute('aria-pressed', draft.tags.includes(t));
    dirty = true;
  });

  const tagInput = $('.tag-add input');
  function addTag() {
    const t = tagInput.value.trim().replace(/^#/, '');
    if (!t) return;
    if (!tagPool.includes(t)) tagPool.push(t);
    if (!draft.tags.includes(t)) draft.tags.push(t);
    tagInput.value = '';
    dirty = true;
    renderTags();
  }
  $('.tag-add button').addEventListener('click', addTag);
  tagInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.isComposing) {
      e.preventDefault();
      addTag();
    }
  });

  // ----- 일반 입력 -----
  function onValue(e) {
    const el = e.target;
    const path = el.dataset.path;
    if (!path) return;
    let v = el.value;
    if (path === 'cameraSlot') v = v ? Number(v) : null;
    else if (el.type === 'checkbox') v = el.checked;
    else if (el.type === 'number') v = el.value === '' ? '' : Number(el.value);
    setPath(draft, path, v);
    dirty = true;

    if (path === 'name' && v.trim()) {
      $('#name-error').hidden = true;
      el.removeAttribute('aria-invalid');
    }
    if (path === 'filmSim') root.style.setProperty('--sim', simById(v).color);
    if (path === 'settings.wb.mode') $('.kelvin-field').hidden = v !== 'kelvin';
    if (path === 'cameraSlot') renderSlotHint();
  }

  // ----- 카메라 자리 -----
  // 카메라의 한 자리에는 레시피 하나만 들어가므로, 이미 쓰는 레시피가 있으면 알려 준다
  const slotOwner = () => (draft.cameraSlot ? allRecipes.find((r) => r.cameraSlot === draft.cameraSlot && r.id !== draft.id) : null);
  function renderSlotHint() {
    const owner = slotOwner();
    $('.slot-hint').textContent = owner
      ? `지금 ${slotLabel(draft.cameraSlot)} 자리: ‘${owner.name}’. 저장하면 이 레시피로 바뀌고, 원래 레시피는 자리 없음이 돼요.`
      : '카메라의 커스텀 설정 C1~C7 중 이 레시피를 넣어 둔 자리. 목록이 이 순서로 정렬돼요.';
  }
  renderSlotHint();
  root.addEventListener('input', onValue);
  root.addEventListener('change', (e) => {
    if (e.target.type === 'radio' || e.target.tagName === 'SELECT') onValue(e);
  });

  // ----- 숫자 조절 -----
  root.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-step]');
    if (!b) return;
    const box = b.closest('.stepper');
    const r = NUMERIC[box.dataset.range];
    const cur = Number(getPath(draft, box.dataset.path)) || 0;
    const next = Math.min(r.max, Math.max(r.min, Math.round((cur + Number(b.dataset.step) * r.step) * 2) / 2));
    setPath(draft, box.dataset.path, next);
    dirty = true;
    box.querySelector('output').textContent = fmtSigned(next);
    box.querySelector('[data-step="-1"]').disabled = next <= r.min;
    box.querySelector('[data-step="1"]').disabled = next >= r.max;
    box.querySelector('.scale').outerHTML = scaleHTML(next, r);
  });

  // ----- 저장·취소·삭제 -----
  const leave = () => {
    photos.filter((p) => !p.saved).forEach((p) => URL.revokeObjectURL(p.preview));
  };

  async function save() {
    if (busy) return;
    const nameEl = $('input[data-path="name"]');
    draft.name = draft.name.trim();
    if (!draft.name) {
      $('#name-error').hidden = false;
      nameEl.setAttribute('aria-invalid', 'true');
      nameEl.focus();
      nameEl.scrollIntoView({ block: 'center' });
      return;
    }
    const btn = root.querySelector('[data-act="save"]');
    const errEl = root.querySelector('.save-error');
    busy = true;
    btn.disabled = true;
    btn.textContent = '저장 중…';
    errEl.hidden = true;

    const now = Date.now();
    const record = {
      ...draft,
      photoIds: photos.map((p) => p.id),
      createdAt: draft.createdAt ?? now,
      updatedAt: now,
    };
    delete record.sample; // 직접 손본 예시는 내 레시피로 취급
    const newPhotos = photos
      .filter((p) => !p.saved)
      .map((p) => ({ id: p.id, recipeId: record.id, full: p.full, thumb: p.thumb }));

    try {
      const owner = slotOwner();
      await db.saveRecipe(record, newPhotos, removedIds);
      // 같은 자리에 있던 레시피는 자리를 비운다 (카메라에서 덮어쓴 것과 같게)
      if (owner) await db.putRecipe({ ...(await db.getRecipe(owner.id)), cameraSlot: null, updatedAt: now });
      removedIds.forEach(forgetPhoto);
      leave();
      location.replace(`#/r/${encodeURIComponent(record.id)}`);
    } catch (err) {
      console.error(err);
      errEl.textContent =
        err?.name === 'QuotaExceededError'
          ? '기기 저장 공간이 부족해 저장하지 못했어요. 사진을 줄이고 다시 저장해 주세요.'
          : '저장하지 못했어요. 다시 눌러 주세요.';
      errEl.hidden = false;
      btn.disabled = false;
      btn.textContent = '저장';
      busy = false;
    }
  }

  async function cancel() {
    if (dirty) {
      const ok = await confirmDialog({
        title: '저장하지 않고 나갈까요?',
        body: '바꾼 내용은 사라져요.',
        confirmLabel: '나가기',
        danger: true,
      });
      if (!ok) return;
    }
    leave();
    if (existing) location.replace(`#/r/${encodeURIComponent(existing.id)}`);
    else if (canGoBack) history.back();
    else location.replace('#/');
  }

  async function remove() {
    const n = existing.photoIds?.length ?? 0;
    const ok = await confirmDialog({
      title: `‘${existing.name}’ 레시피를 삭제할까요?`,
      body: `${n ? `사진 ${n}장도 함께 삭제되고, ` : ''}되돌릴 수 없어요.`,
      confirmLabel: '삭제',
      danger: true,
    });
    if (!ok) return;
    await db.deleteRecipes([existing.id]);
    (existing.photoIds || []).forEach(forgetPhoto);
    leave();
    location.replace('#/');
  }

  root.addEventListener('click', (e) => {
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (act === 'save') save();
    if (act === 'cancel') cancel();
    if (act === 'delete') remove();
  });

  renderPhotos();
  renderTags();
}
