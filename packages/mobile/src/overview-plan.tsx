import { budgetStatus, monthlyReport } from '@flow/core';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useAction, useFlow } from './flow';
import { useLabels } from './i18n';
import { categoryName, displayInput, moneyInput, monthTitle } from './model';
import { Breakdown, OverviewTabs } from './overview-shared';
import { PickerField } from './picker-fields';
import { categoryVisual } from './picker-icons';
import { usePalette, useUi } from './theme';
import {
  Btn,
  Empty,
  Field,
  Icon,
  InlineError,
  Item,
  Money,
  Pane,
  Row,
  Sheet,
  Tile,
  Txt,
} from './ui';

type ActualBudget = Extract<
  ReturnType<typeof budgetStatus>,
  { status: 'actual' }
>;
type Budget = ActualBudget['budgets'][number];

export function BudgetRow({
  budget,
  onPress,
}: {
  budget: Budget;
  onPress?: () => void;
}) {
  const { snapshot } = useFlow();
  const { t, locale } = useLabels();
  const p = usePalette();
  const hidden = useUi((s) => s.hidden);
  const category = snapshot.categories.find(
    (item) => item.id === budget.categoryId,
  );
  const over = budget.overBudget > 0;
  const ratio = budget.limitAmount ? budget.spent / budget.limitAmount : null;
  const full = !over && ratio === 1;
  // This is a visual warning only; the ledger owns the actual over-budget status.
  const near = ratio !== null && ratio >= 0.8 && ratio < 1;
  const warning = p.dark ? '#ebbc83' : '#87531d';
  const tone = hidden
    ? p.muted
    : over || full
      ? p.red
      : near
        ? warning
        : p.green;
  const emphasized = !hidden && (near || full || over);
  const progress = Math.min(1, ratio ?? (over ? 1 : 0));
  const limitMarker = ratio !== null && ratio > 1 ? 1 / ratio : 0;
  const detail = (
    <>
      <Row>
        <Tile
          icon={category?.icon ?? 'layers'}
          tone={category?.color}
          size={30}
        />
        <Txt variant="label" style={{ flex: 1 }}>
          {categoryName(category, t)}
        </Txt>
        {!hidden && ratio !== null && (
          <Txt variant="label" color={tone}>
            {new Intl.NumberFormat(locale, { style: 'percent' }).format(ratio)}
          </Txt>
        )}
        {hidden && budget.limitAmount !== null && (
          <Txt variant="label" color={p.muted}>
            •••
          </Txt>
        )}
        {onPress && <Icon name="right" color={p.muted} size={16} />}
      </Row>
      <Row style={{ justifyContent: 'flex-start', flexWrap: 'wrap', gap: 5 }}>
        <Txt variant="small">{t('spent')}</Txt>
        <Money value={budget.spent} color={p.muted} />
        {budget.limitAmount !== null && (
          <>
            <Txt variant="small">/ {t('plannedLimit')}</Txt>
            <Money value={budget.limitAmount} color={p.muted} />
          </>
        )}
      </Row>
      {!hidden && budget.limitAmount !== null && (
        <View accessible={false} style={{ height: 8 }}>
          <View
            style={{
              borderRadius: 4,
              flex: 1,
              overflow: 'hidden',
              backgroundColor: over
                ? p.dark
                  ? '#c06c82'
                  : '#cc5c6d'
                : near
                  ? p.dark
                    ? '#634f3a'
                    : '#ead7b6'
                  : p.dark
                    ? p.line
                    : '#dce7dc',
            }}
          >
            <View
              style={{
                width: `${(over ? limitMarker : progress) * 100}%`,
                height: '100%',
                backgroundColor: tone,
                borderRadius: over ? 0 : 4,
              }}
            />
          </View>
          {limitMarker > 0 && (
            <View
              style={{
                position: 'absolute',
                top: -4,
                bottom: -4,
                left: `${limitMarker * 100}%`,
                width: 2,
                backgroundColor: p.ink,
              }}
            />
          )}
        </View>
      )}
      {budget.remaining === null ? (
        <Txt variant="small">{t('noBudget')}</Txt>
      ) : hidden ? (
        <Txt variant="small">{t('hiddenAmount')}</Txt>
      ) : (
        <Row style={{ justifyContent: 'flex-start', flexWrap: 'wrap', gap: 6 }}>
          <Icon
            name={over || near || full ? 'warning' : 'check'}
            color={tone}
            size={15}
          />
          <Txt variant="small" color={tone}>
            {over
              ? t('over')
              : full
                ? t('budgetLimitReached')
                : near
                  ? `${t('budgetNearLimit')} · ${t('remaining')}`
                  : t('remaining')}
          </Txt>
          {!full && <Money value={Math.abs(budget.remaining)} color={tone} />}
        </Row>
      )}
      {budget.effectiveMonth !== null && (
        <Txt variant="small" style={{ fontSize: 11 }}>
          {t('effective')} {monthTitle(budget.effectiveMonth, locale)}
        </Txt>
      )}
    </>
  );
  const style = {
    padding: 14,
    gap: 8,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: emphasized ? tone : 'transparent',
    backgroundColor: !emphasized
      ? p.paper
      : near
        ? p.dark
          ? p.sand
          : '#fcf0d7'
        : p.dark
          ? p.soft
          : '#fce6e5',
  };
  return onPress ? (
    <Pressable
      accessibilityRole="button"
      style={({ pressed }) => [style, { opacity: pressed ? 0.72 : 1 }]}
      testID={`budget-${budget.categoryId}`}
      onPress={onPress}
    >
      {detail}
    </Pressable>
  ) : (
    <View style={style}>{detail}</View>
  );
}

export function Budgets({
  edit,
  go,
}: {
  edit: (id?: string) => void;
  go: (to: 'review' | 'reports' | 'recurring') => void;
}) {
  const { snapshot, today } = useFlow();
  const { t, locale } = useLabels();
  const month = today.slice(0, 7);
  const state = budgetStatus(snapshot, month, today);
  if (state.status !== 'actual') return null;
  const report = monthlyReport(snapshot, month, today);
  const configured = state.budgets.filter(
    (budget) => budget.limitAmount !== null,
  );
  const unconfigured = state.budgets.filter(
    (budget) => budget.limitAmount === null,
  );
  const [activeTab, recurringTab] = ['plan-budgets', 'plan-recurring'] as const;
  return (
    <>
      <OverviewTabs
        variant="plan"
        selected={activeTab}
        items={[
          { id: activeTab, title: t('budget') },
          { id: recurringTab, title: t('recurring') },
        ]}
        onChange={(id) => {
          if (id === recurringTab) go('recurring');
        }}
      />
      <Row>
        <Txt variant="small" style={{ flex: 1 }}>
          {monthTitle(month, locale)}
        </Txt>
        <Btn
          mode="ghost"
          title={t('add')}
          icon="plus"
          onPress={() => edit()}
          style={{ minHeight: 44 }}
          testID="add-budget"
        />
      </Row>
      {configured.length === 0 && (
        <Pane>
          <Empty>{t('noBudget')}</Empty>
        </Pane>
      )}
      <View style={{ gap: 10 }}>
        {[...configured, ...unconfigured].map((budget) => (
          <BudgetRow
            budget={budget}
            key={budget.categoryId}
            onPress={
              snapshot.categories.some(
                (item) =>
                  item.id === budget.categoryId && item.archivedAt === null,
              )
                ? () => edit(budget.categoryId)
                : undefined
            }
          />
        ))}
      </View>
      <Txt variant="small">{t('noRollover')}</Txt>
      <Pane style={{ gap: 4 }}>
        <Item
          title={t('review')}
          icon="calendar"
          onPress={() => {
            useUi.setState({ month });
            go('review');
          }}
          testID="plan-review"
        />
        <Item
          title={t('reports')}
          icon="chart"
          onPress={() => {
            useUi.setState({ month });
            go('reports');
          }}
          testID="plan-reports"
        />
      </Pane>
      <Breakdown
        categories={
          report.status === 'actual'
            ? report.categories.filter((item) => item.kind === 'expense')
            : []
        }
      />
    </>
  );
}

export function BudgetForm({ id, close }: { id?: string; close: () => void }) {
  const { submit, today, snapshot, generation } = useFlow();
  const [startedGeneration] = useState(generation);
  const { t, locale } = useLabels();
  const p = usePalette();
  const hidden = useUi((s) => s.hidden);
  const month = today.slice(0, 7);
  const query = budgetStatus(snapshot, month, today);
  const limitFor = (categoryId?: string) =>
    query.status === 'actual'
      ? query.budgets.find((budget) => budget.categoryId === categoryId)
          ?.limitAmount
      : null;
  const existingLimit = limitFor(id);
  const [categoryId, setCategory] = useState(id ?? '');
  const [amount, setAmount] = useState(
    hidden || existingLimit == null ? '' : displayInput(String(existingLimit)),
  );
  const action = useAction();
  const categories = snapshot.categories.filter(
    (category) =>
      category.kind === 'expense' &&
      category.parentId === null &&
      category.archivedAt === null,
  );
  const selected = categories.find((category) => category.id === categoryId);
  return (
    <Sheet
      title={t(existingLimit == null ? 'newBudget' : 'editBudget')}
      close={close}
      blocked={action.busy}
      footer={
        <>
          <InlineError message={action.message} />
          <Btn
            title={t('saveBudget')}
            mode="primary"
            disabled={action.busy || !categoryId || !amount.trim()}
            onPress={() =>
              void action.run(async () => {
                await submit(
                  {
                    type: 'budget.set',
                    categoryId,
                    limitAmount: moneyInput(amount),
                  },
                  startedGeneration,
                );
                close();
              })
            }
            style={{ minHeight: 52 }}
            testID="save-budget"
          />
        </>
      }
    >
      <PickerField
        label={t('category')}
        value={selected ? categoryName(selected, t) : t('selectCategory')}
        {...categoryVisual(selected)}
      />
      <Field
        label={t('monthlyLimit')}
        value={amount}
        onChangeText={(value) => setAmount(displayInput(value))}
        keyboardType="number-pad"
        secureTextEntry={hidden}
        testID="budget-limit"
      />
      <Txt variant="section" style={{ marginTop: 12 }}>
        {t('categories')}
      </Txt>
      <View
        accessibilityRole="radiogroup"
        testID="budget-category"
        style={{ gap: 7 }}
      >
        {categories.map((category) => {
          const checked = category.id === categoryId;
          return (
            <Pressable
              accessibilityRole="radio"
              accessibilityState={{ checked, disabled: !!id || action.busy }}
              disabled={!!id || action.busy}
              testID={`budget-category-${category.id}`}
              key={category.id}
              style={({ pressed }) => ({
                flexDirection: 'row',
                alignItems: 'center',
                gap: 10,
                minHeight: 48,
                backgroundColor: p.bg,
                borderRadius: 12,
                padding: 10,
                opacity: pressed ? 0.72 : 1,
              })}
              onPress={() => {
                setCategory(category.id);
                const limit = limitFor(category.id);
                setAmount(hidden || limit == null ? '' : String(limit));
              }}
            >
              <Tile {...categoryVisual(category)} size={32} />
              <Txt style={{ flex: 1 }}>{categoryName(category, t)}</Txt>
              <View
                style={{
                  width: 23,
                  height: 23,
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderRadius: 6,
                  backgroundColor: checked ? p.accent : p.soft,
                }}
              >
                {checked && (
                  <Icon name="check" color={p.dark ? p.bg : '#fff'} size={15} />
                )}
              </View>
            </Pressable>
          );
        })}
      </View>
      <Txt variant="small">
        {t('effective')} {monthTitle(month, locale)}. {t('budgetHelp')}
      </Txt>
      <Txt variant="small">{t('noRollover')}</Txt>
    </Sheet>
  );
}
