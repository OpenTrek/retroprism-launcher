import { contextBridge, ipcRenderer } from 'electron';
import { BRIDGE_CHANNEL, STATE_CHANNEL, type Bridge } from '../shared/bridge.js';

/**
 * The whole surface the interface gets: send a command, watch the state. Call
 * this from the application's preload entry, which is the only script with
 * access to Electron.
 */
export function exposeBridge<Snapshot>(key = 'launcher') {
  const bridge: Bridge<Snapshot> = {
    invoke: (command, payload) => ipcRenderer.invoke(BRIDGE_CHANNEL, command, payload ?? {}),
    subscribe(listener) {
      const forward = (_event: Electron.IpcRendererEvent, snapshot: Snapshot) => listener(snapshot);
      ipcRenderer.on(STATE_CHANNEL, forward);
      return () => { ipcRenderer.removeListener(STATE_CHANNEL, forward); };
    },
  };
  contextBridge.exposeInMainWorld(key, bridge);
  return bridge;
}
