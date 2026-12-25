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
              'h-11 w-full appearance-none rounded-md bg-[#101114] border pl-3.5 pr-10 text-sm text-[#F4F4F5] transition-colors duration-150 cursor-pointer',
              error
                ? 'border-[#F87171]/60'
                : 'border-[#292E38] hover:border-[#3A414E] focus:border-[#B5BAC4]',
              'focus:outline-none focus-visible:outline-2 focus-visible:outline-[#B5BAC4] focus-visible:outline-offset-0 disabled:opacity-50 disabled:cursor-not-allowed',
              className
            )}
            {...props}
          >
            {placeholder && (
              <option value="" className="bg-[#191C22] text-[#8E95A2]">
                {placeholder}
              </option>
            )}
            {options.map((opt) => (
              <option key={opt.value} value={opt.value} className="bg-[#191C22] text-[#F4F4F5]">
                {opt.label}
              </option>
            ))}
          </select>
          <ChevronDown
            className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8E95A2]"
            aria-hidden="true"
          />
        </div>
        {error ? (
          <p className="text-xs text-[#F87171]" role="alert">
            {error}
          </p>
        ) : helperText ? (
          <p className="text-xs text-[#8E95A2]">{helperText}</p>
        ) : null}
      </div>
    );
  }
);

Select.displayName = 'Select';
