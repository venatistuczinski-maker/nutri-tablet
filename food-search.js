const groups = [
  ['mussarela muçarela mozzarella mozarella', [463]],
  ['queijos', [461, 462, 463, 464, 465, 466, 467, 468, 469]],
  ['leite com cacau', ['10000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000002']],
  ['ovo mexido lanches lanche', ['10000000-0000-4000-8000-000000000004']],
  ['torradas pão torrado', [63]],
  ['leite com nescau leite com chocolate achocolatado pronto', [455]],
  ['nescau achocolatado em po', [491]],
  ['lanches lanche', [13, 15, 16, 17, 18, 53, 63, 140, 182, 222, 225, 448, 449, 451, 452, 455, 488, 551]],
  ['goiabada', [198, 199]],
  ['doce de fruta doces de frutas', [176, 198, 199, 506]],
  ['doce de marmelo', [506]],
  ['bananada doce de banana', [176]],
  ['bolacha bolachas biscoitos', [8, 9, 10, 11, 12, 13, 99]],
  ['pães', [48, 49, 50, 51, 52, 53, 54, 140, 141]],
  ['cacetinho pão de sal pão francês', [53]],
  ['frios embutidos', [323, 424, 438, 439, 443]],
  ['aipim macaxeira', [129, 130, 132]],
  ['bergamota bergamotas', [237, 238, 251]],
  ['carne seca', [338, 339]],
  ['file mignon', [357, 358]],
  ['carne moida', [326, 327]],
  ['carreteiro de charque', [526]],
  ['missões missioneiro regional', [62, 129, 132, 237, 238, 251, 338, 347, 423, 443, 500, 526, 595]],
];

const aliases = new Map();
for (const [words, ids] of groups) {
  for (const id of ids) aliases.set(id, (aliases.get(id) ?? '') + ' ' + words);
}

function normalize(value) {
  return value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

const meatNames = [
  [/^porco /, 'porco carne carnes suina suinas suino suinos'],
  [/\bbovin[ao]\b/, 'carne carnes bovina bovinas bovino bovinos boi vaca'],
  [/^(?:frango|peru) /, 'carne carnes ave aves'],
  [/^frango /, 'galinha'],
];
const preparationNames = [
  [/\bassad[ao]s?\b/, 'assado assada assados assadas'],
  [/\bgrelhad[ao]s?\b/, 'grelhado grelhada grelhados grelhadas'],
  [/\bcozid[ao]s?\b/, 'cozido cozida cozidos cozidas'],
  [/\bfrit[ao]s?\b/, 'frito frita fritos fritas'],
  [/\bcru[ao]?s?\b/, 'cru crua crus cruas'],
];

function searchTerms(choice, name) {
  const extra = [normalize(aliases.get(choice.food?.id) ?? ''), normalize(choice.keywords ?? '')];
  if (choice.food) {
    for (const [pattern, words] of meatNames) {
      if (pattern.test(name)) extra.push(words);
    }
    if (choice.food.id >= 273 && choice.food.id <= 322 && !/^camarao |^caranguejo /.test(name)) {
      extra.push('peixe peixes pescado pescados');
    }
  }
  for (const [pattern, words] of preparationNames) {
    if (pattern.test(name)) extra.push(words);
  }
  return extra.join(' ');
}

export function searchCatalog(choices, query) {
  const normalized = normalize(query);
  if (!normalized) return choices;
  const terms = normalized.split(' ').filter(term => !['de','da','do','das','dos'].includes(term));
  if (!terms.length) return [];
  const matches = [];
  for (const choice of choices) {
    const name = normalize(choice.name);
    const words = name.split(' ');
    const extra = searchTerms(choice, name);
    if (!terms.every(term => name.includes(term) || extra.includes(term))) continue;
    const rank = name === normalized || (normalized === 'frango assado' && choice.food?.id === 403) ? 0 : name.startsWith(normalized) ? 1
      : words[0].startsWith(terms[0]) && terms.every(term => name.includes(term)) ? 2
      : terms.every(term => name.includes(term)) ? 3 : 4;
    matches.push({choice, rank});
  }
  return matches.sort((a, b) => a.rank - b.rank).map(match => match.choice);
}
