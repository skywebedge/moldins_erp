'use client';

import React, { useRef } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import { VoiceInputButton } from './VoiceInputButton';

export interface FormFieldProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  labelHi?: string;
  labelEn?: string;
  required?: boolean;
  error?: string;
  prefixText?: string;
  suffixText?: string;
  icon?: React.ReactNode;
  enableVoice?: boolean;
  onVoiceInput?: (text: string) => void;
  children?: React.ReactNode;
}

export const FormField: React.FC<FormFieldProps> = ({
  label,
  labelHi,
  labelEn,
  required = false,
  error,
  prefixText,
  suffixText,
  icon,
  enableVoice = false,
  onVoiceInput,
  className = '',
  type = 'text',
  id,
  children,
  onChange,
  value,
  ...rest
}) => {
  const { lang, t } = useLanguage();
  const inputRef = useRef<HTMLInputElement>(null);

  const resolvedLabel =
    lang === 'hi'
      ? labelHi || (label ? t(label) : '') || labelEn
      : labelEn || (label ? t(label) : '') || labelHi;

  const showVoice = enableVoice || (type === 'text' || type === 'search');

  const handleVoiceTranscript = (text: string) => {
    if (onVoiceInput) {
      onVoiceInput(text);
    }
    if (inputRef.current) {
      const nativeSetter = Object.getOwnPropertyDescriptor(
        window.HTMLInputElement.prototype,
        'value'
      )?.set;
      if (nativeSetter) {
        nativeSetter.call(inputRef.current, text);
      } else {
        inputRef.current.value = text;
      }
      const event = new Event('input', { bubbles: true });
      inputRef.current.dispatchEvent(event);
      const changeEvent = new Event('change', { bubbles: true });
      inputRef.current.dispatchEvent(changeEvent);
    }
  };

  return (
    <div className="w-full">
      {resolvedLabel && (
        <div className="flex items-center justify-between mb-1.5">
          <label
            htmlFor={id}
            className="block text-sm font-medium text-text-primary"
          >
            <span>{resolvedLabel}</span>
            {required && <span className="text-danger ml-1 font-semibold">*</span>}
          </label>
        </div>
      )}

      {children ? (
        children
      ) : (
        <div className="relative flex items-center">
          {icon && (
            <div className="absolute left-3 pointer-events-none text-text-muted flex items-center">
              {icon}
            </div>
          )}

          {prefixText && (
            <span className="absolute left-3 text-xs font-medium text-text-muted select-none">
              {prefixText}
            </span>
          )}

          <input
            ref={inputRef}
            id={id}
            type={type}
            value={value}
            onChange={onChange}
            className={`w-full min-h-[44px] sm:min-h-[36px] px-3 text-sm bg-surface text-text-primary border rounded transition-colors placeholder:text-text-muted focus:outline-none focus:ring-1 ${
              icon ? 'pl-9' : prefixText ? 'pl-8' : ''
            } ${showVoice && suffixText ? 'pr-20' : showVoice ? 'pr-11' : suffixText ? 'pr-12' : ''} ${
              error
                ? 'border-danger focus:border-danger focus:ring-danger text-danger bg-danger-bg/20'
                : 'border-border focus:border-brand focus:ring-brand'
            } ${className}`}
            {...rest}
          />

          <div className="absolute right-2 flex items-center gap-1.5">
            {suffixText && (
              <span className="text-xs font-medium text-text-muted select-none">
                {suffixText}
              </span>
            )}
            {showVoice && (
              <VoiceInputButton
                onTranscript={handleVoiceTranscript}
                size="sm"
                title="Voice Input (English or Hindi speaking)"
              />
            )}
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

export default FormField;
