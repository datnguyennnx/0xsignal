import { sharePercentLabel } from "./coin-models";

export interface WhaleSubjectMeta {
  rank: number;
  total: number;
  side: "long" | "short";
  sharePercent: number;
}

export function ordinal(value: number): string {
  const tens = value % 100;
  if (tens >= 11 && tens <= 13) return `${value}th`;
  const units = value % 10;
  if (units === 1) return `${value}st`;
  if (units === 2) return `${value}nd`;
  if (units === 3) return `${value}rd`;
  return `${value}th`;
}

export function subjectCaption({ rank, total, side, sharePercent }: WhaleSubjectMeta): string {
  const share = sharePercentLabel(sharePercent);
  return `This whale · ${ordinal(rank)} of ${total} ${side}s · ${share} of tracked ${side}`;
}
