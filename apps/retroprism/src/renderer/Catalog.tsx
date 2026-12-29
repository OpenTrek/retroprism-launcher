import { useEffect, useMemo, useState } from 'react';
import { bytes, Button, Icon, Progress, type PageProps } from '@retroprism/launcher-core/renderer';
import type { CatalogGame } from '../shared/contracts';
import { useLauncher } from './state';

function Entry({ game: g, detail }: { game: CatalogGame; detail: PageProps['detail'] }) {
  const { snapshot: s, perform, t } = useLauncher();
  const work = s!.catalog.work[g.id], failure = s!.catalog.failures[g.id];
  const here = s!.games.some(item => item.id === g.id);
  const occupied = s!.running.includes(g.id) || s!.operations.some(o => o.gameId === g.id && o.stage !== 'error');
  const state = work ? t('catalog_' + work.stage) + (work.progress === undefined ? '' : ` · ${Math.floor(work.progress)}%`)
    : !g.usable && !here ? t('catalogNeedsNewer') : g.update ? t('catalogUpdate', { version: g.version }) : here ? t('catalogHere') : bytes(g.size, s!.locale);
  return <article className="catalog-entry" data-catalog-game={g.id} data-state={work ? work.stage : here ? g.update ? 'update' : 'here' : 'absent'}>
    <img src={g.cover} alt="" loading="lazy" decoding="async" />
    <div className="catalog-text">
      {g.series && <span className="game-series">{g.series}</span>}
      <h3>{g.name} <small className="edition">{g.edition}</small></h3>
      {g.about && <p>{g.about}</p>}
      <span className={`status ${here && !work ? 'installed' : ''}`}><Icon name={here && !work && !g.update ? 'check' : 'download'} />{state}{g.experimental && <em>{t('experimental')}</em>}</span>
      {work && <Progress value={work.progress ?? 0} />}
      {failure && <p className="error-message" role="alert">{t('error_' + failure)}</p>}
    </div>
    <div className="actions">
      {work ? work.stage !== 'remove' && <Button data-action="cancel-add" onClick={() => void perform('cancelAdd', { gameId: g.id })}>{t('cancel')}</Button> : <>
        {(!here || g.update) && <Button primary={!here} icon="download" data-action="add" disabled={!g.usable || occupied || s!.catalog.refreshing} onClick={() => void perform('addGame', { gameId: g.id })}>{t(here ? 'catalogBringUp' : 'catalogAdd')}</Button>}
        {here && <Button icon="details" data-action="open" onClick={() => detail(g.id)}>{t('catalogOpen')}</Button>}
        {here && g.source === 'downloaded' && <Button data-action="remove" title={t('catalogRemoveHelp')} disabled={occupied || s!.catalog.refreshing} onClick={() => void perform('removeGame', { gameId: g.id })}>{t('catalogRemove')}</Button>}
      </>}
    </div>
  </article>;
}

/** The games that can be added. Nothing here uses the network until someone presses a button. */
export function CatalogPage({ detail }: PageProps) {
  const { snapshot: s, perform, t } = useLauncher();
  const { revision, refreshed, refreshing, error, work } = s!.catalog;
  // The list can be long, so it is asked for when it changes and never travels with the state.
  const [games, setGames] = useState<CatalogGame[] | null>(null), [query, setQuery] = useState('');
  useEffect(() => {
    let live = true;
    void window.retroprism.invoke<CatalogGame[]>('catalog', {}).then(reply => { if (live && reply.ok) setGames(reply.value); });
    return () => { live = false; };
  }, [revision, s!.locale]);
  const found = useMemo(() => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    return (games ?? []).filter(g => { const text = [g.name, g.series, g.edition].join(' ').toLowerCase(); return words.every(word => text.includes(word)); });
  }, [games, query]);
  const ask = <Button primary={!refreshed} icon="download" data-action="refresh-catalog" disabled={refreshing || !!Object.keys(work).length || !s!.runtime.ready} onClick={() => void perform('refreshCatalog', {})}>{t(refreshing ? 'catalogRefreshing' : refreshed ? 'catalogRefresh' : 'catalogLook')}</Button>;
  if (!games) return null;
  return <section className="catalog">
    <header className="heading"><div><h1>{t('catalog')}</h1><p>{t('catalogIntro')}</p></div>{!!refreshed && ask}</header>
    {error && <div className="notice" role="alert"><div><strong>{t('catalogFailed')}</strong><p>{t('error_' + error)}</p></div></div>}
    {refreshed ? <>
      <div className="catalog-tools"><div className="search"><Icon name="search" /><input id="catalog-search" aria-label={t('catalogSearch')} placeholder={t('catalogSearch')} value={query} onChange={e => setQuery(e.target.value)} /></div>
        <span className="muted">{t('catalogRefreshed', { date: new Intl.DateTimeFormat(s!.locale, { dateStyle: 'medium', timeStyle: 'short' }).format(refreshed * 1000) })}</span></div>
      {found.length ? <div className="catalog-list">{found.map(g => <Entry key={g.id} game={g} detail={detail} />)}</div>
        : <div className="empty"><Icon name="search" /><h2>{t(query ? 'noResults' : 'catalogEmpty')}</h2></div>}
    </> : <div className="empty"><Icon name="grid" /><h2>{t('catalogNever')}</h2><p>{t('catalogPrivacy')}</p><div className="actions">{ask}</div></div>}
    {!!refreshed && <section className="panel downloads-note"><div className="info-line"><Icon name="info" /><p>{t('catalogPrivacy')}</p></div></section>}
  </section>;
}
