/** One formatted string per live column; the row renderer only reads these. */
export interface LiveCells {
  readonly price: string;
  readonly change: string;
  readonly funding: string;
  readonly volume: string;
  readonly openInterest: string;
}
