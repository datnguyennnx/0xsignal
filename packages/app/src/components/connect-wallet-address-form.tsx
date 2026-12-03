import { useState, type SyntheticEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ADDRESS_PATTERN } from "@/core/utils/address";

interface ConnectWalletAddressFormProps {
  onViewAddress: (address: string) => void;
}

export function ConnectWalletAddressForm({ onViewAddress }: ConnectWalletAddressFormProps) {
  const [addressInput, setAddressInput] = useState("");
  const [addressError, setAddressError] = useState<string | null>(null);
  const address = addressInput.trim();
  const isValid = ADDRESS_PATTERN.test(address);

  const handleSubmit = (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!isValid) {
      setAddressError("Enter a valid address (0x followed by 40 hex characters).");
      return;
    }
    onViewAddress(address);
  };

  return (
    <form className="flex flex-col gap-inline" onSubmit={handleSubmit}>
      <div className="flex flex-col gap-1">
        <Label htmlFor="wallet-address" className="text-[0.8125rem]!">
          Wallet address
        </Label>
        <Input
          id="wallet-address"
          className="h-control-cta"
          value={addressInput}
          onChange={(event) => {
            setAddressInput(event.target.value);
            setAddressError(null);
          }}
          placeholder="Paste wallet address (0x…)"
          autoComplete="off"
          spellCheck={false}
          aria-invalid={addressError === null ? undefined : true}
          aria-describedby={addressError === null ? undefined : "wallet-address-error"}
        />
        {addressError !== null && (
          <p
            id="wallet-address-error"
            role="alert"
            className="type-label text-pretty text-destructive"
          >
            {addressError}
          </p>
        )}
      </div>
      <Button type="submit" variant={isValid ? "default" : "outline"} size="cta" className="w-full">
        View address
      </Button>
    </form>
  );
}
