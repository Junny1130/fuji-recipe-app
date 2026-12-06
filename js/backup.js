// 백업과 옮기기: 레시피와 사진을 JSON 파일 하나로 내보내고, 다른 기기에서 가져와 합친다.
import * as db from './db.js';
import { esc, ICON, confirmDialog, forgetPhoto } from './ui.js';

const FORMAT = 'fuji-recipes';
const FORMAT_VERSION = 1;

const toDataURL = (blob) =>
  new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });

const fromDataURL = async (s) => (await fetch(s)).blob();

const fmtMB = (bytes) =>
  bytes < 1024 * 1024
    ? `${Math.max(1, Math.round(bytes / 1024))}KB`
    : `${(bytes / 1024 / 1024).toFixed(bytes < 10 * 1024 * 1024 ? 1 : 0)}MB`;

function today() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

// ---------- 내보내기 ----------
// 사진 하나씩 문자열로 바꿔 이어 붙여서, 큰 문자열 하나를 만들지 않는다
export async function buildBackup(onProgress) {
  const recipes = (await db.getAllRecipes()).filter((r) => !r.sample);
  const ids = recipes.flatMap((r) => r.photoIds || []);
  const parts = [
    `{"format":"${FORMAT}","version":${FORMAT_VERSION},"exportedAt":${Date.now()},"recipes":${JSON.stringify(recipes)},"photos":[`,
  ];
  let count = 0;
  for (const [i, id] of ids.entries()) {
    onProgress?.(i + 1, ids.length);
    const p = await db.getPhoto(id);
    if (!p?.full) continue;
    const item = {
      id: p.id,
      recipeId: p.recipeId,
      full: await toDataURL(p.full),
      thumb: p.thumb ? await toDataURL(p.thumb) : null,
    };
    parts.push((count++ ? ',' : '') + JSON.stringify(item));
  }
  parts.push(']}');
  const blob = new Blob(parts, { type: 'application/json' });
  const file = new File([blob], `film-recipes-${today()}.json`, { type: 'application/json' });
  return { file, recipeCount: recipes.length, photoCount: count };
}

// ---------- 가져오기 ----------
export async function readBackup(file) {
  let data;
  try {
    data = JSON.parse(await file.text());
  } catch {
    throw new Error('파일을 읽지 못했어요. 이 앱에서 내보낸 .json 파일인지 확인해 주세요.');
  }
  if (data?.format !== FORMAT || !Array.isArray(data.recipes) || !Array.isArray(data.photos)) {
    throw new Error('이 앱에서 내보낸 파일이 아니에요.');
  }
  if (data.version > FORMAT_VERSION) {
    throw new Error('더 새 버전의 앱에서 만든 파일이에요. 앱을 닫았다 다시 연 뒤 가져와 주세요.');
  }

  const photos = new Map(
    data.photos
      .filter((p) => p && typeof p.id === 'string' && typeof p.full === 'string' && p.full.startsWith('data:image/'))
      .map((p) => [p.id, p])
  );
  const recipes = data.recipes
    .filter((r) => r && typeof r.id === 'string' && typeof r.name === 'string')
    .map((r) => {
      const { sample, ...rest } = r;
      return {
        ...rest,
        tags: Array.isArray(r.tags) ? r.tags.filter((t) => typeof t === 'string') : [],
        photoIds: (Array.isArray(r.photoIds) ? r.photoIds : []).filter((id) => photos.has(id)),
      };
    });
  return { recipes, photos, exportedAt: data.exportedAt };
}

// 같은 레시피(같은 id)는 더 최근에 고친 쪽을 남긴다
export async function planImport(backup) {
  const local = new Map((await db.getAllRecipes()).map((r) => [r.id, r]));
  const plan = { add: [], update: [], skip: 0 };
  for (const r of backup.recipes) {
    const cur = local.get(r.id);
    if (!cur) plan.add.push({ incoming: r, current: null });
    else if ((r.updatedAt ?? 0) > (cur.updatedAt ?? 0)) plan.update.push({ incoming: r, current: cur });
    else plan.skip++;
  }
  return plan;
}

export async function applyImport(backup, plan, onProgress) {
  const items = [...plan.add, ...plan.update];
  for (const [i, { incoming, current }] of items.entries()) {
    onProgress?.(i + 1, items.length);
    // 사진 id는 한 번 만들면 내용이 바뀌지 않으므로, 이미 있는 사진은 다시 넣지 않는다
    const have = new Set(current?.photoIds || []);
    const newPhotos = [];
    for (const id of incoming.photoIds) {
      if (have.has(id)) continue;
      const p = backup.photos.get(id);
      const full = await fromDataURL(p.full);
      const thumb = p.thumb ? await fromDataURL(p.thumb) : full;
      newPhotos.push({ id, recipeId: incoming.id, full, thumb });
    }
    const removed = [...have].filter((id) => !incoming.photoIds.includes(id));
    await db.saveRecipe(incoming, newPhotos, removed);
    removed.forEach(forgetPhoto);
  }
  return items.length;
}

// ---------- 화면 ----------
async function storageText() {
  try {
    const est = await navigator.storage?.estimate?.();
    const persisted = await navigator.storage?.persisted?.();
    const used = est?.usage ? `지금 약 ${fmtMB(est.usage)}를 쓰고 있어요.` : '';
    const warn = persisted
      ? '이 기기는 데이터를 지우지 않도록 설정돼 있어요.'
      : '사파리에서 그냥 열어 쓰면 오래 쓰지 않을 때 데이터가 지워질 수 있어요. 홈 화면에 추가해서 쓰고, 가끔 내보내기로 백업해 두세요.';
    return `${used} ${warn}`.trim();
  } catch {
    return '저장 공간 정보를 확인할 수 없어요.';
  }
}

export async function showDataPage(app, { message = '' } = {}) {
  const recipes = await db.getAllRecipes();
  const mine = recipes.filter((r) => !r.sample);
  const photoCount = mine.reduce((n, r) => n + (r.photoIds?.length || 0), 0);
  document.title = '백업과 옮기기 · 필름 레시피';

  app.innerHTML = `<div class="data-root"><main class="form-page data-page">
      <header class="form-head"><h1>백업과 옮기기</h1></header>

      <section class="group">
        <h2>내보내기</h2>
        <div class="note">
          <p>레시피 ${mine.length}개와 사진 ${photoCount}장을 파일 하나로 만들어요. AirDrop으로 다른 기기에 보내거나 ‘파일’ 앱에 저장해 두면 백업이 돼요.</p>
          ${recipes.length !== mine.length ? '<p class="muted small">둘러보기용 예시 레시피는 빠져요.</p>' : ''}
          <div class="actions export-actions">
            <button class="btn btn-primary" data-act="build"${mine.length ? '' : ' disabled'}>파일 만들기</button>
          </div>
          <p class="hint export-status" aria-live="polite">${mine.length ? '' : '내보낼 레시피가 아직 없어요.'}</p>
        </div>
      </section>

      <section class="group">
        <h2>가져오기</h2>
        <div class="note">
          <p>다른 기기에서 내보낸 파일을 고르세요. 같은 레시피는 더 최근에 고친 쪽으로 맞추고, 이 기기에만 있는 레시피는 그대로 둬요.</p>
          <div class="actions">
            <label class="btn import-btn">파일 고르기<input type="file" accept=".json,application/json" class="visually-hidden"></label>
          </div>
          <p class="hint import-status" aria-live="polite">${esc(message)}</p>
          <p class="muted small">한 기기에서 지운 레시피는 가져오기로 지워지지 않아요. 다른 기기에서도 따로 지워 주세요.</p>
        </div>
      </section>

      <section class="group">
        <h2>이 기기의 저장 공간</h2>
        <div class="note"><p class="storage-info">확인 중…</p></div>
      </section>
    </main>
    <nav class="bar"><a class="btn" href="#/">${ICON.back}목록</a></nav></div>`;

  const root = app.querySelector('.data-root');
  const $ = (s) => root.querySelector(s);
  storageText().then((t) => ($('.storage-info').textContent = t));

  // 공유 창은 버튼을 누른 직후에만 열 수 있어서, 파일을 먼저 만들고 버튼을 따로 보여 준다
  let built = null;
  $('[data-act="build"]')?.addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    const status = $('.export-status');
    btn.disabled = true;
    try {
      built = await buildBackup((i, n) => (status.textContent = `파일 만드는 중… 사진 ${i}/${n}`));
    } catch (err) {
      console.error(err);
      status.textContent = '파일을 만들지 못했어요. 다시 눌러 주세요.';
      btn.disabled = false;
      return;
    }
    const canShare = navigator.canShare?.({ files: [built.file] });
    $('.export-actions').innerHTML = `
      ${canShare ? `<button class="btn btn-primary" data-act="share">공유하기 (AirDrop)</button>` : ''}
      <button class="btn${canShare ? '' : ' btn-primary'}" data-act="download">파일로 저장</button>`;
    status.textContent = `${built.file.name} (${fmtMB(built.file.size)})를 만들었어요.`;
  });

  root.addEventListener('click', async (e) => {
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (!built) return;
    if (act === 'share') {
      try {
        await navigator.share({ files: [built.file], title: '필름 레시피 백업' });
      } catch (err) {
        if (err.name !== 'AbortError') $('.export-status').textContent = '공유하지 못했어요. ‘파일로 저장’을 써 보세요.';
      }
    }
    if (act === 'download') {
      const url = URL.createObjectURL(built.file);
      const a = document.createElement('a');
      a.href = url;
      a.download = built.file.name;
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    }
  });

  $('.import-btn input').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    const status = $('.import-status');
    status.textContent = '파일 읽는 중…';
    let backup, plan;
    try {
      backup = await readBackup(file);
      plan = await planImport(backup);
    } catch (err) {
      status.textContent = err.message;
      return;
    }
    const a = plan.add.length;
    const u = plan.update.length;
    if (!a && !u) {
      status.textContent = '가져올 새 내용이 없어요. 이미 같거나 이 기기 쪽이 더 최근이에요.';
      return;
    }
    status.textContent = '';
    const parts = [a && `새 레시피 ${a}개`, u && `바뀐 레시피 ${u}개`].filter(Boolean).join(', ');
    const ok = await confirmDialog({
      title: '레시피를 가져올까요?',
      body: `${parts}를 이 기기에 반영해요.${plan.skip ? ` ${plan.skip}개는 이 기기 쪽이 더 최근이라 그대로 둬요.` : ''}`,
      confirmLabel: '가져오기',
    });
    if (!ok) return;
    try {
      const n = await applyImport(backup, plan, (i, total) => (status.textContent = `가져오는 중… ${i}/${total}`));
      showDataPage(app, { message: `레시피 ${n}개를 가져왔어요.` });
    } catch (err) {
      console.error(err);
      status.textContent =
        err?.name === 'QuotaExceededError'
          ? '기기 저장 공간이 부족해 일부만 가져왔어요. 공간을 비우고 같은 파일을 다시 가져오면 나머지가 들어와요.'
          : '가져오는 중에 문제가 생겨 일부만 가져왔어요. 같은 파일을 다시 가져와 주세요.';
    }
  });
}
