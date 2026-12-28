'use client';

import React, { useState } from 'react';
import { Camera, Upload, Eye, Plus, X } from 'lucide-react';
import { parseMediaUrls, uploadImageFile } from '../../lib/imageUpload';
import { ImageViewerModal } from './ImageViewerModal';
import { toast } from '../../context/ToastContext';

export interface ImageUploadFieldProps {
  label?: string;
  value?: string | null;
  onChange: (newUrl: string) => void;
  category?: string;
  helperText?: string;
  multiple?: boolean;
}

export function ImageUploadField({
  label = 'Photo / Attachment',
  value,
  onChange,
  category = 'GENERAL',
  helperText = 'Upload one or more images (JPG, PNG, WEBP)',
  multiple = true,
}: ImageUploadFieldProps) {
  const [uploading, setUploading] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewIndex, setPreviewIndex] = useState(0);

  const urls = parseMediaUrls(value);
  const primaryUrl = urls[0] || '';

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    setUploading(true);
    try {
      const uploadedUrls: string[] = [];
      for (const file of files) {
        const u = await uploadImageFile(file, category);
        if (u) uploadedUrls.push(u);
      }
      if (multiple) {
        const merged = [...urls, ...uploadedUrls];
        onChange(merged.join(','));
      } else if (uploadedUrls[0]) {
        onChange(uploadedUrls[0]);
      }
      toast.success(
        uploadedUrls.length > 1
          ? `${uploadedUrls.length} images uploaded.`
          : 'Image uploaded.'
      );
    } catch (err: any) {
      toast.error(err?.message || 'Failed to upload image.');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleRemoveAt = (idx: number) => {
    const next = urls.filter((_, i) => i !== idx);
    onChange(next.join(','));
  };

  return (
    <div className="space-y-1.5">
      {label && (
        <label className="block text-sm font-medium text-text-primary">
          {label}
        </label>
      )}
      <div className="border border-dashed border-border rounded-lg p-3.5 flex flex-col gap-3 bg-surface">
        <div className="flex items-start gap-3 w-full flex-wrap">
          {urls.length > 0 ? (
            <div className="flex items-center gap-2 flex-wrap">
              {urls.map((url, idx) => (
                <div key={`${url}-${idx}`} className="relative group w-16 h-16 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setPreviewIndex(idx);
                      setPreviewOpen(true);
                    }}
                    className="w-16 h-16 rounded-lg border border-border overflow-hidden bg-page cursor-pointer block"
                    title={`View Image ${idx + 1}`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={url}
                      alt={`${label} ${idx + 1}`}
                      className="w-full h-full object-cover"
                    />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRemoveAt(idx)}
                    className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-danger text-white flex items-center justify-center shadow cursor-pointer opacity-90 hover:opacity-100"
                    title="Remove image"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <div className="w-16 h-16 rounded-lg border border-border bg-page flex items-center justify-center text-text-muted shrink-0">
              <Camera className="w-6 h-6" />
            </div>
          )}

          <div className="flex-1 min-w-[200px]">
            <div className="text-xs font-semibold text-text-primary">
              {urls.length > 0
                ? `${urls.length} ${urls.length === 1 ? 'image' : 'images'} attached`
                : 'No image uploaded yet'}
            </div>
            <p className="text-[11px] text-text-muted mt-0.5">{helperText}</p>
            <div className="flex items-center gap-2 mt-2 flex-wrap">
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-brand text-white text-xs font-semibold cursor-pointer hover:opacity-95">
                <Camera className="w-3.5 h-3.5" />
                <span>{uploading ? 'Uploading...' : 'Take Photo'}</span>
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={handleFileChange}
                  disabled={uploading}
                  className="hidden"
                />
              </label>

              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-border bg-page text-text-primary text-xs font-semibold cursor-pointer hover:bg-surface">
                {urls.length > 0 && multiple ? (
                  <Plus className="w-3.5 h-3.5 text-brand" />
                ) : (
                  <Upload className="w-3.5 h-3.5 text-brand" />
                )}
                <span>
                  {uploading
                    ? 'Uploading...'
                    : urls.length > 0
                    ? multiple
                      ? 'Add More'
                      : 'Upload File'
                    : 'Upload File'}
                </span>
                <input
                  type="file"
                  accept="image/*,application/pdf"
                  multiple={multiple}
                  onChange={handleFileChange}
                  disabled={uploading}
                  className="hidden"
                />
              </label>

              {urls.length > 0 && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setPreviewIndex(0);
                      setPreviewOpen(true);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-border bg-surface hover:bg-page text-xs font-medium text-text-primary cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5 text-brand" />
                    <span>View ({urls.length})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onChange('')}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded border border-danger/30 text-xs font-medium text-danger hover:bg-danger/10 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>Clear All</span>
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      </div>

      <ImageViewerModal
        isOpen={previewOpen && Boolean(primaryUrl)}
        onClose={() => setPreviewOpen(false)}
        imageUrl={urls[previewIndex] || primaryUrl}
        imageUrls={urls}
        title={label}
        canEdit
        uploadCategory={category}
        onImageUpdated={(newUrl) => {
          if (multiple) {
            const next = [...urls];
            next[previewIndex] = newUrl;
            onChange(next.join(','));
          } else {
            onChange(newUrl);
          }
        }}
      />
    </div>
  );
}

export default ImageUploadField;
