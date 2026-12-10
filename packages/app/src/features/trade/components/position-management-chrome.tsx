import { ScrollEdge } from "@/components/surface/scroll-edge";
import { Surface } from "@/components/surface/surface";

export function SigningDisabledNotice({ signingDisabled }: { signingDisabled: boolean }) {
  if (!signingDisabled) return null;
  return (
    <Surface
      as="p"
      surfaceRole="well"
      radius="control"
      className="w-fit mb-2 shrink-0 px-2 py-1 type-label text-muted-foreground"
    >
      Viewing another account — connect a wallet to trade.
    </Surface>
  );
}

export function PositionManagementScrollEdge({ variant }: { variant: "fill" | "flow" }) {
  if (variant !== "fill") return null;
  return <ScrollEdge />;
}
