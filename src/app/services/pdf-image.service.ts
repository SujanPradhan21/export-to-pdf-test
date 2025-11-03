import { Injectable } from '@angular/core';

@Injectable({
  providedIn: 'root',
})
export class PdfImageService {
  /**
   * Load an external URL image as base64
   */
  loadImageAsBase64(url: string): Promise<string> {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'Anonymous';

      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d');

        if (ctx) {
          ctx.drawImage(img, 0, 0);
          const dataURL = canvas.toDataURL('image/png');
          resolve(dataURL);
        } else {
          reject(new Error('Failed to get canvas context'));
        }
      };

      img.onerror = () => reject(new Error('Failed to load image'));
      img.src = url;
    });
  }

  /**
   * Get dimensions of a base64 image
   */
  getImageDimensions(
    base64Data: string
  ): Promise<{ width: number; height: number }> {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        resolve({ width: img.naturalWidth, height: img.naturalHeight });
      };
      img.onerror = () => reject(new Error('Failed to load image dimensions'));
      img.src = base64Data;
    });
  }

  /**
   * Calculate scaled image dimensions maintaining aspect ratio
   */
  calculateImageScaling(
    imgWidth: number,
    imgHeight: number,
    maxWidth: number,
    maxHeight?: number
  ): { width: number; height: number } {
    if (maxHeight) {
      const scaleWidth = maxWidth / imgWidth;
      const scaleHeight = maxHeight / imgHeight;
      const scale = Math.min(scaleWidth, scaleHeight, 1);
      return {
        width: imgWidth * scale,
        height: imgHeight * scale,
      };
    } else if (imgWidth > maxWidth) {
      const scale = maxWidth / imgWidth;
      return {
        width: maxWidth,
        height: imgHeight * scale,
      };
    }
    return { width: imgWidth, height: imgHeight };
  }

  /**
   * Load logo data (base64 or URL)
   */
  async loadLogoData(base64?: string, url?: string): Promise<string | null> {
    if (base64) {
      return base64;
    } else if (url) {
      return await this.loadImageAsBase64(url);
    }
    return null;
  }
}
