import React, { createContext, useCallback, useContext, useState, useSyncExternalStore } from "react";
import { createLocalBridgeProvider } from "./localProvider.ts";
import type { BridgeClient } from "./types.ts";

export { createLocalBridgeProvider };
export type { BridgeClient };

const BridgeContext = createContext<BridgeClient | null>(null);

export interface BridgeProviderProps {
  children: React.ReactNode;
  client?: BridgeClient;
}

export function BridgeProvider({ children, client }: BridgeProviderProps): React.JSX.Element {
  const [defaultClient] = useState<BridgeClient>(() => client ?? createLocalBridgeProvider());
  const activeClient = client ?? defaultClient;

  return <BridgeContext.Provider value={activeClient}>{children}</BridgeContext.Provider>;
}

export function useBridge(): BridgeClient {
  const client = useContext(BridgeContext);
  if (!client) {
    throw new Error("useBridge must be used within a <BridgeProvider>");
  }
  return client;
}

export function useShared<T>(key: string, fallback: T): T {
  const bridge = useBridge();

  const subscribe = useCallback(
    (onStoreChange: () => void) => bridge.subscribeShared(key, onStoreChange),
    [bridge, key],
  );

  const getSnapshot = useCallback((): T => {
    const value = bridge.getShared<T | undefined>(key);
    return value === undefined ? fallback : value;
  }, [bridge, key, fallback]);

  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}
