"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { useTheme, type ThemeMode } from "@/components/theme-provider";
import type { AppUser } from "@/lib/appwrite/server";
import { clearOfflineCache } from "@/lib/offline/db";
import {
  Bell,
  House,
  MessagesSquare,
  Monitor,
  Moon,
  Radio,
  Search,
  Sparkles,
  Sun,
  UserRound,
  UsersRound,
  WifiOff,
  type LucideIcon,
} from "lucide-react";

const primaryLinks = [
  { href: "/home", label: "Home", icon: "home" },
  { href: "/chats", label: "Chats", icon: "chat" },
  { href: "/groups", label: "Groups", icon: "group" },
  { href: "/channels", label: "Channels", icon: "broadcast" },
  { href: "/profile", label: "Profile", icon: "profile" },
] as const;

type IconName = "home" | "chat" | "group" | "broadcast" | "profile" | "search" | "bell" | "sun" | "moon" | "system" | "spark" | "wifi";

function Icon({ name }: Readonly<{ name: IconName }>) {
  const icons: Record<IconName, LucideIcon> = {
    home: House,
    chat: MessagesSquare,
    group: UsersRound,
    broadcast: Radio,
    profile: UserRound,
    search: Search,
    bell: Bell,
    sun: Sun,
    moon: Moon,
    system: Monitor,
    spark: Sparkles,
    wifi: WifiOff,
  };

  const IconComponent = icons[name];
  return <IconComponent aria-hidden="true" size={20} strokeWidth={1.8} />;
}

function NavigationLinks({ mobile = false }: Readonly<{ mobile?: boolean }>) {
  const pathname = usePathname();
  return (
    <nav className={mobile ? "mobile-nav" : "primary-nav"} aria-label={mobile ? "Primary navigation" : "Main navigation"}>
      {primaryLinks.map((item) => {
        const active = pathname === item.href || (item.href === "/home" && pathname === "/");
        return (
          <Link key={item.href} className="nav-link" href={item.href} aria-current={active ? "page" : undefined}>
            <Icon name={item.icon} />
            <span>{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

function NavigationFallback({ mobile = false }: Readonly<{ mobile?: boolean }>) {
  return (
    <nav className={mobile ? "mobile-nav" : "primary-nav"} aria-label={mobile ? "Primary navigation" : "Main navigation"}>
      {primaryLinks.map((item) => (
        <Link key={item.href} className="nav-link" href={item.href}>
          <Icon name={item.icon} />
          <span>{item.label}</span>
        </Link>
      ))}
    </nav>
  );
}

const nextTheme: Record<ThemeMode, ThemeMode> = { system: "dark", dark: "light", light: "system" };
const themeIcon: Record<ThemeMode, IconName> = { system: "system", dark: "moon", light: "sun" };

export function AppShell({ children, title, profile }: Readonly<{ children: React.ReactNode; title: string; profile: AppUser }>) {
  const { mode, setMode } = useTheme();
  const [online, setOnline] = useState(false);
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);

  async function signOut() {
    setSigningOut(true);
    await Promise.all([
      fetch("/api/auth/logout", { method: "POST", credentials: "same-origin" }).catch(() => undefined),
      clearOfflineCache().catch(() => undefined),
    ]);
    router.replace("/login");
    router.refresh();
  }

  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  return (
    <div className="app-frame">
      <a className="skip-link" href="#main-content">Skip to content</a>
      <aside className="app-sidebar">
        <Link className="brand" href="/home" aria-label="Social and Chats home">
          <span className="brand-mark"><Icon name="spark" /></span>
          <span>Social <span aria-hidden="true">&</span> Chats</span>
        </Link>
        <p className="sidebar-caption">Your space</p>
        <Suspense fallback={<NavigationFallback />}><NavigationLinks /></Suspense>
        <div className="sidebar-bottom">
          <span className="sidebar-note">@{profile.username}</span>
          <ThemeButton mode={mode} onChange={() => setMode(nextTheme[mode])} />
        </div>
      </aside>

      <div className="shell-main">
        <header className="topbar">
          <h1 className="topbar-title">{title}</h1>
          <div className="topbar-actions">
            <Link className="icon-link" href="/search" aria-label="Search"><Icon name="search" /></Link>
            <Link className="icon-link" href="/notifications" aria-label="Notifications"><Icon name="bell" /></Link>
            <button className="signout-button" type="button" onClick={signOut} disabled={signingOut}>{signingOut ? "Signing out…" : "Sign out"}</button>
            <div className="mobile-theme"><ThemeButton mode={mode} onChange={() => setMode(nextTheme[mode])} /></div>
          </div>
        </header>
        {!online && (
          <div className="offline-banner" role="status">
            <Icon name="wifi" />
            <span>You’re offline. This starting version has no downloaded conversations or posts yet.</span>
          </div>
        )}
        <main className="content-wrap" id="main-content">{children}</main>
      </div>
      <Suspense fallback={<NavigationFallback mobile />}><NavigationLinks mobile /></Suspense>
    </div>
  );
}

function ThemeButton({ mode, onChange }: Readonly<{ mode: ThemeMode; onChange: () => void }>) {
  return (
    <button className="theme-button" type="button" onClick={onChange} aria-label={`Change color theme. Current theme: ${mode}`}>
      <Icon name={themeIcon[mode]} />
      <span>Theme: {mode}</span>
    </button>
  );
}

export function FeatureIcon({ name }: Readonly<{ name: IconName }>) {
  return <Icon name={name} />;
}
