// One drawing per item, made for this game. 32 by 32, single colour.
const S = (d, f = '') => `<svg viewBox="0 0 32 32" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">${d}</g>${f && `<g fill="currentColor">${f}</g>`}</svg>`;
export const ICON = {
  race: S('<path d="M7 29V4M7 5h19l-5 6 5 6H7"/>', '<path d="M7 5h6v6H7zM13 11h6v6h-6z"/>'), trick: S('', '<path d="M16 2l4.200 9 9.800 1.200-7.200 6.800 1.900 9.700L16 23.900 7.300 28.700l1.900-9.700L2 12.200 11.800 11z"/>'),
  air: S('<path d="M3 27h13c2-6 3-9 4-14M21 9l2-6M27 13l3-5M25 19l5-1"/>', '<path d="M3 28c9 0 14-5 16-15l3 15z"/>'), slide: S('<path d="M4 5l24 22M20 27h8v-7"/>', '<circle cx="9" cy="19" r="5"/><circle cx="16" cy="25" r="4"/><circle cx="6" cy="27" r="3"/>'),
  life: S('', '<path d="M17 2c6 6 10 11 8 18a9.500 9.500 0 0 1-18 0c-1-5 2-8 3-12 2 1 3 3 3 5 3-3 4-7 4-11z"/>'),
  item: S('<path d="M5 12h22v16H5zM16 12v16M3 12h26M16 12C10 12 7 9 9 6s7 0 7 6c0-6 5-9 7-6s-1 6-7 6"/>'),
  poop: S('', '<path d="M17 2c1 3 5 4 4 8 4 0 5 3 4 6 5 1 6 6 3 9-2 3-6 3-12 3S6 28 4 25c-3-3-2-8 3-9-1-3 0-6 4-6 0-3 5-4 6-8zM11 18a2 2.400 0 1 0 .1 0zM21 18a2 2.400 0 1 0 .1 0z" fill-rule="evenodd"/>'),
  lax: S('<path d="M12 3h8v5h-8zM10 12h12v17H10zM12 8l-2 4M20 8l2 4"/>', '<path d="M10 17h12v8H10z"/>'), snow: S('<path d="M16 3v5M9 5l2 4M23 5l-2 4"/>', '<path d="M2 27c1-6 5-6 7-9s4-7 8-6 4 5 7 7 6 3 6 8z"/>'),
  stew: S('<path d="M10 9c-3-3 2-4 0-7M17 9c-3-3 2-4 0-7M23 9c-3-3 2-4 0-7M3 14h26M6 14c0 9 3 14 10 14s10-5 10-14"/>', '<path d="M7 17h18c-1 6-3 9-9 9s-8-3-9-9z"/>'), salami: S('<path d="M4 28l3-3M28 4l-3 3"/>', '<path d="M24 5c3 0 4 2 3 5L12 25c-2 2-5 3-7 1s-1-5 1-7L20 6c1-1 2-1 4-1z"/>'),
  plunger: S('<path d="M16 3v15"/>', '<path d="M8 27c0-6 3-10 8-10s8 4 8 10zM6 26h20v3.500H6z"/>'), loo: S('<path d="M7 7v22h18V7M4 7h24L25 3H7zM11 12h10v17H11z"/>', '<circle cx="18.500" cy="21" r="1.600"/><path d="M14 14.500h4v2.500h-4z"/>'),
  slipper: S('', '<path d="M3 21c0-5 4-6 7-8s4-6 9-6c7 0 10 6 10 11 0 4-2 5-6 5H7c-3 0-4 0-4-2zM18 10c-3 0-4 3-5 5 4 2 9 2 13 0 0-2-3-5-8-5zM4 25h25v3H4z" fill-rule="evenodd"/>'),
  goat: S('<path d="M10 11C4 11 3 5 5 2c1 4 4 5 7 6M22 11c6 0 7-6 5-9-1 4-4 5-7 6"/>', '<path d="M10 8h12l3 5-4 1-2 11-3 5-3-5-2-11-4-1zM12.500 13a1.500 1.500 0 1 0 .1 0zM19.500 13a1.500 1.500 0 1 0 .1 0z" fill-rule="evenodd"/>'), plough: S('<path d="M12 20V6h9l4 7v7M16 6v7h9"/>', '<path d="M2 16c5 2 6 8 5 13H1c2-4 2-9 1-13zM9 19h20v5H9z"/><circle cx="14" cy="26" r="3.500"/><circle cx="25" cy="26" r="3.500"/>'),
  ball: S('<path d="M3 9h7M2 15h5M4 21h6"/>', '<circle cx="21" cy="16" r="8.500"/>'), boost: S('<path d="M5 25l5-5M4 18l4-3M14 28l3-4"/>', '<path d="M28 4c-8 0-14 4-18 11l7 7c7-4 11-10 11-18z"/>'),
  mine: S('<path d="M16 3v5M16 24v5M3 16h5M24 16h5M7 7l3 3M22 22l3 3M7 25l3-3M22 10l3-3"/>', '<circle cx="16" cy="16" r="7"/>'), shove: S('<path d="M3 16h12M10 10l6 6-6 6M21 6v20M27 9v14"/>'),
  spring: S('<path d="M8 29h16M9 25l14-4M9 21l14-4M9 17l14-3M16 12V3M11 8l5-5 5 5"/>'), hook: S('<path d="M4 28L19 13M19 13c-5-5 3-13 9-7M19 13c5 5 13-3 7-9M14 12l6 6"/>'),
  ice: S('<path d="M16 3v26M5 9.500l22 13M27 9.500l-22 13M12 5l4 4 4-4M12 27l4-4 4 4"/>'), white: S('<path d="M8 22a6 6 0 0 1 0-12 8 8 0 0 1 15-1 6.500 6.500 0 0 1 1 13zM8 28h4M16 28h8"/>'),
  shell: S('<path d="M16 3l11 4v8c0 7-5 11-11 14C10 26 5 22 5 15V7zM16 9v13M11 15h10"/>'), payback: S('<path d="M27 8H11a7 7 0 0 0 0 14h4M21 2l6 6-6 6"/>', '<circle cx="22" cy="24" r="5"/>'),
  bang: S('<path d="M16 2l3 8 8-4-4 8 7 3-8 3 3 8-7-4-4 6-2-8-9 1 6-6-6-6 9 1z"/>'), cat: S('<path d="M9 20c0-5 3-7 7-7s7 2 7 7-3 8-7 6c-4 2-7-1-7-6z"/>', '<circle cx="6" cy="13" r="2.600"/><circle cx="12" cy="7" r="2.600"/><circle cx="20" cy="7" r="2.600"/><circle cx="26" cy="13" r="2.600"/>'),
  glide: S('<path d="M3 24c7 0 19-3 26-12M5 12h8M3 17h6"/>', '<path d="M17 5h9v5h-9z"/>'), momentum: S('<path d="M4 25a13 13 0 1 1 24 0M16 21l7-9"/>', '<circle cx="16" cy="21" r="3"/>'),
  thermals: S('<path d="M12 4a4 4 0 0 1 8 0v14a7 7 0 1 1-8 0zM16 11v12"/>', '<circle cx="16" cy="23" r="3.500"/>'), puffer: S('<path d="M11 4h10l7 6-3 6-3-2v14H10V14l-3 2-3-6zM10 18h12M10 23h12M16 5v23"/>'),
  loud: S('<path d="M4 12v8h5l8 6V6l-8 6zM22 11c3 3 3 7 0 10M26 7c5 5 5 13 0 18"/>'), long: S('<path d="M5 27C2 24 4 21 7 18L20 5c3-3 6-4 8-2s1 5-2 8L13 24c-3 3-6 5-8 3zM12 15l5 5M17 10l5 5"/>'),
  park: S('<path d="M3 27c10 0 15-4 17-13h9v13zM5 13l8-8M7 4l6 1-1 6"/>'), boombox: S('<path d="M3 11h26v15H3zM8 11V6h16v5M13 16h6"/>', '<circle cx="9" cy="19" r="3.500"/><circle cx="23" cy="19" r="3.500"/>'),
};
