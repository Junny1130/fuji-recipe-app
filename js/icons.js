// 설정 항목별 작은 아이콘 (직접 그린 단순한 기호)
const svg = (body, extra = '') => `<svg viewBox="0 0 24 24" aria-hidden="true" ${extra}>${body}</svg>`;
const textBox = (t, size = 10.5) =>
  svg(
    `<rect x="1.5" y="4" width="21" height="16" rx="3.5" fill="currentColor"/>
     <text x="12" y="15.8" text-anchor="middle" font-size="${size}" font-weight="800" font-family="system-ui, sans-serif" fill="var(--icon-bg)">${t}</text>`
  );

export const SETTING_ICONS = {
  filmSim: svg(
    `<rect x="3" y="5" width="18" height="14" rx="2" fill="none" stroke="currentColor" stroke-width="2"/>
     <rect x="7.5" y="8.5" width="9" height="7" rx="1" fill="currentColor"/>
     <path d="M5 8h.01M5 12h.01M5 16h.01M19 8h.01M19 12h.01M19 16h.01" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>`
  ),
  dr: textBox('DR'),
  wb: textBox('WB'),
  iso: textBox('ISO', 8.5),
  exposure: textBox('±', 13),
  grain: svg(
    [[6, 7], [12, 5], [17, 8], [8, 12], [14, 11], [18, 14], [5, 17], [11, 17], [16, 19]]
      .map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="${i % 3 === 0 ? 1.8 : 1.3}" fill="currentColor"/>`)
      .join('')
  ),
  colorChrome: svg(
    `<circle cx="9" cy="9.5" r="5" fill="#E5484D"/>
     <circle cx="15" cy="9.5" r="5" fill="#F5B83D" style="mix-blend-mode:multiply"/>
     <circle cx="12" cy="15" r="5" fill="#30A46C" style="mix-blend-mode:multiply"/>`
  ),
  colorChromeFxBlue: svg(`<circle cx="12" cy="12" r="7.5" fill="#2F7DE1"/>`),
  color: svg(
    ['#E5484D', '#F76B15', '#F5B83D', '#30A46C', '#12A594', '#2F7DE1', '#8E4EC6']
      .map((c, i) => `<rect x="${3.5 + i * 2.5}" y="5" width="1.6" height="14" rx=".8" fill="${c}"/>`)
      .join('')
  ),
  sharpness: svg(`<path d="M12 4.5l8 14H4z" fill="currentColor"/>`),
  highlight: svg(
    `<circle cx="12" cy="12" r="4" fill="currentColor"/>
     <path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M5.6 18.4L7 17M17 7l1.4-1.4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>`
  ),
  shadow: svg(
    `<circle cx="12" cy="12" r="7.5" fill="none" stroke="currentColor" stroke-width="2"/>
     <path d="M12 4.5a7.5 7.5 0 0 1 0 15z" fill="currentColor"/>`
  ),
  noiseReduction: svg(
    `<path d="M4 12h2l1.5-4 2 8 2-11 2 13 2-9 1.5 5 1.5-2H20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>`
  ),
  clarity: svg(
    `<path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>
     <circle cx="12" cy="12" r="3" fill="currentColor"/>`
  ),
  settings: svg(
    `<circle cx="12" cy="12" r="3" fill="none" stroke="currentColor" stroke-width="2"/>
     <path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>`
  ),
  note: svg(
    `<path d="M6 3.5h9l3.5 3.5v13.5H6z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>
     <path d="M9 11h6M9 15h6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>`
  ),
  link: svg(
    `<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>`
  ),
};
