import type { SVGProps } from 'react';

type IconProps = SVGProps<SVGSVGElement>;

/** Iconos de trazo, alineados a una rejilla de 24 y grosor 1.5. */
function Stroke({ children, ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      {children}
    </svg>
  );
}

export function DiscordIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" {...props}>
      <path d="M20.317 4.369a19.79 19.79 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.249a18.27 18.27 0 0 0-5.487 0 12.65 12.65 0 0 0-.617-1.25.077.077 0 0 0-.079-.036A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028 14.09 14.09 0 0 0 1.226-1.994.076.076 0 0 0-.041-.106 13.1 13.1 0 0 1-1.872-.892.077.077 0 0 1-.008-.128c.126-.094.252-.192.372-.291a.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.009c.12.099.246.198.373.292a.077.077 0 0 1-.006.127c-.598.35-1.22.645-1.873.891a.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.029 19.84 19.84 0 0 0 6.002-3.03.077.077 0 0 0 .032-.056c.5-5.177-.838-9.674-3.549-13.66a.06.06 0 0 0-.031-.028ZM8.02 15.331c-1.182 0-2.157-1.085-2.157-2.419 0-1.333.956-2.418 2.157-2.418 1.21 0 2.176 1.095 2.157 2.418 0 1.334-.956 2.419-2.157 2.419Zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.418 2.157-2.418 1.21 0 2.176 1.095 2.157 2.418 0 1.334-.946 2.419-2.157 2.419Z" />
    </svg>
  );
}

export function SteamIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" {...props}>
      <path d="M11.98 2C6.44 2 1.9 6.28 1.5 11.72l5.62 2.32a3.13 3.13 0 0 1 1.77-.55h.16l2.5-3.62v-.05a4.17 4.17 0 1 1 4.17 4.17h-.1l-3.57 2.55v.13a3.14 3.14 0 0 1-6.22.6l-4.02-1.66A10.02 10.02 0 0 0 11.98 22c5.53 0 10.01-4.48 10.01-10S17.51 2 11.98 2ZM7.78 17.17l-1.29-.53a2.36 2.36 0 0 0 3.2.9 2.36 2.36 0 0 0-.9-4.54l1.33.55a1.74 1.74 0 1 1-1.34 3.21l-1-.41v.82Zm10.72-7.35a2.78 2.78 0 1 0-5.56 0 2.78 2.78 0 0 0 5.56 0Zm-4.86 0a2.09 2.09 0 1 1 4.17 0 2.09 2.09 0 0 1-4.17 0Z" />
    </svg>
  );
}

export function PlaystationIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" {...props}>
      <path d="M9.7 3.2v17.3l3.9 1.2V7.8c0-.6.3-1 .7-.9.6.2.7.8.7 1.4v5.2c2.4 1.2 4.3-.1 4.3-3.1 0-3.1-1.1-4.5-4.3-5.6-1.3-.4-3.7-1.1-5.3-1.6ZM14.3 18.1l6.3-2.2c.7-.3.8-.6.3-.8-.6-.2-1.6-.2-2.3.1l-4.3 1.5v-2.4l.3-.1s1.2-.4 2.9-.6c1.7-.2 3.8.1 5.4.7 1.8.6 2 1.6 1.6 2.2-.5.6-1.7 1.1-1.7 1.1l-8.5 3v-2.5ZM4.6 17.9c-1.9-.5-2.2-1.7-1.3-2.4.8-.6 2.2-1.1 2.2-1.1l5.7-2v2.3l-4.1 1.5c-.7.3-.8.6-.3.8.6.2 1.6.2 2.3-.1l2.1-.8v2.1l-.4.1c-2 .3-4.1.2-6.2-.4Z" />
    </svg>
  );
}

export function XboxIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" {...props}>
      <path d="M12 2a9.96 9.96 0 0 0-5.6 1.72c1.7-.6 4.15.9 5.6 2.2 1.45-1.3 3.9-2.8 5.6-2.2A9.96 9.96 0 0 0 12 2ZM4.72 5.05A9.97 9.97 0 0 0 2 12c0 2.9 1.24 5.51 3.21 7.34-.86-2.2 2.6-7.5 4.6-9.83-1.6-2-4.02-4.6-5.09-4.46Zm14.56 0c-1.07-.14-3.49 2.46-5.09 4.46 2 2.33 5.46 7.63 4.6 9.83A9.97 9.97 0 0 0 22 12a9.97 9.97 0 0 0-2.72-6.95ZM12 11.7c-1.94 2.3-5.1 6.9-4.3 8.2A9.95 9.95 0 0 0 12 22c1.6 0 3.1-.38 4.42-1.05.75-1.34-2.42-5.93-4.42-8.24Z" />
    </svg>
  );
}

export function NintendoIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" {...props}>
      <path d="M6.6 2h3.6v20H6.6A4.6 4.6 0 0 1 2 17.4V6.6A4.6 4.6 0 0 1 6.6 2Zm.6 3.4a1.8 1.8 0 1 0 0 3.6 1.8 1.8 0 0 0 0-3.6ZM13.8 2h3.6A4.6 4.6 0 0 1 22 6.6v10.8a4.6 4.6 0 0 1-4.6 4.6h-3.6V2Zm3 12.9a1.8 1.8 0 1 0 0 3.6 1.8 1.8 0 0 0 0-3.6Z" />
    </svg>
  );
}

export function TrophyIcon(props: IconProps) {
  return (
    <Stroke {...props}>
      <path d="M7 4h10v5a5 5 0 0 1-10 0V4Z" />
      <path d="M17 5h2.5a.5.5 0 0 1 .5.5V7a3 3 0 0 1-3 3M7 5H4.5a.5.5 0 0 0-.5.5V7a3 3 0 0 0 3 3" />
      <path d="M12 14v3M9 20h6M10 17h4l.5 3h-5l.5-3Z" />
    </Stroke>
  );
}

export function MedalIcon(props: IconProps) {
  return (
    <Stroke {...props}>
      <circle cx="12" cy="15" r="5" />
      <path d="M12 13.4l.7 1.5 1.6.2-1.2 1.1.3 1.6-1.4-.8-1.4.8.3-1.6-1.2-1.1 1.6-.2.7-1.5Z" />
      <path d="M8.5 10.5 6 3h12l-2.5 7.5" />
    </Stroke>
  );
}

export function ClockIcon(props: IconProps) {
  return (
    <Stroke {...props}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </Stroke>
  );
}

export function TargetIcon(props: IconProps) {
  return (
    <Stroke {...props}>
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="5" />
      <circle cx="12" cy="12" r="1.4" />
    </Stroke>
  );
}

export function UsersIcon(props: IconProps) {
  return (
    <Stroke {...props}>
      <path d="M15.5 20v-1.5a3.5 3.5 0 0 0-3.5-3.5H7a3.5 3.5 0 0 0-3.5 3.5V20" />
      <circle cx="9.5" cy="8" r="3.5" />
      <path d="M20.5 20v-1.5a3.5 3.5 0 0 0-2.6-3.4M15.5 4.6a3.5 3.5 0 0 1 0 6.8" />
    </Stroke>
  );
}

export function LayersIcon(props: IconProps) {
  return (
    <Stroke {...props}>
      <path d="m12 3 8.5 4.5L12 12 3.5 7.5 12 3Z" />
      <path d="m4 12 8 4.3 8-4.3M4 16.3l8 4.2 8-4.2" />
    </Stroke>
  );
}

export function SparkIcon(props: IconProps) {
  return (
    <Stroke {...props}>
      <path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1" />
      <circle cx="12" cy="12" r="3" />
    </Stroke>
  );
}

export function ArrowLeftIcon(props: IconProps) {
  return (
    <Stroke {...props}>
      <path d="M19 12H5M11 6l-6 6 6 6" />
    </Stroke>
  );
}

export function ExternalIcon(props: IconProps) {
  return (
    <Stroke {...props}>
      <path d="M14 4h6v6M20 4l-8.5 8.5" />
      <path d="M18 14.5V19a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 4 19V8a1.5 1.5 0 0 1 1.5-1.5H10" />
    </Stroke>
  );
}

export function CheckIcon(props: IconProps) {
  return (
    <Stroke {...props}>
      <path d="m4.5 12.5 5 5 10-11" />
    </Stroke>
  );
}

export function ChatIcon(props: IconProps) {
  return (
    <Stroke {...props}>
      <path d="M4 5.5A1.5 1.5 0 0 1 5.5 4h13A1.5 1.5 0 0 1 20 5.5v9a1.5 1.5 0 0 1-1.5 1.5H9l-4.5 4v-4H5.5A1.5 1.5 0 0 1 4 14.5v-9Z" />
    </Stroke>
  );
}

export function CloseIcon(props: IconProps) {
  return (
    <Stroke {...props}>
      <path d="M6 6l12 12M18 6 6 18" />
    </Stroke>
  );
}

export function SendIcon(props: IconProps) {
  return (
    <Stroke {...props}>
      <path d="M4.5 12 20 4.5 15 20l-3.5-6.5L4.5 12Z" />
      <path d="M11.5 13.5 20 4.5" />
    </Stroke>
  );
}

export const PLATFORM_ICONS = {
  steam: SteamIcon,
  playstation: PlaystationIcon,
  xbox: XboxIcon,
  nintendo: NintendoIcon,
} as const;
