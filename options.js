const textarea = document.getElementById('patterns');
const statusEl = document.getElementById('status');
const activeCountEl = document.getElementById('activeCount');
const invalidCountEl = document.getElementById('invalidCount');
const invalidListEl = document.getElementById('invalidList');

const DEFAULT_PATTERNS = `# Search Blocker — patrones de bloqueo
# Un patrón por línea. Lo que empieza con # es comentario.
#
# Ejemplos (descomenta o adapta — por defecto no bloquean nada):
#
# Substring simple (mayúsculas y acentos se ignoran):
# spoiler
# clickbait
#
# Regex (entre barras, con flags opcionales):
# /\\bnoticia\\s+falsa\\b/i
# /^(como|cómo)\\s+hacer\\s+/i
`;

function parsePatternPreview(raw) {
  if (typeof raw !== 'string') return { kind: 'skip' };
  const trimmed = raw.trim();
  if (!trimmed) return { kind: 'skip' };
  if (trimmed.startsWith('#')) return { kind: 'skip' };
  const m = trimmed.match(/^\/(.+)\/([gimsuy]*)$/);
  if (m) {
    try {
      new RegExp(m[1], m[2]);
      return { kind: 'active', type: 'regex' };
    } catch (e) {
      return { kind: 'invalid', reason: e.message, raw: trimmed };
    }
  }
  return { kind: 'active', type: 'substring' };
}

function recompute() {
  const lines = textarea.value.split('\n');
  let active = 0;
  const invalid = [];
  for (const line of lines) {
    const r = parsePatternPreview(line);
    if (r.kind === 'active') active++;
    else if (r.kind === 'invalid') invalid.push(r.raw);
  }
  activeCountEl.textContent = String(active);
  invalidCountEl.textContent = String(invalid.length);
  invalidListEl.textContent = invalid.length
    ? ' — ' + invalid.slice(0, 3).join(', ') + (invalid.length > 3 ? '…' : '')
    : '';
}

function flashStatus(msg, isError) {
  statusEl.textContent = msg;
  statusEl.classList.toggle('error', !!isError);
  statusEl.classList.add('visible');
  clearTimeout(flashStatus._t);
  flashStatus._t = setTimeout(() => statusEl.classList.remove('visible'), 1800);
}

async function load() {
  try {
    const { patterns } = await chrome.storage.local.get('patterns');
    if (Array.isArray(patterns) && patterns.length) {
      textarea.value = patterns.join('\n');
    } else {
      textarea.value = DEFAULT_PATTERNS;
    }
  } catch (e) {
    textarea.value = DEFAULT_PATTERNS;
    flashStatus('Error leyendo configuración', true);
  }
  recompute();
}

async function save() {
  const lines = textarea.value.split('\n').map((l) => l.replace(/\r$/, ''));
  try {
    await chrome.storage.local.set({ patterns: lines });
    flashStatus('Guardado ✓', false);
  } catch (e) {
    flashStatus('Error al guardar', true);
  }
  recompute();
}

document.getElementById('save').addEventListener('click', save);
document.getElementById('reset').addEventListener('click', () => {
  textarea.value = DEFAULT_PATTERNS;
  recompute();
});
textarea.addEventListener('input', recompute);

load();
