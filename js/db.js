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
