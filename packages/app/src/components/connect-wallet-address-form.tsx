import { useState, type SyntheticEvent } from "react";
import { useNavigate } from "react-router";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ADDRESS_PATTERN } from "@/core/utils/address";
import { walletDialogDestination } from "@/lib/shell-slots";

interface ConnectWalletAddressFormProps {
  onNavigate: () => void;
}

export function ConnectWalletAddressForm({ onNavigate }: ConnectWalletAddressFormProps) {
  const navigate = useNavigate();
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
    const destination = walletDialogDestination();
    if (destination === undefined) return;
    onNavigate();
    void navigate(destination.path(address));
  };

  return (
    <form className="flex flex-col gap-(--control-gap)" onSubmit={handleSubmit}>
      <div className="flex flex-col gap-(--control-gap)">
        <Label htmlFor="wallet-address" className="type-body">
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
      <Button type="submit" variant="secondary" size="cta" className="w-full">
        View address
      </Button>
    </form>
  );
}
