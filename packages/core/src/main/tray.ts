import { Menu, Tray, nativeImage, type MenuItemConstructorOptions } from 'electron';

export interface TrayOptions {
  icon: string;
  tooltip: string;
  /** Rebuilt whenever the application asks, so the menu can follow the language. */
  items: () => MenuItemConstructorOptions[];
  onActivate?: () => void;
}

/** The tray icon, so closing the window leaves downloads and games running. */
export function createTray({ icon, tooltip, items, onActivate }: TrayOptions) {
  const tray = new Tray(nativeImage.createFromPath(icon).resize({ width: 22, height: 22 }));
  tray.setToolTip(tooltip);
  const rebuild = () => tray.setContextMenu(Menu.buildFromTemplate(items()));
  rebuild();
  if (onActivate) tray.on('double-click', onActivate);
  return { tray, rebuild };
}
