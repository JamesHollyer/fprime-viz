import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { Model } from '../src/core/model.ts';

const models = fileURLToPath(new URL('../../models/', import.meta.url));

export function loadModel(side: 'base' | 'next' | 'heron' | 'heron-next'): Model {
  const file = side.startsWith('heron') ? 'Heron_Heron' : 'Kestrel_Kestrel';
  return JSON.parse(readFileSync(`${models}${side}/${file}.model.json`, 'utf8')) as Model;
}
