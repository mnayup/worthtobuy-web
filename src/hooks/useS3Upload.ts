import { useState } from 'react';
import imageCompression from 'browser-image-compression';
import { api } from '~/lib/api';

export type AllowedFileType = 'image' | 'document' | 'all';
export type EntityType = 
  | 'invoices' 
  | 'products' 
  | 'shipments' 
  | 'expenses' 
  | 'payments' 
  | 'purchases' 
  | 'brand' 
  | 'orders' 
  | 'misc' 
  | string;

export function validateFileType(
  file: File,
  allowedType: AllowedFileType = 'all',
  options?: { allowPreCompressionImage?: boolean }
): { valid: boolean; error?: string } {
  const isImage = file.type.startsWith('image/') || /\.(jpe?g|png|webp|gif|svg|bmp|heic|heif)$/i.test(file.name);
  const isSvg = file.type.includes('svg') || /\.svg$/i.test(file.name);
  
  const docMimeTypes = [
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'text/csv',
    'text/plain',
  ];
  const isDoc = docMimeTypes.includes(file.type) || /\.(pdf|docx?|xlsx?|csv|txt)$/i.test(file.name);

  if (allowedType === 'image') {
    if (!isImage) {
      return {
        valid: false,
        error: 'Invalid file format: Only image files (JPG, PNG, WEBP, GIF, SVG) are allowed for this form.',
      };
    }
  } else if (allowedType === 'document') {
    if (!isDoc) {
      return {
        valid: false,
        error: 'Invalid file format: Only document files (PDF, Word DOC/DOCX, Excel, CSV) are allowed for this form.',
      };
    }
  } else if (allowedType === 'all') {
    if (!isImage && !isDoc) {
      return {
        valid: false,
        error: 'Invalid file format: Only images (JPG, PNG, WEBP) or documents (PDF, Word, Excel, CSV) are allowed.',
      };
    }
  }

  // File size validation: up to 25MB raw for raster images when compression will run,
  // 1MB final limit for images (and SVG), 15MB for documents
  const isCompressibleRasterImage =
    Boolean(options?.allowPreCompressionImage) && isImage && !isSvg;
  const maxBytes = isCompressibleRasterImage
    ? 25 * 1024 * 1024
    : allowedType === 'image' || isImage
      ? 1 * 1024 * 1024
      : 15 * 1024 * 1024;

  if (file.size > maxBytes) {
    const limitLabel = isCompressibleRasterImage
      ? '25 MB'
      : allowedType === 'image' || isImage
        ? '1 MB'
        : '15 MB';
    return {
      valid: false,
      error: `File size exceeds ${limitLabel} limit. Please choose a smaller file (maximum ${limitLabel}).`,
    };
  }

  return { valid: true };
}

export function useS3Upload() {
  const [isUploading, setIsUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const deleteFile = async (fileUrl: string): Promise<boolean> => {
    if (!fileUrl) return false;
    try {
      await api.delete('/uploads/file', { data: { url: fileUrl } });
      return true;
    } catch (err) {
      console.warn('Failed to delete file from storage:', err);
      return false;
    }
  };

  const uploadFile = async (
    file: File, 
    entityType: EntityType = 'misc', 
    allowedType: AllowedFileType = 'all'
  ): Promise<string | null> => {
    setIsUploading(true);
    setProgress(0);
    setError(null);

    try {
      // 1. Validate file type (allow up to 25MB raw raster images before compression)
      const validation = validateFileType(file, allowedType, {
        allowPreCompressionImage: true,
      });
      if (!validation.valid) {
        throw new Error(validation.error);
      }

      let finalFile = file;

      // 1.5 Convert Apple HEIC/HEIF images to JPEG for universal browser compatibility
      if (
        /\.hei[cf]$/i.test(finalFile.name) ||
        finalFile.type.toLowerCase().includes('heic') ||
        finalFile.type.toLowerCase().includes('heif')
      ) {
        try {
          const heic2any = (await import('heic2any')).default;
          const convertedBlob = await heic2any({
            blob: finalFile,
            toType: 'image/jpeg',
            quality: 0.85,
          });
          const blob = Array.isArray(convertedBlob) ? convertedBlob[0] : convertedBlob;
          const newName = finalFile.name.replace(/\.hei[cf]$/i, '.jpg');
          finalFile = new File([blob], newName, { type: 'image/jpeg' });
        } catch (heicErr) {
          console.warn('HEIC auto-conversion failed, proceeding with original file:', heicErr);
        }
      }

      // 2. Compress raster images before upload (skip SVG and documents)
      if (finalFile.type.startsWith('image/') && !finalFile.type.includes('svg')) {
        try {
          const compressed = await imageCompression(finalFile, {
            maxSizeMB: 0.7,
            maxWidthOrHeight: 1600,
            useWebWorker: true,
          });
          finalFile =
            compressed instanceof File
              ? compressed
              : new File([compressed], finalFile.name || `photo-${Date.now()}.jpg`, {
                  type: (compressed as Blob).type || finalFile.type || 'image/jpeg',
                });

          if (finalFile.size > 1 * 1024 * 1024) {
            const tighter = await imageCompression(finalFile, {
              maxSizeMB: 0.45,
              maxWidthOrHeight: 1280,
              useWebWorker: true,
            });
            finalFile =
              tighter instanceof File
                ? tighter
                : new File([tighter], finalFile.name || `photo-${Date.now()}.jpg`, {
                    type: (tighter as Blob).type || 'image/jpeg',
                  });
          }
        } catch (compressionErr) {
          console.warn('Image compression skipped, using original file:', compressionErr);
        }

        const postValidation = validateFileType(finalFile, allowedType, {
          allowPreCompressionImage: false,
        });
        if (!postValidation.valid) {
          throw new Error(postValidation.error);
        }
      }

      // 3. Primary: Request presigned URL and upload directly to storage
      try {
        const presignedRes = await api.post('/uploads/presigned-url', {
          filename: finalFile.name,
          contentType: finalFile.type || 'application/octet-stream',
          entityType,
        });

        const { presignedUrl, publicUrl } = presignedRes.data || {};

        if (presignedUrl) {
          const uploadRes = await fetch(presignedUrl, {
            method: 'PUT',
            headers: {
              'Content-Type': finalFile.type || 'application/octet-stream',
            },
            body: finalFile,
          });

          if (uploadRes.ok) {
            setProgress(100);
            return publicUrl;
          }
          console.warn('Presigned PUT upload failed with status:', uploadRes.status, 'Falling back to backend API upload...');
        }
      } catch (presignedErr) {
        console.warn('Presigned URL flow failed, falling back to backend API upload:', presignedErr);
      }

      // 4. Fallback: Upload directly to backend API (/uploads)
      const formData = new FormData();
      formData.append('file', finalFile);
      formData.append('entityType', entityType);

      const res = await api.post('/uploads', formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
        onUploadProgress: (progressEvent: any) => {
          if (progressEvent?.total) {
            const percent = Math.round((progressEvent.loaded * 100) / progressEvent.total);
            setProgress(percent);
          }
        },
      });

      setProgress(100);
      return res.data?.publicUrl || res.data?.url || null;
    } catch (err: any) {
      const rawMsg = err.response?.data?.message || err.message || 'An error occurred during upload';
      const msg = Array.isArray(rawMsg) ? rawMsg.join(', ') : rawMsg;
      setError(msg);
      return null;
    } finally {
      setIsUploading(false);
    }
  };

  return { uploadFile, deleteFile, isUploading, progress, error, clearError: () => setError(null) };
}
