// 올린 사진을 기기에 저장하기 좋은 크기로 줄인다.
// 원본(2600만 화소 등)을 그대로 두면 저장 공간이 금방 찬다.
const FULL_EDGE = 2048; // 상세 화면·크게 보기용 긴 변
const THUMB_EDGE = 600; // 목록 카드용 긴 변

async function decode(file) {
  try {
    return await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    // createImageBitmap이 못 여는 형식은 <img>로 한 번 더 시도
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      return img;
    } finally {
      URL.revokeObjectURL(url);
    }
  }
}

function resize(src, maxEdge, quality) {
  const w = src.naturalWidth || src.width;
  const h = src.naturalHeight || src.height;
  const s = Math.min(1, maxEdge / Math.max(w, h));
  const c = document.createElement('canvas');
  c.width = Math.round(w * s);
  c.height = Math.round(h * s);
  const g = c.getContext('2d');
  g.imageSmoothingQuality = 'high';
  g.drawImage(src, 0, 0, c.width, c.height);
  return new Promise((resolve, reject) =>
    c.toBlob((b) => (b ? resolve(b) : reject(new Error('이미지 변환 실패'))), 'image/jpeg', quality)
  );
}

export async function processImage(file) {
  const src = await decode(file);
  try {
    const full = await resize(src, FULL_EDGE, 0.86);
    const thumb = await resize(src, THUMB_EDGE, 0.8);
    return { full, thumb };
  } finally {
    src.close?.();
  }
}
