import {
  daysInMonth,
  historyCalendar,
  monthlyReport,
  type Snapshot,
} from '@flow/core';
import { type ReactNode, useState } from 'react';
import { Pressable, View, useWindowDimensions } from 'react-native';
import Svg, { G, Line, Path, Rect, Text as SvgText } from 'react-native-svg';
import { useLabels } from './i18n';
import { categoryName, civilDate, monthTitle, shiftMonth } from './model';
import { Metric, OverviewTabs } from './overview-shared';
import { usePalette, useUi } from './theme';
import { Empty, Icon, Money, Row, Txt } from './ui';

export type ActualReport = Extract<
  ReturnType<typeof monthlyReport>,
  { status: 'actual' }
>;
type CategoryRow = ActualReport['categories'][number];

export function ReportMap({
  report,
  snapshot,
  selectCategory,
}: {
  report: ActualReport;
  snapshot: Snapshot;
  selectCategory: (id: string) => void;
}) {
  const { t, locale } = useLabels();
  const p = usePalette();
  const hidden = useUi((s) => s.hidden);
  const { fontScale } = useWindowDimensions();
  const rows = report.categories
    .filter((row) => row.kind === 'expense')
    .map((row) => ({
      ...row,
      name: categoryName(
        snapshot.categories.find((category) => category.id === row.categoryId),
        t,
      ),
    }))
    .sort((a, b) =>
      hidden ? a.name.localeCompare(b.name, locale) : b.amount - a.amount,
    );
  const total = Math.max(report.income, report.expense);
  const surplus = !hidden && report.netIncome > 0;
  const height = (rows.length + Number(surplus)) * 65;
  const compact = fontScale > 1.45;
  return (
    <View style={{ gap: 20 }}>
      <Metric label={t('income')} value={report.income} income />
      {!hidden && report.netIncome < 0 && (
        <Metric
          label={t('reportShortfall')}
          value={Math.abs(report.netIncome)}
        />
      )}
      {(rows.length > 0 || surplus) && (
        <Row style={{ alignItems: 'flex-start', gap: 9 }}>
          {!compact && (
            <View style={{ flex: 1.03, minWidth: 0 }}>
              {hidden ? (
                <Txt variant="small">{t('reportHiddenChart')}</Txt>
              ) : (
                <FlowBands
                  rows={rows}
                  height={height}
                  total={total}
                  net={report.netIncome}
                  income={report.income}
                />
              )}
            </View>
          )}
          <View style={{ flex: 1, minWidth: 0 }}>
            {rows.map((row) => (
              <Pressable
                key={row.categoryId}
                testID={`report-category-${row.categoryId}`}
                accessibilityRole="button"
                onPress={() => selectCategory(row.categoryId)}
                style={({ pressed }) => ({
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 5,
                  minHeight: 65,
                  opacity: pressed ? 0.7 : 1,
                })}
              >
                <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
                  <Txt variant="label">{row.name}</Txt>
                  <Money value={row.amount} />
                </View>
                <Icon name="right" color={p.muted} size={15} />
              </Pressable>
            ))}
            {surplus && (
              <View style={{ minHeight: 65, justifyContent: 'center', gap: 3 }}>
                <Txt variant="label">{t('net')}</Txt>
                <Money value={report.netIncome} signed="+" />
              </View>
            )}
          </View>
        </Row>
      )}
      {hidden && (compact || !rows.length) && (
        <Txt variant="small">{t('reportHiddenChart')}</Txt>
      )}
      {!hidden && total === 0 && <Empty>{t('reportNoChart')}</Empty>}
      <Txt variant="small">{t('reportNetNote')}</Txt>
      <Row style={{ alignItems: 'flex-start' }}>
        <Metric label={t('spent')} value={report.expense} />
        <Metric label={t('net')} value={report.netIncome} signed />
      </Row>
    </View>
  );
}

function FlowBands({
  rows,
  height,
  total,
  net,
  income,
}: {
  rows: CategoryRow[];
  height: number;
  total: number;
  net: number;
  income: number;
}) {
  const p = usePalette();
  if (!height || !total) return null;
  const colors = p.dark
    ? ['#bc829b', '#bb975c', '#9d90b3', '#8ca1be']
    : ['#ac778e', '#c09555', '#a896bf', '#819dbb'];
  const entries = [
    ...rows.map(({ categoryId, amount }, index) => ({
      id: categoryId,
      amount,
      color: colors[index % colors.length]!,
    })),
    ...(net > 0 ? [{ id: 'net', amount: net, color: p.green }] : []),
  ];
  const largest = Math.max(...entries.map(({ amount }) => amount));
  const groupHeight = Math.min(150, height - 13, (54 * total) / largest);
  const x1 = 6;
  const x2 = 176;
  const points = entries.reduce<{
    bands: {
      id: string;
      color: string;
      path: string;
      end: number;
      thickness: number;
    }[];
    offset: number;
  }>(
    ({ bands, offset }, entry, index) => {
      const thickness = (entry.amount / total) * groupHeight;
      const start = 6 + offset;
      const end = index * 65 + (65 - thickness) / 2;
      bands.push({
        ...entry,
        thickness,
        end,
        path: `M${x1} ${start} C65 ${start} 116 ${end} ${x2} ${end} V${end + thickness} C116 ${end + thickness} 65 ${start + thickness} ${x1} ${start + thickness} Z`,
      });
      return { bands, offset: offset + thickness };
    },
    { bands: [], offset: 0 },
  );
  const incomeHeight = (income / total) * groupHeight;
  return (
    <Svg
      width="100%"
      height={height}
      viewBox={`0 0 180 ${height}`}
      preserveAspectRatio="none"
      accessible={false}
      importantForAccessibility="no-hide-descendants"
    >
      {points.bands.map(({ id, color, path }) => (
        <Path key={`band-${id}`} d={path} fill={color} fillOpacity={0.76} />
      ))}
      {points.bands.map(({ id, color, end, thickness }) => (
        <Rect
          key={`node-${id}`}
          x={x2 - 1}
          y={end}
          width={5}
          height={thickness}
          fill={color}
          rx={1.8}
        />
      ))}
      {incomeHeight > 0 && (
        <Rect
          x={2}
          y={6}
          width={5}
          height={incomeHeight}
          fill={p.green}
          rx={1.8}
        />
      )}
      {incomeHeight < groupHeight && (
        <Rect
          x={2}
          y={incomeHeight + 6}
          width={5}
          height={groupHeight - incomeHeight}
          fill={p.accent}
          rx={1.8}
        />
      )}
    </Svg>
  );
}

const monthlyTab = 'report-trend-monthly';
const dailyTab = 'report-trend-daily';

function cumulative(snapshot: Snapshot, month: string, days: number) {
  const activity = historyCalendar(snapshot, {
    from: `${month}-01`,
    through: `${month}-${String(days).padStart(2, '0')}`,
    kind: 'expense',
  });
  const byDay = new Map(
    activity.map((row) => [Number(row.date.slice(8)), row.expense]),
  );
  let total = 0;
  return Array.from({ length: days + 1 }, (_, index) => {
    total += byDay.get(index) ?? 0;
    return total;
  });
}

export function ReportTrend({
  snapshot,
  today,
  report,
}: {
  snapshot: Snapshot;
  today: string;
  report: ActualReport;
}) {
  const { t, locale } = useLabels();
  const hidden = useUi((s) => s.hidden);
  const [selected, setSelected] = useState(monthlyTab);
  const monthly = selected === monthlyTab;
  const month = report.month;
  const previousMonth = shiftMonth(month, -1);
  const previous =
    previousMonth !== month
      ? monthlyReport(snapshot, previousMonth, today)
      : null;
  const day = Number(report.throughDate.slice(8));
  const comparisonDays = previous
    ? Math.min(day, daysInMonth(previousMonth))
    : day;
  const throughDay = monthly ? day : comparisonDays;
  const latest = month === today.slice(0, 7);
  return (
    <View style={{ gap: 17 }}>
      <OverviewTabs
        selected={selected}
        onChange={setSelected}
        items={[
          { id: monthlyTab, title: t('reportMonthly') },
          { id: dailyTab, title: t('reportCumulative') },
        ]}
      />
      <Txt variant="section">
        {monthly
          ? t('reportSixMonths')
          : t('reportDailyThrough', { day: throughDay })}
      </Txt>
      {hidden ? (
        <Empty>{t('reportHiddenChart')}</Empty>
      ) : monthly ? (
        <MonthlyTrend snapshot={snapshot} today={today} report={report} />
      ) : (
        <DailyTrend
          snapshot={snapshot}
          month={month}
          previousMonth={previous ? previousMonth : null}
          days={comparisonDays}
        />
      )}
      {monthly && (
        <>
          <Metric label={monthTitle(month, locale)} value={report.expense} />
          {previous?.status === 'actual' && (
            <Metric
              label={monthTitle(previousMonth, locale)}
              value={previous.expense}
            />
          )}
          <Txt variant="small">{t(latest ? 'partial' : 'completed')}</Txt>
        </>
      )}
      {!monthly && previous && (
        <Txt variant="small">
          {t(
            comparisonDays === day ? 'reportSameDays' : 'reportCumulativeNote',
          )}
        </Txt>
      )}
    </View>
  );
}

function MonthlyTrend({
  snapshot,
  today,
  report,
}: {
  snapshot: Snapshot;
  today: string;
  report: ActualReport;
}) {
  const { t, locale } = useLabels();
  const p = usePalette();
  const rows = [
    ...new Set(
      Array.from({ length: 6 }, (_, index) =>
        shiftMonth(report.month, index - 5),
      ),
    ),
  ]
    .sort()
    .map((month) =>
      month === report.month ? report : monthlyReport(snapshot, month, today),
    )
    .filter((row): row is ActualReport => row.status === 'actual');
  const formatter = new Intl.DateTimeFormat(locale, { month: 'short' });
  const name = (month: string) => formatter.format(civilDate(month));
  const max = Math.max(
    ...rows.flatMap(({ income, expense }) => [income, expense]),
    0,
  );
  const expenseColor = p.roseTrack;
  const incomeColor = p.sage;
  if (!max) return <Empty>{t('reportNoChart')}</Empty>;
  return (
    <>
      <Legend
        items={[
          { title: t('income'), color: incomeColor },
          { title: t('expense'), color: expenseColor },
        ]}
      />
      <TrendPlot
        max={max}
        label={rows
          .map(
            ({ month, income, expense }) =>
              `${monthTitle(month, locale)}: ${t('income')} ${chartMoney(income, locale)}, ${t('expense')} ${chartMoney(expense, locale)}`,
          )
          .join('; ')}
      >
        {({ left, bottom, width, y }) => {
          const group = width / rows.length;
          const bar = Math.min(16, group * 0.32);
          return rows.map(({ month, income, expense }, index) => {
            const x = left + group * (index + 0.5);
            return (
              <G key={month}>
                <Rect
                  x={x - bar - 1.5}
                  y={y(income)}
                  width={bar}
                  height={bottom - y(income)}
                  fill={incomeColor}
                  rx={2}
                />
                <Rect
                  x={x + 1.5}
                  y={y(expense)}
                  width={bar}
                  height={bottom - y(expense)}
                  fill={expenseColor}
                  rx={2}
                />
                <SvgText
                  x={x}
                  y={bottom + 18}
                  textAnchor="middle"
                  fontSize={11}
                  fill={p.muted}
                >
                  {name(month)}
                </SvgText>
              </G>
            );
          });
        }}
      </TrendPlot>
    </>
  );
}

function DailyTrend({
  snapshot,
  month,
  previousMonth,
  days,
}: {
  snapshot: Snapshot;
  month: string;
  previousMonth: string | null;
  days: number;
}) {
  const { t, locale } = useLabels();
  const p = usePalette();
  const now = cumulative(snapshot, month, days);
  const previous = previousMonth
    ? cumulative(snapshot, previousMonth, days)
    : null;
  const currentTotal = now[days] ?? 0;
  const previousTotal = previous?.[days] ?? 0;
  const max = Math.max(currentTotal, previousTotal);
  return (
    <>
      <Legend
        items={[
          { title: monthTitle(month, locale), color: p.accent },
          ...(previous
            ? [{ title: t('reportPreviousToDate'), color: p.muted }]
            : []),
        ]}
      />
      {max ? (
        <TrendPlot max={max} label={t('reportDailyThrough', { day: days })}>
          {({ left, bottom, width, y }) => {
            const x = (index: number) => left + (index / days) * width;
            const path = (values: number[]) =>
              values
                .map(
                  (amount, index) =>
                    `${index === 0 ? 'M' : 'L'}${x(index)} ${y(amount)}`,
                )
                .join(' ');
            return (
              <>
                {previous && (
                  <Path
                    d={path(previous)}
                    stroke={p.muted}
                    strokeWidth={2}
                    strokeDasharray="5 4"
                    fill="none"
                  />
                )}
                <Path
                  d={path(now)}
                  stroke={p.accent}
                  strokeWidth={2.4}
                  fill="none"
                />
                {[
                  ...new Set(
                    [1, 7, 14, 21].filter((day) => day < days).concat(days),
                  ),
                ].map((day) => (
                  <SvgText
                    key={day}
                    x={x(day)}
                    y={bottom + 18}
                    textAnchor={day === days ? 'end' : 'middle'}
                    fontSize={11}
                    fill={p.muted}
                  >
                    {day}
                  </SvgText>
                ))}
              </>
            );
          }}
        </TrendPlot>
      ) : (
        <Empty>{t('reportNoChart')}</Empty>
      )}
      <Metric label={monthTitle(month, locale)} value={currentTotal} />
      {previous && (
        <Metric label={t('reportPreviousToDate')} value={previousTotal} />
      )}
    </>
  );
}

function chartMoney(value: number, locale: string) {
  return `${new Intl.NumberFormat(locale).format(value)} ₫`;
}

function Legend({ items }: { items: { title: string; color: string }[] }) {
  return (
    <Row style={{ alignItems: 'flex-start' }}>
      {items.map(({ title, color }) => (
        <Row
          key={title}
          style={{ flex: 1, justifyContent: 'flex-start', gap: 7 }}
        >
          <View
            style={{
              width: 10,
              height: 10,
              backgroundColor: color,
              borderRadius: 2,
            }}
          />
          <Txt variant="small" style={{ flex: 1 }}>
            {title}
          </Txt>
        </Row>
      ))}
    </Row>
  );
}

type Plot = {
  left: number;
  bottom: number;
  width: number;
  y: (amount: number) => number;
};

function TrendPlot({
  max,
  label,
  children,
}: {
  max: number;
  label: string;
  children: (plot: Plot) => ReactNode;
}) {
  const p = usePalette();
  const { locale } = useLabels();
  const left = 41;
  const right = 339;
  const top = 16;
  const bottom = 167;
  const magnitude = 10 ** Math.floor(Math.log10(max));
  const step = Math.max(
    1,
    Math.ceil(max / 3 / (magnitude / 2)) * (magnitude / 2),
  );
  const bound = step * 3;
  const y = (value: number) => bottom - (value / bound) * (bottom - top);
  const formatter = new Intl.NumberFormat(locale, {
    notation: 'compact',
    maximumFractionDigits: 1,
  });
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label}>
      <Svg
        width="100%"
        height={190}
        viewBox="0 0 346 190"
        accessible={false}
        importantForAccessibility="no-hide-descendants"
      >
        {[0, step, step * 2, bound].map((amount) => (
          <G key={amount}>
            <Line
              x1={left}
              x2={right}
              y1={y(amount)}
              y2={y(amount)}
              stroke={p.line}
              strokeWidth={1}
            />
            <SvgText
              x={left - 5}
              y={y(amount) + 4}
              textAnchor="end"
              fontSize={10}
              fill={p.muted}
            >
              {formatter.format(amount)}
            </SvgText>
          </G>
        ))}
        {children({ left, bottom, width: right - left, y })}
      </Svg>
    </View>
  );
}
