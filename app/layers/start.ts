import rawCatalog from '@/data/catalog.json';
import { questionCategory } from '@/lib/config';
import { follow, followed, headline } from '@/lib/followed';
import { hasLayers, layers, mmText, type LayerCategory } from '@/lib/layers';
import type { Catalog } from '@/lib/types';

/** 처음 보여 줄 예: 첫 화면과 같은 질문을 쓰고, 그것이 크림이나 선크림이 아니면 가장 많이 쌓인 것을 씁니다. */
const lead = headline(rawCatalog as Catalog).start;
const most = followed.runs
  .filter((r) => hasLayers(questionCategory(r.slug)))
  .sort((a, b) => follow(b).bought.length - follow(a).bought.length)[0];
const run = hasLayers(questionCategory(lead.slug)) ? followed.runs.find((r) => r.slug === lead.slug && r.ai === lead.ai)! : most;

export const start = { slug: run.slug, ai: run.ai };
export const category = questionCategory(run.slug) as LayerCategory;
export const count = follow(run).bought.length;
export const thick = mmText(layers(category, count).mm);
