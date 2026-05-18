// Test runner sin navegador para validar la lógica de matching.
// Carga content.js como texto, extrae las funciones puras, las evalúa
// en un sandbox y corre asserts. Ejecutar con: node test-logic.js
const fs = require('fs');
const path = require('path');

const src = fs.readFileSync(path.join(__dirname, 'content.js'), 'utf8');

// Extraer cada función pura por nombre con un regex tolerante.
function extract(name) {
  const re = new RegExp(
    'function\\s+' + name + '\\s*\\([\\s\\S]*?\\n\\s{2}\\}',
    'm'
  );
  const m = src.match(re);
  if (!m) throw new Error('no se encontró la función ' + name);
  return m[0];
}

const code = [
  extract('normalize'),
  extract('parsePattern'),
  extract('matchAny'),
  extract('getQueryFromUrl'),
  'module.exports = { normalize, parsePattern, matchAny, getQueryFromUrl };',
].join('\n');

const wrapped = new Function('module', 'console', 'window', code);
const exported = { exports: {} };
const fakeWindow = { location: { href: '' } };
// Mock URL para getQueryFromUrl (en Node ya existe global URL)
wrapped(exported, console, fakeWindow);
const { normalize, parsePattern, matchAny, getQueryFromUrl } = exported.exports;

let pass = 0, fail = 0;
function eq(name, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (ok) { pass++; console.log('  ✓', name); }
  else { fail++; console.log('  ✗', name, '\n     esperado:', expected, '\n     obtenido:', actual); }
}

console.log('\n--- normalize() ---');
eq('lowercase', normalize('HOLA'), 'hola');
eq('quita acento á', normalize('canción'), 'cancion');
eq('quita acento é í ó ú', normalize('méxico íntimo cómo zúñiga'), 'mexico intimo como zuniga');
eq('quita diéresis', normalize('Müller'), 'muller');
eq('mezcla', normalize('CÓMO HACER'), 'como hacer');

console.log('\n--- parsePattern() ---');
eq('comentario => null', parsePattern('# esto es comentario'), null);
eq('vacío => null', parsePattern('   '), null);
eq('substring simple', (() => { const p = parsePattern('Spoiler'); return { type: p.type, value: p.value, raw: p.raw }; })(), { type: 'substring', value: 'spoiler', raw: 'Spoiler' });
{
  const p = parsePattern('/^foo\\s+bar$/i');
  eq('regex válido tipo', p && p.type, 'regex');
  eq('regex válido matchea', p.value.test('foo  bar'), true);
  eq('regex válido no matchea', p.value.test('algo'), false);
}
{
  const p = parsePattern('/[invalid(/');
  eq('regex inválido => null', p, null);
}
{
  const p = parsePattern('/abc/');
  eq('regex sin flags fuerza i', p.value.flags.includes('i'), true);
}

console.log('\n--- matchAny() ---');
const patterns1 = [
  parsePattern('spoiler'),
  parsePattern('/^cómo\\s/i'),
].filter(Boolean);

eq('substring directo', matchAny('Spoiler de la película', patterns1), 'spoiler');
eq('substring case-insensitive + acento', matchAny('ALGO con SPOILER acá', patterns1), 'spoiler');
eq('substring no matchea', matchAny('Receta de tarta', patterns1), null);
eq('regex matchea con acento', matchAny('Cómo hacer tarta', patterns1), '/^cómo\\s/i');
eq('regex no matchea sin acento (porque pattern tiene ó literal)', matchAny('Como hacer tarta', patterns1), null);

// Si quisiéramos que el regex matchee sin acentos, el usuario debería escribirlo así:
const patterns2 = [parsePattern('/^como\\s/i')].filter(Boolean);
eq('regex sin acento matchea normalizado', matchAny('Cómo hacer tarta', patterns2), '/^como\\s/i');
eq('substring acento ignorado', matchAny('canción', [parsePattern('cancion')].filter(Boolean)), 'cancion');
eq('substring acento ignorado (reverso)', matchAny('Cancion', [parsePattern('canción')].filter(Boolean)), 'canción');

console.log('\n--- getQueryFromUrl() ---');
function mockUrl(href) { fakeWindow.location.href = href; }

mockUrl('https://www.google.com/search?q=hola+mundo&sourceid=chrome');
eq('google.com /search lee q', getQueryFromUrl(), 'hola mundo');

mockUrl('https://www.google.com.ar/search?q=test+ar');
eq('google.com.ar /search lee q', getQueryFromUrl(), 'test ar');

mockUrl('https://www.google.es/search?q=acentúa+esto');
eq('google.es /search lee q con acento', getQueryFromUrl(), 'acentúa esto');

mockUrl('https://www.google.com/maps?q=algo');
eq('google /maps no lee', getQueryFromUrl(), null);

mockUrl('https://www.youtube.com/results?search_query=como+hacer');
eq('youtube /results lee search_query', getQueryFromUrl(), 'como hacer');

mockUrl('https://m.youtube.com/results?search_query=mobile');
eq('m.youtube /results lee', getQueryFromUrl(), 'mobile');

mockUrl('https://www.youtube.com/watch?v=abc123');
eq('youtube /watch no lee', getQueryFromUrl(), null);

mockUrl('https://example.com/search?q=foo');
eq('example.com no es google ni yt', getQueryFromUrl(), null);

console.log(`\n${pass} passed, ${fail} failed\n`);
process.exit(fail === 0 ? 0 : 1);
