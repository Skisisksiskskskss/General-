// Inline line icons (24x24, round caps) so the site needs no icon font or emoji.
import { html } from '../lib/html.js';

const P = {
  home: 'M3 11.5 12 4l9 7.5M5.5 9.8V20h5v-5.5h3V20h5V9.8',
  cast: 'M8.5 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM2.5 20c0-3.6 2.7-6 6-6s6 2.4 6 6M16 11a3 3 0 1 0 0-6M17.5 14c2.4.5 4 2.6 4 5.5',
  mic: 'M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3ZM5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3M9 21h6',
  micOff: 'M15 10V6a3 3 0 0 0-5.8-1.1M9 9v3a3 3 0 0 0 4.6 2.5M5.5 11.5a6.5 6.5 0 0 0 10.9 4.8M18.5 11.5a6.4 6.4 0 0 1-.6 2.7M12 18v3M9 21h6M3 3l18 18',
  clapper: 'M3.5 9.5h17V19a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 19V9.5ZM3.5 9.5 3 6.6a1.5 1.5 0 0 1 1.2-1.7l13.4-2.4a1.5 1.5 0 0 1 1.7 1.2l.5 2.9-16.3 2.9ZM8 4.4l2.2 3.7M13 3.5l2.2 3.7',
  trophy: 'M7 4h10v5a5 5 0 0 1-10 0V4ZM7 6H4v1.5A3.5 3.5 0 0 0 7.5 11M17 6h3v1.5a3.5 3.5 0 0 1-3.5 3.5M12 14v3.5M8 21h8M9.5 17.5h5L15 21H9l.5-3.5Z',
  bag: 'M5 8h14l-1 12.5H6L5 8ZM9 8V6.5a3 3 0 0 1 6 0V8M9 11.5v.5M15 11.5v.5',
  book: 'M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5v-15ZM4 20.5A2.5 2.5 0 0 0 6.5 23H20v-5M8 7.5h8M8 11h6',
  gear: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM19.4 13.5l1.6 1.2-2 3.5-1.9-.7a7.5 7.5 0 0 1-2 1.2L14.8 21h-4l-.3-2.3a7.5 7.5 0 0 1-2-1.2l-1.9.7-2-3.5 1.6-1.2a7.6 7.6 0 0 1 0-2.4L4.6 9.9l2-3.5 1.9.7a7.5 7.5 0 0 1 2-1.2L10.8 3h4l.3 2.3a7.5 7.5 0 0 1 2 1.2l1.9-.7 2 3.5-1.6 1.2a7.6 7.6 0 0 1 0 2.4Z',
  star: 'm12 3 2.7 5.6 6.1.8-4.4 4.3 1 6.1L12 17l-5.4 2.8 1-6.1-4.4-4.3 6.1-.8L12 3Z',
  coin: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 16.5a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9Z',
  play: 'M7 4.5v15l12.5-7.5L7 4.5Z',
  pause: 'M7 4.5h3.5v15H7zM13.5 4.5H17v15h-3.5z',
  stop: 'M6 6h12v12H6z',
  record: 'M12 18a6 6 0 1 0 0-12 6 6 0 0 0 0 12Z',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  check: 'm5 12.5 4.5 4.5L19 7.5',
  x: 'M6 6l12 12M18 6 6 18',
  left: 'M15 5l-7 7 7 7',
  right: 'M9 5l7 7-7 7',
  down: 'M5 9l7 7 7-7',
  up: 'M5 15l7-7 7 7',
  arrow: 'M4 12h15M13 6l6 6-6 6',
  edit: 'M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4ZM13.5 6.5l4 4',
  trash: 'M4 7h16M9 7V4.5h6V7M6 7l1 13h10l1-13M10 11v5.5M14 11v5.5',
  copy: 'M9 9h10.5v11.5H9zM15 9V4.5H4.5V15H9',
  download: 'M12 4v11M7 10.5l5 5 5-5M4.5 20h15',
  upload: 'M12 16V5M7 9.5l5-5 5 5M4.5 20h15',
  link: 'M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1.2 1.2M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1.2-1.2',
  eye: 'M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12ZM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z',
  eyeOff: 'M3 3l18 18M10.6 5.6c.5-.1.9-.1 1.4-.1 6 0 9.5 6.5 9.5 6.5a17 17 0 0 1-2.9 3.7M6.6 6.6A17 17 0 0 0 2.5 12S6 18.5 12 18.5c1.6 0 3-.4 4.2-1.1M9.9 9.9a3 3 0 0 0 4.2 4.2',
  lock: 'M5.5 11h13v9.5h-13zM8 11V8a4 4 0 0 1 8 0v3',
  sparkle: 'M12 3c.6 4.7 2.3 6.4 7 7-4.7.6-6.4 2.3-7 7-.6-4.7-2.3-6.4-7-7 4.7-.6 6.4-2.3 7-7ZM19 15.5c.3 2 1 2.7 3 3-2 .3-2.7 1-3 3-.3-2-1-2.7-3-3 2-.3 2.7-1 3-3Z',
  dice: 'M5 3.5h14A1.5 1.5 0 0 1 20.5 5v14a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 19V5A1.5 1.5 0 0 1 5 3.5ZM8.5 8.5h.01M15.5 8.5h.01M12 12h.01M8.5 15.5h.01M15.5 15.5h.01',
  shuffle: 'M3.5 7h3.6a4 4 0 0 1 3.3 1.8l3.2 6.4a4 4 0 0 0 3.3 1.8h3.6M17.5 4l3 3-3 3M3.5 17h3.6a4 4 0 0 0 3.3-1.8M13.6 8.8A4 4 0 0 1 16.9 7h3.6M17.5 14l3 3-3 3',
  undo: 'M9 14 4.5 9.5 9 5M4.5 9.5H15a5 5 0 0 1 0 10h-3',
  redo: 'M15 14l4.5-4.5L15 5M19.5 9.5H9a5 5 0 0 0 0 10h3',
  timer: 'M12 21a8 8 0 1 0 0-16 8 8 0 0 0 0 16ZM12 9v4l2.5 2M10 2.5h4M19 5.5l1.5 1.5',
  volume: 'M4 9.5h3.5L12 5.5v13l-4.5-4H4v-5ZM16 9a4 4 0 0 1 0 6M18.5 6.5a7.5 7.5 0 0 1 0 11',
  mute: 'M4 9.5h3.5L12 5.5v13l-4.5-4H4v-5ZM16.5 9.5l5 5M21.5 9.5l-5 5',
  headphones: 'M4 15v-3a8 8 0 0 1 16 0v3M4 15a2 2 0 0 1 2-2h1.5v7H6a2 2 0 0 1-2-2v-3ZM20 15a2 2 0 0 0-2-2h-1.5v7H18a2 2 0 0 0 2-2v-3Z',
  monitor: 'M3.5 4.5h17v11.5h-17zM9 20h6M12 16v4',
  external: 'M14 4h6v6M20 4l-9 9M18 14v5.5H4.5V6H10',
  refresh: 'M20 11a8 8 0 0 0-14.6-4.5M4 4v3.5h3.5M4 13a8 8 0 0 0 14.6 4.5M20 20v-3.5h-3.5',
  alert: 'M12 3.5 2.5 20h19L12 3.5ZM12 10v4.5M12 17.5h.01',
  info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 11v5.5M12 7.5h.01',
  flag: 'M5 21V4M5 4.5c3-1.5 5.5 1.5 8.5 0s4.5-1 5.5-.5v9c-1-.5-2.5-1-5.5.5s-5.5-1.5-8.5 0',
  crown: 'M3.5 8l4.5 4 4-7 4 7 4.5-4-1.5 11h-14L3.5 8Z',
  bolt: 'M13 2.5 4.5 14H12l-1 7.5L19.5 10H12l1-7.5Z',
  shield: 'M12 3 4.5 6v6c0 4.5 3.2 7.8 7.5 9 4.3-1.2 7.5-4.5 7.5-9V6L12 3Z',
  swap: 'M7 4 3.5 7.5 7 11M3.5 7.5h13M17 13l3.5 3.5L17 20M20.5 16.5h-13',
  gift: 'M4 9h16v3.5H4zM5.5 12.5h13V21h-13zM12 9v12M12 9C10 4.5 6.5 5 7 7.2 7.3 8.6 9.8 9 12 9Zm0 0c2-4.5 5.5-4 5 -1.8-.3 1.4-2.8 1.8-5 1.8Z',
  palette: 'M12 3a9 9 0 1 0 0 18c1.2 0 1.8-.9 1.4-2-.6-1.6.4-3 2-3h2.2A3.4 3.4 0 0 0 21 12.6 9.4 9.4 0 0 0 12 3ZM7.5 12h.01M9.5 7.5h.01M14.5 7.5h.01',
  smile: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM8.5 14.5a4.5 4.5 0 0 0 7 0M9 9.5h.01M15 9.5h.01',
  user: 'M12 11.5a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4 21c0-4.4 3.6-7 8-7s8 2.6 8 7',
  logout: 'M15 4h4.5v16H15M10.5 16.5 6 12l4.5-4.5M6 12h10',
  bell: 'M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15L6 16ZM10 21h4',
  list: 'M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01',
  sun: 'M12 16.5a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9ZM12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4',
  moon: 'M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5Z',
  wand: 'M4 20 15 9M14 4.5v3M12.5 6h3M19 9.5v3M17.5 11h3M18 3.5v2M17 4.5h2',
  hand: 'M8 13V6.5a1.5 1.5 0 0 1 3 0V12M11 11V5a1.5 1.5 0 0 1 3 0v6M14 11V6.5a1.5 1.5 0 0 1 3 0V14a7 7 0 0 1-7 7c-2.5 0-4-1.2-5.3-3.2L3 15a1.5 1.5 0 0 1 2.5-1.7L8 16',
  brush: 'M14.5 4.5 19.5 9.5 11 18l-5-5 8.5-8.5ZM6 13c-2 0-3 1.5-3 3.5S2.5 20 2.5 20s3.2.5 5-1.5c1-1.1 1.4-2.5 1.4-3',
  eraser: 'M8.5 20H20M4.6 15.4 14 6a2 2 0 0 1 2.8 0l2.6 2.6a2 2 0 0 1 0 2.8L12 18.8l-1.2 1.2H8.5l-3.9-3.9a1 1 0 0 1 0-1.4ZM9 11l5.5 5.5',
  ballot: 'M5 4.5h14v15H5zM8.5 9l1.5 1.5 3-3M8.5 15h7',
  question: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM9.5 9.5a2.5 2.5 0 0 1 5 0c0 1.7-2.5 2-2.5 4M12 17h.01',
  type: 'M5 7V4.5h14V7M12 4.5v15M9 19.5h6',
  chat: 'M4 5h16v11H9l-5 4V5Z',
  wave: 'M2 12h2l2-5 3 10 3-14 3 12 2.5-6 1.5 3H22',
  scissors: 'M6 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM6 21a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM8.2 7.8 20 19M8.2 16.2 20 5',
  pin: 'M12 21s-7-6.4-7-11.5a7 7 0 0 1 14 0C19 14.6 12 21 12 21ZM12 12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z',
  calendar: 'M4.5 6h15v14h-15zM4.5 10.5h15M8.5 3.5v4M15.5 3.5v4',
  hash: 'M5 9h15M4 15h15M10 3.5 8 20.5M16 3.5l-2 17',
  layers: 'M12 3.5 21 8l-9 4.5L3 8l9-4.5ZM3 12.5l9 4.5 9-4.5M3 16.5 12 21l9-4.5',
  google: '',
  sliders: 'M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1M15 4v4M9 10v4M17 16v4',
  menu: 'M4 6.5h16M4 12h16M4 17.5h16',
  door: 'M5 21V3.5h10.5V21M15.5 5H19v16M2.5 21h19M12.5 12h.01',
  fire: 'M12 21.5c-4 0-7-2.8-7-6.8 0-3.8 3-5.8 3.8-9.2.2-.8 1.2-1 1.6-.3C11.6 7.4 12 9 12 9s1.1-1.1 1.4-2.8c.2-.8 1.2-1 1.7-.3 1.8 2.6 3.9 5.3 3.9 8.8 0 4-3 6.8-7 6.8Z',
  ear: 'M7 9a5 5 0 0 1 10 0c0 3.5-3.5 4.5-3.5 8a3 3 0 0 1-6 0M10 9a2 2 0 0 1 4 0c0 1.5-1.5 2-1.5 3.5'
};

export function Icon({ name, size, class: cls = '', title }) {
  const style = size ? `width:${size}px;height:${size}px` : '';
  if (name === 'google') {
    return html`<svg class=${'ic ' + cls} style=${style} viewBox="0 0 24 24" aria-hidden=${title ? null : 'true'}>
      <path fill="#4285F4" d="M21.6 12.2c0-.7-.1-1.4-.2-2H12v3.9h5.4a4.6 4.6 0 0 1-2 3v2.5h3.2c1.9-1.7 3-4.3 3-7.4Z"/>
      <path fill="#34A853" d="M12 22c2.7 0 5-.9 6.6-2.4l-3.2-2.5c-.9.6-2 1-3.4 1-2.6 0-4.8-1.8-5.6-4.1H3.1v2.6A10 10 0 0 0 12 22Z"/>
      <path fill="#FBBC05" d="M6.4 14c-.2-.6-.3-1.3-.3-2s.1-1.4.3-2V7.4H3.1a10 10 0 0 0 0 9.2L6.4 14Z"/>
      <path fill="#EA4335" d="M12 5.9c1.5 0 2.8.5 3.8 1.5l2.9-2.9A10 10 0 0 0 3.1 7.4L6.4 10c.8-2.3 3-4.1 5.6-4.1Z"/></svg>`;
  }
  const d = P[name] || P.star;
  return html`<svg class=${'ic ' + cls} style=${style} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"
    stroke-linecap="round" stroke-linejoin="round" aria-hidden=${title ? null : 'true'} role=${title ? 'img' : null}>
    ${title ? html`<title>${title}</title>` : null}<path d=${d}/></svg>`;
}

// The show's coin: a chunky cartoon token.
export function Coin({ size = 22 }) {
  return html`<svg class="token-coin" style=${`width:${size}px;height:${size}px`} viewBox="0 0 32 32" aria-hidden="true">
    <circle cx="16" cy="17" r="13" fill="#F5A410" stroke="#25122F" stroke-width="2.6"/>
    <circle cx="16" cy="15" r="13" fill="#FFC83A" stroke="#25122F" stroke-width="2.6"/>
    <circle cx="16" cy="15" r="8.2" fill="none" stroke="#F5A410" stroke-width="2.4"/>
    <path d="M16 10.5l1.4 2.9 3.1.4-2.3 2.2.6 3.1-2.8-1.5-2.8 1.5.6-3.1-2.3-2.2 3.1-.4z" fill="#FFF4C2" stroke="#25122F" stroke-width="1.4" stroke-linejoin="round"/>
  </svg>`;
}

// Logo mark: a round grinning face, the show's own mascot ("Gus").
export function LogoFace({ size = 38 }) {
  return html`<svg class="brand-face" style=${`width:${size}px;height:${size}px`} viewBox="0 0 48 48" aria-hidden="true">
    <circle cx="24" cy="25" r="20" fill="#FF5B3B" stroke="#25122F" stroke-width="3.2"/>
    <ellipse cx="17" cy="21" rx="3.6" ry="4.6" fill="#fff" stroke="#25122F" stroke-width="2.4"/>
    <ellipse cx="31" cy="21" rx="3.6" ry="4.6" fill="#fff" stroke="#25122F" stroke-width="2.4"/>
    <circle cx="17.8" cy="22" r="1.8" fill="#25122F"/><circle cx="31.8" cy="22" r="1.8" fill="#25122F"/>
    <path d="M14 29c3 6 17 6 20 0" fill="#7A1F3D" stroke="#25122F" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M18 31.5h12" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/>
    <path d="M20 6c1-3 5-3 5 0 2-2 5 0 3 3" fill="none" stroke="#25122F" stroke-width="3" stroke-linecap="round"/>
  </svg>`;
}
