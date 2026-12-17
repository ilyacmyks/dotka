import type { SVGProps } from "react";

const paths = {
  menu: <path d="M4 7h16M4 12h16M4 17h16" />,
  cog: (
    <>
      <circle cx="12" cy="12" r="3.2" />
      <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.2a1.7 1.7 0 0 0-1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.2a1.7 1.7 0 0 0 1.5-1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3h.1a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.2a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8v.1a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.2a1.7 1.7 0 0 0-1.4 1z" />
    </>
  ),
  shard: <path d="M12 2 6 9.5 12 22l6-12.5L12 2zm0 3.2 3.6 4.5L12 17.8 8.4 9.7 12 5.2z" />,
  swords: (
    <>
      <path d="m14.5 17.5-11-11V3h3.5l11 11M13 19l6-6M16 16l4 4M19 21l2-2" />
      <path d="m9.5 17.5 11-11V3H17L6 14M11 19l-6-6M8 16l-4 4M5 21l-2-2" />
    </>
  ),
  pickaxe: <path d="M14 4c3 1 5 3 6 6l-2 2c-1.5-2.5-3.5-4.5-6-6zM13 9 4 18l2 2 9-9" />,
  arrow: (
    <>
      <path d="M4 12h15m-6-6 6 6-6 6" />
    </>
  ),
  enter: (
    <>
      <path d="M20 5v9H5m5-5-5 5 5 5" />
    </>
  ),
  reset: (
    <>
      <path d="M4 11a8 8 0 1 1 1 5m-1-5V5m0 6h6" />
    </>
  ),
  down: <path d="m7 10 5 5 5-5" />,
  sound: (
    <>
      <path d="M4 9h4l5-4v14l-5-4H4zM16 9a4 4 0 0 1 0 6m2-8a7 7 0 0 1 0 10" />
    </>
  ),
  muted: (
    <>
      <path d="M4 9h4l5-4v14l-5-4H4zM17 10l4 4m0-4-4 4" />
    </>
  ),
  cross: <path d="m6 6 12 12M18 6 6 18" />,
  play: <path d="m9 5 11 7-11 7z" />,
  cube: (
    <>
      <path d="m12 3 8 4.5v9L12 21l-8-4.5v-9zM4 7.5l8 4.5 8-4.5M12 12v9" />
    </>
  ),
  depth: (
    <>
      <path d="M12 2v20m-4-7 4 5 4-5M5 5h14M7 9h10" />
    </>
  ),
  scroll: (
    <>
      <path d="M7 4h11v13H9a2 2 0 0 0 0 4h11M7 4a3 3 0 0 0-3 3v1h6V7a3 3 0 0 0-3-3zm0 4v11m4-9h4m-4 3h4" />
    </>
  ),
  diamond: <path d="m12 3 9 9-9 9-9-9z" />,
  check: <path d="m5 12 4 4L19 6" />,
  external: <path d="M13 5h6v6m0-6-8 8m6 1v5H5V7h5" />,
};

export default function Icon({
  name,
  ...props
}: SVGProps<SVGSVGElement> & { name: keyof typeof paths }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      {paths[name]}
    </svg>
  );
}
