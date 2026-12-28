import { Button, Icon, Progress } from '@retroprism/launcher-core/renderer';
import type { Game, Locale } from '../shared/contracts';
import { LauncherProvider, useLauncher } from './state';

/** A translated name when this launcher knows the game, the runtime's own words otherwise. */
function named(t: (key: string) => string, key: string, fallback: string) {
  const text = t(key);
  return text === key ? fallback : text;
}

function WindowBar() {
  const { perform, t } = useLauncher();
  return (
    <div className="window-bar">
      <span className="window-drag" />
      <div className="window-actions">
        {(['minimize', 'maximize', 'close'] as const).map(action => (
          <button key={action} aria-label={t('window_' + action)} onClick={() => void perform('window', { action })}>
            <Icon name={action} />
          </button>
        ))}
      </div>
    </div>
  );
}

function State({ game }: { game: Game }) {
  const { t } = useLauncher();
  if (game.running) return <p className="state running"><Icon name="play" />{t('running')}</p>;
  if (game.status.missing.length) return <p className="state missing"><Icon name="warning" />{t('missing', { names: game.status.missing.join(', ') })}</p>;
  if (game.lastExit) return <p className="state missing"><Icon name="warning" />{t('endedBadly', { code: game.lastExit })}</p>;
  if (game.status.installed) {
    return <p className="state ready"><Icon name="check" />{t('ready')}{game.status.saves ? ` · ${t('saves', { count: game.status.saves })}` : ''}</p>;
  }
  return <p className="state"><Icon name="disc" />{t('notPrepared')}</p>;
}

function Preparation({ game }: { game: Game }) {
  const { perform, t } = useLauncher();
  const operation = game.operation!;
  const refused = !!operation.error;
  return (
    <div className={`operation ${refused ? 'refused' : ''}`}>
      <div className="line">
        <span>{refused ? t('error_' + operation.error) : t('stage_' + operation.stage)}</span>
        <span>{refused ? '' : `${Math.floor(operation.progress)}%`}</span>
      </div>
      {!refused && <Progress value={operation.progress} label={t('progressLabel')} />}
      {operation.detail && <small>{operation.detail}</small>}
      <div className="actions">
        <Button onClick={() => void perform('cancel', { gameId: game.id })}>{t(refused ? 'dismiss' : 'cancel')}</Button>
      </div>
    </div>
  );
}

function Disc({ game }: { game: Game }) {
  const { perform, t } = useLauncher();
  const busy = !!game.operation || game.running;
  return (
    <div className="disc">
      <Icon name="disc" />
      {game.discPath
        ? <><span>{t('discChosen')}</span><strong>{game.discPath}</strong></>
        : <span>{named(t, `disc_${game.id}`, game.disc.hint)}</span>}
      <Button className="link" disabled={busy} onClick={() => void perform('chooseDisc', { gameId: game.id })}>
        {game.discPath ? t('changeDisc') : t('chooseDisc')}
      </Button>
      {game.discPath && <Button className="link" disabled={busy} onClick={() => void perform('forgetDisc', { gameId: game.id })}>{t('forgetDisc')}</Button>}
    </div>
  );
}

function GameCard({ game }: { game: Game }) {
  const { snapshot, perform, t } = useLauncher();
  const games = snapshot?.games ?? [];
  const busy = !!game.operation || game.running;
  const prepared = game.status.installed;
  return (
    <article className="game" data-game={game.id}>
      <div className="game-art" data-art={game.id} />
      <div className="game-body">
        <div className="game-title">
          <h2>{game.name}</h2>
          <small>{t('edition', { edition: game.edition })}</small>
          {game.experimental && <span className="badge">{t('experimental')}</span>}
        </div>
        <State game={game} />
        {game.operation ? <Preparation game={game} /> : <Disc game={game} />}
        {!!game.options.length && (
          <div className="options">
            <span>{t('options')}</span>
            {game.options.map(option => {
              const other = option.requires ? games.find(item => item.id === option.requires) : undefined;
              const blocked = !!option.requires && !other?.status.installed;
              return (
                <label key={option.id} title={blocked ? t('needsOther', { game: other?.name ?? option.requires! }) : option.summary}>
                  <input type="checkbox" checked={option.enabled} disabled={busy || blocked}
                    onChange={event => void perform('option', { gameId: game.id, option: option.id, enabled: event.target.checked })} />
                  {named(t, `option_${option.id}`, option.id)}
                </label>
              );
            })}
          </div>
        )}
        <div className="actions">
          {prepared ? (
            <>
              <Button primary icon="play" disabled={busy} onClick={() => void perform('play', { gameId: game.id })}>{t('play')}</Button>
              {game.viewer && <Button icon="cube" disabled={busy} onClick={() => void perform('view', { gameId: game.id })}>{t('viewer')}</Button>}
              {game.status.update.available && (
                <Button icon="download" disabled={busy} title={t('update_' + (game.status.update.reason ?? 'general'))}
                  onClick={() => void perform('prepare', { gameId: game.id })}>{t('update')}</Button>
              )}
              {game.running && <Button className="danger" onClick={() => void perform('stop', { gameId: game.id })}>{t('stop')}</Button>}
            </>
          ) : (
            <Button primary icon="download" disabled={busy || !game.discPath}
              onClick={() => void perform('prepare', { gameId: game.id })}>{t('prepare')}</Button>
          )}
        </div>
      </div>
    </article>
  );
}

function Library() {
  const { snapshot, perform, t, error, message } = useLauncher();
  if (!snapshot) return <div className="loading-shell">RETROPRISM</div>;
  return (
    <>
      <WindowBar />
      <main className="page">
        <header className="page-head">
          <div className="brand">RETROPRISM<small>{t('tagline')}</small></div>
          <div className="head-tools">
            <label htmlFor="language">{t('language')}</label>
            <select id="language" value={snapshot.locale}
              onChange={event => void perform('settings', { locale: event.target.value as Locale })}>
              <option value="es-419">Español latinoamericano</option>
              <option value="en">English</option>
            </select>
          </div>
        </header>

        {!snapshot.runtime.ready && (
          <div className="notice">
            <div><strong>{t('runtimeMissing')}</strong><p>{t('runtimeMissingHelp')}</p></div>
            <Button onClick={() => void perform('refresh', {})}>{t('retry')}</Button>
          </div>
        )}
        {snapshot.storageError && <div className="notice"><div><strong>{t('storageError')}</strong></div></div>}

        <div className="folder-row">
          <Icon name="folder" />
          <span>{t('gamesFolder')}</span>
          <strong>{snapshot.home}</strong>
          <Button className="link" onClick={() => void perform('chooseHome', {})}>{t('change')}</Button>
        </div>

        <div className="games">
          {snapshot.games.map(game => <GameCard key={game.id} game={game} />)}
        </div>
      </main>
      {(error || message) && <div id="toast" role={error ? 'alert' : 'status'}>{t(error ?? message!)}</div>}
    </>
  );
}

export function App() {
  return <LauncherProvider><Library /></LauncherProvider>;
}
