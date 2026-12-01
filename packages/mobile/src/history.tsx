import {
  checkedSum,
  daysInMonth,
  history,
  historyCalendar,
  normalizeSearch,
  type HistoryFilter,
  type Kind,
  type Snapshot,
  type Transaction,
} from '@flow/core';
import { Fragment, useEffect, useMemo, useState } from 'react';
import {
  BackHandler,
  Keyboard,
  Pressable,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { Calendar, DateField, MonthInput, MonthNavigation } from './calendar';
import { EntryRow, transactionDate } from './entry';
import {
  FlowButton,
  FlowFieldRow,
  FlowHeading,
  FlowStage,
  FlowTabs,
  RevealAmounts,
} from './entry-surfaces';
import { useAction, useFlow } from './flow';
import { type Label, useLabels } from './i18n';
import {
  categoryMeta,
  categoryName,
  axisDateTitle,
  civilDate,
  civilKey,
  dateTitle,
  displayInput,
  formatMoney,
  moneyInput,
  monthDays,
  monthTitle,
  validDate,
  validMonth,
} from './model';
import { Breakdown } from './overview';
import { PickerField } from './picker-fields';
import { accountGlyph, categoryPickerVisual } from './picker-icons';
import { heroInk, heroLine, usePalette, useUi } from './theme';
import {
  Btn,
  Empty,
  Field,
  HeroCopy,
  Icon,
  InlineError,
  Item,
  Money,
  Pane,
  Row,
  Sheet,
  Txt,
} from './ui';

const periods = [
  'month',
  'today',
  'week',
  'quarter',
  'year',
  'all',
  'custom',
] as const;
type Period = (typeof periods)[number];
const periodGlyphs = {
  month: 'calendar',
  today: 'calendar',
  week: 'calendar',
  quarter: 'calendar',
  year: 'calendar',
  all: 'layers',
  custom: 'edit',
} as const satisfies Record<Period, string>;
type Filters = {
  period: Period;
  kind: Kind | '';
  account: string;
  category: string;
  child: string;
  from: string;
  through: string;
  min: string;
  max: string;
  search: string;
  sort: 'newest' | 'largest';
};
const empty: Filters = {
  period: 'month',
  kind: '',
  account: '',
  category: '',
  child: '',
  from: '',
  through: '',
  min: '',
  max: '',
  search: '',
  sort: 'newest',
};
type Saved = { id: string; name: string; month: string; filters: Filters };

function bounds(
  period: Period,
  month: string,
  today: string,
  from: string,
  through: string,
): HistoryFilter {
  if (period === 'all') return { through: today };
  if (period === 'today') return { from: today, through: today };
  if (period === 'week') {
    const start = civilDate(today);
    start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
    return { from: civilKey(start), through: today };
  }
  if (period === 'custom')
    return {
      from: from || undefined,
      through: through && through < today ? through : today,
    };
  if (period === 'month') return { month, through: today };
  const year = month.slice(0, 4);
  const quarter = Math.floor((Number(month.slice(5)) - 1) / 3);
  const start =
    period === 'quarter'
      ? `${year}-${String(quarter * 3 + 1).padStart(2, '0')}`
      : `${year}-01`;
  const end =
    period === 'quarter'
      ? `${year}-${String(quarter * 3 + 3).padStart(2, '0')}`
      : `${year}-12`;
  const last = `${end}-${daysInMonth(end)}`;
  return { from: `${start}-01`, through: last < today ? last : today };
}

function loadSaved(raw: unknown): Saved[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((value): value is Saved => {
    if (
      typeof value !== 'object' ||
      value === null ||
      typeof value.id !== 'string' ||
      typeof value.name !== 'string' ||
      typeof value.month !== 'string' ||
      !validMonth(value.month) ||
      typeof value.filters !== 'object' ||
      !value.filters
    )
      return false;
    const f = value.filters;
    if (
      !periods.includes(f.period) ||
      !['', 'expense', 'income'].includes(f.kind) ||
      !['newest', 'largest'].includes(f.sort)
    )
      return false;
    if (
      ![
        'account',
        'category',
        'child',
        'from',
        'through',
        'min',
        'max',
        'search',
      ].every((key) => typeof f[key] === 'string')
    )
      return false;
    if (
      (f.from && !validDate(f.from)) ||
      (f.through && !validDate(f.through)) ||
      (f.from && f.through && f.from > f.through)
    )
      return false;
    try {
      return (
        (f.min ? moneyInput(f.min) : 0) <=
        (f.max ? moneyInput(f.max) : Number.MAX_SAFE_INTEGER)
      );
    } catch {
      return false;
    }
  });
}

function totals(snapshot: Snapshot, entries: Transaction[]) {
  const categories = new Map<string, number[]>();
  for (const item of entries) {
    if (item.kind !== 'expense') continue;
    const id =
      categoryMeta(snapshot, item.categoryId).parent?.id ?? item.categoryId;
    const row = categories.get(id);
    if (row) row.push(item.amount);
    else categories.set(id, [item.amount]);
  }
  try {
    const income = checkedSum(
      entries
        .filter((item) => item.kind === 'income')
        .map((item) => item.amount),
    );
    const expense = checkedSum(
      entries
        .filter((item) => item.kind === 'expense')
        .map((item) => item.amount),
    );
    return {
      income,
      expense,
      net: checkedSum([income, -expense]),
      categories: [...categories].map(([categoryId, amounts]) => ({
        categoryId,
        amount: checkedSum(amounts),
      })),
    };
  } catch {
    return null;
  }
}

function groupDate(
  date: string,
  today: string,
  locale: string,
  t: (key: Label) => string,
) {
  const yesterday = civilDate(today);
  yesterday.setDate(yesterday.getDate() - 1);
  const prefix =
    date === today
      ? t('today')
      : date === civilKey(yesterday)
        ? t('yesterday')
        : '';
  return prefix
    ? `${prefix} · ${new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'numeric' }).format(civilDate(date))}`
    : dateTitle(date, locale);
}

export function History({ select }: { select: (entry: Transaction) => void }) {
  const { today, snapshot, submit, service } = useFlow();
  const { t, locale, lang } = useLabels();
  const p = usePalette();
  const { width, fontScale } = useWindowDimensions();
  const hidden = useUi((s) => s.hidden);
  const current = today.slice(0, 7);
  const month = useUi((s) => s.month) || current;
  const [filter, setFilter] = useState(empty);
  const [day, setDay] = useState('');
  const [mode, setMode] = useState<'list' | 'calendar'>('list');
  const [searchOpen, setSearchOpen] = useState(false);
  const [toolsOpen, setToolsOpen] = useState(false);
  const [overlay, setOverlay] = useState<
    'filters' | 'period' | 'save' | 'custom' | 'day' | 'insights'
  >();
  const [name, setName] = useState('');
  const [shown, setShown] = useState(50);
  const action = useAction();
  const saved = loadSaved(snapshot.settings.savedFilters);
  const dismiss = () => {
    setOverlay(undefined);
    action.setError(undefined);
  };
  const update = (next: Partial<Filters>, clearDay = false) => {
    setFilter((value) => ({ ...value, ...next }));
    setShown(50);
    if (clearDay) setDay('');
  };
  const setMonth = (value: string) => {
    useUi.setState({ month: value });
    update({ period: 'month' }, true);
  };
  const pickPeriod = (period: Period) => {
    if (period !== 'month') setMode('list');
    if (period === 'today' || period === 'week')
      useUi.setState({ month: current });
    update({ period }, true);
  };
  useEffect(() => {
    if (overlay || (!searchOpen && mode === 'list')) return;
    const listener = BackHandler.addEventListener('hardwareBackPress', () => {
      if (searchOpen) {
        setSearchOpen(false);
        setFilter((value) => ({ ...value, search: '' }));
      } else {
        setMode('list');
        setDay('');
      }
      setShown(50);
      return true;
    });
    return () => listener.remove();
  }, [mode, overlay, searchOpen]);

  const base = useMemo(() => {
    const range = bounds(
      filter.period,
      month,
      today,
      filter.from,
      filter.through,
    );
    if (range.from && range.through && range.from > range.through) return [];
    try {
      const min = !hidden && filter.min ? moneyInput(filter.min) : 0;
      const max =
        !hidden && filter.max
          ? moneyInput(filter.max)
          : Number.MAX_SAFE_INTEGER;
      const searchFilter = {
        ...range,
        kind: filter.kind || undefined,
        categoryId: filter.child || filter.category || undefined,
        accountId: filter.account || undefined,
        query: hidden ? undefined : filter.search,
      };
      const canonical = history(snapshot, searchFilter);
      let matches = canonical;
      if (hidden && filter.search.trim()) {
        // Exact numeric searches in core match amounts. Private search matches visible text only.
        const query = normalizeSearch(filter.search);
        const accounts = new Map(
          snapshot.accounts.map((item) => [item.id, item.name]),
        );
        matches = canonical.filter((item) => {
          const { category, parent } = categoryMeta(snapshot, item.categoryId);
          return [
            item.name,
            item.note,
            accounts.get(item.accountId),
            category?.name,
            parent?.name,
            category && categoryName(category, t),
            parent && categoryName(parent, t),
          ].some((value) => value && normalizeSearch(value).includes(query));
        });
      } else if (lang === 'en' && filter.search.trim()) {
        const translatedSnapshot = {
          ...snapshot,
          categories: snapshot.categories.map((item) => ({
            ...item,
            name: categoryName(item, t),
          })),
        };
        const displayed = history(translatedSnapshot, searchFilter);
        const ids = new Set(
          [...canonical, ...displayed].map((item) => item.id),
        );
        matches = history(snapshot, {
          ...searchFilter,
          query: undefined,
        }).filter((item) => ids.has(item.id));
      }
      const result = matches.filter(
        (item) => item.amount >= min && item.amount <= max,
      );
      return !hidden && filter.sort === 'largest'
        ? result.sort((a, b) => b.amount - a.amount)
        : result;
    } catch {
      return [];
    }
  }, [filter, month, snapshot, today, lang, t, hidden]);
  const selectedDay =
    mode === 'calendar'
      ? day ||
        (month === current ? today : (base[0]?.occurredOn ?? `${month}-01`))
      : day;
  const entries = selectedDay
    ? base.filter((item) => item.occurredOn === selectedDay)
    : base;
  const stat = totals(snapshot, entries);
  const marked = new Set(base.map((item) => item.occurredOn));
  let daily: ReturnType<typeof historyCalendar> = [];
  try {
    if (filter.period === 'month')
      daily = historyCalendar({ ...snapshot, transactions: base });
  } catch {
    /* The transaction list remains usable. */
  }
  const dayValues = new Map(daily.map((item) => [item.date, item]));
  const peak = daily.reduce((max, item) => Math.max(max, item.expense), 1);
  const chips: { title: string; clear: () => void; id: string }[] = [];
  if (filter.category)
    chips.push({
      title: categoryName(
        snapshot.categories.find((item) => item.id === filter.category),
        t,
      ),
      clear: () => update({ category: '', child: '' }),
      id: 'category',
    });
  if (filter.child)
    chips.push({
      title: categoryName(
        snapshot.categories.find((item) => item.id === filter.child),
        t,
      ),
      clear: () => update({ child: '' }),
      id: 'child',
    });
  if (filter.account)
    chips.push({
      title:
        snapshot.accounts.find((item) => item.id === filter.account)?.name ??
        t('account'),
      clear: () => update({ account: '' }),
      id: 'account',
    });
  if (!hidden && (filter.min || filter.max))
    chips.push({
      title: t('amountRange'),
      clear: () => update({ min: '', max: '' }),
      id: 'amount',
    });
  if (day)
    chips.push({
      title: dateTitle(day, locale),
      clear: () => setDay(''),
      id: 'day',
    });
  const toggleDay = (date: string) => {
    setDay((value) => (mode === 'list' && value === date ? '' : date));
    setShown(50);
  };
  const selectDay = (date: string) => {
    setDay(date);
    setShown(50);
  };
  const dates = monthDays(month);
  const resetFilters = () => {
    setFilter(empty);
    setMode('list');
    setSearchOpen(false);
    setDay('');
    setShown(50);
  };
  const filterCount =
    chips.length +
    Number(!!filter.kind) +
    Number(!hidden && filter.sort !== 'newest') +
    Number(filter.period !== 'month');
  const scopeTitle =
    filter.period === 'month'
      ? monthTitle(month, locale)
      : filter.period === 'custom'
        ? [filter.from, filter.through]
            .filter(Boolean)
            .map((date) => dateTitle(date, locale))
            .join(' – ') || t('custom')
        : filter.period === 'year'
          ? `${t('year')} ${month.slice(0, 4)}`
          : filter.period === 'quarter'
            ? `${t('quarter')} ${Math.ceil(Number(month.slice(5)) / 3)} · ${month.slice(0, 4)}`
            : t(filter.period);
  const displayed = entries.slice(0, shown);
  const insights = (
    <Pane hero style={{ gap: 6, paddingVertical: 10 }}>
      <Row>
        <HeroCopy eyebrow>
          {t(day ? 'dailyExpense' : 'filteredExpense')}
        </HeroCopy>
        <Icon name="up" color={heroInk} />
      </Row>
      {stat ? (
        <Money big color={heroInk} value={stat.expense} />
      ) : (
        <HeroCopy>{t('overflow')}</HeroCopy>
      )}
      {filter.period === 'month' && !hidden && (
        <View>
          <View
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          >
            <Row style={{ height: 78, alignItems: 'stretch', gap: 2 }}>
              {dates.map((date) => {
                const expense = dayValues.get(date)?.expense ?? 0;
                return (
                  <Pressable
                    key={date}
                    accessibilityRole="button"
                    accessibilityLabel={`${dateTitle(date, locale)}: ${formatMoney(expense)} ₫`}
                    accessibilityState={{
                      selected: day === date,
                      disabled: date > today,
                    }}
                    disabled={date > today}
                    testID={`history-bar-${date}`}
                    onPress={() => {
                      toggleDay(date);
                      dismiss();
                    }}
                    style={{ flex: 1, justifyContent: 'flex-end' }}
                  >
                    <View
                      style={{
                        height: `${Math.max(4, (expense / peak) * 100)}%`,
                        backgroundColor: day === date ? '#fff' : '#a5c9af',
                        borderTopLeftRadius: 3,
                        borderTopRightRadius: 3,
                      }}
                    />
                  </Pressable>
                );
              })}
            </Row>
          </View>
          <Row>
            <HeroCopy>{axisDateTitle(dates[0], locale)}</HeroCopy>
            <HeroCopy>
              {axisDateTitle(dates[dates.length - 1], locale)}
            </HeroCopy>
          </Row>
        </View>
      )}
      {stat && (
        <Row
          style={{
            alignItems: 'flex-start',
            borderTopWidth: 1,
            borderColor: heroLine,
            paddingTop: 11,
            marginTop: 8,
          }}
        >
          <View style={{ flex: 1, gap: 4 }}>
            <HeroCopy>{t('income')}</HeroCopy>
            <Money value={stat.income} color={heroInk} />
          </View>
          <View style={{ flex: 1, gap: 4 }}>
            <HeroCopy>{t('net')}</HeroCopy>
            <Money value={stat.net} color={heroInk} />
          </View>
        </Row>
      )}
    </Pane>
  );
  const closeSearch = () => {
    Keyboard.dismiss();
    setSearchOpen(false);
    update({ search: '' });
  };
  const changeMode = (next: typeof mode) => {
    setMode(next);
    setDay('');
    setShown(50);
    if (next === 'calendar') update({ period: 'month' });
  };
  const viewToggle = (
    <FlowTabs
      value={mode}
      options={[
        { value: 'list', title: t('historyTimeline') },
        { value: 'calendar', title: t('calendar') },
      ]}
      onChange={changeMode}
      testID="history-view"
      compact={mode === 'calendar'}
    />
  );
  const newest = hidden || filter.sort === 'newest';
  return (
    <>
      <View style={{ gap: 13 }}>
        {searchOpen ? (
          <>
            <FlowHeading
              title={t('historySearchTitle')}
              close={closeSearch}
              testID="history-search-back"
            />
            <Row
              style={{
                minHeight: 58,
                paddingHorizontal: 14,
                backgroundColor: p.paper,
                borderRadius: 14,
                marginTop: 10,
              }}
            >
              <View style={{ flex: 1 }}>
                <Txt
                  variant="small"
                  style={{ fontSize: 11, fontWeight: '600' }}
                >
                  {t('search')}
                </Txt>
                <TextInput
                  accessibilityLabel={t('search')}
                  value={filter.search}
                  onChangeText={(search) => update({ search })}
                  autoFocus
                  placeholder={t('historySearchTitle')}
                  placeholderTextColor={p.muted}
                  selectionColor={p.accent}
                  testID="history-search"
                  returnKeyType="search"
                  maxLength={150}
                  style={{
                    minHeight: 30,
                    paddingVertical: 0,
                    fontSize: 14,
                    color: p.ink,
                  }}
                />
              </View>
              {!!filter.search && (
                <FlowButton
                  title=""
                  label={t('filterSearchClear')}
                  tone="ghost"
                  icon="close"
                  align="center"
                  style={{ width: 44, paddingHorizontal: 0 }}
                  onPress={() => update({ search: '' })}
                  testID="history-clear-search"
                />
              )}
            </Row>
            <Txt variant="small" style={{ marginTop: 10, fontSize: 14 }}>
              {t('historySearchCount', { count: entries.length })}
            </Txt>
          </>
        ) : mode === 'calendar' ? (
          <>
            <FlowHeading
              title={t('historyCalendarTitle')}
              close={() => changeMode('list')}
              testID="history-calendar-back"
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${t('period')}: ${scopeTitle}`}
              onPress={() => setOverlay('period')}
              testID="history-month-select"
              style={({ pressed }) => ({
                alignSelf: 'flex-start',
                minHeight: 44,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 8,
                justifyContent: 'center',
                opacity: pressed ? 0.7 : 1,
              })}
            >
              <Icon name={periodGlyphs[filter.period]} size={20} />
              <Txt variant="title" style={{ fontSize: 22, flexShrink: 1 }}>
                {scopeTitle}
              </Txt>
              <Icon name="down" color={p.muted} size={16} />
            </Pressable>
            {viewToggle}
            <Calendar
              month={month}
              selected={selectedDay}
              marked={marked}
              max={today}
              onSelect={toggleDay}
              testID="history-calendar"
              variant="flow"
            />
            {(width < 375 || fontScale > 1.25) && (
              <FlowButton
                title={t('chooseHistoryDay')}
                tone="surface"
                icon="calendar"
                onPress={() => setOverlay('day')}
                testID="history-calendar-choose-day"
              />
            )}
            <Txt variant="label" style={{ marginTop: 21, fontSize: 16 }}>
              {transactionDate(selectedDay, locale)}
            </Txt>
          </>
        ) : (
          <>
            <FlowHeading title={t('history')} />
            <Row style={{ gap: 8, alignItems: 'stretch' }}>
              <FlowButton
                title={filter.search || t('historySearchTitle')}
                tone="surface"
                icon="search"
                onPress={() => setSearchOpen(true)}
                testID="history-search-open"
                style={{ flex: 1 }}
              />
              <FlowButton
                title={`${t('filter')}${filterCount ? ` · ${filterCount}` : ''}`}
                icon="filter"
                onPress={() => setOverlay('filters')}
                testID="history-filter"
              />
            </Row>
            <Row style={{ gap: 12, alignItems: 'stretch' }}>
              <FlowButton
                title={scopeTitle}
                tone="surface"
                icon={periodGlyphs[filter.period]}
                trailing="down"
                onPress={() => setOverlay('period')}
                testID="history-month-select"
                style={{ flex: 1, justifyContent: 'space-between' }}
              />
              <Pressable
                accessibilityRole="button"
                testID="history-insights"
                onPress={() => setOverlay('insights')}
                style={({ pressed }) => ({
                  flex: 1,
                  minHeight: 48,
                  gap: 2,
                  opacity: pressed ? 0.72 : 1,
                })}
              >
                <Txt
                  variant="small"
                  style={{ fontSize: 12, fontWeight: '600' }}
                >
                  {t(
                    day
                      ? 'dailyExpense'
                      : filter.period === 'month' && !filterCount
                        ? 'spentThisMonth'
                        : 'filteredExpense',
                  )}
                </Txt>
                {stat ? (
                  <Money
                    big
                    value={stat.expense}
                    style={{ fontSize: 23, letterSpacing: -0.4 }}
                  />
                ) : (
                  <Txt variant="small">{t('overflow')}</Txt>
                )}
              </Pressable>
            </Row>
            {viewToggle}
          </>
        )}
        {!searchOpen && (chips.length > 0 || !!filter.kind) && (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {filter.kind && (
              <FlowButton
                title={t(filter.kind)}
                trailing="close"
                onPress={() => update({ kind: '' })}
                testID={`history-kind-${filter.kind}`}
              />
            )}
            {chips.map((chip) => (
              <FlowButton
                key={chip.id}
                title={chip.title}
                trailing="close"
                onPress={chip.clear}
                testID={`history-clear-${chip.id}`}
              />
            ))}
          </View>
        )}
        <View style={{ marginTop: searchOpen ? 0 : 3 }}>
          {!displayed.length && <Empty>{t('noMatches')}</Empty>}
          {displayed.map((entry, index) => (
            <Fragment key={entry.id}>
              {!searchOpen &&
                mode === 'list' &&
                (!newest ||
                  index === 0 ||
                  displayed[index - 1].occurredOn !== entry.occurredOn) && (
                  <Txt
                    variant="small"
                    style={{ marginTop: 6, marginBottom: 8, fontWeight: '600' }}
                  >
                    {groupDate(entry.occurredOn, today, locale, t)}
                  </Txt>
                )}
              <EntryRow
                transaction={entry}
                onPress={() => {
                  Keyboard.dismiss();
                  select(entry);
                }}
              />
            </Fragment>
          ))}
          {displayed.length < entries.length && (
            <FlowButton
              title={t('loadMore')}
              onPress={() => setShown((count) => count + 50)}
              testID="history-load-more"
              style={{ marginTop: 8 }}
            />
          )}
        </View>
      </View>
      {!searchOpen && mode === 'list' && (
        <View style={{ marginTop: 4 }}>
          <FlowButton
            title={t('savedFilters')}
            trailing={toolsOpen ? 'close' : 'down'}
            tone="ghost"
            onPress={() => setToolsOpen(!toolsOpen)}
            testID="history-tools"
            style={{ alignSelf: 'flex-start' }}
          />
        </View>
      )}
      {toolsOpen && !searchOpen && mode === 'list' && (
        <Pane style={{ gap: 6 }}>
          <Row style={{ flexWrap: 'wrap' }}>
            {filter.period === 'month' && (
              <FlowButton
                title={t('chooseHistoryDay')}
                icon="calendar"
                selected={!!day}
                onPress={() => setOverlay('day')}
                testID="history-choose-day"
              />
            )}
            {!!day && (
              <FlowButton
                title={t('clearHistoryDay')}
                onPress={() => selectDay('')}
                testID="history-clear-selected-day"
              />
            )}
            {filterCount > 0 && (
              <FlowButton
                title={t('clearFilters')}
                onPress={resetFilters}
                testID="history-clear-filters"
              />
            )}
          </Row>
          <Row>
            <Txt variant="section" style={{ flex: 1 }}>
              {t('savedFilters')}
            </Txt>
            <Btn
              title={t('saveFilter')}
              mode="round"
              icon="plus"
              iconOnly
              onPress={() => {
                setName('');
                setOverlay('save');
              }}
              testID="add-saved-filter"
            />
          </Row>
          {!saved.length && <Txt variant="small">{t('noFilters')}</Txt>}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {saved.map((item) => (
              <Row key={item.id} style={{ gap: 3, maxWidth: '100%' }}>
                <Btn
                  title={item.name}
                  mode="chip"
                  icon="filter"
                  onPress={() => {
                    setFilter(item.filters);
                    useUi.setState({
                      month: item.month <= current ? item.month : current,
                    });
                    setDay('');
                    setShown(50);
                    if (item.filters.period !== 'month') setMode('list');
                  }}
                  testID={`saved-filter-${item.id}`}
                />
                <Btn
                  title={`${t('removeFilter')}: ${item.name}`}
                  mode="round"
                  icon="close"
                  iconOnly
                  disabled={action.busy}
                  onPress={() =>
                    void action.run(() =>
                      submit({
                        type: 'settings.update',
                        settings: {
                          savedFilters: saved
                            .filter((value) => value.id !== item.id)
                            .map(encode),
                        },
                      }),
                    )
                  }
                  testID={`remove-filter-${item.id}`}
                />
              </Row>
            ))}
          </View>
          {overlay !== 'save' && <InlineError message={action.message} />}
        </Pane>
      )}
      {overlay === 'insights' && (
        <Sheet title={t('historyInsights')} close={dismiss}>
          {insights}
          <Breakdown categories={stat?.categories ?? []} />
        </Sheet>
      )}
      {overlay === 'day' && (
        <Sheet title={t('chooseHistoryDay')} close={dismiss}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: '2%' }}>
            {dates.map((date) => {
              const disabled = date > today;
              return (
                <Btn
                  key={date}
                  title={[
                    dateTitle(date, locale),
                    marked.has(date) ? t('hasTransactions') : null,
                    disabled ? t('futureDay') : null,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                  displayTitle={String(Number(date.slice(8)))}
                  icon={marked.has(date) ? 'journal' : 'calendar'}
                  mode="chip"
                  style={{
                    width: '32%',
                    minHeight: 48,
                    minWidth: 48,
                    marginBottom: 5,
                  }}
                  selected={selectedDay === date}
                  disabled={disabled}
                  onPress={() => {
                    selectDay(date);
                    dismiss();
                  }}
                  testID={`history-day-option-${date}`}
                />
              );
            })}
          </View>
        </Sheet>
      )}
      {overlay === 'period' && (
        <Sheet title={t('period')} close={dismiss}>
          <MonthNavigation
            month={month}
            max={current}
            setMonth={(value) => {
              setMonth(value);
              dismiss();
            }}
            testID="history-month"
          />
          {periods.map((value) => (
            <Btn
              key={value}
              selected={filter.period === value}
              title={t(value)}
              icon={periodGlyphs[value]}
              onPress={() => {
                if (value === 'custom') setOverlay('custom');
                else {
                  pickPeriod(value);
                  dismiss();
                }
              }}
              testID={`period-select-${value}`}
            />
          ))}
          <MonthInput
            initial={month}
            max={current}
            onPick={(value) => {
              setMonth(value);
              dismiss();
            }}
          />
        </Sheet>
      )}
      {(overlay === 'filters' || overlay === 'custom') && (
        <FilterForm
          filter={filter}
          month={month}
          custom={overlay === 'custom'}
          close={dismiss}
          apply={(next) => {
            pickPeriod(next.period);
            setFilter(next);
            setDay('');
            setShown(50);
            dismiss();
          }}
          reset={() => {
            resetFilters();
            dismiss();
          }}
        />
      )}
      {overlay === 'save' && (
        <Sheet title={t('saveFilter')} close={dismiss} blocked={action.busy}>
          <Field
            label={t('filterName')}
            value={name}
            onChangeText={setName}
            testID="saved-filter-name"
            maxLength={60}
          />
          <InlineError message={action.message} />
          <Btn
            title={t('save')}
            mode="primary"
            disabled={action.busy || !name.trim()}
            onPress={() =>
              void action.run(async () => {
                const item: Saved = {
                  id: service.newId(),
                  name: name.trim(),
                  month,
                  filters: filter,
                };
                await submit({
                  type: 'settings.update',
                  settings: { savedFilters: [...saved, item].map(encode) },
                });
                dismiss();
              })
            }
            testID="save-filter"
          />
        </Sheet>
      )}
    </>
  );
}

function encode(value: Saved) {
  return {
    id: value.id,
    name: value.name,
    month: value.month,
    filters: { ...value.filters },
  };
}

function FilterForm({
  filter,
  month,
  custom,
  close,
  apply,
  reset,
}: {
  filter: Filters;
  month: string;
  custom: boolean;
  close: () => void;
  apply: (value: Filters) => void;
  reset: () => void;
}) {
  const { snapshot, today } = useFlow();
  const { t, locale } = useLabels();
  const p = usePalette();
  const hidden = useUi((s) => s.hidden);
  const [revealOpen, setRevealOpen] = useState(false);
  const [picker, setPicker] = useState<
    'period' | 'kind' | 'category' | 'child' | 'account' | 'sort'
  >();
  const [draft, setDraft] = useState<Filters>({
    ...filter,
    ...(custom ? { period: 'custom' as const } : {}),
  });
  const [error, setError] = useState(false);
  const update = (value: Partial<Filters>) => {
    setDraft((prev) => ({ ...prev, ...value }));
    setError(false);
  };
  const choose = (
    items: {
      value: string;
      title: string;
      icon: string;
      tone?: string | null;
    }[],
  ) => [{ value: '', title: t('all'), icon: 'layers' }, ...items];
  const options = {
    period: periods.map((value) => ({
      value,
      title: t(value),
      icon: periodGlyphs[value],
    })),
    kind: choose(
      (['expense', 'income'] as const).map((value) => ({
        value,
        title: t(value),
        icon: value === 'expense' ? 'up' : 'in',
      })),
    ),
    category: choose(
      snapshot.categories
        .filter((item) => item.parentId === null)
        .map((item) => ({
          value: item.id,
          title: categoryName(item, t),
          ...categoryPickerVisual(snapshot, item.id),
        })),
    ),
    child: choose(
      snapshot.categories
        .filter((item) => item.parentId === draft.category)
        .map((item) => ({
          value: item.id,
          title: categoryName(item, t),
          ...categoryPickerVisual(snapshot, item.id),
        })),
    ),
    account: choose(
      snapshot.accounts.map((item) => ({
        value: item.id,
        title: item.name,
        icon: accountGlyph(snapshot.settings, item.id),
      })),
    ),
    sort: (['newest', 'largest'] as const).map((value) => ({
      value,
      title: t(value),
      icon: value === 'newest' ? 'calendar' : 'sort',
    })),
  };
  const titles = {
    period: 'period',
    kind: 'filterKind',
    category: 'category',
    child: 'children',
    account: 'account',
    sort: 'sort',
  } as const;
  const option = (name: keyof typeof options) => {
    const selected:
      { title: string; icon: string; tone?: string | null } | undefined =
      options[name].find(({ value }) => value === draft[name]);
    return (
      <PickerField
        label={t(titles[name])}
        value={
          name === 'period' && draft.period === 'month'
            ? monthTitle(month, locale)
            : (selected?.title ?? t('all'))
        }
        icon={selected?.icon ?? 'layers'}
        tone={selected?.tone}
        onPress={() => setPicker(name)}
        testID={`filter-${name}`}
      />
    );
  };
  if (revealOpen)
    return (
      <RevealAmounts
        close={() => setRevealOpen(false)}
        reveal={() => setRevealOpen(false)}
      />
    );
  if (picker)
    return (
      <FlowStage title={t(titles[picker])} close={() => setPicker(undefined)}>
        {options[picker].map((item) => (
          <Item
            key={item.value}
            title={item.title}
            icon={item.icon}
            tone={'tone' in item ? item.tone : undefined}
            selected={draft[picker] === item.value}
            trailing={
              draft[picker] === item.value ? (
                <Icon name="check" size={17} />
              ) : undefined
            }
            onPress={() => {
              const { value } = item;
              if (picker === 'sort' && value === 'largest' && hidden) {
                setRevealOpen(true);
                return;
              }
              update(
                picker === 'category'
                  ? { category: value, child: '' }
                  : { [picker]: value },
              );
              setPicker(undefined);
            }}
            testID={
              picker === 'kind'
                ? `history-kind-${item.value || 'all'}`
                : `filter-${picker}-${item.value}`
            }
          />
        ))}
      </FlowStage>
    );
  return (
    <FlowStage
      title={t('filters')}
      close={close}
      footer={
        <>
          <InlineError message={error ? t('rangeError') : undefined} />
          <FlowButton
            title={t('clearFilters')}
            onPress={reset}
            testID="filter-reset"
          />
          <FlowButton
            title={t('applyFilters')}
            onPress={() => {
              try {
                if (
                  draft.period === 'custom' &&
                  ((draft.from &&
                    (!validDate(draft.from) || draft.from > today)) ||
                    (draft.through &&
                      (!validDate(draft.through) || draft.through > today)) ||
                    (draft.from && draft.through && draft.from > draft.through))
                ) {
                  setError(true);
                  return;
                }
                const min = !hidden && draft.min ? moneyInput(draft.min) : 0;
                const max =
                  !hidden && draft.max
                    ? moneyInput(draft.max)
                    : Number.MAX_SAFE_INTEGER;
                if (min > max) {
                  setError(true);
                  return;
                }
                apply(
                  draft.period === 'custom'
                    ? draft
                    : { ...draft, from: '', through: '' },
                );
              } catch {
                setError(true);
              }
            }}
            tone="primary"
            style={{ minHeight: 52 }}
            testID="filter-apply"
          />
        </>
      }
    >
      <View style={{ marginTop: 12 }}>{option('period')}</View>
      {draft.period === 'custom' && (
        <>
          <DateField
            title={t('from')}
            testID="filter-from"
            value={draft.from}
            onChange={(from) => update({ from })}
            today={today}
            max={draft.through || today}
          />
          <DateField
            title={t('through')}
            testID="filter-through"
            value={draft.through}
            onChange={(through) => update({ through })}
            today={today}
            min={draft.from || undefined}
            max={today}
          />
        </>
      )}
      {option('kind')}
      {option('category')}
      {!!draft.category && option('child')}
      {option('account')}
      <Row style={{ alignItems: 'stretch', gap: 8 }}>
        {(['min', 'max'] as const).map((key) => {
          const label = t(key === 'min' ? 'minAmount' : 'maxAmount');
          return hidden ? (
            <FlowFieldRow
              key={key}
              label={label}
              value={key === 'min' || draft.max ? '••••••' : t('optional')}
              onPress={() => setRevealOpen(true)}
              testID={`filter-${key}-amount`}
              style={{ flex: 1 }}
            />
          ) : (
            <View
              key={key}
              style={{
                flex: 1,
                minHeight: 58,
                backgroundColor: p.paper,
                borderRadius: 14,
                paddingHorizontal: 14,
                paddingTop: 5,
              }}
            >
              <Txt variant="small" style={{ fontSize: 11, fontWeight: '600' }}>
                {label}
              </Txt>
              <TextInput
                accessibilityLabel={label}
                value={displayInput(draft[key])}
                onChangeText={(value) => update({ [key]: displayInput(value) })}
                keyboardType="number-pad"
                placeholder={key === 'min' ? '0 ₫' : t('optional')}
                placeholderTextColor={p.muted}
                selectionColor={p.accent}
                maxLength={22}
                testID={`filter-${key}-amount`}
                style={{
                  minHeight: 34,
                  padding: 0,
                  fontSize: 14,
                  color: p.ink,
                }}
              />
            </View>
          );
        })}
      </Row>
      {option('sort')}
    </FlowStage>
  );
}
