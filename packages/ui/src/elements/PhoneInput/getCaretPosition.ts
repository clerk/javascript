export type PendingCaret = {
  digitsBeforeCaret: number;
  isForwardDelete: boolean;
};

const isDigit = (char: string) => /\d/.test(char);

export const getCaretPosition = (formattedNumber: string, { digitsBeforeCaret, isForwardDelete }: PendingCaret) => {
  let position = 0;
  let digitsSeen = 0;
  while (digitsSeen < digitsBeforeCaret && position < formattedNumber.length) {
    if (isDigit(formattedNumber[position])) {
      digitsSeen++;
    }
    position++;
  }
  while (isForwardDelete && position < formattedNumber.length && !isDigit(formattedNumber[position])) {
    position++;
  }
  return position;
};
