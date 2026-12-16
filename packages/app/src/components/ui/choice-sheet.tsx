import { Picker } from "@/components/ui/picker";

export interface ChoiceSheetOption {
  readonly value: string;
  readonly label: string;
}

interface ChoiceSheetProps {
  readonly title: string;
  readonly value: string;
  readonly options: readonly ChoiceSheetOption[];
  readonly onSelect: (value: string) => void;
  readonly onClose: () => void;
  readonly optionGroupId?: string;
}

export function ChoiceSheet({
  title,
  value,
  options,
  onSelect,
  onClose,
  optionGroupId,
}: ChoiceSheetProps) {
  return (
    <Picker
      label={title}
      value={value}
      options={options}
      presentation="choice"
      onChange={(next) => {
        onSelect(next);
        onClose();
      }}
      {...(optionGroupId === undefined ? {} : { groupId: optionGroupId })}
    />
  );
}
