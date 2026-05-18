(function () {
  'use strict';

  const HIDE_ATTR = 'data-search-blocker-hidden';
  const OVERLAY_ATTR = 'data-search-blocker-overlay';

  function hidePageImmediately() {
    const html = document.documentElement;
    if (!html) return;
    if (html.getAttribute(HIDE_ATTR) === '1') return;
    html.style.setProperty('visibility', 'hidden', 'important');
    html.setAttribute(HIDE_ATTR, '1');
  }

  function unhidePage() {
    const html = document.documentElement;
    if (!html) return;
    html.style.removeProperty('visibility');
    html.removeAttribute(HIDE_ATTR);
  }

  function getQueryFromUrl() {
    let url;
    try {
      url = new URL(window.location.href);
    } catch (e) {
      return null;
    }
    const host = url.hostname;
    const path = url.pathname;

    if (/(^|\.)google\./.test(host) && path === '/search') {
      return url.searchParams.get('q') || '';
    }
    if (/(^|\.)youtube\.com$/.test(host) && path === '/results') {
      return url.searchParams.get('search_query') || '';
    }
    return null;
  }

  function normalize(s) {
    return String(s)
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase();
  }

  function parsePattern(raw) {
    if (typeof raw !== 'string') return null;
    const trimmed = raw.trim();
    if (!trimmed || trimmed.startsWith('#')) return null;

    const m = trimmed.match(/^\/(.+)\/([gimsuy]*)$/);
    if (m) {
      try {
        const flags = m[2].includes('i') ? m[2] : m[2] + 'i';
        return { type: 'regex', value: new RegExp(m[1], flags), raw: trimmed };
      } catch (e) {
        console.warn('[Search Blocker] regex inválido:', trimmed, e);
        return null;
      }
    }
    return { type: 'substring', value: normalize(trimmed), raw: trimmed };
  }

  function matchAny(query, patterns) {
    if (!query) return null;
    const normQuery = normalize(query);
    for (const p of patterns) {
      if (p.type === 'regex') {
        if (p.value.test(query) || p.value.test(normQuery)) return p.raw;
      } else if (normQuery.includes(p.value)) {
        return p.raw;
      }
    }
    return null;
  }

  function buildOverlay(matchedPattern, query) {
    const container = document.createElement('div');
    container.setAttribute(OVERLAY_ATTR, '1');
    Object.assign(container.style, {
      position: 'fixed',
      top: '0',
      left: '0',
      width: '100vw',
      height: '100vh',
      background: '#0f1115',
      color: '#e5e7eb',
      fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: '2147483647',
      margin: '0',
      padding: '0',
    });

    const card = document.createElement('div');
    Object.assign(card.style, {
      maxWidth: '520px',
      padding: '40px 32px',
      textAlign: 'center',
      boxSizing: 'border-box',
    });

    const icon = document.createElement('div');
    Object.assign(icon.style, {
      fontSize: '64px',
      marginBottom: '12px',
      lineHeight: '1',
      opacity: '0.8',
    });
    icon.textContent = '⛔';

    const h1 = document.createElement('h1');
    Object.assign(h1.style, {
      fontSize: '28px',
      fontWeight: '600',
      margin: '0 0 14px',
      color: '#f87171',
    });
    h1.textContent = 'Búsqueda bloqueada';

    const desc = document.createElement('p');
    Object.assign(desc.style, {
      color: '#9ca3af',
      margin: '0 0 22px',
      lineHeight: '1.5',
      fontSize: '15px',
    });
    desc.appendChild(document.createTextNode('Tu búsqueda coincide con el patrón:'));
    desc.appendChild(document.createElement('br'));
    const patternSpan = document.createElement('span');
    Object.assign(patternSpan.style, {
      display: 'inline-block',
      marginTop: '8px',
      padding: '4px 10px',
      background: '#1f2937',
      borderRadius: '6px',
      fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
      fontSize: '13px',
      color: '#fbbf24',
      wordBreak: 'break-all',
    });
    patternSpan.textContent = matchedPattern;
    desc.appendChild(patternSpan);

    const qLine = document.createElement('p');
    Object.assign(qLine.style, {
      color: '#6b7280',
      margin: '0 0 26px',
      fontSize: '13px',
      wordBreak: 'break-word',
    });
    qLine.appendChild(document.createTextNode('Query: '));
    const qSpan = document.createElement('span');
    qSpan.style.color = '#9ca3af';
    qSpan.textContent = query;
    qLine.appendChild(qSpan);

    const btn = document.createElement('button');
    Object.assign(btn.style, {
      background: '#374151',
      color: '#e5e7eb',
      border: 'none',
      padding: '10px 22px',
      borderRadius: '6px',
      cursor: 'pointer',
      fontSize: '14px',
      fontWeight: '500',
    });
    btn.textContent = 'Volver atrás';
    btn.addEventListener('mouseover', () => (btn.style.background = '#4b5563'));
    btn.addEventListener('mouseout', () => (btn.style.background = '#374151'));
    btn.addEventListener('click', () => {
      if (history.length > 1) history.back();
      else window.close();
    });

    card.appendChild(icon);
    card.appendChild(h1);
    card.appendChild(desc);
    card.appendChild(qLine);
    card.appendChild(btn);
    container.appendChild(card);

    return container;
  }

  function clearChildren(node) {
    while (node.firstChild) node.removeChild(node.firstChild);
  }

  let mountedOverlayObserver = null;

  function blockPage(matchedPattern, query) {
    try { window.stop(); } catch (e) { /* ignore */ }

    const mount = () => {
      if (!document.body) {
        const body = document.createElement('body');
        document.documentElement.appendChild(body);
      }
      clearChildren(document.body);
      document.body.style.margin = '0';
      document.body.style.padding = '0';
      document.body.style.overflow = 'hidden';
      const overlay = buildOverlay(matchedPattern, query);
      document.body.appendChild(overlay);
      unhidePage();

      if (mountedOverlayObserver) {
        try { mountedOverlayObserver.disconnect(); } catch (e) { /* ignore */ }
      }
      mountedOverlayObserver = new MutationObserver(() => {
        if (!document.body) return;
        if (!document.body.contains(overlay)) {
          document.body.appendChild(overlay);
        }
      });
      mountedOverlayObserver.observe(document.documentElement, {
        childList: true,
        subtree: true,
      });
    };

    if (document.body) {
      mount();
    } else {
      const onReady = () => {
        document.removeEventListener('DOMContentLoaded', onReady);
        mount();
      };
      document.addEventListener('DOMContentLoaded', onReady);
      const interval = setInterval(() => {
        if (document.body) {
          clearInterval(interval);
          document.removeEventListener('DOMContentLoaded', onReady);
          mount();
        }
      }, 10);
    }
  }

  function teardownObserver() {
    if (mountedOverlayObserver) {
      try { mountedOverlayObserver.disconnect(); } catch (e) { /* ignore */ }
      mountedOverlayObserver = null;
    }
  }

  async function checkAndApply() {
    const query = getQueryFromUrl();
    if (!query) {
      teardownObserver();
      unhidePage();
      return;
    }

    hidePageImmediately();

    let rawPatterns = [];
    try {
      const stored = await chrome.storage.local.get('patterns');
      rawPatterns = Array.isArray(stored.patterns) ? stored.patterns : [];
    } catch (e) {
      console.warn('[Search Blocker] no se pudo leer storage:', e);
    }

    const patterns = rawPatterns.map(parsePattern).filter(Boolean);
    const matched = matchAny(query, patterns);

    if (matched) {
      blockPage(matched, query);
    } else {
      teardownObserver();
      unhidePage();
    }
  }

  hidePageImmediately();
  checkAndApply();

  let lastUrl = location.href;
  function onUrlMaybeChanged() {
    if (location.href !== lastUrl) {
      lastUrl = location.href;
      checkAndApply();
    }
  }

  try {
    const origPushState = history.pushState;
    const origReplaceState = history.replaceState;
    history.pushState = function () {
      const ret = origPushState.apply(this, arguments);
      onUrlMaybeChanged();
      return ret;
    };
    history.replaceState = function () {
      const ret = origReplaceState.apply(this, arguments);
      onUrlMaybeChanged();
      return ret;
    };
  } catch (e) {
    console.warn('[Search Blocker] no se pudo parchar history:', e);
  }

  window.addEventListener('popstate', onUrlMaybeChanged);
  window.addEventListener('yt-navigate-finish', onUrlMaybeChanged);
  window.addEventListener('yt-navigate-start', onUrlMaybeChanged);

  if (chrome && chrome.storage && chrome.storage.onChanged) {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === 'local' && changes.patterns) {
        checkAndApply();
      }
    });
  }
})();
