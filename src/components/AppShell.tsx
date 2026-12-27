"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Dumbbell, History, LineChart, Layers, WifiOff } from "lucide-react";
import { UnitToggle } from "./UnitToggle";
import { SyncStatusButton } from "./SyncStatusButton";
import { useSync } from "./SyncProvider";

interface AppShellProps {
    title: string;
    subtitle?: string;
    headerRight?: React.ReactNode;
    children: React.ReactNode;
    hideBottomNav?: boolean;
    bottomSlot?: React.ReactNode;
}

const NAV_ITEMS = [
    { href: "/", label: "Workout", icon: Dumbbell },
    { href: "/history", label: "History", icon: History },
    { href: "/analytics", label: "Analytics", icon: LineChart },
    { href: "/exercises", label: "Exercises", icon: Layers },
] as const;

export function AppShell({
    title,
    subtitle,
    headerRight,
    children,
    hideBottomNav = false,
    bottomSlot,
}: AppShellProps) {
    const pathname = usePathname();
    const { isOnline, pendingCount, openSyncModal } = useSync();

    return (
        <div className="mx-auto flex min-h-screen w-full max-w-md flex-col bg-[#0A0B0D] sm:border-x sm:border-[#22262E]">
            <header className="sticky top-0 z-30 flex min-h-15 items-center justify-between gap-2 border-b border-[#22262E] bg-[#0A0B0D]/95 px-4 py-2.5 backdrop-blur-md">
                <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                        <span className="inline-block h-2 w-2 shrink-0 rounded-full bg-[#CCFF00]" />
                        <h1 className="font-display truncate text-2xl font-bold uppercase leading-none tracking-wide text-[#F4F5F7]">
                            {title}
                        </h1>
                    </div>
                    {subtitle ? (
                        <p className="mt-0.5 truncate text-xs text-[#8E95A2]">
                            {subtitle}
                        </p>
                    ) : null}
                </div>
                <div className="flex shrink-0 items-center gap-2">
                    <SyncStatusButton />
                    {headerRight ?? <UnitToggle />}
                </div>
            </header>

            {!isOnline && (
                <div
                    role="status"
                    aria-live="polite"
                    className="flex items-center justify-between gap-2 border-b border-[#FF9F0A]/25 bg-[#FF9F0A]/10 px-4 py-1.5 text-xs text-[#FF9F0A]"
                >
                    <span className="flex items-center gap-1.5 font-medium">
                        <WifiOff className="h-3.5 w-3.5 shrink-0" />
                        <span>Offline — workouts are saving locally</span>
                    </span>
                    {pendingCount > 0 && (
                        <button
                            type="button"
                            onClick={openSyncModal}
                            className="font-mono-num shrink-0 rounded bg-[#FF9F0A]/20 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#FF9F0A] hover:bg-[#FF9F0A]/30"
                        >
                            {pendingCount} pending
                        </button>
                    )}
                </div>
            )}

            <main
                className={`flex-1 px-4 pt-4 ${
                    hideBottomNav ? "pb-32" : "pb-24"
                }`}
            >
                {children}
            </main>

            {bottomSlot}

            {!hideBottomNav && (
                <nav
                    aria-label="Primary navigation"
                    className="fixed bottom-0 left-1/2 z-30 w-full max-w-md -translate-x-1/2 border-t border-[#22262E] bg-[#0A0B0D]/95 backdrop-blur-md"
                >
                    <div className="grid grid-cols-4">
                        {NAV_ITEMS.map((item) => {
                            const active =
                                item.href === "/"
                                    ? pathname === "/" ||
                                      pathname.startsWith("/workout")
                                    : pathname.startsWith(item.href);
                            const Icon = item.icon;
                            return (
                                <Link
                                    key={item.href}
                                    href={item.href}
                                    className={`relative flex min-h-14 flex-col items-center justify-center gap-1 px-1 py-2 text-[11px] font-semibold tracking-wide transition-colors ${
                                        active
                                            ? "text-[#CCFF00]"
                                            : "text-[#8E95A2] hover:text-[#F4F5F7]"
                                    }`}
                                >
                                    {active && (
                                        <span className="absolute top-0 h-0.5 w-10 bg-[#CCFF00]" />
                                    )}
                                    <Icon
                                        className="h-5 w-5"
                                        strokeWidth={active ? 2.25 : 1.75}
                                    />
                                    <span>{item.label}</span>
                                </Link>
                            );
                        })}
                    </div>
                </nav>
            )}
        </div>
    );
}
