import { getStore } from './store.js';
import { CHARACTERS as DEFAULT_CHARACTERS } from './characters.js';

export function getCharactersData() {
  return getStore('characters', DEFAULT_CHARACTERS);
}
