import React from 'react';
import { ShadcnButton } from '@/components/ui/shadcn/button';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost';

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  children: React.ReactNode;
}

const VARIANT_MAP = {
  primary: 'default',
  secondary: 'secondary',
  ghost: 'ghost',
} as const;

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      variant = 'secondary',
      type = 'button',
      className,
      children,
      ...rest
    },
    ref
  ) => (
    <ShadcnButton
      ref={ref}
      type={type}
      variant={VARIANT_MAP[variant]}
      className={className}
      {...rest}
    >
      {children}
    </ShadcnButton>
  )
);

Button.displayName = 'Button';
