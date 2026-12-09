import { getStore } from './store.js';
import { SEIYUU as DEFAULT_SEIYUU } from './seiyuu.js';

export function getSeiyuuData() {
  return getStore('seiyuu', DEFAULT_SEIYUU);
}
