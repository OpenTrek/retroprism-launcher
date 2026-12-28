import { createContext, useContext, useEffect, useMemo, useState, type ComponentType, type ReactNode } from 'react';
import type { Bridge } from '../shared/bridge.js';
import type { Game, GameId, LibrarySnapshot } from './contracts.js';
import { createTranslator, type Catalogs } from './i18n.js';
import es from './locales/es-419.js';
import en from './locales/en.js';

export interface PageProps { featured: GameId; preview: (id: GameId) => void; detail: (id: GameId) => void; manage: (id: GameId) => void; }
/** What one launcher adds to the shared interface. Everything but its name and its bridge is optional. */
export interface LauncherConfig<S extends LibrarySnapshot = LibrarySnapshot> {
  productName: string; version: string;
  bridge: () => Bridge<S>;
  /** Words this launcher adds, or says its own way. */
  texts?: Catalogs;
  /** Who is using the launcher. With a Gate, the library stays behind it until there is someone. */
  identity?: (snapshot: S) => string | null; Gate?: ComponentType;
  /** The brand in the top bar, and what moves while the library is being read. Without them, the name. */
  Logo?: ComponentType; Loader?: ComponentType;
  pages?: { id: string; Page: ComponentType<PageProps> }[];
  Tools?: ComponentType<{ open: (page: string) => void }>; Footer?: ComponentType;
  /** Beside a game's buttons, and on its page and its dialog. */
  GameActions?: ComponentType<{ game: Game }>; GameDetails?: ComponentType<{ game: Game }>;
  layers?: (snapshot: S) => Game[];
  openFolder?: (id: GameId, context: StateContext<S>) => void;
  manage?: { repair: boolean; uninstall: boolean };
}
export interface StateContext<S extends LibrarySnapshot = LibrarySnapshot> {
  snapshot: S | null; config: LauncherConfig<S>;
  perform: (command: string, payload: unknown) => Promise<unknown>;
  error: string | null; message: string | null; notify: (key: string) => void; openFolder: (id: GameId) => void;
  t: (key: string, params?: Record<string, string | number>) => string;
}
const Context = createContext<StateContext | null>(null);
export function LauncherProvider<S extends LibrarySnapshot>({ config, children }: { config: LauncherConfig<S>; children: ReactNode }) {
  const [snapshot, setSnapshot] = useState<S | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const translate = useMemo(() => createTranslator({ 'es-419': { ...es, ...config.texts?.['es-419'] }, en: { ...en, ...config.texts?.en } }, 'es-419'), [config]);
  useEffect(() => {
    let live = true;
    const stop = config.bridge().subscribe(value => { if (live) setSnapshot(value); });
    void config.bridge().invoke<S>('snapshot', {}).then(reply => { if (live && reply.ok) setSnapshot(reply.value); });
    return () => { live = false; stop(); };
  }, [config]);
  useEffect(() => { if (!message && !error) return; const timer = setTimeout(() => { setMessage(null); setError(null); }, 6000); return () => clearTimeout(timer); }, [message, error]);
  const perform = async (command: string, payload: unknown) => {
    setError(null);
    try {
      const reply = await config.bridge().invoke<unknown>(command, payload);
      if (!reply.ok) { setError('error_' + reply.code); return null; }
      if (reply.value && typeof reply.value === 'object' && 'installations' in reply.value) setSnapshot(reply.value as S);
      return reply.value;
    } catch { setError('error_INVALID_REQUEST'); return null; }
  };
  const loc = snapshot?.locale ?? 'es-419';
  const value: StateContext<S> = { snapshot, config, perform, error, message, notify: setMessage, t: (key, params) => translate(loc, key, params),
    openFolder: id => config.openFolder ? config.openFolder(id, value) : void perform('openFolder', { gameId: id }) };
  return <Context.Provider value={value as unknown as StateContext}>{children}</Context.Provider>;
}
/** An application with a richer snapshot asks for it by type. */
export function useLauncher<S extends LibrarySnapshot = LibrarySnapshot>() { const value = useContext(Context); if (!value) throw Error('Provider required'); return value as unknown as StateContext<S>; }
