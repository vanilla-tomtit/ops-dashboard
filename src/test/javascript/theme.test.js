const { loadApp, readIndexHtml, TODAY } = require('./setup/loadApp');

const KEY = 'ops-dashboard.theme';

/**
 * A window stand-in whose OS prefers the light theme. `stored` seeds storage; `storage` is 'ok',
 * 'throws' (methods throw) or 'denied' (reading window.localStorage throws).
 */
function fakeWindow({ stored, storage = 'ok' } = {}) {
  const items = new Map(stored === undefined ? [] : [[KEY, stored]]);
  const guard = () => {
    if (storage === 'throws') {
      throw new Error('storage blocked');
    }
  };
  const win = { items, setItem: jest.fn() };
  const localStorage = {
    getItem: (key) => { guard(); return items.has(key) ? items.get(key) : null; },
    setItem: (key, value) => { win.setItem(key, value); guard(); items.set(key, String(value)); }
  };
  Object.defineProperty(win, 'localStorage', {
    get() {
      if (storage === 'denied') {
        throw new Error('access denied');
      }
      return localStorage;
    }
  });
  win.matchMedia = jest.fn((query) => ({ matches: query.includes('light'), addEventListener() {} }));
  return win;
}

async function load(options) {
  const win = fakeWindow(options);
  const { document, api } = await loadApp({ window: win });
  const button = document.getElementById('theme-toggle');
  return { win, document, api, button, theme: () => document.documentElement.getAttribute('data-theme') };
}

describe('AC-1: the toggle button', () => {
  test('is a plain button in the header, outside the date range form', async () => {
    const { button } = await load();
    expect(button.tagName).toBe('BUTTON');
    expect(button.getAttribute('type')).toBe('button');
    expect(button.closest('#app-header')).not.toBeNull();
    expect(button.closest('form')).toBeNull();
  });

  test('switches to light and back, naming the theme the next click gives', async () => {
    const { button, theme } = await load();
    expect(theme()).toBe('dark');
    expect(button.textContent).toBe('Switch to light theme');
    button.click();
    expect(theme()).toBe('light');
    expect(button.textContent).toBe('Switch to dark theme');
    button.click();
    expect(theme()).toBe('dark');
    expect(button.textContent).toBe('Switch to light theme');
  });

  test('is hidden in the page until it is wired, so it never shows a wrong label or ignores a click', async () => {
    const page = new DOMParser().parseFromString(readIndexHtml(), 'text/html');
    expect(page.getElementById('theme-toggle').hidden).toBe(true);
    const { button } = await load({ stored: 'light' });
    expect(button.hidden).toBe(false);
    expect(button.textContent).toBe('Switch to dark theme');
  });

  test('makes no API calls and leaves the date range alone', async () => {
    const { button, api, document } = await load();
    const before = api.calls.length;
    button.click();
    expect(api.calls).toHaveLength(before);
    expect(document.getElementById('range-to').value).toBe(TODAY);
  });
});

describe('AC-3: the choice is persisted', () => {
  test('a click stores the theme', async () => {
    const { button, win } = await load();
    button.click();
    expect(win.items.get(KEY)).toBe('light');
    button.click();
    expect(win.items.get(KEY)).toBe('dark');
  });

  test.each(['dark', 'light'])('a stored %s is restored on load', async (stored) => {
    const { theme } = await load({ stored });
    expect(theme()).toBe(stored);
  });
});

describe('AC-4: dark by default, ignoring the OS setting', () => {
  test('with nothing stored the theme is dark', async () => {
    const { theme, button } = await load();
    expect(theme()).toBe('dark');
    expect(button.textContent).toBe('Switch to light theme');
  });

  test('the OS setting is never consulted', async () => {
    const { win, theme, button } = await load();
    button.click();
    button.click();
    expect(theme()).toBe('dark');
    expect(win.matchMedia).not.toHaveBeenCalled();
  });

  test.each(['purple', ''])('an invalid stored value (%j) gives dark', async (stored) => {
    const { theme } = await load({ stored });
    expect(theme()).toBe('dark');
  });

  test('loading writes nothing to storage', async () => {
    const { win } = await load();
    expect(win.setItem).not.toHaveBeenCalled();
  });
});

describe.each(['throws', 'denied'])('AC-5: localStorage unavailable (%s)', (storage) => {
  test('the page loads without an error and the toggle still works', async () => {
    const { document, button, theme } = await load({ storage });
    expect(document.getElementById('status-line').textContent).toBe('');
    expect(document.querySelector('#kpi-orders .kpi-value').textContent).toBe('624');
    expect(theme()).toBe('dark');
    button.click();
    expect(theme()).toBe('light');
  });
});

test('without a button yet (script in head) the theme applies at once and the button is wired later', () => {
  const { initTheme } = require('../../main/resources/static/theme.js');
  const doc = document.implementation.createHTMLDocument('');
  initTheme(doc, fakeWindow());
  expect(doc.documentElement.getAttribute('data-theme')).toBe('dark');
  doc.body.innerHTML = '<button id="theme-toggle" type="button"></button>';
  doc.dispatchEvent(new window.Event('DOMContentLoaded'));
  const button = doc.getElementById('theme-toggle');
  expect(button.textContent).toBe('Switch to light theme');
  button.click();
  expect(doc.documentElement.getAttribute('data-theme')).toBe('light');
});
