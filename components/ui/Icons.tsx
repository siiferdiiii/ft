import React from "react";

type IconProps = {
  className?: string;
  size?: number;
};

export const MicIcon: React.FC<IconProps> = ({ className = "w-6 h-6", size }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="currentColor"
    className={className}
    aria-hidden="true"
  >
    <rect x="8" y="2" width="8" height="12" rx="4" />
    <path
      fillRule="evenodd"
      clipRule="evenodd"
      d="M4.5 10a1.5 1.5 0 0 1 1.5 1.5c0 3.314 2.686 6 6 6s6-2.686 6-6a1.5 1.5 0 1 1 3 0c0 4.604-3.468 8.4-7.9 8.95v2.05h3.4a1.5 1.5 0 1 1 0 3H7a1.5 1.5 0 1 1 0-3h3.6v-2.05C6.168 19.9 2.7 16.104 2.7 11.5A1.5 1.5 0 0 1 4.5 10z"
    />
  </svg>
);

export const CameraIcon: React.FC<IconProps> = ({ className = "w-5 h-5", size }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="currentColor"
    className={className}
    aria-hidden="true"
  >
    <path d="M4 6h3l1.8-2.4c.4-.6 1.1-.9 1.8-.9h4.8c.7 0 1.4.3 1.8.9L19.2 6H20c1.7 0 3 1.3 3 3v10c0 1.7-1.3 3-3 3H4c-1.7 0-3-1.3-3-3V9c0-1.7 1.3-3 3-3zm8 12c2.8 0 5-2.2 5-5s-2.2-5-5-5-5 2.2-5 5 2.2 5 5 5z" />
    <circle cx="12" cy="13" r="2.5" fill="#FFFFFF" />
  </svg>
);

export const PlusIcon: React.FC<IconProps> = ({ className = "w-5 h-5", size }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="currentColor"
    className={className}
    aria-hidden="true"
  >
    <path
      fillRule="evenodd"
      clipRule="evenodd"
      d="M12 3a1.5 1.5 0 0 1 1.5 1.5v6h6a1.5 1.5 0 1 1 0 3h-6v6a1.5 1.5 0 1 1-3 0v-6h-6a1.5 1.5 0 1 1 0-3h6v-6A1.5 1.5 0 0 1 12 3z"
    />
  </svg>
);

export const CloseIcon: React.FC<IconProps> = ({ className = "w-5 h-5", size }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="currentColor"
    className={className}
    aria-hidden="true"
  >
    <path
      fillRule="evenodd"
      clipRule="evenodd"
      d="M5.47 5.47a1.5 1.5 0 0 1 2.12 0L12 9.88l4.41-4.41a1.5 1.5 0 1 1 2.12 2.12L14.12 12l4.41 4.41a1.5 1.5 0 0 1-2.12 2.12L12 14.12l-4.41 4.41a1.5 1.5 0 0 1-2.12-2.12L9.88 12 5.47 7.59a1.5 1.5 0 0 1 0-2.12z"
    />
  </svg>
);

export const WalletIcon: React.FC<IconProps> = ({ className = "w-5 h-5", size }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="currentColor"
    className={className}
    aria-hidden="true"
  >
    <path d="M2 7a3 3 0 0 1 3-3h14a3 3 0 0 1 3 3v1H2V7z" />
    <path
      fillRule="evenodd"
      clipRule="evenodd"
      d="M2 10v7a3 3 0 0 0 3 3h14a3 3 0 0 0 3-3v-7H2zm14 2.5a1.5 1.5 0 0 1 1.5-1.5h3v3h-3a1.5 1.5 0 0 1-1.5-1.5z"
    />
  </svg>
);

export const TransferIcon: React.FC<IconProps> = ({ className = "w-5 h-5", size }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="currentColor"
    className={className}
    aria-hidden="true"
  >
    <path
      fillRule="evenodd"
      clipRule="evenodd"
      d="M4.5 7.5A1.5 1.5 0 0 1 6 6h11.38l-2.44-2.44a1.5 1.5 0 0 1 2.12-2.12l5 5a1.5 1.5 0 0 1 0 2.12l-5 5a1.5 1.5 0 0 1-2.12-2.12L17.38 9H6a1.5 1.5 0 0 1-1.5-1.5zm15 9A1.5 1.5 0 0 1 18 18H6.62l2.44 2.44a1.5 1.5 0 0 1-2.12 2.12l-5-5a1.5 1.5 0 0 1 0-2.12l5-5a1.5 1.5 0 0 1 2.12 2.12L6.62 15H18a1.5 1.5 0 0 1 1.5 1.5z"
    />
  </svg>
);

export const StatsIcon: React.FC<IconProps> = ({ className = "w-5 h-5", size }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="currentColor"
    className={className}
    aria-hidden="true"
  >
    <rect x="3" y="12" width="4" height="9" rx="1.5" />
    <rect x="10" y="6" width="4" height="15" rx="1.5" />
    <rect x="17" y="3" width="4" height="18" rx="1.5" />
  </svg>
);

export const BudgetIcon: React.FC<IconProps> = ({ className = "w-5 h-5", size }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="currentColor"
    className={className}
    aria-hidden="true"
  >
    <circle cx="12" cy="12" r="9" />
    <path
      d="M12 6.5v11M8.5 9.5h7c.8 0 1.5.7 1.5 1.5s-.7 1.5-1.5 1.5h-7c-.8 0-1.5.7-1.5 1.5s.7 1.5 1.5 1.5h7"
      stroke="#FFFFFF"
      strokeWidth="2.2"
      strokeLinecap="round"
    />
  </svg>
);

export const CategoryIcon: React.FC<IconProps> = ({ className = "w-5 h-5", size }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="currentColor"
    className={className}
    aria-hidden="true"
  >
    <path
      fillRule="evenodd"
      clipRule="evenodd"
      d="M3 4.5A1.5 1.5 0 0 1 4.5 3h6a1.5 1.5 0 0 1 1.06.44l8 8a1.5 1.5 0 0 1 0 2.12l-6 6a1.5 1.5 0 0 1-2.12 0l-8-8A1.5 1.5 0 0 1 3 10.5v-6zm4.5 4a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z"
    />
  </svg>
);

export const TrashIcon: React.FC<IconProps> = ({ className = "w-5 h-5", size }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="currentColor"
    className={className}
    aria-hidden="true"
  >
    <path d="M9 3a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v1h5a1.5 1.5 0 0 1 0 3h-1v12a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3V7H4a1.5 1.5 0 0 1 0-3h5V3z" />
  </svg>
);

export const EditIcon: React.FC<IconProps> = ({ className = "w-5 h-5", size }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="currentColor"
    className={className}
    aria-hidden="true"
  >
    <path d="M14.06 2.94a2.5 2.5 0 0 1 3.53 0l3.47 3.47a2.5 2.5 0 0 1 0 3.53l-10.6 10.6a2 2 0 0 1-.95.53l-5 1.25a1 1 0 0 1-1.21-1.21l1.25-5c.1-.35.29-.68.53-.95l10.6-10.6z" />
  </svg>
);

export const InfinityIcon: React.FC<IconProps> = ({ className = "w-5 h-5", size }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.5"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <path d="M18.178 8c5.096 0 5.096 8 0 8-2.67 0-4.67-2.67-6.178-5.33-1.508 2.66-3.508 5.33-6.178 5.33-5.096 0-5.096-8 0-8 2.67 0 4.67 2.67 6.178 5.33 1.508-2.66 3.508-5.33 6.178-5.33z" />
  </svg>
);

export const ShieldIcon: React.FC<IconProps> = ({ className = "w-5 h-5", size }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="currentColor"
    className={className}
    aria-hidden="true"
  >
    <path
      fillRule="evenodd"
      clipRule="evenodd"
      d="M12 2.25c.34 0 .66.16.86.43l8.25 10.5c.36.46.28 1.13-.18 1.49-.09.07-.19.12-.3.15L12 18.25 3.37 14.82c-.54-.21-.81-.82-.6-1.36.06-.15.15-.28.27-.38l8.1-10.4c.2-.27.52-.43.86-.43z"
    />
    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
  </svg>
);

export const SparkleIcon: React.FC<IconProps> = ({ className = "w-5 h-5", size }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="currentColor"
    className={className}
    aria-hidden="true"
  >
    <path d="M12 2l2.4 6.6L21 11l-6.6 2.4L12 20l-2.4-6.6L3 11l6.6-2.4L12 2z" />
  </svg>
);

export const TrendingUpIcon: React.FC<IconProps> = ({ className = "w-5 h-5", size }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.5"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <polyline points="23 6 13.5 15.5 8.5 10.5 1 18" />
    <polyline points="17 6 23 6 23 12" />
  </svg>
);

export const HomeNavIcon: React.FC<IconProps> = ({ className = "w-[22px] h-[22px]", size }) => (
  <svg
    width={size || 22}
    height={size || 22}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <path d="M3 10.5L12 3l9 7.5v8.5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-8.5z" />
    <path d="M9.5 21v-5a2.5 2.5 0 0 1 5 0v5" />
  </svg>
);

export const ChartNavIcon: React.FC<IconProps> = ({ className = "w-[22px] h-[22px]", size }) => (
  <svg
    width={size || 22}
    height={size || 22}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <rect x="3" y="3" width="18" height="18" rx="5" />
    <path d="M8 17v-4" />
    <path d="M12 17v-8" />
    <path d="M16 17v-6" />
  </svg>
);

export const CardNavIcon: React.FC<IconProps> = ({ className = "w-[22px] h-[22px]", size }) => (
  <svg
    width={size || 22}
    height={size || 22}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <rect x="2.5" y="4.5" width="19" height="15" rx="3.5" />
    <path d="M2.5 9.5h19" />
    <path d="M6.5 15h4" />
  </svg>
);

export const WalletNavIcon: React.FC<IconProps> = ({ className = "w-[22px] h-[22px]", size }) => (
  <svg
    width={size || 22}
    height={size || 22}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <path d="M4 6a3 3 0 0 1 3-3h10a3 3 0 0 1 3 3v11a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4V6z" />
    <path d="M10 3v4a2 2 0 0 0 4 0V3" />
    <circle cx="12" cy="13" r="1.5" fill="currentColor" stroke="none" />
  </svg>
);

export const TargetNavIcon: React.FC<IconProps> = ({ className = "w-[22px] h-[22px]", size }) => (
  <svg
    width={size || 22}
    height={size || 22}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <circle cx="12" cy="12" r="9" />
    <circle cx="12" cy="12" r="5" />
    <circle cx="12" cy="12" r="1.5" fill="currentColor" />
  </svg>
);

export const ClockIcon: React.FC<IconProps> = ({ className = "w-4 h-4", size }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <circle cx="12" cy="12" r="10" />
    <polyline points="12 6 12 12 16 14" />
  </svg>
);

export const CheckCircleIcon: React.FC<IconProps> = ({ className = "w-4 h-4", size }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
    <polyline points="22 4 12 14.01 9 11.01" />
  </svg>
);

export const AlertCircleIcon: React.FC<IconProps> = ({ className = "w-4 h-4", size }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <circle cx="12" cy="12" r="10" />
    <line x1="12" y1="8" x2="12" y2="12" />
    <line x1="12" y1="16" x2="12.01" y2="16" />
  </svg>
);

export const ScaleIcon: React.FC<IconProps> = ({ className = "w-5 h-5", size }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <path d="m16 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z" />
    <path d="m2 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z" />
    <path d="M7 21h10" />
    <path d="M12 3v18" />
    <path d="M3 7h2c2 0 5-1 7-2 2 1 5 2 7 2h2" />
  </svg>
);

export const ArchiveIcon: React.FC<IconProps> = ({ className = "w-4 h-4", size }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <polyline points="21 8 21 21 3 21 3 8" />
    <rect x="1" y="3" width="22" height="5" />
    <line x1="10" y1="12" x2="14" y2="12" />
  </svg>
);

export const EyeIcon: React.FC<IconProps> = ({ className = "w-4 h-4", size }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z" />
    <circle cx="12" cy="12" r="3" />
  </svg>
);

export const EyeOffIcon: React.FC<IconProps> = ({ className = "w-4 h-4", size }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <path d="M9.88 9.88a3 3 0 1 0 4.24 4.24" />
    <path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68" />
    <path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61" />
    <line x1="2" y1="2" x2="22" y2="22" />
  </svg>
);




