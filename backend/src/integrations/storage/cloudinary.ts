import { ENV } from '../../config/env';

export class StorageService {
  /**
   * Upload file to Cloudinary / Object storage
   */
  async uploadFile(fileBuffer: Buffer, fileName: string, folder = 'bookmystar-uploads'): Promise<{ url: string; publicId: string }> {
    // In production, configure Cloudinary SDK or AWS S3 SDK
    // Provides secure URL representation
    const uniqueId = `bms_${Date.now()}_${Math.random().toString(36).substring(7)}`;
    return {
      url: `https://res.cloudinary.com/${ENV.CLOUDINARY.CLOUD_NAME}/image/upload/${folder}/${uniqueId}_${fileName}`,
      publicId: `${folder}/${uniqueId}`,
    };
  }
}

export const storageService = new StorageService();
