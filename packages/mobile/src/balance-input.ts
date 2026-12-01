export function formatBalanceInput(value: string) {
  const sign = /^[-−]/.test(value) ? '-' : '';
  const digits = value
    .replace(/^[−-]/, '')
    .replace(/[, .]/g, '')
    .replace(/^0+(?=\d)/, '');
  return sign + digits.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

export function updateBalanceInput(previous: string, input: string) {
  const candidate = input.trim().replace(/^−/, '-');
  // Replacing all digits on a number pad shouldn't undo the explicit sign toggle.
  const text =
    previous.startsWith('-') && !candidate.startsWith('-')
      ? `-${candidate}`
      : candidate;
  if (
    /^-?\d*$/.test(text) ||
    /^-?\d{1,3}([., ])\d{3}(?:\1\d{3})*$/.test(text)
  ) {
    return formatBalanceInput(text);
  }
  // One digit added to or removed from an already formatted input can leave
  // its existing commas in the wrong positions until we regroup it.
  if (/^-?[\d,]+$/.test(text)) {
    const [shorter, longer] =
      text.length < previous.length ? [text, previous] : [previous, text];
    if (longer.length === shorter.length + 1) {
      const index = [...shorter].findIndex((char, i) => char !== longer[i]);
      const at = index < 0 ? shorter.length : index;
      if (/\d/.test(longer[at]) && longer.slice(at + 1) === shorter.slice(at))
        return formatBalanceInput(text);
    }
  }
  return previous;
}

export function toggleBalanceSign(value: string) {
  return value.startsWith('-') ? value.slice(1) : `-${value}`;
}
