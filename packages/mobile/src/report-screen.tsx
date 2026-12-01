import {
  history,
  monthlyReport,
  monthlyReview,
  type Transaction,
} from '@flow/core';
import { useFocusEffect } from 'expo-router';
import {
  useCallback,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useState,
} from 'react';
import {
  BackHandler,
  Pressable,
  View,
  useWindowDimensions,
} from 'react-native';
import { Illustration } from './brand';
import { MonthInput, MonthNavigation } from './calendar';
import { EntryRow } from './entry';
import { useFlow } from './flow';
import { useLabels, type Label } from './i18n';
import { categoryName, monthTitle, shiftMonth } from './model';
import { BudgetRow } from './overview-plan';
import { Metric } from './overview-shared';
import { accountGlyph } from './picker-icons';
import { ReportMap, ReportTrend, type ActualReport } from './report-charts';
import { ReportSummary } from './report-summary';
import { usePalette, useUi } from './theme';
import { Btn, Empty, Icon, Money, Pane, Row, Sheet, Tile, Txt } from './ui';

type ReportView =
  | { kind: 'summary' | 'map' | 'trend' | 'balances' }
  | { kind: 'category'; id: string; from: 'summary' | 'map' };

function previousView(view: ReportView): ReportView {
  return { kind: view.kind === 'category' ? view.from : 'summary' };
}

export function Reports({
  review,
  go,
  onSelectEntry,
  onDetailChange,
  log,
}: {
  review?: boolean;
  go: (to: 'history' | 'reports' | 'review') => void;
  onSelectEntry?: (entry: Transaction) => void;
  onDetailChange?: (active: boolean) => void;
  log?: () => void;
}) {
  const { snapshot, today } = useFlow();
  const p = usePalette();
  const hidden = useUi((s) => s.hidden);
  const { t, locale } = useLabels();
  const { fontScale, width } = useWindowDimensions();
  const current = today.slice(0, 7);
  const month = useUi((s) => s.month) || current;
  const setMonth = (value: string) => useUi.setState({ month: value });
  const [pick, setPick] = useState(false);
  const [view, setView] = useState<ReportView>({ kind: 'summary' });
  const report = monthlyReview(snapshot, month, today);
  const live = month === current;
  const active = view.kind !== 'summary' && report.status === 'actual';
  const closeDetail = () => setView(previousView);
  const detailChanged = useEffectEvent((next: boolean) =>
    onDetailChange?.(next),
  );
  useLayoutEffect(() => {
    detailChanged(active);
  }, [active, view.kind]);
  useEffect(() => () => detailChanged(false), []);
  useFocusEffect(
    useCallback(() => {
      if (!active) return;
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        setView(previousView);
        return true;
      });
      return () => sub.remove();
    }, [active]),
  );
  const expenses =
    report.status === 'actual'
      ? report.categories.filter(({ kind }) => kind === 'expense')
      : [];
  const selection =
    view.kind === 'category'
      ? expenses.find(({ categoryId }) => categoryId === view.id)
      : undefined;
  const category = snapshot.categories.find(
    ({ id }) => id === selection?.categoryId,
  );

  if (view.kind !== 'summary' && report.status === 'actual') {
    const title =
      view.kind === 'map'
        ? t('moneyMap')
        : view.kind === 'trend'
          ? t('trend')
          : view.kind === 'balances'
            ? t('balances')
            : categoryName(category, t);
    return (
      <>
        <Row style={{ justifyContent: 'flex-start', gap: 13 }}>
          <Txt variant="title" style={{ flex: 1 }}>
            {title}
          </Txt>
          <Btn
            mode="round"
            icon="close"
            iconOnly
            title={t('close')}
            onPress={closeDetail}
            testID="report-detail-close"
            style={{ minWidth: 48, minHeight: 48 }}
          />
        </Row>
        {view.kind !== 'trend' && (
          <Txt variant="small">{monthTitle(month, locale)}</Txt>
        )}
        {view.kind === 'map' && (
          <ReportMap
            report={report}
            snapshot={snapshot}
            selectCategory={(id) =>
              setView({ kind: 'category', id, from: 'map' })
            }
          />
        )}
        {view.kind === 'trend' && (
          <ReportTrend report={report} snapshot={snapshot} today={today} />
        )}
        {view.kind === 'balances' && (
          <BalanceDetails report={report} live={live} perAccount />
        )}
        {view.kind === 'category' && (
          <CategoryDrilldown
            categoryId={view.id}
            report={report}
            selectEntry={onSelectEntry}
            viewEntries={() => {
              setView({ kind: 'summary' });
              go('history');
            }}
          />
        )}
      </>
    );
  }

  const top = hidden
    ? undefined
    : expenses.reduce<(typeof expenses)[number] | undefined>(
        (max, row) => (!max || row.amount > max.amount ? row : max),
        undefined,
      );
  const topCategory = snapshot.categories.find(
    ({ id }) => id === top?.categoryId,
  );
  return (
    <>
      {review ? (
        <MonthNavigation
          month={month}
          max={current}
          setMonth={setMonth}
          onPick={() => setPick(true)}
          testID="review-month"
        />
      ) : (
        <Btn
          title={monthTitle(month, locale)}
          mode="secondary"
          icon="calendar"
          trailing="down"
          onPress={() => setPick(true)}
          testID="report-month-select"
          style={{ alignSelf: 'flex-end', minHeight: 48 }}
        />
      )}
      {pick && (
        <Sheet
          title={t('reportPeriod')}
          close={() => setPick(false)}
          footer={
            <Btn
              title={t('cancel')}
              onPress={() => setPick(false)}
              testID="report-period-cancel"
            />
          }
        >
          {[...new Set([current, shiftMonth(current, -1)])].map((option) => (
            <Btn
              key={option}
              title={monthTitle(option, locale)}
              icon="calendar"
              mode="secondary"
              selected={month === option}
              testID={`report-period-${option}`}
              style={{ minHeight: 52, justifyContent: 'flex-start' }}
              onPress={() => {
                setMonth(option);
                setPick(false);
              }}
            />
          ))}
          <MonthInput
            initial={month}
            max={current}
            onPick={(value) => {
              setMonth(value);
              setPick(false);
            }}
          />
        </Sheet>
      )}
      {report.status === 'future' ? (
        <Pane>
          <Empty>{t('future')}</Empty>
        </Pane>
      ) : (
        <>
          {review ? (
            <Pane
              style={{
                backgroundColor: p.soft,
                borderRadius: 22,
                padding: 16,
                gap: 12,
              }}
            >
              <Metric label={t('net')} value={report.netIncome} signed large />
              <Row style={{ alignItems: 'flex-end', gap: 8 }}>
                <View style={{ flex: 1, minWidth: 0, gap: 7 }}>
                  <Metric label={t('income')} value={report.income} income />
                  <Metric label={t('expense')} value={report.expense} />
                </View>
                {fontScale <= 1.45 && width >= 340 && (
                  <Illustration name="review" width={120} />
                )}
              </Row>
              <Txt variant="small" onTint>
                {t(live ? 'provisional' : 'final')}
              </Txt>
            </Pane>
          ) : (
            <>
              <ReportSummary
                report={report}
                snapshot={snapshot}
                onCategory={(id) =>
                  setView({ kind: 'category', id, from: 'summary' })
                }
                onEmptyAction={log ?? (() => go('history'))}
                canLog={!!log}
              />
              <View style={{ gap: 7 }}>
                <Btn
                  mode="secondary"
                  title={t('reportExploreMap')}
                  trailing="right"
                  onPress={() => setView({ kind: 'map' })}
                  testID="report-money-map"
                  style={{
                    minHeight: 48,
                    justifyContent: 'space-between',
                    backgroundColor: p.soft,
                  }}
                />
                <Row style={{ alignItems: 'stretch' }}>
                  <Btn
                    mode="secondary"
                    title={t('trend')}
                    trailing="right"
                    onPress={() => setView({ kind: 'trend' })}
                    testID="report-trend"
                    style={{ flex: 1, minHeight: 48 }}
                  />
                  <Btn
                    mode="secondary"
                    title={t('review')}
                    trailing="right"
                    onPress={() => go('review')}
                    testID="report-review"
                    style={{ flex: 1, minHeight: 48 }}
                  />
                </Row>
              </View>
            </>
          )}
          {review ? (
            <View style={{ gap: 9 }}>
              <Txt variant="section">{t('balances')}</Txt>
              <BalanceLink
                label={t('openingBalance')}
                value={report.openingBalance}
                onPress={() => setView({ kind: 'balances' })}
                testID="review-opening-balance"
              />
              <BalanceLink
                label={t(live ? 'asOf' : 'closing')}
                value={report.closingBalance}
                onPress={() => setView({ kind: 'balances' })}
                testID="review-closing-balance"
              />
              <Txt variant="small">{t('carry')}</Txt>
            </View>
          ) : (
            <BalanceDetails report={report} live={live} />
          )}
          {topCategory && review && (
            <View style={{ gap: 8 }}>
              <Txt variant="section">{t('reportHighlights')}</Txt>
              <Txt>
                {t('reportTopCategory', { name: categoryName(topCategory, t) })}
              </Txt>
            </View>
          )}
          {review ? (
            <View style={{ gap: 9 }}>
              <Txt variant="section">{t('budgetReview')}</Txt>
              {report.budgetStatus.status === 'actual' &&
              report.budgetStatus.budgets.some(
                (item) => item.limitAmount !== null,
              ) ? (
                report.budgetStatus.budgets
                  .filter((item) => item.limitAmount !== null)
                  .map((item) => (
                    <BudgetRow key={item.categoryId} budget={item} />
                  ))
              ) : (
                <Pane>
                  <Empty>{t('noBudget')}</Empty>
                </Pane>
              )}
              <Txt variant="small">{t('noRollover')}</Txt>
              <Btn
                title={t('viewReports')}
                mode="primary"
                onPress={() => go('reports')}
                testID="review-reports"
              />
            </View>
          ) : (
            <Btn
              title={t('viewEntries')}
              onPress={() => go('history')}
              testID="report-transactions"
            />
          )}
        </>
      )}
    </>
  );
}

function BalanceLink({
  label,
  value,
  onPress,
  testID,
}: {
  label: string;
  value: number;
  onPress: () => void;
  testID: string;
}) {
  const p = usePalette();
  return (
    <Pressable
      onPress={onPress}
      testID={testID}
      accessibilityRole="button"
      style={({ pressed }) => ({
        borderRadius: 14,
        padding: 13,
        backgroundColor: p.paper,
        opacity: pressed ? 0.72 : 1,
      })}
    >
      <Row>
        <Metric label={label} value={value} />
        <Icon name="right" size={16} color={p.muted} />
      </Row>
    </Pressable>
  );
}

function BalanceDetails({
  report,
  live,
  perAccount,
}: {
  report: ActualReport;
  live: boolean;
  perAccount?: boolean;
}) {
  const { snapshot, today } = useFlow();
  const { t } = useLabels();
  const p = usePalette();
  const hidden = useUi((s) => s.hidden);
  const last: Label = live ? 'asOf' : 'closing';
  const rows: [Label, number][] = [
    ['openingBalance', report.openingBalance],
    ['openingFunding', report.openingFunding],
    ['adjustments', report.adjustments],
    [last, report.closingBalance],
  ];
  if (!hidden && report.archivedBalance !== 0)
    rows.push(['archivedBalance', report.archivedBalance]);
  return (
    <Pane style={{ gap: 10 }}>
      {!perAccount && <Txt variant="section">{t('balances')}</Txt>}
      {rows.map(([label, value]) => (
        <Row key={label}>
          <Txt variant="small" style={{ flex: 1 }}>
            {t(label)}
          </Txt>
          <Money
            value={value}
            style={{ maxWidth: '50%', textAlign: 'right' }}
          />
        </Row>
      ))}
      {perAccount &&
        snapshot.accounts
          .filter((account) => account.openedOn <= report.throughDate)
          .map((account) => {
            const detail = monthlyReport(
              snapshot,
              report.month,
              today,
              account.id,
            );
            if (detail.status !== 'actual') return null;
            return (
              <View
                key={account.id}
                style={{
                  gap: 8,
                  paddingVertical: 10,
                  borderTopWidth: 1,
                  borderColor: p.line,
                }}
              >
                <Row style={{ justifyContent: 'flex-start' }}>
                  <Tile
                    icon={accountGlyph(snapshot.settings, account.id)}
                    size={32}
                  />
                  <Txt variant="label" style={{ flex: 1 }}>
                    {account.name}
                  </Txt>
                </Row>
                <Row style={{ alignItems: 'flex-start' }}>
                  <Metric
                    label={t('openingBalance')}
                    value={detail.openingBalance}
                  />
                  <Icon name="right" size={13} />
                  <Metric label={t(last)} value={detail.closingBalance} />
                </Row>
              </View>
            );
          })}
      <Txt variant="small">{t('carry')}</Txt>
    </Pane>
  );
}

const entryBatchSize = 20;

function CategoryDrilldown({
  categoryId,
  report,
  selectEntry,
  viewEntries,
}: {
  categoryId: string;
  report: ActualReport;
  selectEntry?: (entry: Transaction) => void;
  viewEntries: () => void;
}) {
  const { snapshot } = useFlow();
  const { t, locale } = useLabels();
  const p = usePalette();
  const hidden = useUi((s) => s.hidden);
  const [limit, setLimit] = useState(entryBatchSize);
  const category = snapshot.categories.find(({ id }) => id === categoryId);
  const amount =
    report.categories.find(
      (row) => row.categoryId === categoryId && row.kind === 'expense',
    )?.amount ?? 0;
  const entries = history(snapshot, {
    categoryId,
    kind: 'expense',
    month: report.month,
    through: report.throughDate,
  });
  return (
    <>
      <Metric label={t('expense')} value={amount} large />
      <Pane
        style={{
          minHeight: 106,
          justifyContent: 'center',
          backgroundColor: p.soft,
          borderRadius: 20,
        }}
      >
        <Row style={{ justifyContent: 'flex-start', gap: 13 }}>
          <Tile
            icon={category?.icon ?? 'layers'}
            tone={category?.color}
            size={52}
          />
          <View style={{ flex: 1, gap: 4 }}>
            <Txt variant="section">{categoryName(category, t)}</Txt>
            {!hidden && report.expense > 0 && (
              <Txt>
                {t('reportCategoryShare', {
                  percent: new Intl.NumberFormat(locale, {
                    style: 'percent',
                    maximumFractionDigits: 1,
                  }).format(amount / report.expense),
                })}
              </Txt>
            )}
          </View>
        </Row>
      </Pane>
      <View style={{ gap: 8 }}>
        <Txt variant="section">{t('reportCategoryEntries')}</Txt>
        {entries.length ? (
          <>
            {entries.slice(0, limit).map((entry) =>
              selectEntry ? (
                <EntryRow
                  key={entry.id}
                  transaction={entry}
                  onPress={() => selectEntry(entry)}
                />
              ) : (
                <Row key={entry.id}>
                  <Txt style={{ flex: 1 }}>
                    {entry.name || categoryName(category, t)}
                  </Txt>
                  <Money value={entry.amount} signed="−" />
                </Row>
              ),
            )}
            {entries.length > limit && (
              <Btn
                title={t('loadMore')}
                mode="ghost"
                onPress={() => setLimit(limit + entryBatchSize)}
              />
            )}
          </>
        ) : (
          <Empty>{t('noTransactions')}</Empty>
        )}
        <Btn title={t('viewEntries')} mode="ghost" onPress={viewEntries} />
      </View>
    </>
  );
}
