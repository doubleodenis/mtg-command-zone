import type { ReactNode } from "react";

/**
 * A labelled form control with a hint, or an error in its place. The message
 * has the id `<htmlFor>-message`, for the control's aria-describedby.
 */
export function Field({
  label,
  htmlFor,
  hint,
  error,
  children,
}: {
  label: string;
  htmlFor: string;
  hint?: ReactNode;
  error?: string | null;
  children: ReactNode;
}) {
  return (
    <div>
      <label htmlFor={htmlFor} className="mb-1 block text-sm font-semibold text-text-1">
        {label}
      </label>
      {children}
      {error ? (
        <p id={`${htmlFor}-message`} role="alert" className="mt-1 text-sm text-loss">
          {error}
        </p>
      ) : (
        hint && (
          <p id={`${htmlFor}-message`} className="mt-1 text-sm text-text-2">
            {hint}
          </p>
        )
      )}
    </div>
  );
}
