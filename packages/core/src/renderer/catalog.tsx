import type { ReactNode } from 'react';
import { Button, Icon, Progress } from './components.js';

/** Something the person can do with a game right now. */
export interface Action {
  id: string;
  label: string;
  icon?: string;
  primary?: boolean;
  danger?: boolean;
  disabled?: boolean;
  /** Why it is unavailable, or what it will do. */
  title?: string;
  onSelect: () => void;
}

/** One line about where a game stands, in the application's own words. */
export interface GameState {
  text: string;
  tone?: 'ready' | 'running' | 'warning' | 'idle';
  icon?: string;
}

/** Work in flight: a preparation, a download, an installation. */
export interface GameProgress {
  label: string;
  /** Per cent, or nothing when the work cannot say. */
  value?: number;
  indeterminate?: boolean;
  detail?: string;
  measures?: string[];
  actions?: Action[];
  failed?: boolean;
}

/**
 * A game as the interface shows it. Every word has already been chosen and
 * translated by the application: this layer knows nothing about accounts,
 * discs, stores or servers.
 */
export interface CatalogGame {
  id: string;
  name: string;
  displayTitle?: string;
  series?: string;
  edition?: string;
  description?: string;
  cover?: string;
  backdrop?: string;
  badge?: string;
  state: GameState;
  actions: Action[];
  progress?: GameProgress;
  facts?: { term: string; value: ReactNode }[];
  /** Anything else this application wants on the card and the page. */
  extra?: ReactNode;
}

export function Actions({ actions }: { actions: Action[] }) {
  if (!actions.length) return null;
  return (
    <div className="actions">
      {actions.map(action => (
        <Button key={action.id} icon={action.icon} primary={action.primary} title={action.title}
          className={action.danger ? 'danger' : ''} disabled={action.disabled}
          data-action={action.id} onClick={action.onSelect}>{action.label}</Button>
      ))}
    </div>
  );
}

export function GameTitle({ game, heading = false }: { game: CatalogGame; heading?: boolean }) {
  const Tag = heading ? 'h1' : 'h2';
  return (
    <>
      {game.series && <span className="game-series">{game.series}</span>}
      <Tag className="game-title" aria-label={game.name}>
        {game.displayTitle ?? game.name}
        {game.edition && <> <small className="edition">{game.edition}</small></>}
      </Tag>
    </>
  );
}

export function State({ state }: { state: GameState }) {
  const tone = state.tone ?? 'idle';
  return (
    <span className={`status ${tone === 'ready' || tone === 'running' ? 'installed' : ''} ${tone === 'warning' ? 'warning' : ''}`}>
      <Icon name={state.icon ?? (tone === 'running' ? 'play' : tone === 'ready' ? 'check' : tone === 'warning' ? 'warning' : 'disc')} />
      {state.text}
    </span>
  );
}

export function Work({ progress }: { progress: GameProgress }) {
  return (
    <div className={`progress-group ${progress.failed ? 'failed' : ''}`}>
      <div className="metrics"><span>{progress.label}</span>
        <span>{progress.failed || progress.indeterminate || progress.value === undefined ? '' : `${Math.floor(progress.value)}%`}</span>
      </div>
      {!progress.failed && <Progress value={progress.value} indeterminate={progress.indeterminate} label={progress.label} />}
      {!!progress.measures?.length && <div className="metrics">{progress.measures.map(measure => <span key={measure}>{measure}</span>)}</div>}
      {progress.detail && <small>{progress.detail}</small>}
      {progress.actions && <Actions actions={progress.actions} />}
    </div>
  );
}

export function GameCard({ game, featured, onPreview, onOpen, openLabel }: {
  game: CatalogGame; featured?: boolean; onPreview?: (id: string) => void; onOpen?: (id: string) => void; openLabel: string;
}) {
  return (
    <article className={`game-card ${featured ? 'featured' : ''}`} data-game={game.id}
      onPointerMove={() => onPreview?.(game.id)} onFocus={() => onPreview?.(game.id)}>
      {onOpen
        ? <button className="cover-button" onClick={() => onOpen(game.id)} aria-label={`${openLabel} ${game.name}`}>
            <img src={game.cover} alt={game.name} />
          </button>
        : <div className="cover-button"><img src={game.cover} alt={game.name} /></div>}
      <div className="card-body">
        <h3>{game.displayTitle ?? game.name}</h3>
        <div className="card-status">
          <State state={game.state} />
          <div className="card-bottom"><Actions actions={game.actions.filter(action => action.primary)} /></div>
        </div>
        {game.progress && <Work progress={game.progress} />}
        {game.extra}
      </div>
    </article>
  );
}

export function GameGrid({ games, featured, onPreview, onOpen, openLabel, list, empty }: {
  games: CatalogGame[]; featured?: string; onPreview?: (id: string) => void; onOpen?: (id: string) => void;
  openLabel: string; list?: boolean; empty?: ReactNode;
}) {
  if (!games.length) return <>{empty}</>;
  return (
    <div className={`game-grid ${list ? 'list-mode' : ''}`}>
      {games.map(game => (
        <GameCard key={game.id} game={game} featured={featured === game.id}
          onPreview={onPreview} onOpen={onOpen} openLabel={openLabel} />
      ))}
    </div>
  );
}

/** The art of every game, with the current one showing through. */
export function Backdrops({ games, active }: { games: CatalogGame[]; active?: string }) {
  return (
    <div className="scene-backdrop" aria-hidden="true">
      {games.filter(game => game.backdrop).map(game => (
        <div key={game.id} className={`scene-layer ${game.id === active ? 'active' : ''}`}
          data-backdrop={game.id} style={{ backgroundImage: `url('${game.backdrop}')` }} />
      ))}
    </div>
  );
}

export function Hero({ game, eyebrow }: { game: CatalogGame; eyebrow?: string }) {
  return (
    <section className="hero" data-featured={game.id}>
      <div className="hero-content" key={game.id}>
        {eyebrow && <span className="eyebrow">{eyebrow}</span>}
        <GameTitle game={game} />
        <State state={game.state} />
        <Actions actions={game.actions} />
      </div>
    </section>
  );
}

export function Empty({ icon = 'grid', title, help, actions }: { icon?: string; title: string; help?: string; actions?: Action[] }) {
  return (
    <div className="empty">
      <Icon name={icon} />
      <h2>{title}</h2>
      {help && <p>{help}</p>}
      {actions && <Actions actions={actions} />}
    </div>
  );
}

/** One game on its own page: what it is, what it needs and what else is here. */
export function GameProfile({ game, back, related, onOpen, labels }: {
  game: CatalogGame; back: Action; related?: CatalogGame[]; onOpen?: (id: string) => void;
  labels: { eyebrow: string; details: string; otherGames: string };
}) {
  return (
    <section className="game-profile detail-layout" data-game-profile={game.id}>
      <div className="profile-breadcrumb"><Actions actions={[back]} />{game.edition && <span>{game.edition}</span>}</div>
      <header className="profile-hero">
        <div className="profile-heading">
          <span className="eyebrow">{labels.eyebrow}</span>
          <GameTitle game={game} heading />
          <div className="profile-status"><State state={game.state} /></div>
          <Actions actions={game.actions} />
        </div>
      </header>
      <div className="profile-lower">
        <aside className="profile-poster"><img className="detail-cover" src={game.cover} alt={game.name} /></aside>
        <div className="profile-information">
          {game.description && <section className="profile-description"><p>{game.description}</p></section>}
          {game.progress && <section className="profile-operation"><Work progress={game.progress} /></section>}
          {game.extra}
          {!!game.facts?.length && (
            <dl className="profile-specs">
              {game.facts.map(fact => <div key={fact.term}><dt>{fact.term}</dt><dd>{fact.value}</dd></div>)}
            </dl>
          )}
        </div>
        {!!related?.length && (
          <aside className="profile-related">
            <h2>{labels.otherGames}</h2>
            {related.map(other => (
              <button key={other.id} className="profile-related-game" onClick={() => onOpen?.(other.id)}>
                <img src={other.cover} alt="" />
                <span><strong>{other.displayTitle ?? other.name}</strong><State state={other.state} /></span>
                <Icon name="back" />
              </button>
            ))}
          </aside>
        )}
      </div>
    </section>
  );
}
