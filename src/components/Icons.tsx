import type { ReactNode, SVGProps } from 'react';
import type { PatternId } from '../domain/breathing';

type IconProps = SVGProps<SVGSVGElement>;

function Icon({ children, ...props }: IconProps & { readonly children: ReactNode }): ReactNode {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      {children}
    </svg>
  );
}

export function PlayIcon(props: IconProps): ReactNode {
  return (
    <Icon {...props}>
      <path d="M8.2 5.4v13.2L18.9 12 8.2 5.4Z" fill="currentColor" stroke="none" />
    </Icon>
  );
}

export function PauseIcon(props: IconProps): ReactNode {
  return (
    <Icon {...props}>
      <rect x="6.8" y="5.2" width="3.6" height="13.6" rx="1.2" fill="currentColor" stroke="none" />
      <rect
        x="13.6"
        y="5.2"
        width="3.6"
        height="13.6"
        rx="1.2"
        fill="currentColor"
        stroke="none"
      />
    </Icon>
  );
}

export function ResetIcon(props: IconProps): ReactNode {
  return (
    <Icon {...props}>
      <path d="M3.5 12a8.5 8.5 0 1 0 8.5-8.5A9.2 9.2 0 0 0 5.64 6.14L3.5 8.2" />
      <path d="M3.5 3.6v4.8h4.8" />
    </Icon>
  );
}

export function CheckIcon(props: IconProps): ReactNode {
  return (
    <Icon strokeWidth="2.4" {...props}>
      <path d="m5 12.6 4.2 4.2L19 6.8" />
    </Icon>
  );
}

export function CloseIcon(props: IconProps): ReactNode {
  return (
    <Icon strokeWidth="2" {...props}>
      <path d="M6 6l12 12M18 6 6 18" />
    </Icon>
  );
}

export function ComfortIcon(props: IconProps): ReactNode {
  return (
    <Icon {...props}>
      <circle cx="12" cy="12" r="8.6" />
      <path d="M12 11.2v5" />
      <circle cx="12" cy="7.9" r="0.95" fill="currentColor" stroke="none" />
    </Icon>
  );
}

export function SoundOnIcon(props: IconProps): ReactNode {
  return (
    <Icon {...props}>
      <path d="M4 9.4v5.2h3.1l5 4.1V5.3l-5 4.1H4Z" strokeLinejoin="round" />
      <path d="M15.4 9.1a4.2 4.2 0 0 1 0 5.8" />
      <path d="M18.1 6.5a8 8 0 0 1 0 11" />
    </Icon>
  );
}

export function SoundOffIcon(props: IconProps): ReactNode {
  return (
    <Icon {...props}>
      <path d="M4 9.4v5.2h3.1l5 4.1V5.3l-5 4.1H4Z" strokeLinejoin="round" />
      <path d="m16 9.6 4.6 4.8M20.6 9.6 16 14.4" />
    </Icon>
  );
}

export function MotionIcon(props: IconProps): ReactNode {
  return (
    <Icon {...props}>
      <path d="M3.5 8.6c2.3-2.7 5-2.7 7.2 0s4.9 2.7 7.2 0" />
      <path d="M3.5 15.4c2.3-2.7 5-2.7 7.2 0s4.9 2.7 7.2 0" />
      <circle cx="20.4" cy="12" r="1.05" fill="currentColor" stroke="none" />
    </Icon>
  );
}

export function PatternGlyph({
  pattern,
  ...props
}: IconProps & { readonly pattern: PatternId }): ReactNode {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      {pattern === 'box' ? (
        <rect x="6.5" y="6.5" width="19" height="19" rx="2.6" />
      ) : (
        <path d="M16 5.4 26.8 24.2H5.2L16 5.4Z" />
      )}
      <circle cx="16" cy="16" r="4.4" opacity="0.5" />
      <circle
        cx={pattern === 'box' ? 6.5 : 16}
        cy={pattern === 'box' ? 6.5 : 5.4}
        r="2.5"
        fill="currentColor"
        stroke="none"
      />
    </svg>
  );
}

export function BrandMark(): ReactNode {
  return (
    <svg
      className="brand__svg"
      viewBox="0 0 40 40"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id="brand-stroke" x1="7" y1="6" x2="34" y2="35" gradientUnits="userSpaceOnUse">
          <stop stopColor="#a7fbf0" />
          <stop offset="1" stopColor="#7f95ff" />
        </linearGradient>
        <radialGradient id="brand-orb" cx="0.5" cy="0.42" r="0.65">
          <stop stopColor="#7aeee0" stopOpacity="0.55" />
          <stop offset="1" stopColor="#7aeee0" stopOpacity="0.06" />
        </radialGradient>
      </defs>
      <rect
        x="5.2"
        y="5.2"
        width="29.6"
        height="29.6"
        rx="10"
        fill="rgba(116, 235, 221, 0.05)"
        stroke="url(#brand-stroke)"
        strokeWidth="1.8"
      />
      <circle cx="20" cy="20" r="6.4" fill="url(#brand-orb)" stroke="#a7fbf0" strokeOpacity="0.75" strokeWidth="1.5" />
      <circle cx="20" cy="20" r="1.8" fill="#d9fffa" />
      <circle cx="32.2" cy="7.8" r="4.2" fill="#9af8ec" fillOpacity="0.2" />
      <circle cx="32.2" cy="7.8" r="2.1" fill="#e2fffb" />
    </svg>
  );
}
