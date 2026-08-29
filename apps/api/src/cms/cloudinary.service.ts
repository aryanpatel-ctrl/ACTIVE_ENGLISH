import { BadRequestException, Injectable } from '@nestjs/common';
import { v2 as cloudinary, type UploadApiResponse } from 'cloudinary';

const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);
const MAX_BYTES = 8 * 1024 * 1024;

@Injectable()
export class CloudinaryService {
  constructor() {
    cloudinary.config({
      cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
      api_key: process.env.CLOUDINARY_API_KEY,
      api_secret: process.env.CLOUDINARY_API_SECRET,
      secure: true,
    });
  }

  private assertConfigured() {
    const cfg = cloudinary.config();
    if (!cfg.cloud_name || !cfg.api_key || !cfg.api_secret) {
      throw new BadRequestException(
        'Cloudinary is not configured. Set CLOUDINARY_URL on the API.',
      );
    }
  }

  uploadImage(file: { buffer: Buffer; mimetype: string; originalname: string; size: number }) {
    this.assertConfigured();
    if (!file?.buffer?.length) {
      throw new BadRequestException('Choose an image to upload');
    }
    if (!ALLOWED_TYPES.has(file.mimetype)) {
      throw new BadRequestException('Use a JPG, PNG, WEBP, or GIF image');
    }
    if (file.size > MAX_BYTES) {
      throw new BadRequestException('Image must be 8 MB or smaller');
    }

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
}
