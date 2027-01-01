// h('button.pieno', { onclick }, 'Testo'): quanto basta per non scrivere HTML a
// stringhe. I nomi li scelgono gli amici, e cosi' finiscono sempre come testo.
export function h(chi, attributi, ...figli) {
  const [tag, ...classi] = chi.split('.');
  const nodo = document.createElement(tag || 'div');
  if (classi.length) nodo.className = classi.join(' ');
  for (const [k, v] of Object.entries(attributi ?? {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) nodo[k] = v;
    else if (k === 'classe') nodo.classList.add(...v.split(' ').filter(Boolean));
    else if (k === 'stile') for (const [p, x] of Object.entries(v)) nodo.style.setProperty(p, x);
    else nodo.setAttribute(k, v === true ? '' : v);
  }
  nodo.append(...figli.flat(3).filter((f) => f !== null && f !== undefined && f !== false));
  return nodo;
}

const SVG = 'http://www.w3.org/2000/svg';
export function semino(lettera, classe) {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('class', classe);
  svg.setAttribute('aria-hidden', 'true');
  const uso = document.createElementNS(SVG, 'use');
  uso.setAttribute('href', `#seme-${lettera}`);
  svg.append(uso);
  return svg;
}
