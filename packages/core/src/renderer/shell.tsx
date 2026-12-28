import type { ReactNode } from 'react';
import { Icon } from './components.js';

export type WindowAction = 'minimize' | 'maximize' | 'close';

/** The title bar of a frameless window: the only part the system does not draw. */
export function WindowBar({ labels, onSelect }: { labels: Record<WindowAction, string>; onSelect: (action: WindowAction) => void }) {
  return (
    <div className="window-bar">
      <span className="window-drag" />
      <div className="window-actions">
        {(['minimize', 'maximize', 'close'] as const).map(action => (
          <button key={action} aria-label={labels[action]} onClick={() => onSelect(action)}><Icon name={action} /></button>
        ))}
      </div>
    </div>
  );
}

export interface Tab { id: string; label: string; badge?: number; }

export function TopBar({ brand, tabs, active, onSelect, navigationLabel, tools, onBrand }: {
  brand: ReactNode; tabs: Tab[]; active: string; onSelect: (id: string) => void;
  navigationLabel: string; tools?: ReactNode; onBrand?: () => void;
}) {
  return (
    <header className="topbar">
      <button className="wordmark" onClick={() => onBrand?.()}>{brand}</button>
      <nav className="nav" aria-label={navigationLabel}>
        {tabs.map(tab => (
          <button key={tab.id} className={active === tab.id ? 'active' : ''} aria-current={active === tab.id ? 'page' : undefined}
            onClick={() => onSelect(tab.id)}>
            <span>{tab.label}</span>
            {!!tab.badge && <span className="badge">{tab.badge}</span>}
          </button>
        ))}
      </nav>
      {tools && <div className="topbar-tools">{tools}</div>}
    </header>
  );
}

/**
 * The frame every page sits in: the art of the game in view behind, the bar
 * above, and the page itself. `cinematic` is the library's full-height art;
 * every other page dims it.
 */
export function Shell({ screen, featured, cinematic, backdrops, bar, children }: {
  screen: string; featured?: string; cinematic?: boolean; backdrops?: ReactNode; bar?: ReactNode; children: ReactNode;
}) {
  return (
    <div className={`shell ${cinematic ? 'cinematic' : 'subpage'}`} data-screen={screen} data-featured={featured}>
      {backdrops}
      {bar}
      <main className="main" key={screen}>{children}</main>
    </div>
  );
}
