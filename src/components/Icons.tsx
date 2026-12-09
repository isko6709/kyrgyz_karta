import type { Certainty } from '../types';

export interface IconProps {
  className?: string;
}

function SvgIcon({
  className = 'w-4 h-4',
  children,
}: IconProps & { children: React.ReactNode }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      {children}
    </svg>
  );
}

export function SearchIcon({ className }: IconProps) {
  return (
    <SvgIcon className={className}>
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </SvgIcon>
  );
}

export function LayersIcon({ className }: IconProps) {
  return (
    <SvgIcon className={className}>
      <path d="m12 3 9 4.5-9 4.5-9-4.5Z" />
      <path d="m3 12 9 4.5 9-4.5" />
      <path d="m3 16.5 9 4.5 9-4.5" />
    </SvgIcon>
  );
}

export function GlobeIcon({ className }: IconProps) {
  return (
    <SvgIcon className={className}>
      <circle cx="12" cy="12" r="9" />
      <path d="M3.6 9h16.8" />
      <path d="M3.6 15h16.8" />
      <path d="M12 3a14 14 0 0 0 0 18" />
      <path d="M12 3a14 14 0 0 1 0 18" />
    </SvgIcon>
  );
}

export function InfoIcon({ className }: IconProps) {
  return (
    <SvgIcon className={className}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 16v-4" />
      <path d="M12 8h.01" />
    </SvgIcon>
  );
}

export function PlayIcon({ className }: IconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={`shrink-0 ${className ?? 'w-4 h-4'}`}
    >
      <path d="M7.5 5.6v12.8c0 .7.8 1.1 1.4.7l9.8-6.4c.5-.3.5-1.1 0-1.4L8.9 4.9c-.6-.4-1.4 0-1.4.7Z" />
    </svg>
  );
}

export function PauseIcon({ className }: IconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={`shrink-0 ${className ?? 'w-4 h-4'}`}
    >
      <rect x="6.5" y="5" width="4" height="14" rx="1.2" />
      <rect x="13.5" y="5" width="4" height="14" rx="1.2" />
    </svg>
  );
}

export function SkipPrevIcon({ className }: IconProps) {
  return (
    <SvgIcon className={className}>
      <path d="M6 6v12" />
      <path d="M18 6 9.5 12 18 18V6Z" />
    </SvgIcon>
  );
}

export function SkipNextIcon({ className }: IconProps) {
  return (
    <SvgIcon className={className}>
      <path d="M18 6v12" />
      <path d="M6 6 14.5 12 6 18V6Z" />
    </SvgIcon>
  );
}

export function CalendarIcon({ className }: IconProps) {
  return (
    <SvgIcon className={className}>
      <rect x="3" y="5" width="18" height="16" rx="2.5" />
      <path d="M8 3v4" />
      <path d="M16 3v4" />
      <path d="M3 10h18" />
    </SvgIcon>
  );
}

export function ChevronDownIcon({ className }: IconProps) {
  return (
    <SvgIcon className={className}>
      <path d="m6 9 6 6 6-6" />
    </SvgIcon>
  );
}

export function ChevronUpIcon({ className }: IconProps) {
  return (
    <SvgIcon className={className}>
      <path d="m18 15-6-6-6 6" />
    </SvgIcon>
  );
}

export function ChevronLeftIcon({ className }: IconProps) {
  return (
    <SvgIcon className={className}>
      <path d="m15 18-6-6 6-6" />
    </SvgIcon>
  );
}

export function ChevronRightIcon({ className }: IconProps) {
  return (
    <SvgIcon className={className}>
      <path d="m9 18 6-6-6-6" />
    </SvgIcon>
  );
}

export function CloseIcon({ className }: IconProps) {
  return (
    <SvgIcon className={className}>
      <path d="M18 6 6 18" />
      <path d="m6 6 12 12" />
    </SvgIcon>
  );
}

export function PanelLeftIcon({ className }: IconProps) {
  return (
    <SvgIcon className={className}>
      <rect x="3" y="4" width="18" height="16" rx="2.5" />
      <path d="M9 4v16" />
    </SvgIcon>
  );
}

export function PanelRightIcon({ className }: IconProps) {
  return (
    <SvgIcon className={className}>
      <rect x="3" y="4" width="18" height="16" rx="2.5" />
      <path d="M15 4v16" />
    </SvgIcon>
  );
}

export function MaximizeIcon({ className }: IconProps) {
  return (
    <SvgIcon className={className}>
      <path d="M15 4h5v5" />
      <path d="M9 20H4v-5" />
      <path d="m20 4-6 6" />
      <path d="m4 20 6-6" />
    </SvgIcon>
  );
}

export function MinimizeIcon({ className }: IconProps) {
  return (
    <SvgIcon className={className}>
      <path d="M4 14h6v6" />
      <path d="M20 10h-6V4" />
      <path d="m14 10 6-6" />
      <path d="m4 20 6-6" />
    </SvgIcon>
  );
}

export function CrownIcon({ className }: IconProps) {
  return (
    <SvgIcon className={className}>
      <path d="M3 18h18" />
      <path d="m4 15 1.5-8 4.5 4 2-6 2 6 4.5-4L20 15H4Z" />
    </SvgIcon>
  );
}

export function BookOpenIcon({ className }: IconProps) {
  return (
    <SvgIcon className={className}>
      <path d="M2 5.5A2.5 2.5 0 0 1 4.5 3H12v16H4.5A2.5 2.5 0 0 0 2 21.5Z" />
      <path d="M22 5.5A2.5 2.5 0 0 0 19.5 3H12v16h7.5A2.5 2.5 0 0 1 22 21.5Z" />
    </SvgIcon>
  );
}

export function SparklesIcon({ className }: IconProps) {
  return (
    <SvgIcon className={className}>
      <path d="m12 3 1.7 5.3L19 10l-5.3 1.7L12 17l-1.7-5.3L5 10l5.3-1.7Z" />
      <path d="M5 3v3" />
      <path d="M3.5 4.5h3" />
      <path d="M19 17v3" />
      <path d="M17.5 18.5h3" />
    </SvgIcon>
  );
}

export function CompassIcon({ className }: IconProps) {
  return (
    <SvgIcon className={className}>
      <circle cx="12" cy="12" r="9" />
      <polygon points="15.5 8.5 13.5 13.5 8.5 15.5 10.5 10.5 15.5 8.5" />
    </SvgIcon>
  );
}

export function CrosshairIcon({ className }: IconProps) {
  return (
    <SvgIcon className={className}>
      <circle cx="12" cy="12" r="6" />
      <path d="M12 2v4" />
      <path d="M12 18v4" />
      <path d="M2 12h4" />
      <path d="M18 12h4" />
      <circle cx="12" cy="12" r="1.5" fill="currentColor" stroke="none" />
    </SvgIcon>
  );
}

export function MapPinIcon({ className }: IconProps) {
  return (
    <SvgIcon className={className}>
      <path d="M12 21s-6.5-5.8-6.5-11a6.5 6.5 0 1 1 13 0c0 5.2-6.5 11-6.5 11Z" />
      <circle cx="12" cy="10" r="2.2" />
    </SvgIcon>
  );
}

export function CheckCircleIcon({ className }: IconProps) {
  return (
    <SvgIcon className={className}>
      <circle cx="12" cy="12" r="9" />
      <path d="m9 12 2 2 4-4" />
    </SvgIcon>
  );
}

export function AlertTriangleIcon({ className }: IconProps) {
  return (
    <SvgIcon className={className}>
      <path d="m10.3 4.3-7 12.1A2 2 0 0 0 5 19.4h14a2 2 0 0 0 1.7-3l-7-12.1a2 2 0 0 0-3.4 0Z" />
      <path d="M12 9.5v4" />
      <path d="M12 16.5h.01" />
    </SvgIcon>
  );
}

export function HelpCircleIcon({ className }: IconProps) {
  return (
    <SvgIcon className={className}>
      <circle cx="12" cy="12" r="9" />
      <path d="M9.5 9.5a2.5 2.5 0 0 1 4.8.9c0 1.7-2.3 2.2-2.3 3.6" />
      <path d="M12 17h.01" />
    </SvgIcon>
  );
}

export function FilterIcon({ className }: IconProps) {
  return (
    <SvgIcon className={className}>
      <path d="M3 5h18l-7 8v5l-4 2v-7Z" />
    </SvgIcon>
  );
}

export function SlidersIcon({ className }: IconProps) {
  return (
    <SvgIcon className={className}>
      <path d="M4 7h16" />
      <path d="M4 17h16" />
      <circle cx="9" cy="7" r="2" fill="currentColor" />
      <circle cx="15" cy="17" r="2" fill="currentColor" />
    </SvgIcon>
  );
}

export function LandmarkIcon({ className }: IconProps) {
  return (
    <SvgIcon className={className}>
      <path d="M3 20h18" />
      <path d="M5 17v-6" />
      <path d="M10 17v-6" />
      <path d="M14 17v-6" />
      <path d="M19 17v-6" />
      <path d="m12 3 9 5H3Z" />
    </SvgIcon>
  );
}

export function ScrollTextIcon({ className }: IconProps) {
  return (
    <SvgIcon className={className}>
      <path d="M8 21h10a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2Z" />
      <path d="M10 8h6" />
      <path d="M10 12h6" />
      <path d="M10 16h4" />
      <path d="M6 17H4.5A1.5 1.5 0 0 1 3 15.5V7a1.5 1.5 0 0 1 1.5-1.5H6" />
    </SvgIcon>
  );
}

export function CheckIcon({ className }: IconProps) {
  return (
    <SvgIcon className={className}>
      <path d="m5 12.5 4.5 4.5L19 7" />
    </SvgIcon>
  );
}

export function CertaintyIcon({
  certainty,
  className = 'w-3 h-3',
}: {
  certainty: Certainty;
  className?: string;
}) {
  if (certainty === 'medium') return <AlertTriangleIcon className={className} />;
  if (certainty === 'debated') return <HelpCircleIcon className={className} />;
  return <CheckCircleIcon className={className} />;
}
