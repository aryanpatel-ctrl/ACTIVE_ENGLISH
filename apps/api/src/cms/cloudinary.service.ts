import { BadRequestException, Injectable } from '@nestjs/common';
import { v2 as cloudinary, type UploadApiResponse } from 'cloudinary';
import { sniffAudio, sniffImage } from './file-sniff';

const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);
const ALLOWED_AUDIO_TYPES = new Set(['audio/mpeg', 'audio/wav', 'audio/ogg', 'audio/mp4', 'audio/aac', 'video/mp4']);
const MAX_AUDIO_BYTES = 40 * 1024 * 1024; // 40 MB for longer IELTS tracks

const MAX_BYTES = 8 * 1024 * 1024;

@Injectable()
export class CloudinaryService {
  constructor() {
    if (process.env.CLOUDINARY_URL) {
      cloudinary.config({
        cloudinary_url: process.env.CLOUDINARY_URL,
        secure: true,
      });
    } else {
      cloudinary.config({
        cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
        api_key: process.env.CLOUDINARY_API_KEY,
        api_secret: process.env.CLOUDINARY_API_SECRET,
        secure: true,
      });
    }
  }

  private assertConfigured() {
    const cfg = cloudinary.config();
    if (!cfg.cloud_name || !cfg.api_key || !cfg.api_secret) {
      throw new BadRequestException(
        'Cloudinary environment variables missing. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET (or CLOUDINARY_URL) on the Live API server.',
      );
    }
  }

  uploadImage(file: { buffer: Buffer; mimetype: string; originalname: string; size: number }) {
    if (!file?.buffer?.length) {
      throw new BadRequestException('Choose an image to upload');
    }
    if (!ALLOWED_TYPES.has(file.mimetype)) {
      throw new BadRequestException('Use a JPG, PNG, WEBP, or GIF image');
    }
    if (file.size > MAX_BYTES) {
      throw new BadRequestException('Image must be 8 MB or smaller');
    }
    // The claimed type is the sender's word; the first bytes say what the file is.
    if (!sniffImage(file.buffer)) {
      throw new BadRequestException('This file is not a valid image (JPG, PNG, WEBP or GIF)');
    }
    this.assertConfigured();

    return new Promise<{ url: string; publicId: string }>((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        {
          folder: 'ielts/writing-task1',
          resource_type: 'image',
          overwrite: false,
        },
        (error, result: UploadApiResponse | undefined) => {
          if (error || !result?.secure_url) {
            reject(
              new BadRequestException(
                error?.message || 'Could not upload image to Cloudinary',
              ),
            );
            return;
          }
          resolve({ url: result.secure_url, publicId: result.public_id });
        },
      );
      stream.end(file.buffer);
    });
  }

  uploadAudio(file: { buffer: Buffer; mimetype: string; originalname: string; size: number }) {
    if (!file?.buffer?.length) {
      throw new BadRequestException('Choose an audio file to upload');
    }
    if (!ALLOWED_AUDIO_TYPES.has(file.mimetype) && !file.mimetype.startsWith('audio/')) {
      throw new BadRequestException('Use an MP3, WAV, or OGG audio file');
    }
    if (file.size > MAX_AUDIO_BYTES) {
      throw new BadRequestException('Audio must be 40 MB or smaller');
    }
    if (!sniffAudio(file.buffer)) {
      throw new BadRequestException('This file is not a valid audio file (MP3, WAV, OGG, M4A or AAC)');
    }
    this.assertConfigured();

    return new Promise<{ url: string; publicId: string }>((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        {
          folder: 'ielts/listening',
          resource_type: 'video', // Cloudinary uses 'video' for audio
          overwrite: false,
        },
        (error, result: UploadApiResponse | undefined) => {
          if (error || !result?.secure_url) {
            reject(
              new BadRequestException(
                error?.message || 'Could not upload audio to Cloudinary',
              ),
            );
            return;
          }
          resolve({ url: result.secure_url, publicId: result.public_id });
        },
      );
      stream.end(file.buffer);
    });
  }
}
