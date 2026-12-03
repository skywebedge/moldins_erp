'use client';

import React, { useState } from 'react';
import { Camera, Eye, X } from 'lucide-react';
import { resolveMediaUrl, uploadImageFile } from '../../lib/imageUpload';
import { ImageViewerModal } from './ImageViewerModal';
import { toast } from '../../context/ToastContext';

export interface ImageUploadFieldProps {
  label?: string;
  value?: string | null;
  onChange: (newUrl: string) => void;
  category?: string;
  helperText?: string;
}

export function ImageUploadField({
  label = 'Photo / Attachment',
  value,
  onChange,
  category = 'GENERAL',
  helperText = 'Upload, view, or replace image (JPG, PNG, WEBP)',
}: ImageUploadFieldProps) {
  const [uploading, setUploading] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);

  const resolved = resolveMediaUrl(value);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploading(true);
    try {
      const uploadedUrl = await uploadImageFile(file, category);
      onChange(uploadedUrl);
      toast.success('Image uploaded.');
    } catch (err: any) {
      toast.error(err?.message || 'Failed to upload image.');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  return (
    <div className="space-y-1.5">
      {label && (
        <label className="block text-sm font-medium text-text-primary">
          {label}
        </label>
      )}
      <div className="border border-dashed border-border rounded-lg p-3.5 flex flex-col sm:flex-row items-center justify-between gap-3 bg-surface">
        <div className="flex items-center gap-3 w-full">
          {resolved ? (
            <button
              type="button"
              onClick={() => setPreviewOpen(true)}
              className="w-16 h-16 rounded-lg border border-border overflow-hidden bg-page shrink-0 cursor-pointer"
              title="View Image"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                key={resolved}
                src={resolved}
                alt={label}
                className="w-full h-full object-cover"
              />
            </button>
          ) : (
            <div className="w-16 h-16 rounded-lg border border-border bg-page flex items-center justify-center text-text-muted shrink-0">
              <Camera className="w-6 h-6" />
            </div>
          )}

          <div className="flex-1 min-w-0">
            <div className="text-xs font-semibold text-text-primary">
              {resolved ? 'Image attached' : 'No image uploaded yet'}
            </div>
            <p className="text-[11px] text-text-muted mt-0.5">{helperText}</p>
            <div className="flex items-center gap-2 mt-2 flex-wrap">
              <label className="inline-flex items-center gap-1.5 px-3 py-1 rounded bg-brand text-white text-xs font-semibold cursor-pointer hover:opacity-95">
                <Camera className="w-3.5 h-3.5" />
                <span>
                  {uploading
                    ? 'Uploading...'
                    : resolved
                    ? 'Change Image'
                    : 'Upload Image'}
                </span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleFileChange}
                  disabled={uploading}
                  className="hidden"
                />
              </label>

              {resolved && (
                <>
                  <button
                    type="button"
                    onClick={() => setPreviewOpen(true)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-border bg-surface hover:bg-page text-xs font-medium text-text-primary cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5 text-brand" />
                    <span>View Image</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onChange('')}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded border border-danger/30 text-xs font-medium text-danger hover:bg-danger/10 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>Remove</span>
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      </div>

      <ImageViewerModal
        isOpen={previewOpen && Boolean(resolved)}
        onClose={() => setPreviewOpen(false)}
        imageUrl={resolved}
        title={label}
        canEdit
        uploadCategory={category}
        onImageUpdated={(newUrl) => onChange(newUrl)}
      />
    </div>
  );
}

export default ImageUploadField;
