"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { ensureLocalSeeded } from "@/lib/db-seed";
import { countPendingChanges } from "@/lib/local-repo";
import {
  getStoredAutoSync,
  getStoredLastSyncedAt,
  getStoredSyncKey,
  performCloudSync,
  setStoredAutoSync,
  setStoredSyncKey,
  type SyncResult,
} from "@/lib/sync-client";
import { SyncModal } from "./SyncModal";

interface SyncContextValue {
  dbReady: boolean;
  isOnline: boolean;
  pendingCount: number;
  syncKey: string;
  lastSyncedAt: string | null;
  autoSyncEnabled: boolean;
  isSyncing: boolean;
  syncError: string | null;
  syncNotice: string | null;
  isModalOpen: boolean;
  openSyncModal: () => void;
  closeSyncModal: () => void;
  saveSyncKey: (key: string) => void;
  setAutoSyncEnabled: (enabled: boolean) => void;
  syncNow: (overrideKey?: string) => Promise<SyncResult>;
  notifyWorkoutFinished: () => void;
}

const SyncContext = createContext<SyncContextValue>({
  dbReady: false,
  isOnline: true,
  pendingCount: 0,
  syncKey: "",
  lastSyncedAt: null,
  autoSyncEnabled: false,
  isSyncing: false,
  syncError: null,
  syncNotice: null,
  isModalOpen: false,
  openSyncModal: () => {},
  closeSyncModal: () => {},
  saveSyncKey: () => {},
  setAutoSyncEnabled: () => {},
  syncNow: async () => ({ ok: false, error: "Not initialized" }),
  notifyWorkoutFinished: () => {},
});

export function SyncProvider({ children }: { children: React.ReactNode }) {
  const [dbReady, setDbReady] = useState(false);
  const [isOnline, setIsOnline] = useState(true);
  const [syncKey, setSyncKey] = useState("");
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [autoSyncEnabled, setAutoSyncState] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);

  const autoSyncRef = useRef(false);
  const syncKeyRef = useRef("");

  const pendingCount = useLiveQuery(
    () => (dbReady ? countPendingChanges() : Promise.resolve(0)),
    [dbReady],
    0
  );

  useEffect(() => {
    let active = true;
    setIsOnline(typeof navigator !== "undefined" ? navigator.onLine : true);

    const initialKey = getStoredSyncKey();
    const initialAuto = getStoredAutoSync();
    const initialLast = getStoredLastSyncedAt();
    setSyncKey(initialKey);
    setAutoSyncState(initialAuto);
    setLastSyncedAt(initialLast);
    autoSyncRef.current = initialAuto;
    syncKeyRef.current = initialKey;

    ensureLocalSeeded()
      .then(() => {
        if (active) setDbReady(true);
      })
      .catch((err) => {
        console.error("Failed to seed local database:", err);
        if (active) setDbReady(true);
      });

    return () => {
      active = false;
    };
  }, []);

  const syncNow = useCallback(async (overrideKey?: string): Promise<SyncResult> => {
    setIsSyncing(true);
    setSyncError(null);
    setSyncNotice(null);
    const res = await performCloudSync(
      overrideKey !== undefined ? { syncKey: overrideKey } : undefined
    );
    setIsSyncing(false);

    if (res.ok) {
      setLastSyncedAt(res.serverTime);
      setSyncNotice(
        `Synced (${res.pushedCount} pushed, ${res.pulledCount} pulled)`
      );
    } else {
      setSyncError(res.error);
    }
    return res;
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const handleOnline = () => {
      setIsOnline(true);
      if (autoSyncRef.current && syncKeyRef.current) {
        void syncNow();
      }
    };
    const handleOffline = () => {
      setIsOnline(false);
    };

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, [syncNow]);

  const saveSyncKey = useCallback((nextKey: string) => {
    const trimmed = nextKey.trim();
    setStoredSyncKey(trimmed);
    setSyncKey(trimmed);
    syncKeyRef.current = trimmed;
    setSyncError(null);
  }, []);

  const setAutoSyncEnabled = useCallback((enabled: boolean) => {
    setStoredAutoSync(enabled);
    setAutoSyncState(enabled);
    autoSyncRef.current = enabled;
  }, []);

  const notifyWorkoutFinished = useCallback(() => {
    if (
      autoSyncRef.current &&
      syncKeyRef.current &&
      typeof navigator !== "undefined" &&
      navigator.onLine
    ) {
      void syncNow();
    }
  }, [syncNow]);

  const openSyncModal = useCallback(() => {
    setSyncError(null);
    setSyncNotice(null);
    setIsModalOpen(true);
  }, []);

  const closeSyncModal = useCallback(() => {
    setIsModalOpen(false);
  }, []);

  return (
    <SyncContext.Provider
      value={{
        dbReady,
        isOnline,
        pendingCount,
        syncKey,
        lastSyncedAt,
        autoSyncEnabled,
        isSyncing,
        syncError,
        syncNotice,
        isModalOpen,
        openSyncModal,
        closeSyncModal,
        saveSyncKey,
        setAutoSyncEnabled,
        syncNow,
        notifyWorkoutFinished,
      }}
    >
      {children}
      <SyncModal />
    </SyncContext.Provider>
  );
}

export function useSync() {
  return useContext(SyncContext);
}
