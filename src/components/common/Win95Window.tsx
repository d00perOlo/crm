import React, { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';

interface Win95WindowProps {
  title: string;
  subtitle?: string;
  icon?: React.ReactNode;
  headerRight?: React.ReactNode;
  muted?: boolean;
  collapsible?: boolean;
  defaultCollapsed?: boolean;
  className?: string;
  bodyClassName?: string;
  children: React.ReactNode;
}

export const Win95Window: React.FC<Win95WindowProps> = ({
  title,
  subtitle,
  icon,
  headerRight,
  muted = false,
  collapsible = false,
  defaultCollapsed = false,
  className = '',
  bodyClassName = 'p-3 sm:p-4',
  children,
}) => {
  const [collapsed, setCollapsed] = useState(defaultCollapsed);

  return (
    <section className={`win95-window flex flex-col ${className}`}>
      <div
        className={`flex flex-wrap sm:flex-nowrap items-center justify-between gap-x-2 gap-y-1.5 px-2.5 py-1.5 min-h-[36px] ${
          muted ? 'win95-titlebar-muted' : 'win95-titlebar'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0 flex-1 basis-[140px] sm:basis-0">
          {icon && <span className="shrink-0 flex items-center text-[#84CC16]">{icon}</span>}
          <h2 className="text-xs sm:text-[13px] font-bold tracking-wide truncate shrink-0 max-w-full">
            {title}
          </h2>
          {subtitle && (
            <span className="hidden md:inline text-[11px] text-white/75 font-mono truncate min-w-0">
              · {subtitle}
            </span>
          )}
        </div>
        {(headerRight || collapsible) && (
          <div className="flex flex-wrap sm:flex-nowrap items-center gap-1.5 max-w-full shrink-0">
            {headerRight}
            {collapsible && (
              <button
                type="button"
                onClick={() => setCollapsed((v) => !v)}
                aria-expanded={!collapsed}
                aria-label={collapsed ? `Rozwiń panel ${title}` : `Zwiń panel ${title}`}
                title={collapsed ? 'Rozwiń panel' : 'Zwiń panel'}
                className="win95-btn px-1.5 py-0.5 text-[10px] text-[#202020]"
              >
                {collapsed ? (
                  <ChevronDown className="w-3 h-3" />
                ) : (
                  <ChevronUp className="w-3 h-3" />
                )}
              </button>
            )}
          </div>
        )}
      </div>
      {!collapsed && <div className={bodyClassName}>{children}</div>}
    </section>
  );
};
