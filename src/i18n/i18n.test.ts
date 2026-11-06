import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';
import {
  detectDeviceLanguage,
  NAMESPACES,
  normalizeLanguage,
  resolvePersistedLanguage,
  SUPPORTED_LANGUAGES,
} from './index';
import { __setLocales } from '../test-mocks/expo-localization';

describe('i18n locale package', () => {
  const localesRoot = join(__dirname, 'locales');

  test('has every namespace file for every supported language', () => {
    expect(readdirSync(localesRoot).sort()).toEqual([...SUPPORTED_LANGUAGES].sort());

    for (const language of SUPPORTED_LANGUAGES) {
      for (const namespace of NAMESPACES) {
        const filePath = join(localesRoot, language, `${namespace}.json`);
        const resource = JSON.parse(readFileSync(filePath, 'utf8')) as unknown;
        expect(resource, `${language}/${namespace}.json`).toBeTypeOf('object');
        expect(resource, `${language}/${namespace}.json`).not.toBeNull();
      }
    }
  });

  test('normalizes supported regional language values', () => {
    expect(normalizeLanguage('EN-us')).toBe('en');
    expect(normalizeLanguage(' ar_TR ')).toBe('ar');
    expect(normalizeLanguage('xx-XX')).toBeNull();
    expect(normalizeLanguage(null)).toBeNull();
  });

  test('uses English for invalid persisted language values', () => {
    expect(resolvePersistedLanguage('xx')).toBe('en');
    expect(resolvePersistedLanguage(undefined)).toBe('en');
    expect(resolvePersistedLanguage('de-DE')).toBe('de');
  });

  test('detects supported device language and falls back safely', () => {
    __setLocales([{ languageCode: 'de-DE', languageTag: 'de-DE' }]);
    expect(detectDeviceLanguage()).toBe('de');

    __setLocales([{ languageCode: 'xx', languageTag: 'xx-XX' }]);
    expect(detectDeviceLanguage()).toBe('tr');

    __setLocales([]);
    expect(detectDeviceLanguage()).toBe('tr');

    __setLocales([{ languageCode: 'tr', languageTag: 'tr-TR' }]);
  });
});
