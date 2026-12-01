import type { Snapshot } from '@flow/core';
import { Pressable, View } from 'react-native';
import { Illustration } from './brand';
import { useLabels, type Label } from './i18n';
import { categoryName } from './model';
import { Metric } from './overview-shared';
import type { ActualReport } from './report-charts';
import { usePalette, useUi } from './theme';
import { Btn, Empty, Icon, Money, Pane, Row, Tile, Txt } from './ui';

export function ReportSummary({
  report,
  snapshot,
  onCategory,
  onEmptyAction,
  canLog,
}: {
  report: ActualReport;
  snapshot: Snapshot;
  onCategory: (id: string) => void;
  onEmptyAction: () => void;
  canLog: boolean;
}) {
  const { t, locale } = useLabels();
  const p = usePalette();
  const hidden = useUi((s) => s.hidden);
  const rows = report.categories
    .filter((row) => row.kind === 'expense')
    .map((row) => {
      const category = snapshot.categories.find(
        ({ id }) => id === row.categoryId,
      );
      return { ...row, category, name: categoryName(category, t) };
    })
    .sort((a, b) =>
      hidden ? a.name.localeCompare(b.name, locale) : b.amount - a.amount,
    );
  if (report.transactionCount === 0) {
    return (
      <View style={{ gap: 14, paddingTop: 38, paddingBottom: 31 }}>
        <View style={{ alignItems: 'center' }}>
          <Illustration name="empty" width={220} />
        </View>
        <Txt variant="title">{t('noTransactions')}</Txt>
        <Txt variant="small">{t('reportEmptyHelp')}</Txt>
        <Btn
          mode="primary"
          title={t(canLog ? 'addEntry' : 'viewEntries')}
          onPress={onEmptyAction}
          testID="report-empty-action"
          style={{ minHeight: 52, marginTop: 10 }}
        />
      </View>
    );
  }
  const deficit = report.netIncome < 0;
  const hasIncome = report.income > 0;
  const maxFlow = Math.max(report.income, report.expense, 1);
  const share = hasIncome ? Math.min(report.expense / report.income, 1) : 0;
  const format = new Intl.NumberFormat(locale, {
    style: 'percent',
    maximumFractionDigits: 1,
  });
  return (
    <View style={{ gap: 15 }}>
      <Metric label={t('reportTotalSpending')} value={report.expense} large />
      <Row style={{ alignItems: 'flex-start' }}>
        <Metric label={t('income')} value={report.income} income />
        <Metric label={t('net')} value={report.netIncome} signed />
      </Row>
      {!hidden &&
        (deficit || !hasIncome ? (
          <>
            <Pane style={{ backgroundColor: p.soft, gap: 5, marginTop: 5 }}>
              <Row
                style={{
                  justifyContent: 'flex-start',
                  flexWrap: 'wrap',
                  gap: 5,
                }}
              >
                <Txt variant="label" color={p.red}>
                  {t(hasIncome ? 'reportShortfall' : 'reportNoIncome')}
                </Txt>
                {hasIncome && (
                  <Money value={Math.abs(report.netIncome)} color={p.red} />
                )}
              </Row>
              <Txt variant="small" onTint>
                {t(hasIncome ? 'reportShortfallNote' : 'reportNoIncomeNote')}
              </Txt>
            </Pane>
            <View style={{ gap: 15, paddingTop: 4 }}>
              {(
                [
                  ['income', report.income, p.sage],
                  ['expense', report.expense, p.roseTrack],
                ] satisfies [Label, number, string][]
              ).map(([label, value, color]) => (
                <View key={label} style={{ gap: 5 }}>
                  <Txt variant="label">{t(label)}</Txt>
                  <Bar ratio={value / maxFlow} color={color} />
                </View>
              ))}
            </View>
          </>
        ) : (
          <View style={{ gap: 8 }} testID="report-income-allocation">
            <View
              accessible={false}
              style={{
                flexDirection: 'row',
                borderRadius: 4,
                overflow: 'hidden',
                height: 8,
                backgroundColor: p.sage,
              }}
            >
              {share > 0 && (
                <View
                  style={{
                    width: `${share * 100}%`,
                    backgroundColor: p.roseTrack,
                    borderRadius: 4,
                  }}
                />
              )}
            </View>
            <Txt variant="small">
              {t('reportSpentShare', { percent: format.format(share) })}
            </Txt>
          </View>
        ))}
      <View style={{ gap: 4, marginTop: 4 }}>
        <Txt variant="section">{t('breakdown')}</Txt>
        {rows.length ? (
          rows.map(({ categoryId, category, name, amount }, index) => {
            const ratio = report.expense ? amount / report.expense : 0;
            const colors = [p.roseTrack, p.gold, '#a896bf', '#819dbb', p.sage];
            return (
              <Pressable
                key={categoryId}
                accessibilityRole="button"
                testID={`report-summary-category-${categoryId}`}
                onPress={() => onCategory(categoryId)}
                style={({ pressed }) => ({
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 7,
                  minHeight: 49,
                  opacity: pressed ? 0.7 : 1,
                })}
              >
                <Tile
                  icon={category?.icon ?? 'layers'}
                  tone={category?.color}
                  size={32}
                />
                <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
                  <Row>
                    <Txt variant="label" style={{ flex: 1 }}>
                      {name}
                    </Txt>
                    <Money
                      value={amount}
                      style={{ maxWidth: '50%', textAlign: 'right' }}
                    />
                  </Row>
                  {!hidden && (
                    <Row style={{ gap: 5 }}>
                      <View style={{ flex: 1 }}>
                        <Bar
                          ratio={ratio}
                          color={colors[index % colors.length]!}
                          compact
                        />
                      </View>
                      <Txt variant="small" style={{ fontSize: 11 }}>
                        {format.format(ratio)}
                      </Txt>
                    </Row>
                  )}
                </View>
                <Icon name="right" color={p.muted} size={15} />
              </Pressable>
            );
          })
        ) : (
          <Empty>{t('noSpending')}</Empty>
        )}
      </View>
    </View>
  );
}

function Bar({
  ratio,
  color,
  compact,
}: {
  ratio: number;
  color: string;
  compact?: boolean;
}) {
  const p = usePalette();
  return (
    <View
      accessible={false}
      style={{
        height: compact ? 5 : 8,
        borderRadius: 4,
        overflow: 'hidden',
        backgroundColor: p.line,
      }}
    >
      <View
        style={{
          width: `${ratio * 100}%`,
          height: '100%',
          borderRadius: 4,
          backgroundColor: color,
        }}
      />
    </View>
  );
}
