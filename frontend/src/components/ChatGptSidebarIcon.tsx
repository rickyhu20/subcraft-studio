import React from 'react';

export const ChatGptSidebarToggleBtn: React.FC<{
  side: 'left' | 'right';
  title: string;
  onClick: () => void;
  ariaLabel?: string;
}> = ({ side, title, onClick, ariaLabel }) => {
  const dividerX = side === 'left' ? '9.2' : '14.8';
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      aria-label={ariaLabel || title}
      data-testid={`chatgpt-toggle-${side}`}
      className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--app-muted)] hover:text-[var(--app-text)] hover:bg-[var(--app-hover)] transition cursor-pointer border-0 bg-transparent shrink-0"
    >
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <rect x="3" y="3" width="18" height="18" rx="4" />
        <line x1={dividerX} y1="3" x2={dividerX} y2="21" />
      </svg>
    </button>
  );
};
