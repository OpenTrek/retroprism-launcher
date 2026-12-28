import { useEffect, useRef, type ReactNode, type ButtonHTMLAttributes } from 'react';
import { useLauncher } from './state.js';
import type { Game, GameId, Operation } from './contracts.js';

const paths: Record<string, ReactNode> = {
  play: <path d="m8 5 11 7-11 7Z" />,
  download: <><path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5" /></>,
  pause: <><path d="M8 5v14M16 5v14" /></>,
  search: <><circle cx="10.5" cy="10.5" r="6.5" /><path d="m16 16 5 5" /></>,
  more: <><circle cx="5" cy="12" r="1" /><circle cx="12" cy="12" r="1" /><circle cx="19" cy="12" r="1" /></>,
  check: <><circle cx="12" cy="12" r="9" /><path d="m8 12 3 3 5-6" /></>,
  back: <path d="m14 6-6 6 6 6" />,
  folder: <path d="M3 6h7l2 3h9v11H3Z" />,
  list: <><path d="M9 6h12M9 12h12M9 18h12M3 6h1M3 12h1M3 18h1" /></>,
  grid: <><rect x="3" y="3" width="7" height="7" /><rect x="14" y="3" width="7" height="7" /><rect x="3" y="14" width="7" height="7" /><rect x="14" y="14" width="7" height="7" /></>,
  wifi: <><path d="M2 7c5-4 15-4 20 0M5 11c4-3 10-3 14 0M9 15c2-1 4-1 6 0M12 19h.01" /></>,
  details: <><rect x="5" y="3" width="14" height="18" rx="2" /><path d="M9 8h6M9 12h6M9 16h4" /></>,
  close: <path d="m6 6 12 12M6 18 18 6" />,
  minimize: <path d="M5 16h14" />,
  maximize: <rect x="5" y="5" width="14" height="14" />,
  info: <><circle cx="12" cy="12" r="9" /><path d="M12 11v6M12 7h.01" /></>,
};
export function Icon({ name }: { name: string }) { return <svg viewBox="0 0 24 24" aria-hidden="true">{paths[name] ?? paths.info}</svg>; }
export function Button({ children, icon, primary, className = '', ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { icon?: string; primary?: boolean }) {
  return <button type="button" className={`btn ${primary ? 'primary' : ''} ${className}`} {...rest}>{icon && <Icon name={icon} />}{children}</button>;
}
export function LocaleSelector({ id = 'language' }: { id?: string }) {
  const { snapshot: s, perform, t } = useLauncher();
  return <select id={id} aria-label={t('language')} value={s?.locale ?? 'es-419'} onChange={e => void perform('settings', { locale: e.target.value as 'es-419' | 'en' })}><option value="es-419">Español latinoamericano</option><option value="en">English</option></select>;
}
export function GameTitle({ game, heading = false }: { game: Game; heading?: boolean }) {
  const Tag = heading ? 'h1' : 'h2';
  return <>{game.series && <span className="game-series">{game.series}</span>}<Tag className="game-title" aria-label={game.name}>{game.displayTitle ?? game.name}{game.edition && <> <small className="edition">{game.edition}</small></>}</Tag></>;
}
export function Status({ id }: { id: GameId }) {
  const { snapshot: s, t } = useLauncher(); if (!s) return null;
  const o = s.operations.find(o => o.gameId === id), installed = s.installations.some(i => i.gameId === id), running = s.running.includes(id);
  const key = running ? 'running' : o ? o.stage === 'error' ? 'error_' + o.error : o.type === 'update' && o.stage === 'downloading' ? 'updating' : o.stageKey ?? o.stage : installed ? 'installed' : 'available';
  return <span className={`status ${running || installed ? 'installed' : ''} ${o?.stage === 'error' ? 'warning' : ''}`}><Icon name={running ? 'play' : installed ? 'check' : 'download'} />{t(key)}{o && (['downloading', 'paused'].includes(o.stage) || o.stageKey && !o.indeterminate) ? ` · ${Math.floor(o.progress)}%` : ''}</span>;
}
export function PrimaryAction({ game }: { game: Game }) {
  const { snapshot: s, perform, t } = useLauncher(); if (!s) return null;
  const installed = s.installations.some(i => i.gameId === game.id), o = s.operations.find(o => o.gameId === game.id);
  const running = s.running.includes(game.id), compatible = game.platforms.includes(s.platform);
  const locked = installed ? !s.authorized.includes(game.id) || running || o?.stage === 'installing' : !!o || !s.connected || !compatible;
  return <Button primary={installed} icon={installed ? 'play' : 'download'} data-action={installed ? 'play' : 'install'} data-game-id={game.id} disabled={locked} onClick={() => void perform(installed ? 'play' : 'download', installed ? { gameId: game.id } : { gameId: game.id, type: 'install' })}>{t(running ? 'running' : !compatible && !installed ? 'unsupported' : installed ? 'play' : o ? o.stage : 'install', { platform: s.platform })}</Button>;
}
export function bytes(n: number, locale: string) { const unit = n >= 1024 ** 3 ? 'GiB' : n >= 1024 ** 2 ? 'MiB' : n >= 1024 ? 'KiB' : 'B'; const divisor = unit === 'GiB' ? 1024 ** 3 : unit === 'MiB' ? 1024 ** 2 : unit === 'KiB' ? 1024 : 1; return `${new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(n / divisor)} ${unit}`; }
export function Progress({ operation, value }: { operation?: Operation; value?: number }) {
  const { t } = useLauncher(); const progress = operation?.progress ?? value ?? 0;
  return <span className={`progress-meter ${operation?.indeterminate ? 'indeterminate' : ''}`} role="progressbar" aria-label={t('operationProgress')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={operation?.indeterminate ? undefined : Math.round(progress)} aria-valuetext={operation?.indeterminate ? t('verifying') : undefined}><span className="progress-fill" style={{ transform: `scaleX(${operation?.indeterminate ? .35 : progress / 100})` }} /></span>;
}
export function Metrics({ operation: o }: { operation: Operation }) { const { snapshot: s, t } = useLauncher(); if (!o.totalBytes) return null; return <div className="metrics" data-measured={s!.operationsMode === 'native'}><span>{t('bytesOf', { done: bytes(o.processedBytes ?? o.downloadedBytes, s!.locale), total: bytes(o.phaseTotalBytes ?? o.totalBytes, s!.locale) })}</span><span>{o.stage === 'downloading' ? bytes(s!.connected ? o.speed : 0, s!.locale) + '/s' : t(o.stage)}</span></div>; }
export function OperationActions({ operation: o }: { operation: Operation }) {
  const { perform, t, snapshot: s } = useLauncher();
  if (o.actions) return <div className="actions">{o.actions.map(action => <Button key={action} disabled={!s!.connected && (action === 'resume' || action === 'retry')} onClick={() => void perform(action, { gameId: o.gameId })}>{t(action)}</Button>)}{o.stage === 'waiting' && <span className="muted">{t('waitHelp')}</span>}</div>;
  return <div className="actions">{['queued', 'downloading', 'paused', 'error'].includes(o.stage) && <><Button icon={o.stage === 'paused' ? 'play' : o.stage === 'error' ? 'download' : 'pause'} disabled={!s!.connected && ['paused', 'error'].includes(o.stage)} onClick={() => void perform(o.stage === 'paused' ? 'resume' : o.stage === 'error' ? 'retry' : 'pause', { gameId: o.gameId })}>{t(o.stage === 'paused' ? 'resume' : o.stage === 'error' ? 'retry' : 'pause')}</Button><Button onClick={() => void perform('cancel', { gameId: o.gameId })}>{t('cancel')}</Button></>}{o.stage === 'waiting' && <span className="muted">{t('waitHelp')}</span>}</div>;
}
export function Modal({ title, children, close }: { title: string; children: ReactNode; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null); const { t } = useLauncher();
  useEffect(() => { ref.current?.showModal(); return () => { ref.current?.close(); }; }, []);
  return <dialog ref={ref} onCancel={e => { e.preventDefault(); close(); }} onClick={e => { if (e.target === ref.current) close(); }}><div className="dialog-top"><h2>{title}</h2><Button className="square" icon="close" aria-label={t('closeDialog')} onClick={close} /></div>{children}</dialog>;
}
