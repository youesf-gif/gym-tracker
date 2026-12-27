"use client";

import { useEffect, useRef, useState } from "react";
import {
  Check,
  Cloud,
  CloudOff,
  Download,
  Eye,
  EyeOff,
  RefreshCw,
  Upload,
  X,
} from "lucide-react";
import {
  exportDatabaseBackup,
  importDatabaseBackup,
} from "@/lib/local-repo";
import { useSync } from "./SyncProvider";

function formatLastSynced(iso: string | null): string {
  if (!iso) return "Never";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "Never";
  return d.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function SyncModal() {
  const {
    isOnline,
    pendingCount,
    syncKey,
    lastSyncedAt,
    autoSyncEnabled,
    isSyncing,
    syncError,
    syncNotice,
    isModalOpen,
    closeSyncModal,
    saveSyncKey,
    setAutoSyncEnabled,
    syncNow,
  } = useSync();

  const [keyInput, setKeyInput] = useState(syncKey);
  const [showKey, setShowKey] = useState(false);
  const [keySaved, setKeySaved] = useState(false);
  const [backupMessage, setBackupMessage] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (isModalOpen) {
      setKeyInput(syncKey);
      setKeySaved(false);
      setBackupMessage(null);
    }
  }, [isModalOpen, syncKey]);

  if (!isModalOpen) return null;

  const handleSaveKey = (e: React.FormEvent) => {
    e.preventDefault();
    saveSyncKey(keyInput);
    setKeySaved(true);
    window.setTimeout(() => setKeySaved(false), 2000);
  };

  const handleSyncClick = async () => {
    if (keyInput.trim() !== syncKey) {
      saveSyncKey(keyInput);
    }
    await syncNow(keyInput.trim());
  };

  const handleExport = async () => {
    try {
      const data = await exportDatabaseBackup();
      const json = JSON.stringify(data, null, 2);
      const blob = new Blob([json], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      const dateStamp = new Date().toISOString().slice(0, 10);
      a.href = url;
      a.download = `ironlog-backup-${dateStamp}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setBackupMessage({ type: "ok", text: "JSON backup exported." });
    } catch (err) {
      setBackupMessage({
        type: "err",
        text: err instanceof Error ? err.message : "Export failed.",
      });
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const res = await importDatabaseBackup(parsed);
      setBackupMessage({
        type: "ok",
        text: `Imported ${res.importedRecords} records. Tap Sync Now to push to cloud.`,
      });
    } catch (err) {
      setBackupMessage({
        type: "err",
        text: err instanceof Error ? err.message : "Failed to import backup.",
      });
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Cloud Sync"
    >
      <div className="flex max-h-[90vh] w-full max-w-md flex-col rounded-t-2xl border border-[#22262E] bg-[#121418] sm:rounded-2xl">
        <div className="flex items-center justify-between border-b border-[#22262E] px-4 py-3">
          <div className="flex items-center gap-2">
            {isOnline ? (
              <Cloud className="h-5 w-5 text-[#CCFF00]" />
            ) : (
              <CloudOff className="h-5 w-5 text-[#FF9F0A]" />
            )}
            <h2 className="font-display text-xl font-bold uppercase tracking-wide text-[#F4F5F7]">
              Cloud Sync
            </h2>
          </div>
          <button
            type="button"
            onClick={closeSyncModal}
            aria-label="Close sync modal"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-[#22262E] bg-[#191C22] text-[#8E95A2]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-4">
          {/* Status Summary */}
          <div className="grid grid-cols-3 gap-2 rounded-xl border border-[#22262E] bg-[#0A0B0D] p-3">
            <div>
              <div className="text-[10px] font-semibold uppercase tracking-wider text-[#5A6170]">
                Status
              </div>
              <div className="mt-1 flex items-center gap-1.5 text-xs font-bold">
                <span
                  className={`inline-block h-2 w-2 rounded-full ${
                    isOnline ? "bg-[#CCFF00]" : "bg-[#FF9F0A]"
                  }`}
                />
                <span className={isOnline ? "text-[#CCFF00]" : "text-[#FF9F0A]"}>
                  {isOnline ? "Online" : "Offline"}
                </span>
              </div>
            </div>

            <div>
              <div className="text-[10px] font-semibold uppercase tracking-wider text-[#5A6170]">
                Pending
              </div>
              <div className="font-mono-num mt-1 text-xs font-bold text-[#F4F5F7]">
                {pendingCount} {pendingCount === 1 ? "change" : "changes"}
              </div>
            </div>

            <div>
              <div className="text-[10px] font-semibold uppercase tracking-wider text-[#5A6170]">
                Last Synced
              </div>
              <div className="font-mono-num mt-1 truncate text-xs font-semibold text-[#8E95A2]">
                {formatLastSynced(lastSyncedAt)}
              </div>
            </div>
          </div>

          {/* Sync Passcode */}
          <form onSubmit={handleSaveKey} className="space-y-1.5">
            <label
              htmlFor="sync-passcode-input"
              className="block text-[11px] font-semibold uppercase tracking-wider text-[#8E95A2]"
            >
              Sync Passcode
            </label>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <input
                  id="sync-passcode-input"
                  type={showKey ? "text" : "password"}
                  value={keyInput}
                  onChange={(e) => setKeyInput(e.target.value)}
                  placeholder="Enter sync passcode"
                  autoComplete="off"
                  className="min-h-[44px] w-full rounded-lg border border-[#22262E] bg-[#191C22] pl-3 pr-10 text-sm text-[#F4F5F7] placeholder-[#5A6170] focus:border-[#CCFF00] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowKey((prev) => !prev)}
                  aria-label={showKey ? "Hide passcode" : "Show passcode"}
                  className="absolute right-1 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded text-[#8E95A2] hover:text-[#F4F5F7]"
                >
                  {showKey ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
              <button
                type="submit"
                className="flex min-h-[44px] shrink-0 items-center gap-1 rounded-lg border border-[#22262E] bg-[#191C22] px-3.5 text-xs font-bold uppercase tracking-wider text-[#F4F5F7] hover:border-[#CCFF00]/50"
              >
                {keySaved ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-[#CCFF00]" />
                    <span className="text-[#CCFF00]">Saved</span>
                  </>
                ) : (
                  <span>Save</span>
                )}
              </button>
            </div>
          </form>

          {/* Primary Sync Now */}
          <button
            type="button"
            disabled={isSyncing || !isOnline}
            onClick={handleSyncClick}
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#CCFF00] text-sm font-bold uppercase tracking-wider text-[#0A0B0D] transition-opacity disabled:opacity-50"
          >
            <RefreshCw
              className={`h-4 w-4 ${isSyncing ? "animate-spin" : ""}`}
            />
            <span>{isSyncing ? "Syncing..." : "Sync Now"}</span>
          </button>

          {syncError && (
            <div className="rounded-lg border border-[#FF453A]/40 bg-[#FF453A]/10 px-3 py-2 text-xs font-medium text-[#FF453A]">
              {syncError}
            </div>
          )}
          {syncNotice && (
            <div className="rounded-lg border border-[#CCFF00]/40 bg-[#CCFF00]/10 px-3 py-2 text-xs font-medium text-[#CCFF00]">
              {syncNotice}
            </div>
          )}

          {/* Auto-sync Toggle */}
          <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-[#22262E] bg-[#0A0B0D] px-3.5 py-3">
            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-[#F4F5F7]">
                Auto-sync when online
              </div>
              <div className="text-[11px] text-[#8E95A2]">
                Syncs on reconnect and after finishing a workout
              </div>
            </div>
            <input
              type="checkbox"
              checked={autoSyncEnabled}
              onChange={(e) => setAutoSyncEnabled(e.target.checked)}
              className="h-5 w-5 accent-[#CCFF00]"
            />
          </label>

          {/* JSON Backup Safety Net */}
          <div className="border-t border-[#22262E] pt-3">
            <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[#8E95A2]">
              JSON Backup
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleExport}
                className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg border border-[#22262E] bg-[#191C22] px-3 text-xs font-bold uppercase tracking-wider text-[#F4F5F7] hover:border-[#CCFF00]/50"
              >
                <Download className="h-3.5 w-3.5 text-[#CCFF00]" />
                <span>Export JSON Backup</span>
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg border border-[#22262E] bg-[#191C22] px-3 text-xs font-bold uppercase tracking-wider text-[#F4F5F7] hover:border-[#CCFF00]/50"
              >
                <Upload className="h-3.5 w-3.5 text-[#CCFF00]" />
                <span>Import JSON Backup</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                onChange={handleImportFile}
                className="hidden"
              />
            </div>

            {backupMessage && (
              <div
                className={`mt-2 rounded-lg border px-3 py-2 text-xs font-medium ${
                  backupMessage.type === "ok"
                    ? "border-[#CCFF00]/40 bg-[#CCFF00]/10 text-[#CCFF00]"
                    : "border-[#FF453A]/40 bg-[#FF453A]/10 text-[#FF453A]"
                }`}
              >
                {backupMessage.text}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
