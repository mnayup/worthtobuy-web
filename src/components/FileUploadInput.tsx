import React, { useEffect, useRef, useState } from 'react';
import { 
  UploadCloud, 
  Camera,
  FileText, 
  ExternalLink, 
  X, 
  AlertCircle 
} from 'lucide-react';
import { useS3Upload, type AllowedFileType, type EntityType } from '~/hooks/useS3Upload';

interface FileUploadInputProps {
  value: string;
  onChange: (url: string) => void;
  entityType?: EntityType;
  allowedType?: AllowedFileType;
  placeholder?: string;
  className?: string;
  disabled?: boolean;
  enableCamera?: boolean;
}

export function FileUploadInput({
  value,
  onChange,
  entityType = 'misc',
  allowedType = 'all',
  placeholder: _placeholder,
  className = '',
  disabled = false,
  enableCamera = false,
}: FileUploadInputProps) {
  const { uploadFile, deleteFile, isUploading, progress, error, clearError } = useS3Upload();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);

  const stopCameraStream = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      stopCameraStream();
    };
  }, []);

  // Derive accept attribute based on strict allowed type
  const acceptPattern = 
    allowedType === 'image'
      ? 'image/png,image/jpeg,image/webp,image/gif,image/svg+xml'
      : allowedType === 'document'
      ? '.pdf,.doc,.docx,.xls,.xlsx,.csv,.txt,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv,text/plain'
      : 'image/png,image/jpeg,image/webp,image/gif,.pdf,.doc,.docx,.xls,.xlsx,.csv,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document';

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    clearError();
    const url = await uploadFile(file, entityType, allowedType);
    if (url) {
      onChange(url);
    }
    
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
    if (cameraInputRef.current) {
      cameraInputRef.current.value = '';
    }
  };

  const handleOpenCamera = async () => {
    clearError();
    setCameraError(null);
    const isMobile =
      typeof navigator !== 'undefined' &&
      (/Android|iPhone|iPad|iPod/i.test(navigator.userAgent) ||
        (typeof window !== 'undefined' &&
          window.matchMedia?.('(pointer: coarse)')?.matches));

    // On mobile phones, native input with capture="environment" opens the rear camera directly
    if (isMobile) {
      cameraInputRef.current?.click();
      return;
    }

    // On desktop browsers, open live webcam modal (preferring rear camera if available)
    if (navigator.mediaDevices?.getUserMedia) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 1920 },
            height: { ideal: 1080 },
          },
          audio: false,
        });
        streamRef.current = stream;
        setCameraOpen(true);
        requestAnimationFrame(() => {
          if (videoRef.current) {
            videoRef.current.srcObject = stream;
            videoRef.current.play().catch(() => {});
          }
        });
        return;
      } catch {
        setCameraError('Tidak dapat mengakses kamera. Silakan pilih file gambar.');
      }
    }

    cameraInputRef.current?.click();
  };

  const handleCloseCamera = () => {
    stopCameraStream();
    setCameraOpen(false);
    setCameraError(null);
  };

  const handleCapturePhoto = async () => {
    const video = videoRef.current;
    if (!video) return;
    const width = video.videoWidth || 1280;
    const height = video.videoHeight || 720;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, width, height);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', 0.9)
    );
    handleCloseCamera();
    if (!blob) return;

    const capturedFile = new File([blob], `camera-${Date.now()}.jpg`, {
      type: 'image/jpeg',
    });
    const url = await uploadFile(capturedFile, entityType, allowedType);
    if (url) {
      onChange(url);
    }
  };

  const handleRemove = async () => {
    if (value) {
      await deleteFile(value);
    }
    onChange('');
  };

  const isImageFile = 
    allowedType === 'image' || 
    (value && /\.(jpeg|jpg|png|webp|gif|svg)(\?.*)?$/i.test(value));

  return (
    <div className={`space-y-2 ${className}`}>
      {/* Upload Zone (Visible if no value and not uploading) */}
      {!value && !isUploading && (
        enableCamera && allowedType === 'image' ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              disabled={disabled}
              onClick={() => fileInputRef.current?.click()}
              className={`flex flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed p-3.5 text-center transition ${
                disabled
                  ? 'border-brand-200 bg-brand-50 text-brand-400 cursor-not-allowed'
                  : 'border-brand-200 bg-brand-50/50 text-brand-600 hover:border-brand-400 hover:bg-brand-50 cursor-pointer'
              }`}
            >
              <UploadCloud size={20} className="text-brand-400" />
              <span className="text-xs font-bold text-brand-700">
                Upload Image
              </span>
              <span className="text-[10px] text-brand-500 font-medium">
                Gallery / File (Auto-compress)
              </span>
            </button>
            <button
              type="button"
              disabled={disabled}
              onClick={handleOpenCamera}
              className={`flex flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed p-3.5 text-center transition ${
                disabled
                  ? 'border-brand-200 bg-brand-50 text-brand-400 cursor-not-allowed'
                  : 'border-emerald-200 bg-emerald-50/40 text-emerald-700 hover:border-emerald-400 hover:bg-emerald-50 cursor-pointer'
              }`}
            >
              <Camera size={20} className="text-emerald-600" />
              <span className="text-xs font-bold text-emerald-800">
                Take Photo (Camera)
              </span>
              <span className="text-[10px] text-emerald-600 font-medium">
                Rear Camera • Auto-compress
              </span>
            </button>
          </div>
        ) : (
          <button
            type="button"
            disabled={disabled}
            onClick={() => fileInputRef.current?.click()}
            className={`w-full flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed p-4 text-center transition ${
              disabled
                ? 'border-brand-200 bg-brand-50 text-brand-400 cursor-not-allowed'
                : 'border-brand-200 bg-brand-50/50 text-brand-600 hover:border-brand-400 hover:bg-brand-50 cursor-pointer'
            }`}
          >
            <UploadCloud size={20} className="text-brand-400 mb-1" />
            <span className="text-xs font-bold text-brand-700">
              Click to upload {allowedType === 'image' ? 'image' : allowedType === 'document' ? 'document' : 'file'}
            </span>
            <span className="text-[10px] text-brand-500 font-medium px-4">
              {allowedType === 'image' && 'PNG, JPG, WEBP, GIF, SVG (Auto-compress to ≤1 MB)'}
              {allowedType === 'document' && 'PDF, Word (DOC/DOCX), Excel, CSV (Max 15 MB)'}
              {allowedType === 'all' && 'Images (≤1 MB) or Documents (Max 15 MB)'}
            </span>
          </button>
        )
      )}

      {/* Hidden File Picker with Strict Accept Attribute */}
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleFileChange}
        className="hidden"
        accept={acceptPattern}
        disabled={disabled || isUploading}
      />

      {/* Hidden Rear-Camera Capture Input for Mobile */}
      {enableCamera && allowedType === 'image' && (
        <input
          type="file"
          ref={cameraInputRef}
          onChange={handleFileChange}
          className="hidden"
          accept="image/*"
          capture="environment"
          disabled={disabled || isUploading}
        />
      )}

      {/* Upload Progress Bar */}
      {isUploading && (
        <div className="space-y-1">
          <div className="w-full bg-brand-100 rounded-full h-1.5 overflow-hidden">
            <div
              className="bg-cherry-600 h-1.5 rounded-full transition-all duration-300"
              style={{ width: `${Math.max(progress, 15)}%` }}
            />
          </div>
          <p className="text-[10px] text-brand-500 font-medium">Uploading file... <span className="font-semibold text-brand-700">{progress}%</span></p>
        </div>
      )}

      {/* Validation or Upload Error Banner */}
      {(error || cameraError) && (
        <div className="flex items-start gap-1.5 p-2 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs">
          <AlertCircle size={15} className="shrink-0 mt-0.5 text-red-600" />
          <span>{error || cameraError}</span>
        </div>
      )}

      {/* Desktop Camera Live Capture Modal */}
      {cameraOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-4 shadow-xl space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Camera size={18} className="text-emerald-600" />
                <span className="text-sm font-black text-brand-900">
                  Take Photo
                </span>
              </div>
              <button
                type="button"
                onClick={handleCloseCamera}
                className="rounded-lg p-1 text-brand-400 hover:bg-brand-100 hover:text-brand-800"
              >
                <X size={18} />
              </button>
            </div>
            <div className="overflow-hidden rounded-xl bg-black aspect-[4/3] flex items-center justify-center">
              <video
                ref={videoRef}
                playsInline
                muted
                className="h-full w-full object-cover"
              />
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={handleCloseCamera}
                className="btn-secondary !py-2 !px-4 text-xs font-bold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleCapturePhoto}
                className="btn-primary !bg-emerald-600 hover:!bg-emerald-700 !py-2 !px-4 text-xs font-bold flex items-center gap-1.5"
              >
                <Camera size={14} /> Capture &amp; Upload
              </button>
            </div>
          </div>
        </div>
      )}

      {/* File Preview Card when uploaded or filled */}
      {value && !isUploading && (
        <div className="flex items-center gap-2 p-2 rounded-lg bg-brand-50 border border-brand-200 text-xs text-brand-700">
          {isImageFile ? (
            <div className="w-8 h-8 rounded border border-brand-200 bg-white overflow-hidden shrink-0 flex items-center justify-center">
              <img 
                src={value} 
                alt="Preview" 
                className="w-full h-full object-cover" 
                onError={(e) => {
                  (e.target as HTMLElement).style.display = 'none';
                }} 
              />
            </div>
          ) : (
            <div className="w-8 h-8 rounded border border-brand-200 bg-white shrink-0 flex items-center justify-center text-brand-600">
              <FileText size={16} />
            </div>
          )}

          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="font-medium truncate max-w-[220px]" title={value}>
                {value.split('/').pop() || value}
              </span>
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-brand-200 text-brand-700 font-semibold uppercase">
                {entityType}
              </span>
            </div>
          </div>

          <a 
            href={value} 
            target="_blank" 
            rel="noreferrer" 
            className="p-1 rounded hover:bg-brand-200 text-brand-600 hover:text-brand-900 transition shrink-0"
            title="Open in new tab"
          >
            <ExternalLink size={14} />
          </a>

          <button 
            type="button" 
            onClick={handleRemove}
            className="p-1 rounded hover:bg-cherry-100 text-cherry-600 hover:text-cherry-800 transition shrink-0"
            title="Remove file"
          >
            <X size={14} />
          </button>
        </div>
      )}

    </div>
  );
}
