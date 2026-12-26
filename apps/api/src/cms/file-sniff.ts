/**
 * What a file really is, from its first bytes. The content type a browser sends is whatever the
 * sender wrote; these checks are what stop an HTML or executable file renamed to .png or .mp3.
 */
const startsWith = (buf: Buffer, ...bytes: number[]) => bytes.every((b, i) => buf[i] === b);
const ascii = (buf: Buffer, start: number, end: number) => buf.subarray(start, end).toString('latin1');

export function sniffImage(buf: Buffer): 'image/jpeg' | 'image/png' | 'image/gif' | 'image/webp' | null {
  if (!buf || buf.length < 12) return null;
  if (startsWith(buf, 0xff, 0xd8, 0xff)) return 'image/jpeg';
  if (startsWith(buf, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return 'image/png';
  if (ascii(buf, 0, 6) === 'GIF87a' || ascii(buf, 0, 6) === 'GIF89a') return 'image/gif';
  if (ascii(buf, 0, 4) === 'RIFF' && ascii(buf, 8, 12) === 'WEBP') return 'image/webp';
  return null;
}

export function sniffAudio(buf: Buffer): 'audio/mpeg' | 'audio/wav' | 'audio/ogg' | 'audio/mp4' | 'audio/aac' | null {
  if (!buf || buf.length < 12) return null;
  if (ascii(buf, 0, 3) === 'ID3') return 'audio/mpeg';
  if (buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0) {
    // ADTS AAC has layer bits 00; MPEG audio frames have layer 01-11.
    return (buf[1] & 0x06) === 0 ? 'audio/aac' : 'audio/mpeg';
  }
  if (ascii(buf, 0, 4) === 'RIFF' && ascii(buf, 8, 12) === 'WAVE') return 'audio/wav';
  if (ascii(buf, 0, 4) === 'OggS') return 'audio/ogg';
  if (ascii(buf, 4, 8) === 'ftyp') return 'audio/mp4';
  return null;
}
