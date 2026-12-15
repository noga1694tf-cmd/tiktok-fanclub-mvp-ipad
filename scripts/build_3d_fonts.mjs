import fs from 'fs';
import path from 'path';
import opentype from 'opentype.js';

const OUT_DIR = 'C:\\Users\\cjcc1\\.gemini\\antigravity\\scratch\\tiktok-fanclub-ipad\\public\\fonts';
fs.mkdirSync(OUT_DIR, { recursive: true });

const CHARSET =
  ' !\"#$%&\'()*+,-./0123456789:;<=>?@ABCDEFGHIJKLMNOPQRSTUVWXYZ[\\]^_`abcdefghijklmnopqrstuvwxyz{|}~' +
  'ÁÉÍÓÚÜÑáéíóúüñ¡¿·—';

const FONTS = [
  {
    id: 'Cinzel',
    url: 'https://raw.githubusercontent.com/google/fonts/main/ofl/cinzel/Cinzel%5Bwght%5D.ttf',
    fallbackUrl: 'https://cdn.jsdelivr.net/fontsource/fonts/cinzel@latest/latin-700-normal.ttf',
    localFallback: 'C:\\Windows\\Fonts\\georgiab.ttf'
  },
  {
    id: 'Orbitron',
    url: 'https://cdn.jsdelivr.net/fontsource/fonts/orbitron@latest/latin-800-normal.ttf',
    fallbackUrl: 'https://raw.githubusercontent.com/google/fonts/main/ofl/orbitron/Orbitron%5Bwght%5D.ttf',
    localFallback: 'C:\\Windows\\Fonts\\bahnschrift.ttf'
  },
  {
    id: 'BebasNeue',
    url: 'https://raw.githubusercontent.com/google/fonts/main/ofl/bebasneue/BebasNeue-Regular.ttf',
    fallbackUrl: 'https://cdn.jsdelivr.net/fontsource/fonts/bebas-neue@latest/latin-400-normal.ttf',
    localFallback: 'C:\\Windows\\Fonts\\impact.ttf'
  },
  {
    id: 'Montserrat',
    url: 'https://cdn.jsdelivr.net/fontsource/fonts/montserrat@latest/latin-800-normal.ttf',
    fallbackUrl: 'https://raw.githubusercontent.com/google/fonts/main/ofl/montserrat/Montserrat%5Bwght%5D.ttf',
    localFallback: 'C:\\Windows\\Fonts\\arialbd.ttf'
  },
  {
    id: 'PlayfairDisplay',
    url: 'https://cdn.jsdelivr.net/fontsource/fonts/playfair-display@latest/latin-800-normal.ttf',
    fallbackUrl: 'https://raw.githubusercontent.com/google/fonts/main/ofl/playfairdisplay/PlayfairDisplay%5Bwght%5D.ttf',
    localFallback: 'C:\\Windows\\Fonts\\cambriab.ttf'
  }
];

function convertOpentypeToTypefaceJson(font) {
  const scale = 1000 / font.unitsPerEm;
  const glyphs = {};

  for (const ch of CHARSET) {
    const glyph = font.charToGlyph(ch);
    if (!glyph || glyph.index === 0 && ch !== ' ') continue;

    const cmds = [];
    for (const cmd of glyph.path.commands) {
      if (cmd.type === 'M') {
        cmds.push(`m ${Math.round(cmd.x * scale)} ${Math.round(cmd.y * scale)}`);
      } else if (cmd.type === 'L') {
        cmds.push(`l ${Math.round(cmd.x * scale)} ${Math.round(cmd.y * scale)}`);
      } else if (cmd.type === 'Q') {
        cmds.push(
          `q ${Math.round(cmd.x * scale)} ${Math.round(cmd.y * scale)} ${Math.round(cmd.x1 * scale)} ${Math.round(cmd.y1 * scale)}`
        );
      } else if (cmd.type === 'C') {
        cmds.push(
          `b ${Math.round(cmd.x * scale)} ${Math.round(cmd.y * scale)} ${Math.round(cmd.x1 * scale)} ${Math.round(cmd.y1 * scale)} ${Math.round(cmd.x2 * scale)} ${Math.round(cmd.y2 * scale)}`
        );
      }
    }

    glyphs[ch] = {
      ha: Math.round((glyph.advanceWidth || 500) * scale),
      x_min: Math.round((glyph.xMin || 0) * scale),
      x_max: Math.round((glyph.xMax || 500) * scale),
      o: cmds.join(' ')
    };
  }

  return {
    glyphs,
    familyName: font.names?.fontFamily?.en || 'Display',
    ascender: Math.round(font.ascender * scale),
    descender: Math.round(font.descender * scale),
    underlinePosition: Math.round((font.tables?.post?.underlinePosition || -100) * scale),
    underlineThickness: Math.round((font.tables?.post?.underlineThickness || 50) * scale),
    boundingBox: {
      yMin: Math.round((font.tables?.head?.yMin || -200) * scale),
      xMin: Math.round((font.tables?.head?.xMin || 0) * scale),
      yMax: Math.round((font.tables?.head?.yMax || 900) * scale),
      xMax: Math.round((font.tables?.head?.xMax || 1000) * scale)
    },
    resolution: 1000,
    original_font_information: { format: 0 }
  };
}

async function fetchFontBuffer(item) {
  for (const url of [item.url, item.fallbackUrl]) {
    try {
      const res = await fetch(url);
      if (res.ok) {
        const ab = await res.arrayBuffer();
        if (ab.byteLength > 8000) {
          return { buf: ab, source: url };
        }
      }
    } catch {
      // try next
    }
  }
  const localBuf = fs.readFileSync(item.localFallback);
  return {
    buf: localBuf.buffer.slice(localBuf.byteOffset, localBuf.byteOffset + localBuf.byteLength),
    source: item.localFallback
  };
}

for (const item of FONTS) {
  const { buf, source } = await fetchFontBuffer(item);
  const parsed = opentype.parse(buf);
  const json = convertOpentypeToTypefaceJson(parsed);
  const outPath = path.join(OUT_DIR, `${item.id}.typeface.json`);
  fs.writeFileSync(outPath, JSON.stringify(json));
  console.log(`FONT OK: ${item.id} (${Object.keys(json.glyphs).length} glyphs) <- ${source}`);
}
