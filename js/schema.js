// X-T30 III 기준 설정 항목 정의. 화면 표시와 (2단계) 입력 폼이 함께 쓴다.

// 필름 시뮬레이션: color는 앱 안에서 구분용으로 붙인 색(제조사 패키지 색 아님)
export const FILM_SIMS = [
  { id: 'provia', label: 'Provia / Standard', color: '#3F7FB5' },
  { id: 'velvia', label: 'Velvia / Vivid', color: '#B73A6C' },
  { id: 'astia', label: 'Astia / Soft', color: '#D493A3' },
  { id: 'classic-chrome', label: 'Classic Chrome', color: '#7E8C76' },
  { id: 'reala-ace', label: 'Reala Ace', color: '#3F9A8A' },
  { id: 'pro-neg-hi', label: 'Pro Neg. Hi', color: '#B7835A' },
  { id: 'pro-neg-std', label: 'Pro Neg. Std', color: '#A69E8B' },
  { id: 'classic-neg', label: 'Classic Neg.', color: '#5C7D96' },
  { id: 'nostalgic-neg', label: 'Nostalgic Neg.', color: '#C78A3A' },
  { id: 'eterna', label: 'Eterna / Cinema', color: '#4D6670' },
  { id: 'eterna-bb', label: 'Eterna Bleach Bypass', color: '#8D9196' },
  { id: 'acros', label: 'Acros', color: '#55585B', mono: true },
  { id: 'acros-ye', label: 'Acros + Ye', color: '#6A665A', mono: true },
  { id: 'acros-r', label: 'Acros + R', color: '#6B5A5A', mono: true },
  { id: 'acros-g', label: 'Acros + G', color: '#5A6B5E', mono: true },
  { id: 'monochrome', label: 'Monochrome', color: '#77797C', mono: true },
  { id: 'monochrome-ye', label: 'Monochrome + Ye', color: '#86826F', mono: true },
  { id: 'monochrome-r', label: 'Monochrome + R', color: '#876F6F', mono: true },
  { id: 'monochrome-g', label: 'Monochrome + G', color: '#6F8774', mono: true },
  { id: 'sepia', label: 'Sepia', color: '#8C6A45', mono: true },
];

const SIM_MAP = new Map(FILM_SIMS.map((s) => [s.id, s]));
export const simById = (id) => SIM_MAP.get(id) ?? { id, label: id || '미지정', color: '#888' };

export const OPTIONS = {
  grain: {
    off: '끔',
    'weak-small': '약함, 작은 입자',
    'strong-small': '강함, 작은 입자',
    'weak-large': '약함, 큰 입자',
    'strong-large': '강함, 큰 입자',
  },
  effect: { off: '끔', weak: '약함', strong: '강함' }, // 컬러 크롬, 컬러 크롬 FX 블루
  wb: {
    auto: '오토',
    'auto-white': '오토 화이트 우선',
    'auto-ambience': '오토 분위기 우선',
    daylight: '맑음',
    shade: '그늘',
    'fluor-1': '형광등 1',
    'fluor-2': '형광등 2',
    'fluor-3': '형광등 3',
    incandescent: '백열등',
    underwater: '수중',
    kelvin: '색온도 지정',
  },
  dr: { auto: '오토', DR100: 'DR100', DR200: 'DR200', DR400: 'DR400' },
};

// 숫자 설정의 범위와 단계 (카메라 메뉴와 같은 값)
export const NUMERIC = {
  highlight: { min: -2, max: 4, step: 0.5 },
  shadow: { min: -2, max: 4, step: 0.5 },
  color: { min: -4, max: 4, step: 1 },
  sharpness: { min: -4, max: 4, step: 1 },
  noiseReduction: { min: -4, max: 4, step: 1 },
  clarity: { min: -5, max: 5, step: 1 },
  wbShift: { min: -9, max: 9, step: 1 },
};

// 상세 화면의 묶음. kind: num(눈금 표시) / opt(선택지 이름) / text(자유 입력) / wb
export const SPEC_GROUPS = [
  {
    title: '톤',
    rows: [
      { key: 'dr', label: '다이나믹 레인지', kind: 'opt', options: 'dr' },
      { key: 'highlight', label: '하이라이트 톤', kind: 'num' },
      { key: 'shadow', label: '섀도우 톤', kind: 'num' },
    ],
  },
  {
    title: '색',
    rows: [
      { key: 'color', label: '컬러', kind: 'num' },
      { key: 'colorChrome', label: '컬러 크롬', kind: 'opt', options: 'effect' },
      { key: 'colorChromeFxBlue', label: '컬러 크롬 FX 블루', kind: 'opt', options: 'effect' },
      { key: 'wb', label: '화이트밸런스', kind: 'wb' },
    ],
  },
  {
    title: '질감',
    rows: [
      { key: 'grain', label: '그레인', kind: 'opt', options: 'grain' },
      { key: 'sharpness', label: '샤프니스', kind: 'num' },
      { key: 'noiseReduction', label: '노이즈 감소', kind: 'num' },
      { key: 'clarity', label: '클래리티', kind: 'num' },
    ],
  },
  {
    title: '노출',
    rows: [
      { key: 'iso', label: 'ISO 범위', kind: 'text' },
      { key: 'exposure', label: '노출 보정', kind: 'text' },
    ],
  },
];

// 카메라 커스텀 설정 자리 (C1~C7). 레시피의 cameraSlot에 1~7 또는 null
export const CAMERA_SLOTS = [1, 2, 3, 4, 5, 6, 7];
export const slotLabel = (n) => (n ? `C${n}` : '');

// 카메라 자리 순서(C1→C7)가 먼저, 자리가 없는 레시피는 최근에 고친 순서로
export function byCameraOrder(a, b) {
  const sa = a.cameraSlot || 99;
  const sb = b.cameraSlot || 99;
  return sa - sb || (b.updatedAt ?? 0) - (a.updatedAt ?? 0);
}

// +1.5, −2, 0 처럼 부호를 붙여 표시 (마이너스는 읽기 쉬운 − 기호)
export function fmtSigned(v) {
  if (v === null || v === undefined || v === '' || Number.isNaN(Number(v))) return '—';
  const n = Number(v);
  if (n === 0) return '0';
  return (n > 0 ? '+' : '−') + String(Math.abs(n));
}
