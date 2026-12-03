/**
 * Pre-check of an .xlsx (ZIP) container before it is decompressed in memory.
 * Reads the central directory and rejects archives whose declared uncompressed size or entry count
 * is excessive (zip-bomb mitigation). Declared sizes can lie, so this limits, but does not remove,
 * the risk; the upload size limit still applies.
 */
const EOCD_SIGNATURE = 0x06054b50;
const CENTRAL_HEADER_SIGNATURE = 0x02014b50;
const ZIP_LOCAL_HEADER = [0x50, 0x4b, 0x03, 0x04];

export const MAX_UNCOMPRESSED_BYTES = 50 * 1024 * 1024;
export const MAX_ZIP_ENTRIES = 200;

export function looksLikeZip(buffer: Buffer): boolean {
  return ZIP_LOCAL_HEADER.every((byte, index) => buffer[index] === byte);
}

/** Returns a reason string when the archive must be rejected, otherwise null. */
export function inspectZip(buffer: Buffer): string | null {
  const minEocd = 22;
  if (buffer.length < minEocd) return 'not a valid .xlsx archive';
  const searchStart = Math.max(0, buffer.length - minEocd - 0xffff);
  let eocd = -1;
  for (let i = buffer.length - minEocd; i >= searchStart; i--) {
    if (buffer.readUInt32LE(i) === EOCD_SIGNATURE) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) return 'not a valid .xlsx archive';

  const entries = buffer.readUInt16LE(eocd + 10);
  const directoryOffset = buffer.readUInt32LE(eocd + 16);
  if (entries === 0xffff || directoryOffset === 0xffffffff)
    return 'ZIP64 archives are not supported';
  if (entries > MAX_ZIP_ENTRIES) return 'archive has too many entries';

  let offset = directoryOffset;
  let total = 0;
  for (let n = 0; n < entries; n++) {
    if (offset + 46 > buffer.length || buffer.readUInt32LE(offset) !== CENTRAL_HEADER_SIGNATURE) {
      return 'not a valid .xlsx archive';
    }
    const uncompressed = buffer.readUInt32LE(offset + 24);
    if (uncompressed === 0xffffffff) return 'ZIP64 archives are not supported';
    total += uncompressed;
    if (total > MAX_UNCOMPRESSED_BYTES) return 'workbook is too large when uncompressed';
    offset +=
      46 +
      buffer.readUInt16LE(offset + 28) +
      buffer.readUInt16LE(offset + 30) +
      buffer.readUInt16LE(offset + 32);
  }
  return null;
}
