// Revision 1: deterministic, stdlib-only entry copier.
import { copyFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = fileURLToPath(new URL('.', import.meta.url));
const source = join(repoRoot, 'entry.png');
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const destination = join(outputDir, 'entry.png');

// Revision 2: local dimension guard, no external assets.
const MAX_EDGE = 1024;

function pngSize(bytes) {
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
}

function jpegSize(bytes) {
  let offset = 2;
  while (offset + 9 < bytes.length) {
    if (bytes[offset] !== 0xff) {
      offset += 1;
      continue;
    }
    const marker = bytes[offset + 1];
    if (marker === 0xd8 || marker === 0xd9 || (marker >= 0xd0 && marker <= 0xd7)) {
      offset += 2;
      continue;
    }
    const length = bytes.readUInt16BE(offset + 2);
    if (
      (marker >= 0xc0 && marker <= 0xc3) ||
      (marker >= 0xc5 && marker <= 0xc7) ||
      (marker >= 0xc9 && marker <= 0xcb) ||
      (marker >= 0xcd && marker <= 0xcf)
    ) {
      return {
        height: bytes.readUInt16BE(offset + 5),
        width: bytes.readUInt16BE(offset + 7),
      };
    }
    offset += 2 + length;
  }
  return null;
}

function assertPictureWithinLimit(bytes) {
  const isPng =
    bytes.length >= 24 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47;
  const isJpeg =
    bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;

  let size = null;
  if (isPng) {
    size = pngSize(bytes);
  } else if (isJpeg) {
    size = jpegSize(bytes);
  } else {
    throw new Error('entry.png must be a PNG or JPEG image');
  }

  if (!size) {
    throw new Error('Could not read image dimensions');
  }
  if (size.width > MAX_EDGE || size.height > MAX_EDGE) {
    throw new Error('Image exceeds ' + MAX_EDGE + 'x' + MAX_EDGE + ' limit');
  }
}

try {
  const bytes = readFileSync(source);
  assertPictureWithinLimit(bytes);
  copyFileSync(source, destination);
  console.log('entry.png copied to output location');
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
