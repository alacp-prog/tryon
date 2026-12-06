import {
  MAX_FAVORITES,
  parseFavoriteIds,
  serializeFavoriteIds,
  toggleFavoriteId,
} from '@/features/catalog/favorites';

describe('parseFavoriteIds (US09)', () => {
  it('reads a stored list and removes duplicates', () => {
    expect(parseFavoriteIds('["a","b","a"]')).toEqual(['a', 'b']);
  });

  it('treats missing or corrupted values as no favorites', () => {
    expect(parseFavoriteIds(null)).toEqual([]);
    expect(parseFavoriteIds('')).toEqual([]);
    expect(parseFavoriteIds('{oops')).toEqual([]);
    expect(parseFavoriteIds('{"a":1}')).toEqual([]);
    expect(parseFavoriteIds('[1,2]')).toEqual([]);
  });

  it('caps the number of favorites', () => {
    const many = JSON.stringify(Array.from({ length: MAX_FAVORITES + 10 }, (_, i) => `p${i}`));
    expect(parseFavoriteIds(many)).toHaveLength(MAX_FAVORITES);
  });
});

describe('toggleFavoriteId (US09)', () => {
  it('adds a product first', () => {
    expect(toggleFavoriteId(['a'], 'b')).toEqual(['b', 'a']);
  });

  it('removes a product already in favorites', () => {
    expect(toggleFavoriteId(['a', 'b'], 'a')).toEqual(['b']);
  });

  it('does not mutate the original list', () => {
    const ids = ['a'];
    toggleFavoriteId(ids, 'b');
    expect(ids).toEqual(['a']);
  });
});

describe('serializeFavoriteIds (US09)', () => {
  it('round-trips with parseFavoriteIds', () => {
    expect(parseFavoriteIds(serializeFavoriteIds(['x', 'y']))).toEqual(['x', 'y']);
  });
});
