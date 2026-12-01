import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { useFlow } from './flow';
import { useLabels } from './i18n';
import { categoryName } from './model';
import { usePalette, useUi } from './theme';
import { Empty, Money, Pane, Progress, Row, Tile, Txt } from './ui';

export function SectionTitle({
  title,
  action,
}: {
  title: string;
  action?: ReactNode;
}) {
  return (
    <Row style={{ minHeight: 35, marginBottom: 5 }}>
      <Txt variant="section" style={{ flex: 1 }}>
        {title}
      </Txt>
      {action}
    </Row>
  );
}

export function OverviewTabs({
  items,
  selected,
  onChange,
  variant = 'grouped',
}: {
  items: readonly { id: string; title: string }[];
  selected: string;
  onChange: (id: string) => void;
  variant?: 'grouped' | 'plan';
}) {
  const p = usePalette();
  const split = variant === 'plan';
  return (
    <View
      style={{
        flexDirection: 'row',
        backgroundColor: split ? undefined : p.soft,
        borderRadius: split ? undefined : 13,
        padding: split ? 0 : 4,
        gap: split ? 8 : 4,
      }}
    >
      {items.map(({ id, title }) => (
        <Pressable
          key={id}
          testID={id}
          accessibilityRole="tab"
          accessibilityState={{ selected: selected === id }}
          onPress={() => onChange(id)}
          style={({ pressed }) => ({
            flex: 1,
            minHeight: split ? 48 : 44,
            borderRadius: split ? 12 : 10,
            paddingHorizontal: 7,
            paddingVertical: 8,
            justifyContent: 'center',
            backgroundColor: split
              ? selected === id
                ? p.soft
                : p.paper
              : selected === id
                ? p.paper
                : undefined,
            opacity: pressed ? 0.72 : 1,
          })}
        >
          <Txt
            variant="label"
            color={selected === id ? (split ? p.accent : p.ink) : p.muted}
            style={{ textAlign: 'center' }}
          >
            {title}
          </Txt>
        </Pressable>
      ))}
    </View>
  );
}

export function Metric({
  label,
  value,
  income,
  large,
  signed,
}: {
  label: string;
  value: number;
  income?: boolean;
  large?: boolean;
  signed?: boolean;
}) {
  const p = usePalette();
  const hidden = useUi((s) => s.hidden);
  const color =
    income || (signed && !hidden && value > 0)
      ? p.green
      : signed && !hidden && value < 0
        ? p.red
        : p.ink;
  return (
    <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
      <Txt variant="small">{label}</Txt>
      <Money
        big={large}
        value={signed ? Math.abs(value) : value}
        signed={
          signed ? (value > 0 ? '+' : value < 0 ? '−' : undefined) : undefined
        }
        color={color}
        style={large ? undefined : { fontSize: 17 }}
      />
    </View>
  );
}

export function Breakdown({
  categories,
  title,
  footer,
}: {
  categories: { categoryId: string; amount: number }[];
  title?: string;
  footer?: ReactNode;
}) {
  const { snapshot } = useFlow();
  const { t, locale } = useLabels();
  const hidden = useUi((s) => s.hidden);
  const total = categories.reduce((sum, row) => sum + BigInt(row.amount), 0n);
  const rows = categories.map((row) => {
    const category = snapshot.categories.find(
      (item) => item.id === row.categoryId,
    );
    return { ...row, category, name: categoryName(category, t) };
  });
  rows.sort((a, b) =>
    hidden ? a.name.localeCompare(b.name, locale) : b.amount - a.amount,
  );
  return (
    <Pane style={{ gap: 7 }}>
      <Txt variant="section">{title ?? t('breakdown')}</Txt>
      {rows.length ? (
        rows.map(({ categoryId, category, name, amount }) => (
          <View key={categoryId} style={{ marginTop: 6 }}>
            <Row>
              <Tile
                icon={category?.icon ?? 'layers'}
                tone={category?.color}
                size={34}
              />
              <Txt variant="label" style={{ flex: 1 }}>
                {name}
              </Txt>
              <Money
                value={amount}
                style={{ maxWidth: '45%', textAlign: 'right' }}
              />
            </Row>
            {!hidden && <Progress ratio={total ? amount / Number(total) : 0} />}
          </View>
        ))
      ) : (
        <Empty>{t('noSpending')}</Empty>
      )}
      {footer}
    </Pane>
  );
}
