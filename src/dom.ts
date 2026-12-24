// Tiny helpers for building the HTML that sits on top of the 3D picture.

type Child = Node | string | null | undefined;

/** el('div.card', 'hello') → <div class="card">hello</div>. Text is always safe text, never HTML. */
export function el<K extends keyof HTMLElementTagNameMap = 'div'>(spec: string, ...children: Child[]): HTMLElementTagNameMap[K] {
  const [tag, ...classes] = spec.split('.');
  const e = document.createElement(tag || 'div') as HTMLElementTagNameMap[K];
  if (classes.length) e.className = classes.join(' ');
  for (const c of children) if (c != null) e.append(c);
  return e;
}

export function button(label: Child, cls: string, onClick: () => void): HTMLButtonElement {
  const b = el<'button'>(`button.btn${cls ? '.' + cls : ''}`, label);
  b.type = 'button';
  b.addEventListener('click', onClick);
  return b;
}

const NS = 'http://www.w3.org/2000/svg';
/** Small line icons, so we don't depend on which emoji a tablet has. */
const ICONS = {
  heart: 'M12 21C5 15 2 11.5 2 7.8 2 4.6 4.4 2.5 7 2.5c2 0 3.900 1.100 5 3 1.100-1.900 3-3 5-3 2.600 0 5 2.100 5 5.300 0 3.700-3 7.200-10 13.200z',
  pause: 'M6 4h4v16H6zM14 4h4v16h-4z',
  play: 'M7 4l13 8-13 8z',
  sound: 'M3 9v6h4l6 5V4L7 9zM16 8.500c1.300 1 2 2.200 2 3.500s-.7 2.500-2 3.500zM16 4.500c3 1.500 5 4.200 5 7.500s-2 6-5 7.500v-2c2-1.200 3.200-3.200 3.200-5.500S18 7.700 16 6.500z',
  mute: 'M3 9v6h4l6 5V4L7 9zM15.500 9.500l1.400-1.400 2.100 2.100 2.100-2.100 1.400 1.400-2.100 2.100 2.100 2.100-1.400 1.400-2.100-2.100-2.100 2.100-1.400-1.400 2.100-2.100z',
  crown: 'M3 19h18v2.500H3zM3 17L1.800 6.500l5.700 4L12 3l4.500 7.500 5.700-4L21 17z',
  star: 'M12 2l3 6.500 7 .8-5.200 4.800 1.400 7L12 17.600 5.800 21.100l1.400-7L2 9.300l7-.8z',
};
export type IconName = keyof typeof ICONS;

export function icon(name: IconName): SVGSVGElement {
  const s = document.createElementNS(NS, 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS(NS, 'path');
  p.setAttribute('d', ICONS[name]);
  s.append(p);
  return s;
}
