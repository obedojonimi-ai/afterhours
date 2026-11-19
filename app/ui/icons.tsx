import type { ReactNode, SVGProps } from "react";

export type IconName =
  | "arrow-down"
  | "arrow-left"
  | "arrow-up"
  | "arrow-up-right"
  | "camera"
  | "chat"
  | "close"
  | "flag"
  | "friends"
  | "groups"
  | "heart"
  | "image"
  | "invitations"
  | "logout"
  | "moon"
  | "more"
  | "plus"
  | "profile"
  | "search"
  | "send"
  | "shield"
  | "spark"
  | "sun"
  | "trash";

type Props = SVGProps<SVGSVGElement> & {
  name: IconName;
  size?: number;
};

const paths: Record<IconName, ReactNode> = {
  "arrow-down": <path d="M12 4v15m-6-6 6 6 6-6" />,
  "arrow-left": <path d="M19 12H5m7 7-7-7 7-7" />,
  "arrow-up": <path d="M12 20V5m-6 6 6-6 6 6" />,
  "arrow-up-right": <path d="M7 17 17 7M8 7h9v9" />,
  camera: <><path d="M4 8.5A2.5 2.5 0 0 1 6.5 6H9l1.2-2h3.6L15 6h2.5A2.5 2.5 0 0 1 20 8.5v9a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 17.5z" /><circle cx="12" cy="12.5" r="3.2" /></>,
  chat: <><path d="M20 11.5a7.5 7.5 0 0 1-8 7.5 8.7 8.7 0 0 1-3.5-.7L4 20l1.2-3.4A7.2 7.2 0 0 1 4 12.5 7.5 7.5 0 0 1 12 5a7.5 7.5 0 0 1 8 6.5Z" /><path d="M8.5 12.5h.01m3.49 0h.01m3.49 0h.01" /></>,
  close: <path d="m6 6 12 12M18 6 6 18" />,
  flag: <><path d="M5 21V4m0 1c6-4 8 4 14 0v10c-6 4-8-4-14 0" /><path d="M5 14c6-4 8 4 14 0" /></>,
  friends: <><circle cx="9" cy="8" r="3" /><path d="M3.5 20v-1.5A5.5 5.5 0 0 1 9 13h.5a5.5 5.5 0 0 1 5.5 5.5V20zM16 5.5a3 3 0 0 1 0 5.8m2.5 2.2a5 5 0 0 1 2 4v2.5h-3" /></>,
  groups: <><rect x="4" y="4" width="7" height="7" rx="2" /><rect x="13" y="4" width="7" height="7" rx="2" /><rect x="4" y="13" width="7" height="7" rx="2" /><rect x="13" y="13" width="7" height="7" rx="2" /></>,
  heart: <path d="M20.5 8.8c0 4.5-8.5 10-8.5 10s-8.5-5.5-8.5-10a4.5 4.5 0 0 1 8.5-2 4.5 4.5 0 0 1 8.5 2Z" />,
  image: <><rect x="3.5" y="4" width="17" height="16" rx="3" /><circle cx="9" cy="9" r="1.5" /><path d="m5 17 5-5 3.5 3 2-2 3.5 3.5" /></>,
  invitations: <><path d="M4 12.5V19a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-6.5M12 15V3m-5 5 5-5 5 5" /><path d="M4 12h4m8 0h4" /></>,
  logout: <><path d="M10 4H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h5" /><path d="M14 8l4 4-4 4m4-4H8" /></>,
  moon: <path d="M19.5 15.5A8 8 0 0 1 8.5 4.5 8.5 8.5 0 1 0 19.5 15.5Z" />,
  more: <><circle cx="5" cy="12" r="1" /><circle cx="12" cy="12" r="1" /><circle cx="19" cy="12" r="1" /></>,
  plus: <path d="M12 5v14m-7-7h14" />,
  profile: <><circle cx="12" cy="8" r="3.5" /><path d="M4.5 20a7.5 7.5 0 0 1 15 0" /></>,
  search: <><circle cx="10.8" cy="10.8" r="6.3" /><path d="m15.5 15.5 4.5 4.5" /></>,
  send: <><path d="m21 3-7.5 18-3.5-7-7-3.5z" /><path d="M10 14 21 3" /></>,
  shield: <><path d="M12 3 20 6v5c0 5-3.3 8-8 10-4.7-2-8-5-8-10V6z" /><path d="m9 12 2 2 4-4" /></>,
  spark: <><path d="m12 2 1.8 7.2L21 12l-7.2 1.8L12 21l-1.8-7.2L3 12l7.2-2.8z" /><path d="m19 14 1 3 3 1-3 1-1 3-1-3-3-1 3-1z" /></>,
  sun: <><circle cx="12" cy="12" r="4" /><path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42" /></>,
  trash: <><path d="M4 7h16m-10 4v6m4-6v6M6 7l1 14h10l1-14M9 7V4h6v3" /></>,
};

export function Icon({ name, size = 20, ...props }: Props) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      focusable="false"
      {...props}
    >
      {paths[name]}
    </svg>
  );
}
