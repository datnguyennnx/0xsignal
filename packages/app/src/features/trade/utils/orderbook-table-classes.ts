// The paired book draws two equal halves either side of a 1px track that *is* the divider, so both
// centre gutters and both insets come from one token: header and rows cannot drift apart.
const BOOK_TRACKS = "grid-cols-[minmax(0,1fr)_minmax(0,1fr)_1px_minmax(0,1fr)_minmax(0,1fr)]";
export const BOOK_GRID_CLASS = `grid ${BOOK_TRACKS} items-center gap-x-(--gap-inline) px-(--gap-inline)`;
export const BOOK_ROW_HEIGHT_CLASS = "h-7";
export const BOOK_DIVIDER_CLASS = "self-stretch bg-border/25";
export const BOOK_SIDE_CLASS = "col-span-2 grid min-w-0 grid-cols-subgrid items-center";
export const BOOK_EMPTY_HALF_CLASS = "col-span-2";

/**
 * One alignment rule per column role: size hugs the half's outer edge, price hugs the divider, and
 * each half is the other's mirror. Header cells and body cells read the same entry by role.
 */
export const BOOK_CELL_CLASS = {
  "bid-size": "min-w-0 truncate tabular-nums text-start",
  "bid-price": "min-w-0 truncate font-medium tabular-nums text-end",
  "ask-price": "min-w-0 truncate font-medium tabular-nums text-start",
  "ask-size": "min-w-0 truncate tabular-nums text-end",
} as const;

export type BookCellRole = keyof typeof BOOK_CELL_CLASS;

// Table cell/head classes — import directly by full name to aid tree-shaking.
const PAD = "px-2 py-1";
const HEAD = `h-(--table-head-h) ${PAD} type-label font-medium text-muted-foreground uppercase tracking-(--tracking-label)`;
const HEAD_NUM = `${HEAD} text-right col-num whitespace-nowrap`;
const CELL_CLASS = `${PAD} type-data whitespace-nowrap`;
const CELL_NUM_CLASS = `${CELL_CLASS} text-right tabular-nums col-num`;
export const CELL_HEAD_CLASS = HEAD;
export const CELL_HEAD_NUM_CLASS = HEAD_NUM;

// Short aliases for ergonomic use across table components
export const c = CELL_CLASS;
export const cNum = CELL_NUM_CLASS;
export const cHead = HEAD;
export const cHeadNum = HEAD_NUM;
