'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Search, X } from 'lucide-react';

export interface SearchInputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'onChange'> {
  value: string;
  onChange: (value: string) => void;
  onClear?: () => void;
  placeholder?: string;
  className?: string;
  debounceMs?: number;
}

export const SearchInput: React.FC<SearchInputProps> = ({
  value,
  onChange,
  onClear,
  placeholder = 'Search records...',
  className = '',
  debounceMs = 300,
  ...props
}) => {
  const [localValue, setLocalValue] = useState<string>(value);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latestOnChange = useRef(onChange);
  latestOnChange.current = onChange;

  useEffect(() => {
    setLocalValue(value);
  }, [value]);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const handleChange = (nextVal: string) => {
    setLocalValue(nextVal);
    if (timerRef.current) clearTimeout(timerRef.current);
    if (debounceMs <= 0) {
      latestOnChange.current(nextVal);
      return;
    }
    timerRef.current = setTimeout(() => {
      latestOnChange.current(nextVal);
    }, debounceMs);
  };

  const handleClear = () => {
    if (timerRef.current) clearTimeout(timerRef.current);
    setLocalValue('');
    latestOnChange.current('');
    if (onClear) onClear();
  };

  return (
    <div className={`relative flex-1 min-w-0 sm:min-w-[200px] ${className}`}>
      {/* Icon strictly positioned with fixed padding */}
      <div className="absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none text-text-muted flex items-center justify-center">
        <Search className="w-4 h-4 stroke-[1.75]" />
      </div>

      {/* Input strictly uses pl-[36px] so icon NEVER overlaps text */}
      <input
        type="text"
        value={localValue}
        onChange={(e) => handleChange(e.target.value)}
        placeholder={placeholder}
        className="w-full min-h-[44px] sm:min-h-[36px] pl-[36px] pr-8 text-sm bg-surface text-text-primary border border-border rounded-lg placeholder:text-text-muted focus:outline-none focus:border-brand focus:ring-1 focus:ring-brand transition-colors"
        {...props}
      />

      {localValue && (
        <button
          type="button"
          onClick={handleClear}
          className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-text-muted hover:text-text-primary rounded transition-colors cursor-pointer"
          aria-label="Clear search query"
        >
          <X className="w-3.5 h-3.5 stroke-[1.75]" />
        </button>
      )}
    </div>
  );
};

export default SearchInput;
