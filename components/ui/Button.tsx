import React from 'react';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost';
}

export const Button: React.FC<ButtonProps> = ({ variant = 'primary', className, children, ...props }) => {
  const baseStyles =
    'inline-flex items-center justify-center font-sans font-semibold text-sm rounded-lg px-4 py-2.5 min-h-[40px] transition-colors duration-150 active:scale-[0.98] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-war-red/60 disabled:opacity-50 disabled:pointer-events-none';

  const variants = {
    primary: 'bg-war-red text-white hover:bg-red-600',
    secondary: 'bg-war-surface text-slate-200 border border-white/10 hover:bg-white/10 hover:text-white',
    danger: 'bg-red-950/60 text-red-200 border border-red-500/30 hover:bg-red-900/60',
    ghost: 'bg-transparent text-slate-400 hover:text-white hover:bg-white/5'
  };

  return (
    <button className={`${baseStyles} ${variants[variant]} ${className || ''}`} {...props}>
      {children}
    </button>
  );
};