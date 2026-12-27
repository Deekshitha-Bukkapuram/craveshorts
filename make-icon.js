const fs = require('fs');
const zlib = require('zlib');

function createPngIcon(size, outPath) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  const scale = size / 512;

  for (let y = 0; y < size; y++) {
    const rowStart = y * (size * 4 + 1);
    raw[rowStart] = 0;
    for (let x = 0; x < size; x++) {
      const idx = rowStart + 1 + x * 4;
      const sx = x / scale, sy = y / scale;
      const dx = sx - 256, dy = sy - 256;
      const dist = Math.sqrt(dx * dx + dy * dy);
      const inRing = dist > 125 && dist < 150;
      const inPlay = sx >= 225 && sx <= 325 && Math.abs(sy - 256) <= (325 - sx) * 0.65;

      if (inRing || inPlay) {
        raw[idx] = 255; raw[idx + 1] = 255; raw[idx + 2] = 255; raw[idx + 3] = 255;
      } else {
        const t = (sx + sy) / 1024;
        raw[idx] = 255;
        raw[idx + 1] = Math.round(80 + t * 75);
        raw[idx + 2] = Math.round(45 + (1 - t) * 75);
        raw[idx + 3] = 255;
      }
    }
  }

  function chunk(type, data) {
    const buf = Buffer.alloc(data.length + 12);
    buf.writeUInt32BE(data.length, 0);
    buf.write(type, 4);
    data.copy(buf, 8);
    const crcTable = new Uint32Array(256).map((_, n) => {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      return c;
    });
    let crc = 0xffffffff;
    for (let i = 4; i < buf.length - 4; i++) crc = crcTable[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
    buf.writeUInt32BE((crc ^ 0xffffffff) >>> 0, buf.length - 4);
    return buf;
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 6;

  const png = Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0))
  ]);

  fs.writeFileSync(outPath, png);
  console.log('Created', outPath);
}

createPngIcon(192, './public/icon-192.png');
createPngIcon(512, './public/icon-512.png');
