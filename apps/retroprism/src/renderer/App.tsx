import { Button, Icon, LauncherApp, type Game, type LauncherConfig } from '@retroprism/launcher-core/renderer';
import type { Snapshot } from '../shared/contracts';
import { version } from '../../package.json';
import es from './locales/es-419.json';
import en from './locales/en.json';
import { Loader, Logo } from './Brand';
import { useLauncher } from './state';

/** A translated name when this launcher knows it, the runtime's own words otherwise. */
function useNamed() { const { t } = useLauncher(); return (key: string, fallback: string) => { const text = t(key); return text === key ? fallback : text; }; }

/** What a prepared game offers besides playing. */
function GameActions({ game }: { game: Game }) {
  const { snapshot: s, perform, t } = useLauncher();
  const details = s!.details[game.id], busy = s!.operations.some(o => o.gameId === game.id);
  if (!details?.status.installed) return null;
  if (s!.running.includes(game.id)) return <Button className="danger" data-action="stop" onClick={() => void perform('stop', { gameId: game.id })}>{t('stop')}</Button>;
  return <>
    {details.viewer && <Button icon="details" data-action="view" disabled={busy} onClick={() => void perform('view', { gameId: game.id })}>{t('viewer')}</Button>}
    {details.status.update.available && <Button icon="download" data-action="update" disabled={busy} onClick={() => void perform('repair', { gameId: game.id })}>{t('buildHd')}</Button>}
  </>;
}

/** The disc a game comes from, and how it starts. */
function GameDetails({ game }: { game: Game }) {
  const { snapshot: s, perform, t } = useLauncher(), named = useNamed();
  const details = s!.details[game.id];
  if (!details) return null;
  const busy = s!.running.includes(game.id) || s!.operations.some(o => o.gameId === game.id && o.stage !== 'error');
  return <section className="disc-details">
    {!!details.lastExit && <p className="warn"><Icon name="info" />{t('endedBadly', { code: details.lastExit })}</p>}
    {!!details.status.missing.length && <p className="warn"><Icon name="info" />{t('missing', { names: details.status.missing.join(', ') })}</p>}
    <div className="setting-row"><div><h3>{t('disc')}</h3>{details.discPath ? <strong className="installation-path">{details.discPath}</strong> : <p>{named('disc_' + game.id, details.disc.hint)}</p>}</div>
      <Button icon="folder" data-action="disc" disabled={busy} onClick={() => void perform('chooseDisc', { gameId: game.id })}>{t(details.discPath ? 'change' : 'chooseDisc')}</Button></div>
    {!!details.options.length && <div className="disc-options"><h3>{t('options')}</h3>{details.options.map(option => {
      const other = option.requires, blocked = !!other && !s!.details[other]?.status.installed;
      return <label key={option.id} className="checkbox"><input type="checkbox" checked={option.enabled} disabled={busy || blocked} onChange={e => void perform('option', { gameId: game.id, option: option.id, enabled: e.target.checked })} />
        <span><strong>{named('option_' + option.id, option.id)}</strong><small>{blocked ? t('needsOther', { game: s!.games.find(g => g.id === other)?.name ?? other! }) : named(`option_${option.id}_help`, option.summary)}</small></span></label>;
    })}</div>}
  </section>;
}

const config: LauncherConfig<Snapshot> = {
  productName: 'RetroPrism', version, texts: { 'es-419': es, en }, bridge: () => window.retroprism,
  Logo, Loader, GameActions, GameDetails, manage: { repair: true, uninstall: false },
};
export function App() { return <LauncherApp config={config} />; }
