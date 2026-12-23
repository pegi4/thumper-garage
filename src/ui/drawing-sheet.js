import { h, escapeHtml as xml, iconEl } from './dom.js';
import { renderElevation } from './drawing-render.js';
import { measurementSource } from '../data/measurement-sources.js';
import { t, tc, dec } from './i18n.js';
import './drawing-sheet.css';

const paper = '#faf7ee';
const ink = '#202b30';
const amber = '#af5908';
const format = (mm, unit) => unit === 'in' ? dec(mm / 25.4, 2) : String(Math.round(mm));
function dimensionNotes(view, unit) {
  const mirrors = view.bodyHeight == null ? t('Dimensions include the fitted equipment.')
    : t('Model height without mirrors is {height} {unit}. The overall height includes mirrors. Reference conventions vary.',
      { height: format(view.bodyHeight * 1000, unit), unit: tc(unit, 'amount') });
  return [mirrors, t('Seat point uses the rider marker above ground, which can differ from saddle height.')];
}
const caution = () => t('Illustrative model · Do not scale for fabrication');
const sourceLabel = source => tc(source.label, 'source');

function dimensions({ frontAxle, rearAxle, seat }, bounds, specs, unit) {
  function row(key, label, metres) {
    const value = metres * 1000;
    const ref = specs.chassis?.[key];
    const hasRef = Number.isFinite(ref);
    const source = hasRef ? measurementSource(specs, 'chassis.' + key) :
      { kind: 'missing', label: 'No reference', detail: 'No value listed for this model.' };
    const delta = hasRef ? format(Math.abs(value - ref), unit) : null;
    const sign = !/[1-9]/.test(delta) ? '' : value < ref ? '−' : '+';
    return { key, label, source, measured: format(value, unit), reference: hasRef ? format(ref, unit) : '—',
      diff: hasRef ? sign + delta : '—' };
  }
  return [
    row('wheelbase_mm', t('Wheelbase'), Math.abs(frontAxle.x - rearAxle.x)),
    row('length_mm', t('Length'), bounds.maxX - bounds.minX),
    row('height_mm', t('Height'), bounds.maxY - bounds.minY),
    row('width_mm', t('Width'), bounds.maxZ - bounds.minZ),
    row('seat_height_mm', t('Seat point'), seat.y),
  ];
}

// Draw both axes in local coordinates so arrow tips land on the witness lines.
function dimension(x, y, length, label, vertical = false) {
  const gap = label.length * 8 + 10;
  const mid = length / 2;
  return `<g transform="translate(${x} ${y}) rotate(${vertical ? -90 : 0})">
    <path d="M0 0H${mid - gap} M${mid + gap} 0H${length}" stroke="${ink}" stroke-width="1.7"/>
    <path d="M0 0l17 -5v10z M${length} 0l-17 -5v10z"/>
    <text x="${mid}" y="9" text-anchor="middle" font-family="monospace" font-size="26" font-weight="bold">${label}</text>
  </g>`;
}

function elevation({ frame, bounds, image }, geometry, rows, side) {
  const { frontAxle, rearAxle, seat } = geometry;
  const [wb, length, height, , rider] = rows;
  const scale = 824 / (bounds.maxX - bounds.minX);
  const x = value => 500 + (value - (bounds.minX + bounds.maxX) / 2) * scale * (side === 'right' ? 1 : -1);
  const y = value => 30 + (bounds.maxY - value) * scale;
  const base = y(bounds.minY);
  const bottom = Math.max(base, y(0));
  const axleLine = bottom + 45;
  const lengthLine = bottom + 98;
  const seatLine = side === 'right' ? 35 : 965;
  const heightLine = 1000 - seatLine;
  const axles = [rearAxle, frontAxle].map(a => `
    <path d="M${x(a.x)} ${y(a.y)}V${axleLine + 10}" stroke-dasharray="14 5 3 5"/>
    <g transform="translate(${x(a.x)} ${y(a.y)})" stroke="${amber}" stroke-width="2.5">
      <circle r="8" fill="${paper}"/><path d="M-16 0H16M0 -16V16"/>
    </g>`).join('');
  const content = `<g fill="${ink}">
    <image href="${image}" x="${x(frame.left)}" y="${y(frame.top)}" width="${x(frame.right) - x(frame.left)}"
      height="${y(frame.bottom) - y(frame.top)}" preserveAspectRatio="none"/>
    <g stroke="#606866" fill="none" stroke-width="1.4">
      <path d="M88 30V${lengthLine + 10} M912 30V${lengthLine + 10} M88 30H912" stroke-dasharray="7 7" opacity=".65"/>
      <path d="M${heightLine === 965 ? 975 : 25} 30H${heightLine === 965 ? 912 : 88}
        M${heightLine} ${base}H${x(frontAxle.x)} M${seatLine} ${y(0)}H${x(rearAxle.x)}
        M${x(rearAxle.x)} ${base}H${x(frontAxle.x)}"/>
      <path d="M${seatLine} ${y(seat.y)}H${x(seat.x)}" stroke="${amber}" stroke-dasharray="8 5" stroke-width="2"/>
      <circle cx="${x(seat.x)}" cy="${y(seat.y)}" r="6" fill="${amber}" stroke="${paper}" stroke-width="2"/>
      ${axles}
    </g>
    ${dimension(Math.min(x(frontAxle.x), x(rearAxle.x)), axleLine, scale * Math.abs(frontAxle.x - rearAxle.x), wb.measured)}
    ${dimension(88, lengthLine, 824, length.measured)}
    ${dimension(heightLine, base, base - 30, height.measured, true)}
    ${dimension(seatLine, y(0), y(0) - y(seat.y), rider.measured, true)}
  </g>`;
  return { content, height: Math.ceil(lengthLine + 24) };
}

// The export contains the same projected image and vector annotations as the dialog.
function download(name, id, drawing, side, unit, rows, notes, finish) {
  const top = drawing.height + 144;
  const height = top + 344;
  const text = (x, y, value, size = 18, anchor = 'start') =>
    `<text x="${x}" y="${y}" text-anchor="${anchor}" font-size="${size}">${xml(value)}</text>`;
  const units = tc(unit, 'unit'), view = t(side + ' elevation');
  const line = y => `<path d="M40 ${y}H1040" stroke="#9e9f99"/>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="${height}" viewBox="0 0 1080 ${height}" fill="${ink}" font-family="sans-serif">
    <title>${xml(name)} · ${xml(view)}</title>
    <rect width="100%" height="100%" fill="${paper}"/>
    <g font-weight="bold">${text(40, 42, t('THUMPER GARAGE    /    TECHNICAL DRAWING'), 16)}
      ${text(1040, 42, finish, 16, 'end')}
      ${text(40, 86, name, 34)}${text(1040, 84, view.toUpperCase() + '   /   ' + units, 20, 'end')}</g>
    ${line(108)}<g transform="translate(40 118)">${drawing.content}</g>${line(top - 10)}
    <g font-weight="bold">${text(40, top + 20, t('Dimension') + ' (' + units + ')')}${text(330, top + 20, t('Model'), 18, 'end')}
      ${text(505, top + 20, t('Reference'), 18, 'end')}${text(640, top + 20, t('Difference'), 18, 'end')}${text(700, top + 20, t('Reference source'))}</g>
    ${rows.map(({ label, measured, reference, diff, source }, i) => {
      const y = top + 58 + i * 36;
      return `<g><title>${xml(t(source.detail))}</title>${line(y - 25)}${text(40, y, label)}
        <g font-family="monospace">${text(330, y, measured, 19, 'end')}${text(505, y, reference, 19, 'end')}${text(640, y, diff, 19, 'end')}</g>
        ${text(700, y, sourceLabel(source), 16)}</g>`;
    }).join('')}
    ${line(top + 218)}${text(40, top + 250, notes[0], 16)}${text(40, top + 276, notes[1], 16)}
    ${text(40, top + 318, caution(), 16)}
  </svg>`;
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }));
  const link = h('a', { href: url, download: `${id}-${side}-${unit}.svg` });
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

function comparison(rows, unit, notes) {
  return h('section.ds-comparison',
    h('h3', t('Dimensions'), h('span', tc(unit, 'unit'))),
    h('table', { 'aria-label': t('Model and reference dimensions in {unit}', { unit: tc(unit, 'unit in') }) },
      h('thead', h('tr', [t('Dimension'), t('Model'), t('Reference'), 'Δ'].map((title, i) =>
        h('th', { scope: 'col', title: i === 3 ? t('Model minus reference') : null }, title)))),
      h('tbody', rows.map(({ key, label, measured, reference, diff, source }) =>
        h('tr', { dataset: { dimension: key } },
          h('th', { scope: 'row' }, label, h('small', { dataset: { source: source.kind } }, sourceLabel(source))),
          h('td', measured), h('td', reference), h('td', diff))))),
    h('p', t('Δ = model minus reference.') + ' ', notes[0]),
    h('p', notes[1]),
    h('details', h('summary', t('Reference notes')), rows.map(({ label, source }) =>
      h('p', h('strong', label + ' · '), t(source.detail)))));
}

export function openDrawingSheet({ viewer, model, styler, specs, colorIndex, onClose }) {
  const existing = document.querySelector('#drawing-sheet[open]');
  if (existing) return existing;
  const focus = document.activeElement;
  const name = specs.name || specs.id;
  const finish = t(specs.colors?.[colorIndex]?.name || '').replace(/^([A-Z\d]): /, '$1 — ').replace(/^\d+\s*—\s*/, '').split(/\s*\(|:\s/)[0].slice(0, 48);
  const fileId = colorIndex ? specs.id + '-c' + colorIndex : specs.id;
  const dialog = h('dialog#drawing-sheet', { 'aria-labelledby': 'drawing-title' });
  let side = 'right', unit = 'mm';
  const views = new Map();
  const body = h('div.ds-body');
  const save = h('button#drawing-export', { 'aria-label': t('Download SVG') },
    h('span', { 'aria-hidden': 'true' }, '↓'), ' SVG');
  function toggle(key, options, select) {
    return h('div.ds-toggle', { role: 'group', 'aria-label': t(key === 'side' ? 'Elevation' : 'Units') },
      options.map(value => h('button', { dataset: { [key]: value }, onclick: () => { select(value); draw(); } },
        key === 'side' ? t(value[0].toUpperCase() + value.slice(1)) : tc(value, 'unit'))));
  }
  function draw() {
    dialog.querySelectorAll('[data-side], [data-unit]').forEach(button => {
      const { side: view, unit: units } = button.dataset;
      button.setAttribute('aria-pressed', String(view === side || units === unit));
    });
    try {
      if (!views.has(side)) views.set(side, renderElevation({ viewer, model, styler, side, width: 1536 }));
      const view = views.get(side);
      const rows = dimensions(model.geometry, view.bounds, specs, unit);
      const notes = dimensionNotes(view, unit);
      const drawing = elevation(view, model.geometry, rows, side);
      const label = t(side + ' elevation');
      const chart = h('div.ds-chart', { html: `<svg xmlns="http://www.w3.org/2000/svg" role="img"
        aria-label="${xml(t(unit === 'mm' ? '{name} {view} in millimetres' : '{name} {view} in inches', { name, view: label }))}" viewBox="0 0 1000 ${drawing.height}">${drawing.content}</svg>` });
      const caption = [label, finish].filter(Boolean).join(' · ');
      body.replaceChildren(h('figure', chart, h('figcaption', caption, h('span', caution()))), comparison(rows, unit, notes));
      save.disabled = false;
      save.onclick = () => download(name, fileId, drawing, side, unit, rows, notes, finish);
    } catch (error) {
      console.error('Drawing sheet unavailable', error);
      save.disabled = true;
      body.replaceChildren(h('p', { role: 'alert' }, t('Could not render this elevation. Try the other side or reopen the sheet.')));
    }
  }
  const close = h('button#drawing-close', { 'aria-label': t('Close drawing'), autofocus: true, onclick: () => dialog.close() }, iconEl('close'));
  dialog.append(h('header',
    h('div.ds-title', h('small', t('Thumper Garage  /  Technical drawing')), h('h2#drawing-title', name)),
    h('div.ds-tools', toggle('side', ['right', 'left'], value => side = value),
      toggle('unit', ['mm', 'in'], value => unit = value), save), close),
    h('div.ds-scroll', body));
  dialog.addEventListener('close', () => {
    views.clear();
    dialog.remove();
    focus?.focus({ preventScroll: true });
    onClose?.();
  }, { once: true });
  document.body.append(dialog);
  dialog.showModal();
  draw();
  return dialog;
}
