import { randomUUID } from 'node:crypto';
import { constants, closeSync, fstatSync, lstatSync, mkdirSync, openSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync, fsyncSync } from 'node:fs';
import { join } from 'node:path';
import { canonicalJson } from '../shared/canonical-json.js';

export class LocalPersistenceError extends Error {
  constructor(readonly code: 'CORRUPT' | 'UNAVAILABLE', message: string) { super(message); }
}

/** What a document must do with a value before it is stored or after it is read. */
export interface DocumentShape<T> { parse(value: unknown): T; }

/**
 * A small file the main process owns: a fixed name, a bounded size, a shape that
 * must still parse, and replacement in one step. A renderer never names one.
 */
export class LocalDocument<T> {
  readonly path: string;
  private corrupt = false;

  constructor(root: string, name: string, private readonly shape: DocumentShape<T>, private readonly maximumBytes = 1024 * 1024) {
    if (!/^[a-z0-9][a-z0-9.-]{0,127}$/.test(name)) throw new LocalPersistenceError('UNAVAILABLE', 'Invalid managed document name');
    mkdirSync(root, { recursive: true, mode: 0o700 });
    const info = lstatSync(root);
    if (!info.isDirectory() || info.isSymbolicLink()) throw new LocalPersistenceError('UNAVAILABLE', 'Invalid local state directory');
    this.path = join(realpathSync(root), name);
  }

  read(): T | undefined {
    try {
      let info;
      try { info = lstatSync(this.path); }
      catch (error) { if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined; throw error; }
      if (!info.isFile() || info.isSymbolicLink() || info.nlink !== 1 || info.size > this.maximumBytes) throw new Error();
      const descriptor = openSync(this.path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
      try {
        if (fstatSync(descriptor).size > this.maximumBytes) throw new Error();
        const bytes = readFileSync(descriptor);
        if (bytes.length > this.maximumBytes) throw new Error();
        return this.shape.parse(JSON.parse(bytes.toString('utf8')));
      } finally { closeSync(descriptor); }
    } catch {
      this.corrupt = true;
      throw new LocalPersistenceError('CORRUPT', 'Local state cannot be read; the original document was kept');
    }
  }

  write(value: T) {
    if (this.corrupt) throw new LocalPersistenceError('CORRUPT', 'Refusing to overwrite corrupt local state');
    const data = canonicalJson(this.shape.parse(value));
    if (Buffer.byteLength(data) > this.maximumBytes) throw new LocalPersistenceError('UNAVAILABLE', 'Local state exceeds the supported size');
    // Look at what is there first, so a foreign shape or a link is never replaced.
    this.read();
    const temporary = `${this.path}.${randomUUID()}.tmp`;
    try {
      const descriptor = openSync(temporary, 'wx', 0o600);
      try { writeFileSync(descriptor, data); fsyncSync(descriptor); } finally { closeSync(descriptor); }
      renameSync(temporary, this.path);
    } catch { throw new LocalPersistenceError('UNAVAILABLE', 'Local state could not be persisted'); }
    finally { rmSync(temporary, { force: true }); }
  }

  remove() {
    let info;
    try { info = lstatSync(this.path); }
    catch (error) { if ((error as NodeJS.ErrnoException).code === 'ENOENT') return; throw error; }
    if (!info.isFile() || info.isSymbolicLink() || info.nlink !== 1) throw new LocalPersistenceError('CORRUPT', 'Refusing an unsafe removal');
    rmSync(this.path);
  }
}
