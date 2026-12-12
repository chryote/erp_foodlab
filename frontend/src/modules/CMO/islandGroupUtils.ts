const ISLAND_GROUP_ORDER = [
  'jawa',
  'bali',
  'lombok',
  'sumatera',
  'kalimantan',
  'sulawesi',
  'maluku',
  'papua',
];

export function compareIslandGroupLabels(
  firstLabel: string,
  secondLabel: string
): number {
  const first = firstLabel.trim().toLocaleLowerCase('id-ID');
  const second = secondLabel.trim().toLocaleLowerCase('id-ID');

  if (!first) return second ? 1 : 0;
  if (!second) return -1;

  const firstOrder = ISLAND_GROUP_ORDER.indexOf(first);
  const secondOrder = ISLAND_GROUP_ORDER.indexOf(second);
  const firstRank = firstOrder === -1 ? ISLAND_GROUP_ORDER.length : firstOrder;
  const secondRank =
    secondOrder === -1 ? ISLAND_GROUP_ORDER.length : secondOrder;

  return firstRank - secondRank || first.localeCompare(second, 'id-ID');
}
