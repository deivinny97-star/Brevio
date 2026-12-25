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
            'h-11 w-full rounded-md bg-[#101114] border px-3.5 text-sm text-[#F4F4F5] placeholder:text-[#8E95A2] transition-colors duration-150',
            error
              ? 'border-[#F87171]/60 focus:border-[#F87171]'
              : 'border-[#292E38] hover:border-[#3A414E] focus:border-[#B5BAC4]',
            'focus:outline-none focus-visible:outline-2 focus-visible:outline-[#B5BAC4] focus-visible:outline-offset-0 disabled:opacity-50 disabled:cursor-not-allowed',
            className
          )}
          {...props}
        />
        {error ? (
          <p id={messageId} className="text-xs text-[#F87171]" role="alert">
            {error}
          </p>
        ) : helperText ? (
          <p id={messageId} className="text-xs text-[#8E95A2]">
            {helperText}
          </p>
        ) : null}
      </div>
    );
  }
);

Input.displayName = 'Input';
