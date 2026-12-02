import React from 'react';

interface IaiOLogoProps {
  size?: number;
  className?: string;
}

export const IaiOLogo: React.FC<IaiOLogoProps> = ({ size = 28, className = '' }) => {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect width="36" height="36" rx="10" className="fill-blue-600 dark:fill-blue-500" />
      <circle
        cx="18"
        cy="18"
        r="10.25"
        stroke="white"
        strokeOpacity="0.92"
        strokeWidth="1.75"
      />
      <path
        d="M18 7.75V12.25M18 23.75V28.25M7.75 18H12.25M23.75 18H28.25"
        stroke="white"
        strokeOpacity="0.85"
        strokeWidth="1.75"
        strokeLinecap="round"
      />
      <path
        d="M11.2 11.2L14.2 14.2M21.8 21.8L24.8 24.8M24.8 11.2L21.8 14.2M14.2 21.8L11.2 24.8"
        stroke="white"
        strokeOpacity="0.65"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <circle cx="18" cy="18" r="3.2" fill="#F59E0B" />
    </svg>
  );
};
