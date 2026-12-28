import { useEffect, useMemo, useState } from 'react';
import {
  Backdrops, Button, Empty, GameGrid, GameProfile, Hero, Icon, Shell, TopBar, WindowBar,
  type Action, type CatalogGame,
} from '@retroprism/launcher-core/renderer';
import type { Game, Locale } from '../shared/contracts';
import { LauncherProvider, useLauncher } from './state';

type Screen = 'library' | 'game' | 'settings';
type Translate = (key: string, parameters?: Record<string, string | number>) => string;

/** A translated name when this launcher knows the game, the runtime's own words otherwise. */
function named(t: Translate, key: string, fallback: string) {
  const text = t(key);
  return text === key ? fallback : text;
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
      {game.discPath && !busy && (
        <Button className="link" onClick={() => void perform('forgetDisc', { gameId: game.id })}>{t('forgetDisc')}</Button>
      )}
    </div>
  );
}

function Options({ game }: { game: Game }) {
  const { snapshot, perform, t } = useLauncher();
  if (!game.options.length) return null;
  const busy = !!game.operation || game.running;
  return (
    <div className="options">
      <span>{t('options')}</span>
      {game.options.map(option => {
        const other = option.requires ? snapshot?.games.find(item => item.id === option.requires) : undefined;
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
  );
}

/** Every game the runtime offers, said in this launcher's own words. */
function useCatalog(): CatalogGame[] {
  const { snapshot, perform, t } = useLauncher();
  return useMemo(() => (snapshot?.games ?? []).map(game => {
    const busy = !!game.operation || game.running;
    const action = (id: string, label: string, rest: Partial<Action> = {}): Action =>
      ({ id, label, onSelect: () => void perform(id as never, { gameId: game.id } as never), ...rest });

    const actions: Action[] = [];
    if (game.running) {
      actions.push(action('stop', t('stop'), { primary: true, danger: true, icon: 'close' }));
      actions.push(action('play', t('play'), { icon: 'play', disabled: true }));
    } else if (game.status.installed) {
      actions.push(action('play', t('play'), { primary: true, icon: 'play', disabled: busy }));
      if (game.viewer) actions.push(action('view', t('viewer'), { icon: 'cube', disabled: busy }));
      if (game.status.update.available) {
        actions.push(action('prepare', t('update'), {
          icon: 'download', disabled: busy, title: t('update_' + (game.status.update.reason ?? 'general')),
        }));
      }
    } else {
      actions.push(action('prepare', t('prepare'), {
        primary: true, icon: 'download', disabled: busy || !game.discPath,
        title: game.discPath ? undefined : t('noDisc'),
      }));
    }

    const state = game.running ? { text: t('running'), tone: 'running' as const }
      : game.lastExit ? { text: t('endedBadly', { code: game.lastExit }), tone: 'warning' as const }
      : game.status.missing.length ? { text: t('missing', { names: game.status.missing.join(', ') }), tone: 'warning' as const }
      : game.status.installed ? { text: t('ready'), tone: 'ready' as const }
      : { text: t('notPrepared'), tone: 'idle' as const };

    const progress = game.operation && {
      label: game.operation.error ? t('error_' + game.operation.error) : t('stage_' + game.operation.stage),
      value: game.operation.progress,
      detail: game.operation.error ? game.operation.detail : game.operation.note,
      failed: !!game.operation.error,
      actions: [action('cancel', t(game.operation.error ? 'dismiss' : 'cancel'))],
    };

    return {
      id: game.id, name: game.name, edition: game.edition,
      cover: `/art/${game.id}-cover.webp`, backdrop: `/art/${game.id}.webp`,
      badge: game.experimental ? t('experimental') : undefined,
      description: named(t, `about_${game.id}`, ''),
      state, actions, progress,
      facts: [
        { term: t('edition_label'), value: game.edition },
        { term: t('savedGames'), value: game.status.installed ? String(game.status.saves) : '—' },
        { term: t('needs'), value: game.status.missing.length ? game.status.missing.join(', ') : t('nothingMissing') },
      ],
      extra: <><Disc game={game} /><Options game={game} /></>,
    } satisfies CatalogGame;
  }), [snapshot, t]);
}

function LibraryScreen({ featured, preview, open }: { featured?: string; preview: (id: string) => void; open: (id: string) => void }) {
  const { snapshot, perform, t } = useLauncher();
  const catalog = useCatalog();
  const shown = catalog.find(game => game.id === featured) ?? catalog[0];
  const working = snapshot?.games.find(game => game.operation);
  return (
    <>
      {shown && <Hero game={shown} eyebrow={t('yourGames')} />}
      <div className="library-layout">
        <section className="library-section">
          <div className="section-head"><h2>{t('games')}</h2></div>
          <GameGrid games={catalog} featured={featured} onPreview={preview} onOpen={open} openLabel={t('viewGame')}
            empty={<Empty title={t('noGames')} help={t('noGamesHelp')} />} />
        </section>
        <aside className="activity">
          <section className="panel">
            <h3>{working ? t('preparing') : t('nothingRunning')}</h3>
            <p>{working ? working.name : t('nothingRunningHelp')}</p>
          </section>
          <section className="panel">
            <h3>{t('gamesFolder')}</h3>
            <div className="info-line"><Icon name="folder" /><p>{snapshot?.home}</p></div>
            <div className="actions"><Button onClick={() => void perform('chooseHome', {})}>{t('change')}</Button></div>
          </section>
        </aside>
      </div>
    </>
  );
}

function SettingsScreen() {
  const { snapshot, perform, t } = useLauncher();
  if (!snapshot) return null;
  return (
    <div className="settings-container">
      <header className="heading"><h1>{t('settings')}</h1></header>
      <section className="panel">
        <h3>{t('language')}</h3>
        <div className="field">
          <select id="language" aria-label={t('language')} value={snapshot.locale}
            onChange={event => void perform('settings', { locale: event.target.value as Locale })}>
            <option value="es-419">Español latinoamericano</option>
            <option value="en">English</option>
          </select>
        </div>
      </section>
      <section className="panel">
        <h3>{t('gamesFolder')}</h3>
        <div className="setting-row">
          <div><p>{t('gamesFolderHelp')}</p><strong>{snapshot.home}</strong></div>
          <Button icon="folder" onClick={() => void perform('chooseHome', {})}>{t('change')}</Button>
        </div>
      </section>
      <section className="panel">
        <h3>{t('runtime')}</h3>
        <div className="info-line">
          <Icon name={snapshot.runtime.ready ? 'check' : 'warning'} />
          <p>{snapshot.runtime.ready ? snapshot.runtime.path : t('runtimeMissingHelp')}</p>
        </div>
        <div className="actions"><Button onClick={() => void perform('refresh', {})}>{t('retry')}</Button></div>
      </section>
    </div>
  );
}

function Client() {
  const { snapshot, perform, t, error, message } = useLauncher();
  const catalog = useCatalog();
  const [screen, setScreen] = useState<Screen>('library');
  const [featured, setFeatured] = useState<string | undefined>();
  const [selected, setSelected] = useState<string | undefined>();

  useEffect(() => {
    if (snapshot) document.documentElement.lang = snapshot.locale;
  }, [snapshot?.locale]);
  useEffect(() => {
    if (!featured && catalog.length) setFeatured(catalog[0].id);
  }, [catalog, featured]);

  if (!snapshot) return <div className="loading-shell">RETROPRISM</div>;
  const open = (id: string) => { setSelected(id); setFeatured(id); setScreen('game'); window.scrollTo({ top: 0 }); };
  const game = catalog.find(item => item.id === selected);
  const backdrop = screen === 'game' ? selected : featured;

  return (
    <>
      <WindowBar labels={{ minimize: t('window_minimize'), maximize: t('window_maximize'), close: t('window_close') }}
        onSelect={action => void perform('window', { action })} />
      <Shell screen={screen} featured={backdrop} cinematic={screen === 'library'}
        backdrops={<Backdrops games={catalog} active={backdrop} />}
        bar={
          <TopBar brand="RETROPRISM" navigationLabel={t('mainNavigation')}
            tabs={[{ id: 'library', label: t('library') }, { id: 'settings', label: t('settings') }]}
            active={screen === 'game' ? 'library' : screen}
            onBrand={() => setScreen('library')}
            onSelect={id => setScreen(id as Screen)} />
        }>
        {!snapshot.runtime.ready && (
          <div className="notice">
            <div><strong>{t('runtimeMissing')}</strong><p>{t('runtimeMissingHelp')}</p></div>
            <Button onClick={() => void perform('refresh', {})}>{t('retry')}</Button>
          </div>
        )}
        {snapshot.storageError && <div className="notice"><div><strong>{t('storageError')}</strong></div></div>}
        {screen === 'library' && <LibraryScreen featured={featured} preview={setFeatured} open={open} />}
        {screen === 'game' && game && (
          <GameProfile game={game} onOpen={open}
            related={catalog.filter(other => other.id !== game.id)}
            back={{ id: 'back', label: t('backLibrary'), icon: 'back', onSelect: () => setScreen('library') }}
            labels={{ eyebrow: t('library'), details: t('details'), otherGames: t('otherGames') }} />
        )}
        {screen === 'settings' && <SettingsScreen />}
      </Shell>
      {(error || message) && <div id="toast" className="visible" role={error ? 'alert' : 'status'}>{t(error ?? message!)}</div>}
    </>
  );
}

export function App() {
  return <LauncherProvider><Client /></LauncherProvider>;
}
