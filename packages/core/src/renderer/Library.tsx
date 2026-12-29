import { Button, GameTitle, Icon, Metrics, OperationActions, PrimaryAction, Progress, Status } from './components.js';
import { useLauncher } from './state.js';
import type { Game, GameId } from './contracts.js';

interface CardProps { game: Game; featured: GameId; preview: (id: GameId) => void; detail: (id: GameId) => void; manage: (id: GameId) => void; }
export function GameCard({ game: g, featured, preview, detail, manage }: CardProps) {
  const { snapshot: s, t } = useLauncher(); const o = s!.operations.find(o => o.gameId === g.id);
  return <article className={`game-card ${featured === g.id ? 'featured' : ''}`} data-game={g.id} onPointerMove={() => preview(g.id)} onFocus={() => preview(g.id)}><button className="cover-button" onClick={() => detail(g.id)} aria-label={t('viewGame') + ' ' + g.name}><img src={g.cover} alt={g.name} /></button><div className="card-body"><h3>{g.name}</h3><div className="card-status"><Status id={g.id} /><div className="card-bottom"><PrimaryAction game={g} />{s!.installations.some(i => i.gameId === g.id) && <Button className="square" icon="more" aria-label={t('manage') + ' ' + g.name} onClick={() => manage(g.id)} />}</div></div>{o && <Progress operation={o} />}</div></article>;
}
export function Library({ featured, preview, detail, manage, query, filter, setFilter, view, setView, clearQuery, downloads }: {
  featured: GameId; preview: (id: GameId) => void; detail: (id: GameId) => void; manage: (id: GameId) => void; query: string;
  filter: string; setFilter: (f: string) => void; view: string; setView: (v: string) => void; clearQuery: () => void; downloads: () => void;
}) {
  const { snapshot: s, t, config: { GameActions } } = useLauncher(); if (!s) return null;
  const g = s.games.find(g => g.id === featured) ?? s.games[0];
  const assigned = s.games.filter(g => g.name.toLowerCase().includes(query.toLowerCase()) && (filter !== 'installed' || s.installations.some(i => i.gameId === g.id)));
  const o = s.operations.find(o => o.stage !== 'paused') ?? s.operations[0];
  const activeGame = s.games.find(g => g.id === o?.gameId);
  return <>
    <div className="library-heading"><div className="view-switch"><Button className={`square ${view === 'grid' ? 'active' : ''}`} icon="grid" aria-label={t('gridView')} aria-pressed={view === 'grid'} onClick={() => setView('grid')} /><Button className={`square ${view === 'list' ? 'active' : ''}`} icon="list" aria-label={t('listView')} aria-pressed={view === 'list'} onClick={() => setView('list')} /></div></div>
    {g && <section className="hero" data-featured={g.id}><div className="hero-content" key={g.id}><span className="eyebrow">{t(s.installations.some(i => i.gameId === g.id) ? 'ready' : 'available')}</span><GameTitle game={g} /><div className="actions"><PrimaryAction game={g} /><Button icon="details" onClick={() => detail(g.id)}>{t('details')}</Button>{GameActions && <GameActions game={g} />}</div></div></section>}
    <div className="library-layout"><section className="library-section"><div className="section-head"><h2>{t('games')}</h2><div className="filters"><Button className={filter === 'all' ? 'active' : ''} aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>{t('all', { count: s.games.length })}</Button><Button className={filter === 'installed' ? 'active' : ''} aria-pressed={filter === 'installed'} onClick={() => setFilter('installed')}>{t('installedFilter', { count: s.installations.length })}</Button></div></div>
      {assigned.length ? <div className={`game-grid ${view === 'list' ? 'list-mode' : ''}`}>{assigned.map(game => <GameCard key={game.id} game={game} featured={featured} preview={preview} detail={detail} manage={manage} />)}</div> : <div className="empty"><Icon name="grid" /><h2>{t(s.games.length ? query ? 'noResults' : 'noInstalled' : 'emptyLibrary' + (s.emptyReason ? '_' + s.emptyReason : ''))}</h2><p>{t(s.games.length ? 'noResultsHelp' : 'emptyHelp' + (s.emptyReason ? '_' + s.emptyReason : ''))}</p>{!!query && <div className="actions"><Button onClick={clearQuery}>{t('clearSearch')}</Button></div>}</div>}
    </section><aside className="activity">
      <section className="panel"><h3>{t(o ? 'activeDownload' : 'noDownloads')}</h3>{o && activeGame ? <><div className="op-title"><img className="cover-thumb" src={activeGame.cover} alt="" /><div><h4>{activeGame.name}</h4><Status id={activeGame.id} /></div></div><Progress operation={o} /><Metrics operation={o} /><OperationActions operation={o} /></> : <p>{t('noDownloadsHelp')}</p>}<div className="actions"><Button icon="list" onClick={downloads}>{t('viewDownloads')}</Button></div></section>
      <section className="panel"><h3>{t('offlineAccess')}</h3><div className="info-line"><Icon name="wifi" /><p>{t('offlineUnlimited')}</p></div></section>
    </aside></div>
  </>;
}
export function GameProfile({ id, back, detail, manage }: { id: GameId; back: () => void; detail: (id: GameId) => void; manage: (id: GameId) => void }) {
  const { snapshot: s, t, openFolder, config: { GameActions, GameDetails } } = useLauncher(); const g = s!.games.find(g => g.id === id); if (!g) return <div className="empty"><h2>{t('error_NO_ACCESS')}</h2><Button onClick={back}>{t('backLibrary')}</Button></div>;
  const installed = s!.installations.find(i => i.gameId === id), o = s!.operations.find(o => o.gameId === id), running = s!.running.includes(id);
  return <section className="game-profile detail-layout" data-game-profile={id}>
    <div className="profile-breadcrumb"><Button icon="back" onClick={back}>{t('backLibrary')}</Button><span>{t('assignedLibrary')}</span></div>
    <header className="profile-hero"><div className="profile-heading"><span className="eyebrow">{t('library')}</span><GameTitle game={g} heading /><div className="profile-status"><Status id={id} /></div><div className="actions"><PrimaryAction game={g} />{installed && <Button icon="more" disabled={running} onClick={() => manage(id)}>{t('manage')}</Button>}{GameActions && <GameActions game={g} />}</div></div></header>
    <div className="profile-lower"><aside className="profile-poster"><img className="detail-cover" src={g.cover} alt={g.name} /><span>{t('assignedLibrary')}</span></aside><div className="profile-information">
      {(g.description || g.descriptionKey) && <section className="profile-description"><p>{g.description ?? t(g.descriptionKey!)}</p></section>}
      {o && <section className="profile-operation"><div className="profile-section-title"><h2>{t(o.stage === 'error' ? 'error_' + o.error : o.stage)}</h2><span>{!o.indeterminate && `${Math.floor(o.progress)}%`}</span></div><Progress operation={o} /><Metrics operation={o} />{o.type === 'update' && <p>{t(o.stage === 'waiting' ? 'waitHelp' : 'previousAvailable')}</p>}<OperationActions operation={o} /></section>}
      <section className="profile-installation"><div className="profile-section-title"><h2>{t('installation')}</h2>{installed && <Button icon="folder" onClick={() => openFolder(id)}>{t('openFolder')}</Button>}</div><p>{t(running ? 'closeBeforeManage' : installed ? 'installed' : 'available')}{installed && ` · v${installed.version}`}</p>{installed && <p className="installation-path">{installed.folder}</p>}</section>
      {GameDetails && <GameDetails game={g} />}
      <dl className="profile-specs"><div><dt>{t('compatibility')}</dt><dd>{g.platforms.join(' / ')} {s!.operationsMode !== 'native' && <small>({t('demoOnly')})</small>}</dd></div><div><dt>{t('requirements')}</dt><dd>{t(g.requirementsKey ?? 'pendingConfirm')}</dd></div></dl>
    </div><aside className="profile-related"><h2>{t('otherGames')}</h2>{s!.games.filter(g => g.id !== id).map(g => <button key={g.id} className="profile-related-game" onClick={() => detail(g.id)}><img src={g.cover} alt="" /><span><strong>{g.name}</strong><Status id={g.id} /></span><Icon name="back" /></button>)}</aside></div>
  </section>;
}
