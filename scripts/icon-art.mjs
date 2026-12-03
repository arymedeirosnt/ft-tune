/**
 * Ícone do FT-Tune em SVG paramétrico.
 *
 * Mantém a família visual do FT-Loop/Flytech: placa laranja com gradiente,
 * glifo escuro e nada de brilho difuso — o mesmo desenho é usado no favicon,
 * no ícone do app (192/512), no maskable e no apple-touch.
 */

const PLATE = `
  <linearGradient id="plate" x1="0" y1="0" x2="0.72" y2="1">
    <stop offset="0" stop-color="#FFB482"/>
    <stop offset="0.42" stop-color="#FF6B1A"/>
    <stop offset="1" stop-color="#CE3C05"/>
  </linearGradient>
  <linearGradient id="gloss" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#FFFFFF" stop-opacity="0.38"/>
    <stop offset="0.48" stop-color="#FFFFFF" stop-opacity="0"/>
  </linearGradient>`;

/** Diapasão: duas hastes, arco inferior, haste central e base. */
const FORK = `
  <g fill="none" stroke="#0B0B0D" stroke-width="44" stroke-linecap="round">
    <path d="M186 130v96a70 70 0 0 0 140 0v-96"/>
    <path d="M256 296v78"/>
  </g>
  <rect x="196" y="374" width="120" height="30" rx="15" fill="#0B0B0D"/>`;

const GLYPH_BOX = { x: 186, y: 130, w: 140, h: 274 };

/**
 * @param {object} [options]
 * @param {number}  [options.radius]      raio dos cantos no viewBox 512
 * @param {boolean} [options.square]      true = placa sangrada (sem cantos arredondados)
 * @param {number}  [options.glyphScale]  escala do glifo dentro da área segura
 * @param {boolean} [options.gloss]       brilho superior
 */
export function iconSvg({ radius = 112, square = false, glyphScale = 1, gloss = true } = {}) {
  const scale = 1 / glyphScale;
  const cx = GLYPH_BOX.x + GLYPH_BOX.w / 2;
  const cy = GLYPH_BOX.y + GLYPH_BOX.h / 2;
  const transform = glyphScale === 1 ? '' : ` transform="translate(${(1 - scale) * cx} ${(1 - scale) * cy}) scale(${scale})"`;
  const r = square ? 0 : radius;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <defs>${PLATE}</defs>
  <rect width="512" height="512" rx="${r}" fill="url(#plate)"/>
  ${gloss ? `<rect width="512" height="512" rx="${r}" fill="url(#gloss)"/>` : ''}
  <g${transform}>${FORK}</g>
</svg>`;
}

/** Splash da WebView/Android: placa central sobre o fundo escuro do console. */
export function splashSvg({ width = 2732, height = 2732 } = {}) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <defs>${PLATE}</defs>
  <rect width="${width}" height="${height}" fill="#08080A"/>
  <g transform="translate(${(width - 512) / 2} ${(height - 512) / 2})">
    <rect width="512" height="512" rx="112" fill="url(#plate)"/>
    <rect width="512" height="512" rx="112" fill="url(#gloss)"/>
    ${FORK}
  </g>
</svg>`;
}
