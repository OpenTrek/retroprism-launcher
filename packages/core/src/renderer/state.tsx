import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Bridge } from '../shared/bridge.js';

export interface Launcher<Snapshot> {
  /** What the main process last published, or null until the first answer arrives. */
  snapshot: Snapshot | null;
  /** Send a command. Returns its value, or null when it was refused. */
  perform: (command: string, payload?: unknown) => Promise<unknown>;
  /** The code of the last refusal, already prefixed for translation. */
  error: string | null;
  message: string | null;
  notify: (key: string) => void;
  t: (key: string, parameters?: Record<string, string | number>) => string;
}

export interface LauncherOptions<Snapshot> {
  /** Where the bridge lives on window; the preload put it there. */
  bridge: () => Bridge<Snapshot>;
  translate: (locale: string, key: string, parameters?: Record<string, string | number>) => string;
  localeOf: (snapshot: Snapshot | null) => string;
  /** Whether a command's answer is a whole new snapshot rather than a value. */
  isSnapshot: (value: unknown) => boolean;
  /** How long a toast stays up. */
  noticeMs?: number;
}

/** Build the provider and the hook for one application's snapshot type. */
export function createLauncher<Snapshot>(options: LauncherOptions<Snapshot>) {
  const Context = createContext<Launcher<Snapshot> | null>(null);

  function LauncherProvider({ children }: { children: ReactNode }) {
    const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [message, setMessage] = useState<string | null>(null);

    useEffect(() => {
      let live = true;
      const bridge = options.bridge();
      const stop = bridge.subscribe(value => { if (live) setSnapshot(value); });
      void bridge.invoke<Snapshot>('snapshot', {}).then(reply => { if (live && reply.ok) setSnapshot(reply.value); });
      return () => { live = false; stop(); };
    }, []);

    useEffect(() => {
      if (!message && !error) return;
      const timer = setTimeout(() => { setMessage(null); setError(null); }, options.noticeMs ?? 6000);
      return () => clearTimeout(timer);
    }, [message, error]);

    const perform = async (command: string, payload?: unknown) => {
      setError(null);
      try {
        const reply = await options.bridge().invoke<unknown>(command, payload ?? {});
        if (!reply.ok) { setError('error_' + reply.code); return null; }
        if (options.isSnapshot(reply.value)) setSnapshot(reply.value as Snapshot);
        return reply.value;
      } catch { setError('error_FAILED'); return null; }
    };

    const locale = options.localeOf(snapshot);
    const value: Launcher<Snapshot> = {
      snapshot, perform, error, message, notify: setMessage,
      t: (key, parameters) => options.translate(locale, key, parameters),
    };
    return <Context.Provider value={value}>{children}</Context.Provider>;
  }

  function useLauncher() {
    const value = useContext(Context);
    if (!value) throw new Error('A LauncherProvider must be above this component');
    return value;
  }

  return { LauncherProvider, useLauncher };
}
