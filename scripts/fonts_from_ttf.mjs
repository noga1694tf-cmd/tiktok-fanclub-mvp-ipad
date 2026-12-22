// Convierte un TTF libre (Google Fonts, licencia OFL) a letras 3D. Uso: node scripts/fonts_from_ttf.mjs entrada.ttf Nombre
import fs from 'fs';
import path from 'path';
import opentype from 'opentype.js';

const src = fs.readFileSync(new URL('./build_3d_fonts.mjs', import.meta.url), 'utf8');
const charset = [...new Set(' !"#$%&\'()*+,-./0123456789:;<=>?@ABCDEFGHIJKLMNOPQRSTUVWXYZ[\\]^_`abcdefghijklmnopqrstuvwxyz{|}~ÁÉÍÓÚÜÑáéíóúüñ¡¿·—')].join('');
// Reutiliza el mismo conversor del otro script para que todas las fuentes salgan iguales
const body = src.slice(src.indexOf('function convertOpentypeToTypefaceJson'), src.indexOf('async function fetchFontBuffer'));
const convert = new Function('CHARSET', `${body}; return convertOpentypeToTypefaceJson;`)(charset);
const [, , input, id] = process.argv;
const buf = fs.readFileSync(input);
const json = convert(opentype.parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength)));
fs.writeFileSync(path.join('public', 'fonts', `${id}.typeface.json`), JSON.stringify(json));
console.log(id, Object.keys(json.glyphs).length, 'letras');
