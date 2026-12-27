"use client";

import { Cloud, CloudOff, CloudUpload, RefreshCw } from "lucide-react";
import { useSync } from "./SyncProvider";

export function SyncStatusButton() {
  const { isOnline, pendingCount, isSyncing, openSyncModal } = useSync();

  const badgeText = pendingCount > 99 ? "99+" : String(pendingCount);

  return (
    <button
      type="button"
      onClick={openSyncModal}
      aria-label="Cloud Sync"
      title={
        !isOnline
          ? `Offline (${pendingCount} pending)`
          : pendingCount > 0
            ? `${pendingCount} pending changes`
            : "Cloud Synced"
      }
      className="relative flex min-h-[44px] min-w-[44px] items-center justify-center rounded-md border border-[#22262E] bg-[#191C22] transition-colors hover:border-[#CCFF00]/50"
    >
      {isSyncing ? (
        <RefreshCw className="h-4 w-4 animate-spin text-[#CCFF00]" />
      ) : !isOnline ? (
        <CloudOff className="h-4 w-4 text-[#FF9F0A]" />
      ) : pendingCount > 0 ? (
        <CloudUpload className="h-4 w-4 text-[#F4F5F7]" />
      ) : (
        <Cloud className="h-4 w-4 text-[#CCFF00]" />
      )}

      {pendingCount > 0 && (
        <span className="font-mono-num absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#CCFF00] px-1 text-[9px] font-bold leading-none text-[#0A0B0D]">
          {badgeText}
        </span>
      )}
    </button>
  );
}
