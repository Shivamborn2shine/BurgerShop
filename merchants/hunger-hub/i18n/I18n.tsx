import { createI18n } from '../../../src/core/I18n';
import { dict, enDict, type Key } from './strings';
import { store } from '../lib/storage';
export { LANGS } from '../../../src/core/I18n';
export const { useI18n, I18nProvider } = createI18n<Key>(store, dict, enDict);
