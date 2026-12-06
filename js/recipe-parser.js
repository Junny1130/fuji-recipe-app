// 캡처에서 읽은 글자(인스타그램 캡션 등)를 레시피 설정값으로 바꾼다.
// 글자 인식은 틀리기 쉬우니, 확실한 것만 채우고 나머지는 비워 둔다.
import { FILM_SIMS, NUMERIC } from './schema.js';

// ---------- 필름 시뮬레이션 이름 ----------
// 긴 이름부터 검사해야 'eterna bleach'가 'eterna'로 잘못 잡히지 않는다
const SIM_ALIASES = [
  ['eterna-bb', /eterna\s*bleach|bleach\s*bypass|블리치\s*바이패스/],
  ['reala-ace', /real?a\s*ace|리얼라/],
  ['nostalgic-neg', /nostalgic|노스탤직|노스텔직/],
  ['classic-neg', /classic\s*neg|클래식\s*네거티브|클래식\s*네가/],
  ['classic-chrome', /classic\s*chrome|클래식\s*크롬/],
  ['pro-neg-hi', /pro\s*neg\.?\s*(hi|high)|프로\s*네그?\s*하이/],
  ['pro-neg-std', /pro\s*neg\.?\s*(std|standard)|프로\s*네그?\s*(스탠다드|std)/],
  ['eterna', /eterna|cinema|이테르나|에테르나/],
  ['acros', /acros|아크로스/],
  ['monochrome', /monochrome|모노크롬/],
  ['sepia', /sepia|세피아/],
  ['velvia', /velvia|vivid|벨비아/],
  ['astia', /astia|아스티아/],
  ['provia', /provia|프로비아/],
];

// 흑백 필터: Acros+R, Monochrome (Ye), Acros Red Filter 등
function monoFilter(s) {
  const m = s.match(/(?:\+\s*|\(\s*|\s|filter\s*:?\s*)(yellow|ye|red|r|green|g|옐로우?|레드|그린)(?![a-z])/i);
  if (!m) return '';
  const f = m[1].toLowerCase();
  if (f.startsWith('y') || f.startsWith('옐')) return '-ye';
  if (f.startsWith('r') || f.startsWith('레')) return '-r';
  if (f.startsWith('g') || f.startsWith('그')) return '-g';
  return '';
}

// loose=false: 'vivid'·'cinema'처럼 평범한 낱말로도 쓰이는 별칭은 건너뛴다(이름표 없는 줄을 볼 때)
const LOOSE_ONLY = /^(vivid|cinema|standard|soft)$/;
export function matchSim(s, loose = true) {
  const low = s.toLowerCase();
  for (const [id, re] of SIM_ALIASES) {
    const m = low.match(re);
    if (!m || (!loose && LOOSE_ONLY.test(m[0].trim()))) continue;
    if (id === 'acros' || id === 'monochrome') {
      const withFilter = id + monoFilter(low.slice(low.search(re)));
      return FILM_SIMS.some((f) => f.id === withFilter) ? withFilter : id;
    }
    return id;
  }
  // 'Standard'·'Soft' 단독은 다른 낱말과 겹치기 쉬워 이름표가 있을 때만 받는다
  if (loose && /^\s*standard\b/.test(low)) return 'provia';
  if (loose && /^\s*soft\b/.test(low)) return 'astia';
  return null;
}

// ---------- 값 읽기 ----------
const NUM = /([+-]?)\s?(\d{1,2})(?:\s?[.,]\s?(5|0))?(?!\s*\/\s*\d)/;

// 글자 인식이 자주 헷갈리는 모양을 바로잡는다
function clean(s) {
  return s
    .replace(/[−–—‒﹣－]/g, '-')
    .replace(/[＋]/g, '+')
    .replace(/[：﹕]/g, ':')
    .replace(/½/g, '.5')
    .replace(/^\s*[1il|][s5][o0](?=\s*:)/i, 'ISO') // 줄 앞 'ISO:'를 '150:'으로 읽은 경우
    .replace(/([+-])\s?[lI|](?=[\s,.)]|$)/g, '$11') // +l → +1
    .replace(/([+-])\s?[oO](?=[\s,.)]|$)/g, '$10') // +O → +0
    .replace(/\s+/g, ' ')
    .trim();
}

function readNumber(value, rangeKey) {
  const m = value.match(NUM);
  if (!m) {
    if (/\b(off|zero|standard|std|normal)\b|표준|끔/i.test(value)) return 0;
    return null;
  }
  let n = Number(m[2]) + (m[3] === '5' ? 0.5 : 0);
  if (m[1] === '-') n = -n;
  const r = NUMERIC[rangeKey];
  if (n < r.min || n > r.max) return null; // 범위를 벗어나면 잘못 읽은 것으로 본다
  return Math.round(n / r.step) * r.step;
}

function readEffect(value) {
  if (/strong|high|강/i.test(value)) return 'strong';
  if (/weak|low|약/i.test(value)) return 'weak';
  if (/off|none|끔|없음/i.test(value)) return 'off';
  return null;
}

function readGrain(value) {
  const rough = readEffect(value);
  if (rough === 'off') return { rough: 'off' };
  const size = /large|big|큰|크게|대/i.test(value) ? 'large' : /small|작은|작게|소/i.test(value) ? 'small' : null;
  return { rough, size };
}

const WB_MODES = [
  ['auto-white', /white\s*prio|화이트\s*우선/i],
  ['auto-ambience', /ambien|분위기/i],
  ['kelvin', /\d{4,5}\s?k\b|kelvin|켈빈|색온도/i],
  ['daylight', /daylight|fine|sunny|맑음|주광/i],
  ['shade', /shade|그늘/i],
  ['fluor-1', /fluor\w*\s*(light\s*)?-?\s*1|형광등\s*1/i],
  ['fluor-2', /fluor\w*\s*(light\s*)?-?\s*2|형광등\s*2/i],
  ['fluor-3', /fluor\w*\s*(light\s*)?-?\s*3|형광등\s*3/i],
  ['incandescent', /incandescent|tungsten|백열/i],
  ['underwater', /underwater|수중/i],
  ['auto', /\bauto\b|오토|자동|\bawb\b/i],
];

function readWB(value) {
  const out = {};
  for (const [mode, re] of WB_MODES) {
    if (re.test(value)) {
      out.mode = mode;
      break;
    }
  }
  const k = value.match(/(\d{4,5})\s?k\b/i);
  if (k && Number(k[1]) >= 2500 && Number(k[1]) <= 10000) {
    out.mode = 'kelvin';
    out.kelvin = Number(k[1]);
  }
  Object.assign(out, readShift(value));
  return out;
}

// +2 Red & -4 Blue, R+2 B-4, Red: 2, Blue: -4, 빨강 +2 파랑 -4
function readShift(value) {
  const out = {};
  const pick = (names) => {
    const after = value.match(new RegExp(`(?:^|[^a-z])(?:${names})\\s*:?\\s*([+-]?\\s?\\d{1,2})(?!\\d)`, 'i'));
    const before = value.match(new RegExp(`([+-]?\\s?\\d{1,2})\\s*(?:${names})(?![a-z])`, 'i'));
    const m = after || before;
    if (!m) return null;
    const n = Number(m[1].replace(/\s/g, ''));
    return Math.abs(n) <= 9 ? n : null;
  };
  const r = pick('red|r|레드|빨강|적');
  const b = pick('blue|b|블루|파랑|청');
  if (r !== null) out.r = r;
  if (b !== null) out.b = b;
  return out;
}

function readDR(value) {
  const m = value.match(/(100|200|400)/);
  if (m) return `DR${m[1]}`;
  if (/auto|오토|자동/i.test(value)) return 'auto';
  return null;
}

// "Auto up to ISO 6400", "ISO 160 - 3200", "Auto (max 12800)"
function readISO(value) {
  const nums = (value.match(/\d{3,5}/g) || []).map(Number).filter((n) => n >= 80 && n <= 51200);
  if (/auto|오토|자동/i.test(value)) {
    return nums.length ? `오토, 최대 ${Math.max(...nums)}` : '오토';
  }
  if (nums.length >= 2) return `ISO ${Math.min(...nums)} ~ ${Math.max(...nums)}`;
  if (nums.length === 1) return `ISO ${nums[0]}`;
  return null;
}

// "+1/3 to +2/3", "-2/3", "0 to +1", "+1/3 ~ +1"
function readExposure(value) {
  const parts = value.match(/[+-]?\s?\d(?:\s?\/\s?3)?(?:\s?[.,]\s?\d)?/g);
  if (!parts) return null;
  const fmt = (p) => {
    const t = p.replace(/\s/g, '').replace(',', '.');
    if (/^[+-]?0$/.test(t)) return '0';
    return t.replace(/^-/, '−').replace(/^(?=\d)/, '+');
  };
  const vals = parts.slice(0, 2).map(fmt);
  if (vals.some((v) => !/^[+−]?\d(\/3|\.\d)?$/.test(v) && v !== '0')) return null;
  return vals.join(' ~ ');
}

// ---------- 항목 이름 ----------
// 순서가 중요하다: 'Color Chrome FX Blue' → 'Color Chrome' → 'Color'
const FIELDS = [
  { key: 'filmSim', re: /^(film\s*sim\w*|simulation|sim|필름\s*시뮬\S*|필름|시뮬레이션)/i },
  { key: 'grainSize', re: /^(grain\s*size|입자\s*크기|그레인\s*크기|size)/i },
  { key: 'grain', re: /^(grain(\s*effect)?(\s*roughness)?|그레인(\s*효과)?|입자)/i },
  { key: 'colorChromeFxBlue', re: /^((colou?r\s*chrome\s*)?(fx|effect)\s*blue|cc\s*fx(\s*blue)?|ccfxb?|컬러\s*크롬\s*(fx|이펙트)?\s*블루|fx\s*블루)/i },
  { key: 'colorChrome', re: /^(colou?r\s*chrome(\s*effect)?|cc|ccE|컬러\s*크롬(\s*효과)?)/i },
  { key: 'wbShift', re: /^((wb|white\s*balance)\s*shift|shift|시프트|화이트\s*밸런스\s*시프트)/i },
  { key: 'wb', re: /^(white\s*balance|wb|awb|화이트\s*밸런스|화밸)/i },
  { key: 'dr', re: /^(dynamic\s*range|d\s*-?\s*range|dr|다이나믹\s*레인지)/i },
  { key: 'toneCurve', re: /^(tone\s*curve|톤\s*커브)/i },
  { key: 'highlight', re: /^(highlights?(\s*tone)?|하이라이트(\s*톤)?|hl)/i },
  { key: 'shadow', re: /^(shadows?(\s*tone)?|섀도우?(\s*톤)?|쉐도우?(\s*톤)?|새도우?(\s*톤)?)/i },
  { key: 'color', re: /^(colou?r|saturation|컬러|색상|채도)/i },
  { key: 'sharpness', re: /^(sharp(ness|ening)?|샤프니스|샤픈|선명도)/i },
  { key: 'noiseReduction', re: /^(noise\s*reduction|high\s*iso\s*nr|nr|노이즈(\s*감소|\s*리덕션)?)/i },
  { key: 'clarity', re: /^(clarity|클래리티|명료도|선명함)/i },
  { key: 'iso', re: /^(iso(\s*range)?|감도)/i },
  { key: 'exposure', re: /^(exposure(\s*comp\w*)?|exp\.?\s*comp\.?|ev|노출(\s*보정)?)/i },
];

// 이름 뒤에 영문자가 이어지면 다른 낱말이다 (DR ↔ Dramatic, Color ↔ Colorful)
// 한글은 \b가 통하지 않아 이 방식으로 끝을 확인한다
for (const f of FIELDS) f.re = new RegExp(`${f.re.source}(?![a-z])`, 'i');

// 한 줄을 '항목 이름 + 값'으로 나눈다. 줄 앞의 글머리 기호·이모지·번호는 버린다
function splitLabel(line) {
  const body = line.replace(/^[^a-z가-힣]+/i, '');
  for (const f of FIELDS) {
    const m = body.match(f.re);
    if (m) return { key: f.key, value: body.slice(m[0].length).replace(/^\s*[:=\-]?\s*(?=[^\d])|^\s*[:=]\s*/, '').trim() || '' };
  }
  return null;
}

// 'DR400, Highlight -1, Shadow +1'처럼 한 줄에 여러 항목이 있으면 나눈다.
// 'Weak, Small'처럼 쉼표 뒤가 항목 이름이 아니면 앞 항목의 값으로 이어 붙인다
function splitSegments(line) {
  const out = [];
  for (const piece of line.split(/\s*[,;]\s*|\s+\/\s+(?=[a-z가-힣])/i)) {
    if (!out.length || splitLabel(piece)) out.push(piece);
    else out[out.length - 1] += `, ${piece}`;
  }
  return out;
}

// ---------- 해시태그 → 앱 태그 ----------
const TAG_MAP = [
  ['인물', /portrait|인물|people/i],
  ['풍경', /landscape|풍경|nature/i],
  ['야경', /night|야경/i],
  ['거리', /street|거리|스냅/i],
  ['여행', /travel|여행/i],
  ['일상', /daily|일상|everyday/i],
];

const LABELS = {
  filmSim: '필름 시뮬레이션',
  grain: '그레인',
  colorChrome: '컬러 크롬',
  colorChromeFxBlue: '컬러 크롬 FX 블루',
  wb: '화이트밸런스',
  wbShift: '화이트밸런스 시프트',
  dr: '다이나믹 레인지',
  highlight: '하이라이트 톤',
  shadow: '섀도우 톤',
  color: '컬러',
  sharpness: '샤프니스',
  noiseReduction: '노이즈 감소',
  clarity: '클래리티',
  iso: 'ISO 범위',
  exposure: '노출 보정',
};
export const FIELD_LABELS = LABELS;

/**
 * @returns {{ filmSim?: string, settings: object, name?: string, source?: string, tags: string[],
 *            found: string[], missing: string[] }}
 *   found/missing: LABELS의 키. 채운 항목과 못 찾은 항목
 */
export function parseRecipeText(raw) {
  const lines = raw
    .split(/\r?\n|[|•]\s/)
    .map(clean)
    .filter(Boolean)
    .flatMap(splitSegments);

  const out = { settings: {}, tags: [] };
  const s = out.settings;
  const wb = {};
  let grain = {};

  for (const line of lines) {
    const hit = splitLabel(line);
    if (!hit) continue;
    const v = hit.value;
    switch (hit.key) {
      case 'filmSim': {
        const id = matchSim(v);
        if (id && !out.filmSim) out.filmSim = id;
        break;
      }
      case 'grain':
        grain = { ...grain, ...Object.fromEntries(Object.entries(readGrain(v)).filter(([, x]) => x)) };
        break;
      case 'grainSize': {
        const g = readGrain(v);
        if (g.size) grain.size = g.size;
        break;
      }
      case 'colorChrome':
      case 'colorChromeFxBlue': {
        const e = readEffect(v);
        if (e && s[hit.key] === undefined) s[hit.key] = e;
        break;
      }
      case 'wb':
        Object.assign(wb, readWB(v));
        break;
      case 'wbShift':
        Object.assign(wb, readShift(v));
        break;
      case 'dr': {
        const d = readDR(v);
        if (d) s.dr = d;
        break;
      }
      case 'toneCurve': {
        // "Tone Curve: H -1, S +1"
        const h = v.match(/h\w*\s*:?\s*([+-]?\s?\d(?:[.,]5)?)/i);
        const sh = v.match(/s\w*\s*:?\s*([+-]?\s?\d(?:[.,]5)?)/i);
        if (h) s.highlight = readNumber(h[1], 'highlight') ?? s.highlight;
        if (sh) s.shadow = readNumber(sh[1], 'shadow') ?? s.shadow;
        break;
      }
      case 'highlight':
      case 'shadow':
      case 'color':
      case 'sharpness':
      case 'noiseReduction':
      case 'clarity': {
        const n = readNumber(v, hit.key);
        if (n !== null && s[hit.key] === undefined) s[hit.key] = n;
        break;
      }
      case 'iso': {
        const t = readISO(v);
        if (t && !s.iso) s.iso = t;
        break;
      }
      case 'exposure': {
        const t = readExposure(v);
        if (t && !s.exposure) s.exposure = t;
        break;
      }
    }
  }

  // 그레인: 거칠기만 있으면 작은 입자로 본다 (카메라 기본값)
  if (grain.rough === 'off') s.grain = 'off';
  else if (grain.rough) s.grain = `${grain.rough}-${grain.size || 'small'}`;

  if (Object.keys(wb).length) s.wb = wb;

  // 항목 이름 없이 'DR400'처럼만 쓴 경우
  const all = lines.join('\n');
  if (!s.dr) {
    const m = all.match(/\bDR\s?-?(100|200|400)\b/i);
    if (m) s.dr = `DR${m[1]}`;
  }
  // 이름표 없이 필름 이름만 있는 경우: 'Classic Chrome' 한 줄 등
  if (!out.filmSim) {
    for (const line of lines) {
      if (line.length > 40 || line.includes('#')) continue;
      const id = matchSim(line, false);
      if (id) {
        out.filmSim = id;
        break;
      }
    }
  }

  // 출처: 게시물 머리의 '계정이름 • 팔로우' → 여러 줄 맨 앞에 되풀이되는 계정이름
  // (인스타 캡션은 '계정이름 본문'으로 시작한다) → 본문의 @계정
  const head = all.match(/(?:^|\n)\s*([a-z0-9._]{3,30})\s*[•·.✓✔]?\s*(?:follow|following|팔로우|팔로잉)(?![a-z])/i);
  const firsts = lines.map((l) => l.match(/^([a-z0-9._]{3,30})(?=\s|$)/i)?.[1]).filter((t) => t && /[._\d]/.test(t));
  const repeated = firsts.find((t, i) => firsts.indexOf(t) !== i);
  const at = all.match(/@([a-z0-9._]{3,30})/i);
  const handle = (head && head[1]) || repeated || (at && at[1]);
  if (handle) out.source = `@${handle.replace(/\.$/, '')}`;

  // 레시피 이름: 'OOO Recipe', '[레시피] OOO' 같은 짧은 줄
  for (const raw of lines) {
    const line = handle && raw.startsWith(`${handle} `) ? raw.slice(handle.length + 1) : raw;
    if (line.length > 50 || splitLabel(line)) continue;
    if (/recipe|레시피/i.test(line)) {
      const name = line
        .replace(/#\S+/g, '')
        .replace(/fuji\s*film|fujifilm|후지\s*필름|x-?t\s?30\s*(iii|ii|3)?|film\s*recipes?|recipes?|레시피/gi, '')
        .replace(/[\[\]【】「」()<>"“”'‘’:|]/g, ' ')
        .replace(/^[^a-z0-9가-힣]+|[^a-z0-9가-힣)]+$/gi, '')
        .replace(/\s+/g, ' ')
        .trim();
      if (name.length >= 2) {
        out.name = name;
        break;
      }
    }
  }

  // 해시태그 → 앱 태그
  const hashtags = all.match(/#[^\s#]+/g) || [];
  for (const [tag, re] of TAG_MAP) if (hashtags.some((h) => re.test(h))) out.tags.push(tag);

  // 무엇을 찾았는지
  const found = [];
  if (out.filmSim) found.push('filmSim');
  for (const k of ['dr', 'grain', 'colorChrome', 'colorChromeFxBlue', 'highlight', 'shadow', 'color', 'sharpness', 'noiseReduction', 'clarity', 'iso', 'exposure']) {
    if (s[k] !== undefined) found.push(k);
  }
  if (wb.mode || wb.kelvin) found.push('wb');
  if (wb.r !== undefined || wb.b !== undefined) found.push('wbShift');
  out.found = found;
  out.missing = Object.keys(LABELS).filter((k) => !found.includes(k));
  return out;
}
