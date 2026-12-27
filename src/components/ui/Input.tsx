import { forwardRef, useId, type InputHTMLAttributes } from 'react';
import { cn } from '@/src/lib/cn';

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  helperText?: string;
  error?: string;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(
  ({ className, label, helperText, error, id, ...props }, ref) => {
    const generatedId = useId();
    const inputId = id ?? generatedId;
    const messageId = `${inputId}-message`;

    return (
      <div className="flex flex-col gap-1.5 w-full">
        {label && (
          <label
            htmlFor={inputId}
            className="text-sm font-medium text-[#F4F4F5] leading-tight"
          >
            {label}
          </label>
        )}
        <input
          ref={ref}
          id={inputId}
          aria-invalid={Boolean(error)}
          aria-describedby={error || helperText ? messageId : undefined}
          className={cn(
            'min-h-[48px] h-12 w-full rounded-[10px] bg-[#0B0C0F] border px-3.5 text-base md:text-sm text-[#F4F4F5] placeholder:text-[#9BA2B0] transition-colors duration-150',
            error
              ? 'border-[#F87171]/70 focus:border-[#F87171]'
              : 'border-[#262A33] hover:border-[#363C49] focus:border-[#B5BAC4]',
            'focus:outline-none focus-visible:outline-2 focus-visible:outline-[#B5BAC4] focus-visible:outline-offset-0 disabled:opacity-50 disabled:cursor-not-allowed',
            className
          )}
          {...props}
        />
        {error ? (
          <p id={messageId} className="text-xs font-medium text-[#F87171]" role="alert">
            {error}
          </p>
        ) : helperText ? (
          <p id={messageId} className="text-xs text-[#9BA2B0]">
            {helperText}
          </p>
        ) : null}
      </div>
    );
  }
);

Input.displayName = 'Input';
