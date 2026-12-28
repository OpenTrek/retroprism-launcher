import { useEffect, useState } from 'react';
import { LauncherProvider, useLauncher } from './state.js';
import { Library, GameProfile } from './Library.js';
import { Downloads, Settings } from './Pages.js';
import { Button, Icon, Modal } from './components.js';
import type { GameId, LibrarySnapshot } from './contracts.js';
import type { LauncherConfig } from './state.js';

function WindowControls() { const { perform, t } = useLauncher(); return <div className="window-bar"><span className="window-drag" /><div className="window-actions">{(['minimize', 'maximize', 'close'] as const).map(action => <button key={action} aria-label={t('window_' + action)} onClick={() => void perform('window', { action })}><Icon name={action} /></button>)}</div></div>; }
function Client() {
  const { snapshot: s, perform, t, error, message, notify, openFolder, config } = useLauncher();
  const { Logo, Loader, Gate, Footer, Tools, GameDetails, pages = [], manage: offered = { repair: true, uninstall: true } } = config;
  const [page, setPage] = useState<string>('library');
  const [featured, setFeatured] = useState<GameId>(''), [selected, setSelected] = useState<GameId>('');
  const [query, setQuery] = useState(''), [filter, setFilter] = useState('all'), [view, setView] = useState('grid');
  const [manage, setManage] = useState<GameId | null>(null), [uninstall, setUninstall] = useState(false);
  useEffect(() => { if (s) { document.documentElement.lang = s.locale; document.documentElement.dataset.reducedMotion = String(s.settings.reducedMotion); } }, [s?.locale, s?.settings.reducedMotion]);
  const identity = s ? config.identity?.(s) ?? null : null;
  useEffect(() => { if (!identity) { setPage('library'); setQuery(''); setManage(null); } }, [identity]);
  if (!s || s.loading) return <>{s && <WindowControls />}<div className="loading-shell" role="status" aria-label={config.productName}>{Loader ? <Loader /> : config.productName}</div></>;
  const detail = (id: GameId) => { setSelected(id); setFeatured(id); setPage('game'); window.scrollTo({ top: 0 }); };
  const showManage = (id: GameId) => { setUninstall(false); setManage(id); };
  const game = s.games.find(g => g.id === manage);
  // Art may outlive the library: an application can keep showing it behind an empty one.
  const layers = config.layers?.(s) ?? s.games, first = layers[0]?.id ?? '';
  const featuredId = layers.some(g => g.id === featured) ? featured : first;
  const selectedId = layers.some(g => g.id === selected) ? selected : first;
  const Page = pages.find(extra => extra.id === page)?.Page;
  const backdrop = page === 'game' ? selectedId : featuredId;
  return <><WindowControls />{!Gate || identity ? <div className={`shell ${page === 'library' && s.games.length && !query ? 'cinematic' : 'subpage'}`} data-screen={page} data-featured={backdrop}>
    <div className="scene-backdrop" aria-hidden="true">{layers.map(g => <div key={g.id} className={`scene-layer ${g.id === backdrop ? 'active' : ''}`} data-backdrop={g.id} style={{ backgroundImage: `url('${g.backdrop}')` }} />)}</div>
    <header className="topbar"><button className="wordmark" aria-label={config.productName} onClick={() => setPage('library')}>{Logo ? <Logo /> : config.productName}</button><nav className="nav" aria-label={t('mainNavigation')}>{['library', 'downloads', ...pages.map(extra => extra.id), 'settings'].map(name => <button key={name} className={(page === 'game' ? 'library' : page) === name ? 'active' : ''} aria-current={(page === 'game' ? 'library' : page) === name ? 'page' : undefined} onClick={() => { setPage(name); window.scrollTo({ top: 0 }); }}><span>{t(name)}</span>{name === 'downloads' && !!s.operations.length && <span className="badge">{s.operations.length}</span>}</button>)}</nav><div className="topbar-tools"><div className="search"><Icon name="search" /><input id="search" aria-label={t('search')} placeholder={t('search')} value={query} onChange={e => { setQuery(e.target.value); setPage('library'); }} /></div>{Tools && <Tools open={setPage} />}</div></header>
    <main className="main" key={page}>
      {!s.connected && <div className="notice"><div><strong>{t('offline')}</strong><p>{t('offlineUnlimited')}</p></div><Button onClick={() => void perform('connection', { connected: true })}>{t('retryConnection')}</Button></div>}
      {page === 'library' && <Library featured={featuredId} preview={setFeatured} detail={detail} manage={showManage} query={query} filter={filter} setFilter={setFilter} view={view} setView={setView} clearQuery={() => setQuery('')} downloads={() => setPage('downloads')} />}
      {page === 'game' && <GameProfile id={selectedId} back={() => setPage('library')} detail={detail} manage={showManage} />}
      {page === 'downloads' && <Downloads back={() => setPage('library')} />}
      {Page && <Page featured={featuredId} preview={setFeatured} detail={detail} manage={showManage} />}
      {page === 'settings' && <Settings />}
    </main></div> : <Gate />}
    {Footer && <Footer />}
    {s.localStorageError && <div className="notice" role="alert"><div><strong>{t('localStorageErrorTitle')}</strong><p>{t('localStorageErrorHelp')}</p></div></div>}
    {(error || message) && <div id="toast" className="visible" role={error ? 'alert' : 'status'}>{t(error ?? message!)}</div>}
    {manage && game && <Modal title={t(uninstall ? 'uninstallTitle' : 'manage', { game: game.name })} close={() => setManage(null)}><img className="game-dialog-img" src={game.backdrop} alt="" /><p>{t(uninstall ? 'uninstallHelp' : s.operationsMode === 'native' ? 'nativeManageHelp' : 'manageHelp')}</p>{!uninstall && GameDetails && <GameDetails game={game} />}<div className="actions">{uninstall ? <><Button onClick={() => setUninstall(false)}>{t('cancel')}</Button><Button className="danger" disabled={s.running.includes(manage)} onClick={async () => { if (await perform('uninstall', { gameId: manage })) { setManage(null); notify('uninstalledToast'); } }}>{t('uninstall')}</Button></> : <><Button icon="folder" onClick={() => openFolder(manage)}>{t('openFolder')}</Button>{offered.repair && <Button disabled={s.running.includes(manage) || !!s.operations.find(o => o.gameId === manage)} onClick={async () => { if (await perform('repair', { gameId: manage })) setManage(null); }}>{t('repair')}</Button>}{offered.uninstall && <Button className="danger" disabled={s.running.includes(manage) || !!s.operations.find(o => o.gameId === manage)} onClick={() => setUninstall(true)}>{t('uninstall')}</Button>}</>}</div></Modal>}
  </>;
}
export function LauncherApp<S extends LibrarySnapshot>({ config }: { config: LauncherConfig<S> }) { return <LauncherProvider config={config}><Client /></LauncherProvider>; }
