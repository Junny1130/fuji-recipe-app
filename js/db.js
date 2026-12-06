// IndexedDB 저장소: recipes(레시피), photos(사진 원본+썸네일 Blob)
const DB_NAME = 'fuji-recipes';
const DB_VERSION = 1;

let dbPromise;

function openDB() {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        db.createObjectStore('recipes', { keyPath: 'id' });
        const photos = db.createObjectStore('photos', { keyPath: 'id' });
        photos.createIndex('recipeId', 'recipeId');
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  return dbPromise;
}

const asPromise = (req) =>
  new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });

async function store(name, mode = 'readonly') {
  const db = await openDB();
  return db.transaction(name, mode).objectStore(name);
}

export async function getAllRecipes() {
  return asPromise((await store('recipes')).getAll());
}

export async function getRecipe(id) {
  return asPromise((await store('recipes')).get(id));
}

export async function putRecipe(recipe) {
  return asPromise((await store('recipes', 'readwrite')).put(recipe));
}

export async function getPhoto(id) {
  return asPromise((await store('photos')).get(id));
}

export async function putPhoto(photo) {
  return asPromise((await store('photos', 'readwrite')).put(photo));
}

function done(t) {
  return new Promise((resolve, reject) => {
    t.oncomplete = () => resolve();
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
  });
}

// 레시피와 사진 변경을 한 번에 저장 (중간에 실패하면 아무것도 바뀌지 않는다)
export async function saveRecipe(recipe, newPhotos = [], removedPhotoIds = []) {
  const db = await openDB();
  const t = db.transaction(['recipes', 'photos'], 'readwrite');
  const photos = t.objectStore('photos');
  newPhotos.forEach((p) => photos.put(p));
  removedPhotoIds.forEach((id) => photos.delete(id));
  t.objectStore('recipes').put(recipe);
  return done(t);
}

// 레시피와 딸린 사진을 모두 지운다
export async function deleteRecipes(ids) {
  const db = await openDB();
  const t = db.transaction(['recipes', 'photos'], 'readwrite');
  const recipes = t.objectStore('recipes');
  const photos = t.objectStore('photos');
  const byRecipe = photos.index('recipeId');
  for (const id of ids) {
    recipes.delete(id);
    byRecipe.getAllKeys(id).onsuccess = (e) => e.target.result.forEach((k) => photos.delete(k));
  }
  return done(t);
}

export async function countRecipes() {
  return asPromise((await store('recipes')).count());
}

// 사파리가 저장 공간을 비우지 않도록 영구 저장을 요청 (거절돼도 앱은 그대로 동작)
export async function requestPersistence() {
  try {
    if (navigator.storage?.persist && !(await navigator.storage.persisted())) {
      await navigator.storage.persist();
    }
  } catch {
    /* 지원하지 않는 브라우저 */
  }
}
