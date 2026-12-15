import React from 'react';

interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
}

export const Input: React.FC<InputProps> = ({ label, className, ...props }) => (
  <div className="flex flex-col gap-1.5 w-full">
    {label && (
      <label className="text-slate-400 text-xs font-medium tracking-wide">
        {label}
      </label>
    )}
    <input
      className={`bg-war-surface border border-white/10 rounded-lg px-3 py-2.5 min-h-[44px] text-sm text-slate-100 font-mono tabular-nums placeholder:text-slate-500 focus:border-war-red focus:outline-none focus-visible:ring-2 focus-visible:ring-war-red/40 transition-colors ${className || ''}`}
      {...props}
    />
  </div>
);