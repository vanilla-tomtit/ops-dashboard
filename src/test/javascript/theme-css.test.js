const fs = require('fs');
const { APP_PATH, THEME_PATH, CSS_PATH, readIndexHtml } = require('./setup/loadApp');

const COLOUR = /#[0-9a-f]{3,8}\b|\b(?:rgb|hsl)a?\(/i;
const css = fs.readFileSync(CSS_PATH, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

/** Every flat rule as { selector, body }. */
const rules = Array.from(css.matchAll(/([^{}]+)\{([^{}]*)\}/g))
  .map((m) => ({ selector: m[1].trim().replace(/\s+/g, ' '), body: m[2] }));

const PALETTES = { dark: ':root, [data-theme="dark"]', light: '[data-theme="light"]' };

function bodyOf(selector) {
  const rule = rules.find((r) => r.selector === selector);
  if (!rule) {
    throw new Error(`No rule "${selector}" in style.css`);
  }
  return rule.body;
}

function palette(theme) {
  return Object.fromEntries(Array.from(bodyOf(PALETTES[theme]).matchAll(/(--[\w-]+):\s*([^;]+);/g), (m) => [m[1], m[2].trim()]));
}

/** The palette value behind `property: var(--x)` in a rule. */
function colourOf(theme, selector, property) {
  const match = bodyOf(selector).match(new RegExp(`(?:^|[\\s;])${property}:\\s*var\\((--[\\w-]+)\\)`));
  if (!match) {
    throw new Error(`"${selector}" does not set ${property} from a variable`);
  }
  return palette(theme)[match[1]];
}

function luminance(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

test('AC-2: light and dark define the same variables', () => {
  const names = Object.keys(palette('light')).sort();
  expect(names.length).toBeGreaterThan(0);
  expect(Object.keys(palette('dark')).sort()).toEqual(names);
});

test('AC-2: every variable used is defined', () => {
  const defined = palette('light');
  for (const [, name] of css.matchAll(/var\((--[\w-]+)/g)) {
    expect(defined).toHaveProperty([name]);
  }
});

test('AC-2: no colour literal outside the two palettes, nor in the scripts or the page', () => {
  const stray = rules.filter((r) => !Object.values(PALETTES).includes(r.selector) && COLOUR.test(r.body));
  expect(stray.map((r) => r.selector)).toEqual([]);
  for (const source of [fs.readFileSync(APP_PATH, 'utf8'), fs.readFileSync(THEME_PATH, 'utf8'), readIndexHtml()]) {
    expect(source).not.toMatch(COLOUR);
  }
});

test('AC-2: the theme script runs in the head, without defer or async', () => {
  const head = readIndexHtml().match(/<head>([\s\S]*)<\/head>/)[1];
  expect(head).toContain('<script src="theme.js"></script>');
});

describe.each(['light', 'dark'])('AC-2: the charts are readable in the %s theme', (theme) => {
  test.each([
    ['.chart-svg .bar', 3], ['.chart-svg .bar.warn', 3],
    ['.chart-svg .bar-label', 4.5], ['.chart-svg .bar-value', 4.5]
  ])('%s has a contrast of at least %s', (selector, floor) => {
    const ratio = contrast(colourOf(theme, selector, 'fill'), colourOf(theme, '.chart', 'background'));
    expect(ratio).toBeGreaterThanOrEqual(floor);
  });

  test('sets color-scheme so native date inputs follow', () => {
    expect(bodyOf(PALETTES[theme])).toMatch(new RegExp(`color-scheme:\\s*${theme};`));
  });
});

test('the light theme keeps the original chart colours', () => {
  const fill = (selector) => colourOf('light', selector, 'fill');
  expect(['.bar', '.bar.warn', '.bar-label', '.bar-value'].map((s) => fill('.chart-svg ' + s)))
    .toEqual(['#2f6f73', '#c2410c', '#374151', '#6b7280']);
});

describe('AC-4: dark by default, ignoring the OS setting', () => {
  test('the :root palette is the dark one, so the page is dark even before the script runs', () => {
    expect(bodyOf(PALETTES.dark)).toMatch(/color-scheme:\s*dark;/);
    expect(rules.findIndex((r) => r.selector === PALETTES.dark))
      .toBeLessThan(rules.findIndex((r) => r.selector === PALETTES.light));
  });

  test('neither the stylesheet nor the theme script reads the OS setting', () => {
    for (const source of [css, fs.readFileSync(THEME_PATH, 'utf8')]) {
      expect(source).not.toMatch(/prefers-color-scheme|matchMedia/);
    }
  });
});
