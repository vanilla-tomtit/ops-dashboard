/*
 * Light/dark theme (TODO-231). Loaded in <head>, before the page is painted, so a refresh
 * never flashes the wrong theme. Sets data-theme on <html>; every colour is in style.css.
 *
 * Dark unless the user has chosen otherwise (localStorage); the OS setting is ignored on
 * purpose. Storage may be unavailable: the toggle then works for this page view only.
 */
(function (root) {
  'use strict';

  var STORAGE_KEY = 'ops-dashboard.theme';
  var DEFAULT_THEME = 'dark';

  function readStored(win) {
    try {
      var value = win.localStorage.getItem(STORAGE_KEY);
      return value === 'light' || value === 'dark' ? value : null;
    } catch (err) {
      return null;
    }
  }

  function writeStored(win, theme) {
    try {
      win.localStorage.setItem(STORAGE_KEY, theme);
    } catch (err) {
      // Not saved; the choice lasts until the page is reloaded.
    }
  }

  function initTheme(document, win) {
    var theme = readStored(win) || DEFAULT_THEME;

    function other() {
      return theme === 'dark' ? 'light' : 'dark';
    }

    function apply() {
      document.documentElement.setAttribute('data-theme', theme);
      var button = document.getElementById('theme-toggle');
      if (button) {
        button.textContent = 'Switch to ' + other() + ' theme';
      }
    }

    function wireButton() {
      var button = document.getElementById('theme-toggle');
      button.addEventListener('click', function () {
        theme = other();
        writeStored(win, theme);
        apply();
      });
      apply();
      // Hidden in index.html until here: before this the label may be wrong and clicks do nothing.
      button.hidden = false;
    }

    apply();
    if (document.getElementById('theme-toggle')) {
      wireButton();
    } else {
      document.addEventListener('DOMContentLoaded', wireButton);
    }
  }

  if (typeof module !== 'undefined') {
    module.exports = { initTheme: initTheme };
  } else if (root.document) {
    initTheme(root.document, root);
  }
})(typeof window !== 'undefined' ? window : this);
