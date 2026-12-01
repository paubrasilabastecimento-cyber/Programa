import type {SVGProps} from 'react';

export function HeaderCarSparkleIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 64 64" fill="none" aria-hidden="true" {...props}>
      <path
        d="M12 38l5-14c1-3 3-5 7-5h16c4 0 6 2 7 5l5 14"
        fill="#fff"
      />
      <path
        d="M14 36l4.5-12c.8-2.4 2.6-3.5 5.5-3.5h16c2.9 0 4.7 1.1 5.5 3.5L50 36z"
        fill="#fff"
      />
      <rect x="8" y="34" width="48" height="16" rx="5" fill="#fff" />
      <path d="M20 26h24l2.5 7h-29z" fill="#0b3d7a" />
      <circle cx="18" cy="42" r="3" fill="#0b3d7a" />
      <circle cx="46" cy="42" r="3" fill="#0b3d7a" />
      <rect x="12" y="50" width="9" height="6" rx="2" fill="#fff" />
      <rect x="43" y="50" width="9" height="6" rx="2" fill="#fff" />
      <path
        d="M52 8l1.8 4.2L58 14l-4.2 1.8L52 20l-1.8-4.2L46 14l4.2-1.8z"
        fill="#fff"
      />
      <path
        d="M44 5l1 2.3L47.3 8.3 45 9.3 44 11.6 43 9.3 40.7 8.3 43 7.3z"
        fill="#fff"
      />
    </svg>
  );
}

export function CarExteriorIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 32 32" fill="#1a56b8" aria-hidden="true" {...props}>
      <path d="M6 14l2.2-6c.6-1.6 1.8-2.5 3.6-2.5h8.4c1.8 0 3 .9 3.6 2.5L26 14c1.7.4 3 1.9 3 3.7V23a2 2 0 0 1-2 2h-1.5v1.5a1.5 1.5 0 0 1-1.5 1.5h-2a1.5 1.5 0 0 1-1.5-1.5V25h-8v1.5A1.5 1.5 0 0 1 10.5 28h-2A1.5 1.5 0 0 1 7 26.5V25H5.5a2 2 0 0 1-2-2v-5.3C3.5 15.9 4.8 14.4 6 14zm4-.5h12l-1.4-4c-.2-.6-.6-.9-1.3-.9h-6.6c-.7 0-1.1.3-1.3.9zM9 20.5a1.8 1.8 0 1 0 0-3.6 1.8 1.8 0 0 0 0 3.6zm14 0a1.8 1.8 0 1 0 0-3.6 1.8 1.8 0 0 0 0 3.6z" />
    </svg>
  );
}

export function CarInteriorIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 32 32" fill="#1a56b8" aria-hidden="true" {...props}>
      <path d="M13 3a4 4 0 0 1 4 4v1.5a4 4 0 0 1-8 0V7a4 4 0 0 1 4-4zm-4.5 9h5c1.9 0 3.5 1.6 3.5 3.5V19h5.5c1.4 0 2.5 1.1 2.5 2.5V24c0 1.1-.9 2-2 2h-.5v2h-3v-2H12v2H9v-2.1C7 25.5 6 24 6 22v-6.5C6 13.6 7 12 8.5 12z" />
    </svg>
  );
}

export function CameraPlaceholderIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true" {...props}>
      <path
        fill="#8591a5"
        d="M17 8l-2.5 4H8a4 4 0 0 0-4 4v22a4 4 0 0 0 4 4h32a4 4 0 0 0 4-4V16a4 4 0 0 0-4-4h-6.5L31 8z"
      />
      <circle cx="24" cy="26" r="8.5" fill="#fff" />
      <circle cx="24" cy="26" r="5.5" fill="#8591a5" />
      <circle cx="38" cy="18" r="1.8" fill="#fff" />
    </svg>
  );
}

export function CheckIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={3}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      <path d="M4 12.5l5 5L20 6.5" />
    </svg>
  );
}

export function ChevronDownIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      <path d="M6 9l6 6 6-6" />
    </svg>
  );
}
