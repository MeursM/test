import React from 'react';
import { Edition } from '../../types';

interface EditionSwitchProps {
  value: Edition | 'all';
  onChange: (value: any) => void;
  includeAll?: boolean;
  compact?: boolean;
  label?: string;
}

export const EditionSwitch: React.FC<EditionSwitchProps> = ({
  value,
  onChange,
  includeAll = false,
  compact = false,
  label
}) => {
  const options: Array<{ id: Edition | 'all'; text: string }> = includeAll
    ? [
        { id: 'all', text: 'All' },
        { id: '10th', text: '10th' },
        { id: '11th', text: '11th' }
      ]
    : [
        { id: '10th', text: '10th' },
        { id: '11th', text: '11th' }
      ];

  return (
    <div className="inline-flex items-center gap-2 shrink-0">
      {label && (
        <span className="text-xs font-medium text-slate-400 whitespace-nowrap">
          {label}
        </span>
      )}
      <div
        role="group"
        aria-label={label || 'Rules Edition'}
        className="inline-flex items-center bg-war-dark p-0.5 rounded-lg border border-white/10 shrink-0"
      >
        {options.map(opt => {
          const isActive = value === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => onChange(opt.id)}
              className={`whitespace-nowrap shrink-0 font-sans font-semibold transition-colors rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-war-red/60 ${
                compact ? 'px-2.5 py-1 text-xs min-h-[30px]' : 'px-3.5 py-1.5 text-xs min-h-[38px]'
              } ${
                isActive
                  ? opt.id === '11th'
                    ? 'bg-war-red text-white'
                    : opt.id === '10th'
                      ? 'bg-slate-200 text-slate-950'
                      : 'bg-war-red text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {opt.text}
            </button>
          );
        })}
      </div>
    </div>
  );
};
