import { describe, expect, it } from 'vitest';
import { compareCatalogs, createTranslator } from './i18n.js';

describe('translation', () => {
  const translate = createTranslator({ 'es-419': { hello: 'Hola {name}', only: 'Solo' }, en: { hello: 'Hello {name}' } }, 'es-419');

  it('fills in placeholders and keeps unknown ones visible', () => {
    expect(translate('en', 'hello', { name: 'Ada' })).toBe('Hello Ada');
    expect(translate('en', 'hello')).toBe('Hello {name}');
  });

  it('falls back to the first language and then to the key', () => {
    expect(translate('en', 'only')).toBe('Solo');
    expect(translate('de', 'hello', { name: 'Ada' })).toBe('Hola Ada');
    expect(translate('en', 'missing')).toBe('missing');
  });

  it('reports keys and placeholders the catalogues do not share', () => {
    expect(compareCatalogs({ a: 'x {one}' }, { a: 'y {one}' })).toEqual([]);
    expect(compareCatalogs({ a: 'x', b: 'y' }, { a: 'x' })).toEqual(['only in the first catalog: b']);
    expect(compareCatalogs({ a: '{one}' }, { a: '{two}' })).toEqual(['different placeholders: a']);
  });
});
