import { BrowserWindow, net, protocol } from 'electron';
import { existsSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';

/** Call once, at the top of the main entry, before the application is ready. */
export function privilegedSchemes(scheme = 'app') {
  protocol.registerSchemesAsPrivileged([{ scheme, privileges: { standard: true, secure: true, supportFetchAPI: true } }]);
}

/**
 * The policy the interface runs under. A development server needs to inline its
 * own scripts and open a socket for reloading; a packaged application does not.
 */
export function contentSecurityPolicy({ development = false } = {}) {
  return [
    "default-src 'self'",
    `script-src 'self'${development ? " 'unsafe-inline'" : ''}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:",
    "font-src 'self'",
    `connect-src 'self'${development ? ' ws://localhost:* ws://127.0.0.1:*' : ''}`,
    "object-src 'none'", "frame-src 'none'", "base-uri 'none'",
  ].join('; ');
}

/**
 * Serve the built interface from disk, and nothing outside it. The policy is
 * part of every answer: a custom scheme is not covered by the session's own
 * header handling, so setting it only there would leave the page unprotected.
 */
export function serveInterface(rendererRoot: string, { scheme = 'app', host = 'launcher', development = false, lookup }: {
  scheme?: string; host?: string; development?: boolean;
  /** Files that live elsewhere, such as a game's own art. Only what this returns is served. */
  lookup?: (path: string) => string | undefined;
} = {}) {
  const root = resolve(rendererRoot);
  const policy = contentSecurityPolicy({ development });
  protocol.handle(scheme, async request => {
    const url = new URL(request.url);
    let file: string;
    try { file = resolve(root, '.' + decodeURIComponent(url.pathname)); }
    catch { return new Response(null, { status: 400 }); }
    if (url.pathname === '/') file = join(root, 'index.html');
    const external = url.hostname === host ? lookup?.(url.pathname) : undefined;
    if (external) file = external;
    else if (url.hostname !== host || !file.startsWith(root + sep)) return new Response(null, { status: 403 });
    if (!existsSync(file)) return new Response(null, { status: 404 });
    const answer = await net.fetch(pathToFileURL(file).toString());
    const headers = new Headers(answer.headers);
    headers.set('Content-Security-Policy', policy);
    headers.set('X-Content-Type-Options', 'nosniff');
    return new Response(answer.body, { status: answer.status, statusText: answer.statusText, headers });
  });
}

export interface WindowOptions {
  preload: string;
  title: string;
  /** Linux shows no taskbar icon unless the window itself carries one. */
  icon?: string;
  width?: number; height?: number; minWidth?: number; minHeight?: number;
  backgroundColor?: string;
  /** A development server is allowed to inline scripts and open a socket; a packaged app is not. */
  development?: boolean;
  /** Tests render off screen and keep the developer tools. */
  testing?: boolean;
  packaged?: boolean;
}

/**
 * The only window: no node in the renderer, no navigation, no new windows, no
 * permissions, and a policy that allows nothing the interface does not ship.
 */
export function createWindow(options: WindowOptions) {
  const window = new BrowserWindow({
    width: options.width ?? 1440, height: options.height ?? 900,
    minWidth: options.minWidth ?? 1024, minHeight: options.minHeight ?? 640,
    show: false, frame: false, backgroundColor: options.backgroundColor ?? '#08090b', title: options.title,
    ...(options.icon ? { icon: options.icon } : {}),
    webPreferences: {
      preload: options.preload, nodeIntegration: false, contextIsolation: true, sandbox: true,
      webSecurity: true, offscreen: !!options.testing, backgroundThrottling: !options.testing,
      devTools: !options.packaged || !!options.testing,
    },
  });
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  window.webContents.on('will-navigate', event => event.preventDefault());
  window.webContents.session.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));
  // A development server is served over http, where this does apply.
  const policy = contentSecurityPolicy({ development: !!options.development });
  window.webContents.session.webRequest.onHeadersReceived((details, callback) =>
    callback({ responseHeaders: { ...details.responseHeaders, 'Content-Security-Policy': [policy] } }));
  return window;
}
