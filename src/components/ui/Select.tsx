import { forwardRef, useId, type SelectHTMLAttributes } from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '@/src/lib/cn';

export interface SelectOption {
  value: string;
  label: string;
}

export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  helperText?: string;
  error?: string;
  options: SelectOption[];
  placeholder?: string;
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(
  ({ className, label, helperText, error, options, placeholder, id, ...props }, ref) => {
    const generatedId = useId();
    const selectId = id ?? generatedId;

    return (
      <div className="flex flex-col gap-1.5 w-full">
        {label && (
          <label htmlFor={selectId} className="text-sm font-medium text-[#F4F4F5] leading-tight">
            {label}
          </label>
        )}
        <div className="relative">
          <select
            ref={ref}
            id={selectId}
            aria-invalid={Boolean(error)}
            className={cn(
              'min-h-[48px] h-12 w-full appearance-none rounded-[10px] bg-[#0B0C0F] border pl-3.5 pr-10 text-base md:text-sm text-[#F4F4F5] transition-colors duration-150 cursor-pointer',
              error
                ? 'border-[#F87171]/70'
                : 'border-[#262A33] hover:border-[#363C49] focus:border-[#B5BAC4]',
              'focus:outline-none focus-visible:outline-2 focus-visible:outline-[#B5BAC4] focus-visible:outline-offset-0 disabled:opacity-50 disabled:cursor-not-allowed',
              className
            )}
            {...props}
          >
            {placeholder && (
              <option value="" className="bg-[#14161B] text-[#9BA2B0]">
                {placeholder}
              </option>
            )}
            {options.map((opt) => (
              <option key={opt.value} value={opt.value} className="bg-[#14161B] text-[#F4F4F5]">
                {opt.label}
              </option>
            ))}
          </select>
          <ChevronDown
            className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#B5BAC4]"
            aria-hidden="true"
          />
        </div>
        {error ? (
          <p className="text-xs font-medium text-[#F87171]" role="alert">
            {error}
          </p>
        ) : helperText ? (
          <p className="text-xs text-[#9BA2B0]">{helperText}</p>
        ) : null}
      </div>
    );
  }
);

Select.displayName = 'Select';
