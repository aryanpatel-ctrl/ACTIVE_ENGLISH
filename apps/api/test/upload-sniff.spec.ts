import { BadRequestException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { CloudinaryService } from '../src/cms/cloudinary.service';
import { sniffAudio, sniffImage } from '../src/cms/file-sniff';

/**
 * docs/IMPROVEMENT_PLAN.md 4.15. Uploads were accepted on the content type the browser claimed;
 * the first bytes of the file are what actually say what it is.
 */
const bytes = (...b: number[]) => Buffer.from([...b, ...new Array(32).fill(0)]);
const ascii = (s: string, at = 0) => { const buf = Buffer.alloc(32); buf.write(s, at, 'latin1'); return buf; };
const riff = (kind: string) => { const buf = Buffer.alloc(32); buf.write('RIFF', 0, 'latin1'); buf.write(kind, 8, 'latin1'); return buf; };

describe('sniffImage', () => {
  it('recognises the four allowed formats', () => {
    expect(sniffImage(bytes(0xff, 0xd8, 0xff, 0xe0))).toBe('image/jpeg');
    expect(sniffImage(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a))).toBe('image/png');
    expect(sniffImage(ascii('GIF89a'))).toBe('image/gif');
    expect(sniffImage(riff('WEBP'))).toBe('image/webp');
  });
  it('rejects text, html, svg and a wav pretending to be an image', () => {
    for (const bad of [ascii('<html><script>'), ascii('<svg xmlns='), ascii('hello world'), riff('WAVE'), Buffer.alloc(0)]) expect(sniffImage(bad)).toBeNull();
  });
});

describe('sniffAudio', () => {
  it('recognises mp3 (tag and frame), wav, ogg, mp4/m4a and aac', () => {
    expect(sniffAudio(ascii('ID3'))).toBe('audio/mpeg');
    expect(sniffAudio(bytes(0xff, 0xfb, 0x90))).toBe('audio/mpeg');
    expect(sniffAudio(riff('WAVE'))).toBe('audio/wav');
    expect(sniffAudio(ascii('OggS'))).toBe('audio/ogg');
    expect(sniffAudio(ascii('ftypM4A ', 4))).toBe('audio/mp4');
    expect(sniffAudio(bytes(0xff, 0xf1, 0x50))).toBe('audio/aac');
  });
  it('rejects an executable, html and an image', () => {
    for (const bad of [ascii('MZ'), ascii('<html>'), bytes(0x89, 0x50, 0x4e, 0x47), Buffer.alloc(0)]) expect(sniffAudio(bad)).toBeNull();
  });
});

describe('the upload methods', () => {
  const svc = new CloudinaryService();
  const file = (buffer: Buffer, mimetype: string) => ({ buffer, mimetype, originalname: 'x', size: buffer.length });

  it('refuse an html file that claims to be a png, before touching Cloudinary', () => {
    expect(() => svc.uploadImage(file(ascii('<html><script>alert(1)</script>'), 'image/png'))).toThrow(BadRequestException);
    expect(() => svc.uploadImage(file(ascii('<html><script>alert(1)</script>'), 'image/png'))).toThrow(/not a valid image/i);
  });
  it('refuse an executable that claims to be mp3', () => {
    expect(() => svc.uploadAudio(file(ascii('MZ'), 'audio/mpeg'))).toThrow(/not a valid audio/i);
  });
});
