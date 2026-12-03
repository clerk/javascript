export interface TileSize {
  slug: string;
  columns: number;
  rows: number;
  brand?: boolean;
}

export interface PlacedTile extends TileSize {
  column: number;
  row: number;
}

export const canvasColumns = 16;

export const canvasLayout = [
  { slug: 'card', columns: 4, rows: 6, brand: true },
  { slug: 'badge', columns: 5, rows: 2 },
  { slug: 'password-input', columns: 3, rows: 2 },
  { slug: 'tabs', columns: 4, rows: 2 },
  { slug: 'pagination', columns: 6, rows: 2 },
  { slug: 'segmented-control', columns: 3, rows: 2 },
  { slug: 'stepper', columns: 3, rows: 3 },
  { slug: 'avatar-group', columns: 2, rows: 3 },
  { slug: 'checkbox', columns: 3, rows: 3, brand: true },
  { slug: 'tag-input', columns: 4, rows: 3 },
  { slug: 'entity', columns: 3, rows: 2 },
  { slug: 'provider-button', columns: 2, rows: 4 },
  { slug: 'avatar', columns: 2, rows: 3 },
  { slug: 'input-group', columns: 4, rows: 2 },
  { slug: 'banner', columns: 5, rows: 2 },
  { slug: 'button', columns: 4, rows: 2, brand: true },
  { slug: 'empty-state', columns: 3, rows: 4, brand: true },
  { slug: 'copy-button', columns: 2, rows: 2 },
  { slug: 'switch', columns: 3, rows: 2, brand: true },
  { slug: 'spinner', columns: 2, rows: 2 },
  { slug: 'icon', columns: 2, rows: 3 },
  { slug: 'skeleton', columns: 5, rows: 2 },
  { slug: 'radio', columns: 4, rows: 4 },
  { slug: 'data-list', columns: 5, rows: 4 },
  { slug: 'link', columns: 3, rows: 2, brand: true },
  { slug: 'otp', columns: 4, rows: 2 },
] as const satisfies readonly TileSize[];

export type CanvasSlug = (typeof canvasLayout)[number]['slug'];

export function pack<Tile extends TileSize>(tiles: readonly Tile[], columns: number): (Tile & PlacedTile)[] {
  const taken: boolean[][] = [];
  const free = (column: number, row: number, tile: TileSize) => {
    for (let y = row; y < row + tile.rows; y++) {
      for (let x = column; x < column + tile.columns; x++) {
        if (taken[y]?.[x]) {
          return false;
        }
      }
    }
    return column + tile.columns <= columns;
  };

  return tiles.map(tile => {
    let row = 0;
    let column = 0;
    while (!free(column, row, tile)) {
      column = column + 1 < columns ? column + 1 : 0;
      row = column === 0 ? row + 1 : row;
    }
    for (let y = row; y < row + tile.rows; y++) {
      const line = (taken[y] ??= []);
      for (let x = column; x < column + tile.columns; x++) {
        line[x] = true;
      }
    }
    return { ...tile, column, row };
  });
}
