const zlib = require('zlib');
const { nativeImage } = require('electron');

// Clean, bold, minimalist 6x9 pixel glyphs for maximum legibility on Windows 11 tray
const FONT_6X9 = {
  '0': [
    '011110',
    '110011',
    '110011',
    '110011',
    '110011',
    '110011',
    '110011',
    '110011',
    '011110'
  ],
  '1': [
    '001100',
    '011100',
    '111100',
    '001100',
    '001100',
    '001100',
    '001100',
    '001100',
    '111111'
  ],
  '2': [
    '011110',
    '110011',
    '000011',
    '000110',
    '001100',
    '011000',
    '110000',
    '110011',
    '111111'
  ],
  '3': [
    '011110',
    '110011',
    '000011',
    '001110',
    '000011',
    '000011',
    '000011',
    '110011',
    '011110'
  ],
  '4': [
    '000110',
    '001110',
    '011110',
    '110110',
    '110110',
    '111111',
    '000110',
    '000110',
    '000110'
  ],
  '5': [
    '111111',
    '110000',
    '110000',
    '111110',
    '000011',
    '000011',
    '000011',
    '110011',
    '011110'
  ],
  '6': [
    '011110',
    '110011',
    '110000',
    '111110',
    '110011',
    '110011',
    '110011',
    '110011',
    '011110'
  ],
  '7': [
    '111111',
    '110011',
    '000011',
    '000110',
    '001100',
    '001100',
    '011000',
    '011000',
    '011000'
  ],
  '8': [
    '011110',
    '110011',
    '110011',
    '011110',
    '110011',
    '110011',
    '110011',
    '110011',
    '011110'
  ],
  '9': [
    '011110',
    '110011',
    '110011',
    '110011',
    '011111',
    '000011',
    '000011',
    '110011',
    '011110'
  ],
  '-': [
    '000000',
    '000000',
    '000000',
    '000000',
    '111111',
    '111111',
    '000000',
    '000000',
    '000000'
  ]
};

// Compact 4x9 glyphs for "100"
const COMPACT_4X9 = {
  '1': ['0110','1110','0110','0110','0110','0110','0110','0110','1111'],
  '0': ['0110','1001','1001','1001','1001','1001','1001','1001','0110']
};

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodePng(width, height, rgba) {
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * (width * 4 + 1);
    raw[rowStart] = 0;
    rgba.copy(raw, rowStart + 1, y * width * 4, (y + 1) * width * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', idat),
    makeChunk('IEND', Buffer.alloc(0))
  ]);
}

function createBatteryTrayIcon({ connected, battery, batteryState }) {
  // 32x32 crisp transparent minimalist percentage icon
  const size = 32;
  const rgba = Buffer.alloc(size * size * 4, 0);

  const setPx = (x, y, r, g, b, a = 255) => {
    if (x < 0 || y < 0 || x >= size || y >= size) return;
    const idx = (y * size + x) * 4;
    rgba[idx] = r;
    rgba[idx + 1] = g;
    rgba[idx + 2] = b;
    rgba[idx + 3] = a;
  };

  const fillRect = (x0, y0, w, h, r, g, b, a = 255) => {
    for (let y = y0; y < y0 + h; y++) {
      for (let x = x0; x < x0 + w; x++) {
        setPx(x, y, r, g, b, a);
      }
    }
  };

  // Minimalist color palette: crisp white text by default, tinted on charging/low
  let textCol = [250, 252, 255];
  let barCol = [108, 203, 95]; // emerald

  if (!connected || batteryState === 26) {
    textCol = [170, 178, 192];
    barCol = [120, 128, 142];
  } else if (batteryState === 3) {
    textCol = [120, 215, 255]; // charging cyan
    barCol = [96, 205, 255];
  } else if (battery <= 20) {
    textCol = [255, 135, 145]; // low red
    barCol = [255, 107, 120];
  } else if (battery <= 45) {
    barCol = [252, 225, 0]; // amber
  }

  const isFull = connected && batteryState !== 26 && battery >= 100;
  const text = (!connected || batteryState === 26)
    ? '--'
    : (isFull ? '100' : String(Math.max(0, battery)));

  // Draw digits centered on transparent background
  if (isFull) {
    const scale = 2;
    const charW = 4 * scale;
    const gap = 2;
    const totalW = 3 * charW + 2 * gap; // 28px
    const startX = Math.floor((size - totalW) / 2);
    const startY = 4;
    for (let ci = 0; ci < 3; ci++) {
      const glyph = COMPACT_4X9[text[ci]];
      const gx = startX + ci * (charW + gap);
      for (let row = 0; row < 9; row++) {
        for (let col = 0; col < 4; col++) {
          if (glyph[row][col] === '1') {
            fillRect(gx + col * scale, startY + row * scale, scale, scale, textCol[0], textCol[1], textCol[2], 255);
          }
        }
      }
    }
  } else {
    const scale = 2;
    const charW = 6 * scale;
    const gap = 2;
    const totalW = text.length * charW + (text.length - 1) * gap;
    const startX = Math.floor((size - totalW) / 2);
    const startY = 4;
    for (let ci = 0; ci < text.length; ci++) {
      const glyph = FONT_6X9[text[ci]] || FONT_6X9['-'];
      const gx = startX + ci * (charW + gap);
      for (let row = 0; row < 9; row++) {
        for (let col = 0; col < 6; col++) {
          if (glyph[row][col] === '1') {
            fillRect(gx + col * scale, startY + row * scale, scale, scale, textCol[0], textCol[1], textCol[2], 255);
          }
        }
      }
    }
  }

  // Ultra-minimalist 3px hairline battery bar at the bottom
  const barX = 3, barY = 26, barW = 26, barH = 3;
  fillRect(barX, barY, barW, barH, 255, 255, 255, 45);
  if (connected && batteryState !== 26) {
    const fillW = Math.max(2, Math.round((Math.min(100, Math.max(0, battery)) / 100) * barW));
    fillRect(barX, barY, fillW, barH, barCol[0], barCol[1], barCol[2], 255);
  }

  const pngBuf = encodePng(size, size, rgba);
  return nativeImage.createFromBuffer(pngBuf);
}

module.exports = { createBatteryTrayIcon };
