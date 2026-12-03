'use client';

import React, { useState, useEffect } from 'react';
import { Camera, ExternalLink } from 'lucide-react';
import { Modal } from './Modal';
import { Button } from './Button';
import { resolveMediaUrl, uploadImageFile } from '../../lib/imageUpload';
import { toast } from '../../context/ToastContext';

export interface ImageViewerModalProps {
  isOpen: boolean;
  onClose: () => void;
  imageUrl?: string | null;
  title?: string;
  canEdit?: boolean;
  uploadCategory?: string;
  onImageUpdated?: (newUrl: string) => Promise<void> | void;
}

export function ImageViewerModal({
  isOpen,
  onClose,
  imageUrl,
  title = 'Image Preview',
  canEdit = false,
  uploadCategory = 'GENERAL',
  onImageUpdated,
}: ImageViewerModalProps) {
  const [uploading, setUploading] = useState(false);
  const [loadError, setLoadError] = useState(false);

  const resolvedUrl = resolveMediaUrl(imageUrl);

  useEffect(() => {
    setLoadError(false);
  }, [imageUrl, isOpen]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !onImageUpdated) return;

    setUploading(true);
    try {
      const uploadedUrl = await uploadImageFile(file, uploadCategory);
      await onImageUpdated(uploadedUrl);
      setLoadError(false);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to upload image.');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={title} size="md">
      <div className="flex flex-col items-center gap-4">
        {resolvedUrl && !loadError ? (
          <div className="w-full flex justify-center bg-page rounded-lg border border-border p-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              key={resolvedUrl}
              src={resolvedUrl}
              alt={title}
              onError={() => setLoadError(true)}
              className="max-h-[65vh] w-auto rounded object-contain"
            />
          </div>
        ) : (
          <div className="w-full py-12 flex flex-col items-center justify-center text-text-muted border border-dashed border-border rounded-lg bg-page/50 gap-2">
            <Camera className="w-8 h-8 opacity-60" />
            <p className="text-xs">
              {loadError
                ? 'Unable to load this image preview.'
                : 'No image uploaded yet.'}
            </p>
          </div>
        )}

        <div className="w-full flex items-center justify-between gap-2 pt-2 border-t border-border flex-wrap">
          <div className="flex items-center gap-2">
            {canEdit && onImageUpdated && (
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-brand text-white text-xs font-semibold cursor-pointer hover:opacity-95">
                <Camera className="w-3.5 h-3.5" />
                <span>
                  {uploading
                    ? 'Uploading...'
                    : resolvedUrl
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
            )}
            {resolvedUrl && (
              <a
                href={resolvedUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-border bg-surface hover:bg-page text-xs font-medium text-text-primary"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Open Full</span>
              </a>
            )}
          </div>
          <Button type="button" variant="secondary" size="sm" onClick={onClose}>
            <span>Close</span>
          </Button>
        </div>
      </div>
    </Modal>
  );
}

export default ImageViewerModal;
