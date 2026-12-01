import type { Snapshot } from '@flow/core';

function quote(value: string): string {
  return `"${value.replace(/"/g, '""')}"`;
}

function userText(value: string): string {
  // Spreadsheet apps can interpret a quoted cell as a formula after trimming
  // whitespace or control/format characters. Protect user text, not numbers.
  const formula = /^[\s\p{Cc}\p{Cf}]*[=+\-@＝＋－＠\t\r\n]/u.test(value);
  return quote(formula ? `'${value}` : value);
}

export function transactionsCsv(snapshot: Snapshot): string {
  const accounts = new Map(snapshot.accounts.map((row) => [row.id, row]));
  const categories = new Map(snapshot.categories.map((row) => [row.id, row]));
  const rows = [
    'id,date,kind,amount_vnd,account,category,parent_category,name,note',
  ];
  for (const row of snapshot.transactions) {
    const category = categories.get(row.categoryId);
    const parent = category?.parentId
      ? categories.get(category.parentId)
      : undefined;
    rows.push(
      [
        quote(row.id),
        quote(row.occurredOn),
        quote(row.kind),
        row.amount,
        userText(accounts.get(row.accountId)?.name ?? ''),
        userText(category?.name ?? ''),
        userText(parent?.name ?? ''),
        userText(row.name),
        userText(row.note),
      ].join(','),
    );
  }
  return `${rows.join('\r\n')}\r\n`;
}
