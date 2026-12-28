import { useEffect, useRef, type ButtonHTMLAttributes, type ReactNode } from 'react';

const paths: Record<string, ReactNode> = {
  play: <path d="m8 5 11 7-11 7Z" />,
  download: <><path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5" /></>,
  pause: <><path d="M8 5v14M16 5v14" /></>,
  search: <><circle cx="10.5" cy="10.5" r="6.5" /><path d="m16 16 5 5" /></>,
  more: <><circle cx="5" cy="12" r="1" /><circle cx="12" cy="12" r="1" /><circle cx="19" cy="12" r="1" /></>,
  check: <><circle cx="12" cy="12" r="9" /><path d="m8 12 3 3 5-6" /></>,
  back: <path d="m14 6-6 6 6 6" />,
  folder: <path d="M3 6h7l2 3h9v11H3Z" />,
  disc: <><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="2.5" /></>,
  list: <><path d="M9 6h12M9 12h12M9 18h12M3 6h1M3 12h1M3 18h1" /></>,
  grid: <><rect x="3" y="3" width="7" height="7" /><rect x="14" y="3" width="7" height="7" /><rect x="3" y="14" width="7" height="7" /><rect x="14" y="14" width="7" height="7" /></>,
  details: <><rect x="5" y="3" width="14" height="18" rx="2" /><path d="M9 8h6M9 12h6M9 16h4" /></>,
  close: <path d="m6 6 12 12M6 18 18 6" />,
  minimize: <path d="M5 16h14" />,
  maximize: <rect x="5" y="5" width="14" height="14" />,
  info: <><circle cx="12" cy="12" r="9" /><path d="M12 11v6M12 7h.01" /></>,
  warning: <><path d="M12 4 2.5 20h19Z" /><path d="M12 10v4M12 17h.01" /></>,
  cube: <><path d="m12 3 8 4.5v9L12 21l-8-4.5v-9Z" /><path d="m4 7.5 8 4.5 8-4.5M12 12v9" /></>,
};

export function Icon({ name }: { name: string }) {
  return <svg viewBox="0 0 24 24" aria-hidden="true">{paths[name] ?? paths.info}</svg>;
}

export function Button({ children, icon, primary, className = '', ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { icon?: string; primary?: boolean }) {
  return <button type="button" className={`btn ${primary ? 'primary' : ''} ${className}`} {...rest}>{icon && <Icon name={icon} />}{children}</button>;
}

export function Progress({ value, indeterminate, label }: { value?: number; indeterminate?: boolean; label: string }) {
  const progress = value ?? 0;
  return (
    <span className={`progress-meter ${indeterminate ? 'indeterminate' : ''}`} role="progressbar" aria-label={label}
      aria-valuemin={0} aria-valuemax={100} aria-valuenow={indeterminate ? undefined : Math.round(progress)}>
      <span className="progress-fill" style={{ transform: `scaleX(${indeterminate ? 0.35 : progress / 100})` }} />
    </span>
  );
}

export function Modal({ title, children, close, closeLabel = 'Close' }: { title: string; children: ReactNode; close: () => void; closeLabel?: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { dialog.current?.showModal(); return () => dialog.current?.close(); }, []);
  return (
    <dialog ref={dialog} onCancel={event => { event.preventDefault(); close(); }}
      onClick={event => { if (event.target === dialog.current) close(); }}>
      <div className="dialog-top"><h2>{title}</h2><Button className="square" icon="close" aria-label={closeLabel} onClick={close} /></div>
      {children}
    </dialog>
  );
}

/** Sizes as people read them, in the reader's own language. */
export function bytes(count: number, locale: string) {
  const unit = count >= 1024 ** 3 ? 'GiB' : count >= 1024 ** 2 ? 'MiB' : count >= 1024 ? 'KiB' : 'B';
  const divisor = unit === 'GiB' ? 1024 ** 3 : unit === 'MiB' ? 1024 ** 2 : unit === 'KiB' ? 1024 : 1;
  return `${new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(count / divisor)} ${unit}`;
}
