import React from 'react';

interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  options: { label: string; value: string | number; disabled?: boolean }[];
  placeholder?: string;
}

export const Select: React.FC<SelectProps> = ({ label, options, placeholder, className, ...props }) => (
  <div className="flex flex-col gap-1.5 w-full min-w-0">
    {label && (
      <label className="text-slate-400 text-xs font-medium tracking-wide">
        {label}
      </label>
    )}
    <select
      className={`w-full min-w-0 max-w-full truncate bg-war-surface border border-white/10 rounded-lg px-3 py-2.5 min-h-[44px] text-sm text-slate-100 font-sans focus:border-war-red focus:outline-none focus-visible:ring-2 focus-visible:ring-war-red/40 transition-colors disabled:opacity-50 ${className || ''}`}
      {...props}
    >
      {placeholder && <option value="">{placeholder}</option>}
      {options.map((opt, idx) => (
        <option key={idx} value={opt.value} disabled={opt.disabled}>
          {opt.label}
        </option>
      ))}
    </select>
  </div>
);