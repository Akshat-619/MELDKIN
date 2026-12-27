import React from 'react';

export interface WorldMarkProps {
  className?: string;
  active?: boolean;
}

/**
 * Custom Swiss-grade 20x20 monoline geometric marks crafted specifically
 * for MELDKIN's top navigation instead of generic starter-kit icons.
 */
export const HomeWorldMark: React.FC<WorldMarkProps> = ({ className = 'w-4 h-4', active = false }) => (
  <svg
    viewBox="0 0 20 20"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <rect
      x="3"
      y="3"
      width="6"
      height="6"
      rx="1.6"
      fill={active ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth="1.6"
    />
    <rect
      x="11"
      y="3"
      width="6"
      height="6"
      rx="1.6"
      stroke="currentColor"
      strokeWidth="1.6"
    />
    <rect
      x="3"
      y="11"
      width="6"
      height="6"
      rx="1.6"
      stroke="currentColor"
      strokeWidth="1.6"
    />
    <rect
      x="11"
      y="11"
      width="6"
      height="6"
      rx="1.6"
      fill={active ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth="1.6"
    />
  </svg>
);

export const LoungeWorldMark: React.FC<WorldMarkProps> = ({ className = 'w-4 h-4', active = false }) => (
  <svg
    viewBox="0 0 20 20"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <path
      d="M3.5 10V10.01M6.75 6.5V13.5M10 4V16M13.25 7.25V12.75M16.5 9.25V10.75"
      stroke="currentColor"
      strokeWidth={active ? '2.1' : '1.7'}
      strokeLinecap="round"
    />
  </svg>
);

export const StudyWorldMark: React.FC<WorldMarkProps> = ({ className = 'w-4 h-4', active = false }) => (
  <svg
    viewBox="0 0 20 20"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <path
      d="M3.5 7V5C3.5 4.17 4.17 3.5 5 3.5H7M13 3.5H15C15.83 3.5 16.5 4.17 16.5 5V7M16.5 13V15C16.5 15.83 15.83 16.5 15 16.5H13M7 16.5H5C4.17 16.5 3.5 15.83 3.5 15V13"
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinecap="round"
    />
    <rect
      x="7.4"
      y="7.4"
      width="5.2"
      height="5.2"
      rx="1.2"
      fill={active ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth="1.6"
    />
  </svg>
);

export const SocialWorldMark: React.FC<WorldMarkProps> = ({ className = 'w-4 h-4', active = false }) => (
  <svg
    viewBox="0 0 20 20"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <circle
      cx="8"
      cy="10"
      r="4.75"
      fill={active ? 'currentColor' : 'none'}
      fillOpacity={active ? '0.2' : '0'}
      stroke="currentColor"
      strokeWidth="1.65"
    />
    <circle
      cx="12"
      cy="10"
      r="4.75"
      fill={active ? 'currentColor' : 'none'}
      fillOpacity={active ? '0.2' : '0'}
      stroke="currentColor"
      strokeWidth="1.65"
    />
  </svg>
);

export const WorkWorldMark: React.FC<WorldMarkProps> = ({ className = 'w-4 h-4', active = false }) => (
  <svg
    viewBox="0 0 20 20"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <path
      d="M4 13.5L10 16.5L16 13.5"
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M4 10L10 13L16 10"
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M10 3.5L4 6.5L10 9.5L16 6.5L10 3.5Z"
      fill={active ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinejoin="round"
    />
  </svg>
);
