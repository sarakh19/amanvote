import type { ButtonHTMLAttributes } from 'react';

type Variant = 'primary' | 'secondary' | 'outline';

const VARIANTS: Record<Variant, string> = {
  primary: 'button-primary',
  secondary: 'button-outline',
  outline: 'button-outline',
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
}

/** Large (56–64px) high-contrast button. Foundation version; extended by the frontend owner. */
export function Button({
  variant = 'primary',
  className = '',
  type = 'button',
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      className={`min-h-touch rounded-full px-6 text-voter font-semibold transition disabled:cursor-not-allowed ${VARIANTS[variant]} ${className}`}
      {...rest}
    />
  );
}
