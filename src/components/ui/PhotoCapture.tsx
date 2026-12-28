'use client';

import React, { useState, useRef, useEffect } from 'react';
import { Camera, Upload, AlertTriangle, CheckCircle2, Trash2, RefreshCw, Eye, Plus, X } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { compressImageForUpload, parseMediaUrls, resolveMediaUrl, uploadImageFile } from '../../lib/imageUpload';
import { ImageViewerModal } from './ImageViewerModal';
import { toast } from '../../context/ToastContext';

export interface PhotoCaptureData {
  file: File | null;
  previewUrl: string | null;
  dataUrl?: string | null;
  fileUrl?: string | null;
  latitude: number | null;
  longitude: number | null;
  accuracy: number | null;
  timestamp: string | null;
  isGpsMissing: boolean;
}

export interface PhotoCaptureProps {
  label?: string;
  labelHi?: string;
  labelEn?: string;
  required?: boolean;
  onPhotoCaptured?: (data: PhotoCaptureData) => void;
  onCapture?: (data: PhotoCaptureData) => void;
  error?: string;
  initialPreviewUrl?: string;
  initialImageUrl?: string;
  capturedUrl?: string;
  category?: string;
  onUploadingChange?: (uploading: boolean) => void;
  className?: string;
}

export const PhotoCapture: React.FC<PhotoCaptureProps> = ({
  label,
  labelHi,
  labelEn,
  required = false,
  onPhotoCaptured,
  onCapture,
  error,
  initialPreviewUrl,
  initialImageUrl,
  capturedUrl,
  category = 'GENERAL',
  onUploadingChange,
  className = '',
}) => {
  const { lang, t } = useLanguage();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  const initialUrl = capturedUrl || initialPreviewUrl || initialImageUrl || null;
  const [urls, setUrls] = useState<string[]>(() => parseMediaUrls(initialUrl));
  const [viewerOpen, setViewerOpen] = useState(false);

  useEffect(() => {
    const nextUrl = capturedUrl || initialPreviewUrl || initialImageUrl || null;
    setUrls(parseMediaUrls(nextUrl));
  }, [capturedUrl, initialPreviewUrl, initialImageUrl]);
  const [gpsData, setGpsData] = useState<{
    latitude: number | null;
    longitude: number | null;
    accuracy: number | null;
    timestamp: string | null;
    isGpsMissing: boolean;
  }>({
    latitude: null,
    longitude: null,
    accuracy: null,
    timestamp: null,
    isGpsMissing: false,
  });
  const [loadingGps, setLoadingGps] = useState<boolean>(false);
  const [uploading, setUploading] = useState<boolean>(false);

  const resolvedLabel =
    lang === 'hi'
      ? labelHi || (label ? t(label) : '') || labelEn
      : labelEn || (label ? t(label) : '') || labelHi;

  const requestGpsLocation = (): Promise<{
    latitude: number | null;
    longitude: number | null;
    accuracy: number | null;
    timestamp: string;
    isGpsMissing: boolean;
  }> => {
    return new Promise((resolve) => {
      if (!('geolocation' in navigator)) {
        resolve({
          latitude: null,
          longitude: null,
          accuracy: null,
          timestamp: new Date().toISOString(),
          isGpsMissing: true,
        });
        return;
      }

      setLoadingGps(true);
      navigator.geolocation.getCurrentPosition(
        (position) => {
          setLoadingGps(false);
          resolve({
            latitude: position.coords.latitude,
            longitude: position.coords.longitude,
            accuracy: position.coords.accuracy,
            timestamp: new Date(position.timestamp).toISOString(),
            isGpsMissing: false,
          });
        },
        (err) => {
          console.warn('Geolocation capture failed or denied:', err.message);
          setLoadingGps(false);
          resolve({
            latitude: null,
            longitude: null,
            accuracy: null,
            timestamp: new Date().toISOString(),
            isGpsMissing: true,
          });
        },
        { enableHighAccuracy: false, timeout: 2500, maximumAge: 60000 }
      );
    });
  };

  const emitUrls = (nextUrls: string[], firstFile: File | null, location: typeof gpsData) => {
    const joined = nextUrls.length > 0 ? nextUrls.join(',') : null;
    const captureData: PhotoCaptureData = {
      file: firstFile,
      previewUrl: nextUrls[0] ? resolveMediaUrl(nextUrls[0]) : null,
      dataUrl: joined,
      fileUrl: joined,
      ...location,
    };
    if (onPhotoCaptured) onPhotoCaptured(captureData);
    if (onCapture) onCapture(captureData);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    setUploading(true);
    onUploadingChange?.(true);

    const location = await requestGpsLocation();
    setGpsData(location);

    const uploadedUrls: string[] = [];
    try {
      for (const file of files) {
        const preparedFile = await compressImageForUpload(file);
        const uploadedServerUrl = await uploadImageFile(preparedFile, category);
        if (uploadedServerUrl) uploadedUrls.push(uploadedServerUrl);
      }
      const nextUrls = [...urls, ...uploadedUrls];
      setUrls(nextUrls);
      emitUrls(nextUrls, files[0] || null, location);
    } catch (uploadErr: any) {
      console.warn('PhotoCapture upload failed:', uploadErr);
      toast.error(uploadErr?.message || 'Image upload failed. Please retry.');
    } finally {
      setUploading(false);
      onUploadingChange?.(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
      if (cameraInputRef.current) {
        cameraInputRef.current.value = '';
      }
    }
  };

  const handleRemoveAt = (idx: number) => {
    const nextUrls = urls.filter((_, i) => i !== idx);
    setUrls(nextUrls);
    emitUrls(nextUrls, null, gpsData);
  };

  const handleClearPhoto = () => {
    setUrls([]);
    const clearedGps = {
      latitude: null,
      longitude: null,
      accuracy: null,
      timestamp: null,
      isGpsMissing: true,
    };
    setGpsData(clearedGps);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
    emitUrls([], null, clearedGps);
  };

  return (
    <div className={`w-full ${className}`}>
      {resolvedLabel && (
        <label className="block text-sm font-medium text-text-primary mb-1.5">
          {resolvedLabel}
        </label>
      )}

      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handleFileChange}
        className="hidden"
      />
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*,application/pdf"
        multiple
        onChange={handleFileChange}
        className="hidden"
      />

      {urls.length === 0 ? (
        <div
          className={`w-full p-3.5 border border-dashed rounded bg-page flex flex-col sm:flex-row items-center justify-center gap-2.5 ${
            error ? 'border-danger bg-danger-bg/20' : 'border-border'
          }`}
        >
          <button
            type="button"
            onClick={() => cameraInputRef.current?.click()}
            disabled={uploading}
            className="w-full sm:w-auto flex-1 min-h-[44px] px-3 py-2 rounded-lg bg-brand text-white text-xs font-semibold flex items-center justify-center gap-2 hover:opacity-95 cursor-pointer"
          >
            <Camera className="w-4 h-4 stroke-[1.75]" />
            <span>
              {uploading
                ? lang === 'hi' ? 'अपलोड हो रहा है...' : 'Uploading...'
                : lang === 'hi' ? 'सीधा कैमरा खोलें (Take Photo)' : 'Take Photo (Camera)'}
            </span>
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading}
            className="w-full sm:w-auto flex-1 min-h-[44px] px-3 py-2 rounded-lg border border-border bg-surface text-text-primary text-xs font-semibold flex items-center justify-center gap-2 hover:bg-brand-subtle hover:border-brand cursor-pointer"
          >
            <Upload className="w-4 h-4 stroke-[1.75] text-brand" />
            <span>
              {lang === 'hi' ? 'गैलरी / फ़ाइल अपलोड करें' : 'Upload from Gallery / File'}
            </span>
          </button>
        </div>
      ) : (
        <div className="border border-border rounded p-3 bg-surface overflow-hidden">
          <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
            {urls.map((u, idx) => (
              <div
                key={`${u}-${idx}`}
                className="relative group rounded overflow-hidden bg-page border border-border aspect-square flex items-center justify-center"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={resolveMediaUrl(u)}
                  alt={`Captured ${idx + 1}`}
                  onClick={() => {
                    setViewerOpen(true);
                  }}
                  className="w-full h-full object-cover cursor-pointer"
                />
                <div className="absolute top-1 right-1 flex items-center gap-1 opacity-90">
                  <button
                    type="button"
                    onClick={() => {
                      setViewerOpen(true);
                    }}
                    className="p-1 bg-black/70 text-white rounded hover:bg-black cursor-pointer"
                    title="View Image"
                  >
                    <Eye className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRemoveAt(idx)}
                    className="p-1 bg-danger text-white rounded cursor-pointer"
                    title="Remove Photo"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              </div>
            ))}
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading}
              className="aspect-square rounded border border-dashed border-brand/50 bg-brand-subtle/30 hover:bg-brand-subtle flex flex-col items-center justify-center gap-1 text-brand text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{lang === 'hi' ? 'और जोड़ें' : 'Add More'}</span>
            </button>
          </div>

          <ImageViewerModal
            isOpen={viewerOpen}
            onClose={() => setViewerOpen(false)}
            imageUrl={urls.join(',')}
            title={resolvedLabel || 'Photo Preview'}
          />

          <div className="mt-2.5 pt-2 border-t border-border flex items-center justify-between gap-2 text-xs">
            {uploading ? (
              <div className="flex items-center gap-1.5 text-brand">
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                <span>{lang === 'hi' ? 'फोटो अपलोड हो रही हैं...' : 'Uploading photos...'}</span>
              </div>
            ) : loadingGps ? (
              <div className="flex items-center gap-1.5 text-brand">
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                <span>{lang === 'hi' ? 'GPS स्थान लिया जा रहा है...' : 'Capturing GPS...'}</span>
              </div>
            ) : gpsData.latitude && gpsData.longitude ? (
              <div className="flex items-center gap-1.5 text-success">
                <CheckCircle2 className="w-4 h-4 stroke-[1.75]" />
                <span className="tabular-nums">
                  {urls.length} {urls.length === 1 ? 'photo' : 'photos'} • {gpsData.latitude.toFixed(4)}°, {gpsData.longitude.toFixed(4)}°
                </span>
              </div>
            ) : (
              <div className="flex items-center gap-1.5 text-text-muted">
                <CheckCircle2 className="w-3.5 h-3.5 stroke-[1.75]" />
                <span>{urls.length} {lang === 'hi' ? 'फोटो संलग्न' : urls.length === 1 ? 'photo attached' : 'photos attached'}</span>
              </div>
            )}

            <button
              type="button"
              onClick={handleClearPhoto}
              className="text-xs text-danger hover:underline cursor-pointer flex items-center gap-1"
            >
              <Trash2 className="w-3 h-3 stroke-[1.75]" />
              <span>{lang === 'hi' ? 'सभी हटाएं' : 'Clear All'}</span>
            </button>
          </div>
        </div>
      )}

      {error && (
        <p className="mt-1 text-xs text-danger font-medium leading-tight">
          {error}
        </p>
      )}
    </div>
  );
};

export default PhotoCapture;
