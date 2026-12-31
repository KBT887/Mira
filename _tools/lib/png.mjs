import zlib from 'node:zlib';

export const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
export const PNG_CHANNELS = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 };

function paeth(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  return pb <= pc ? b : c;
}

// Callers validate the inflated length and choose their own sample depth.
export function unfilterPng(inflated, height, stride, bpp, invalidFilter) {
  const raw = Buffer.alloc(height * stride);
  for (let y = 0; y < height; y++) {
    const src = y * (stride + 1);
    const filterType = inflated[src];
    if (filterType > 4) invalidFilter(filterType);
    const dst = y * stride;
    for (let x = 0; x < stride; x++) {
      const left = x >= bpp ? raw[dst + x - bpp] : 0;
      const up = y ? raw[dst - stride + x] : 0;
      const upLeft = y && x >= bpp ? raw[dst - stride + x - bpp] : 0;
      const predicted = filterType === 1 ? left
        : filterType === 2 ? up
          : filterType === 3 ? (left + up) >> 1
            : filterType === 4 ? paeth(left, up, upLeft) : 0;
      raw[dst + x] = inflated[src + 1 + x] + predicted; // Buffer write wraps mod 256
    }
  }
  return raw;
}

// Print receipts check CRCs even for interlaced or low-depth images.
export function readPngChunks(buffer, { verifyCrc = false } = {}) {
  const buf = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer);
  if (buf.length < 33 || !buf.subarray(0, 8).equals(PNG_SIGNATURE)) {
    throw new Error('Invalid PNG signature.');
  }

  let offset = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = -1;
  let compression = -1;
  let filter = -1;
  let interlace = -1;
  let sawIhdr = false;
  let sawIend = false;
  let palette = null;
  let trns = null;
  const idatChunks = [];

  while (offset + 8 <= buf.length) {
    const length = buf.readUInt32BE(offset);
    const type = buf.toString('ascii', offset + 4, offset + 8);
    const dataStart = offset + 8;
    const dataEnd = dataStart + length;
    const crcEnd = dataEnd + 4;
    if (crcEnd > buf.length) {
      throw new Error(`Truncated PNG chunk "${type}".`);
    }
    if (verifyCrc && zlib.crc32(buf.subarray(offset + 4, dataEnd)) !== buf.readUInt32BE(dataEnd)) {
      throw new Error(`PNG CRC mismatch in chunk "${type}".`);
    }
    const data = buf.subarray(dataStart, dataEnd);
    if (type === 'IHDR') {
      if (length !== 13 || sawIhdr) throw new Error('Invalid PNG IHDR chunk.');
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8];
      colorType = data[9];
      compression = data[10];
      filter = data[11];
      interlace = data[12];
      sawIhdr = true;
    } else if (type === 'PLTE') {
      if ((length === 0 || length % 3 !== 0) && (!verifyCrc || (!interlace && [8, 16].includes(bitDepth)))) throw new Error('Invalid PNG PLTE chunk.');
      palette = data;
    } else if (type === 'tRNS') {
      trns = data;
    } else if (type === 'IDAT') {
      idatChunks.push(data);
    } else if (type === 'IEND') {
      sawIend = true;
      break;
    }
    offset = crcEnd;
  }

  return { width, height, bitDepth, colorType, compression, filter, interlace,
    palette, trns, idatChunks, sawIhdr, sawIend };
}
