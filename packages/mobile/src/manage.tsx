import {
  balances,
  checkedSum,
  type Account,
  type Category,
  type Kind,
  type RecurringInput,
  type RecurringIssue,
  type RecurringRule,
  type Snapshot,
} from '@flow/core';
import { useState } from 'react';
import { Keyboard, View } from 'react-native';
import { formatBalanceInput } from './balance-input';
import { DateField } from './calendar';
import {
  CategoryIconControl,
  CategoryIconPicker,
  CategoryKindControl,
} from './category-controls';
import { useKindOptions } from './entry';
import { FlowButton, FlowStage } from './entry-surfaces';
import { useAction, useFlow } from './flow';
import { useKeyboardVisible } from './form-scroll';
import { type Label, useLabels } from './i18n';
import {
  ManagementRow,
  ManagementValue,
  managementAction,
} from './manage-presentation';
import {
  activeCategory,
  categoryName,
  categoryPath,
  dateTitle,
  displayInput,
  moneyInput,
} from './model';
import { OverviewTabs } from './overview-shared';
import { BalanceField, IconGrid, PickerField } from './picker-fields';
import {
  accountGlyph,
  accountIcons,
  categoryIconOption,
  type CategoryIconOption,
  categoryPickerVisual,
  categoryVisual,
  suggestCategoryIcons,
} from './picker-icons';
import { usePalette, useUi } from './theme';
import {
  Btn,
  Choice,
  Empty,
  Field,
  InlineError,
  Item,
  Money,
  Pane,
  Sheet,
  Txt,
} from './ui';

export function Accounts({ select }: { select: (account?: Account) => void }) {
  const { snapshot, today } = useFlow();
  const { t } = useLabels();
  const p = usePalette();
  const hidden = useUi((state) => state.hidden);
  const state = balances(snapshot, today);
  return (
    <View style={{ flexGrow: 1, gap: 24 }}>
      <View style={{ gap: 4 }}>
        <Txt variant="eyebrow" color={p.muted}>
          {t('total')}
        </Txt>
        <Money value={state.total} big />
        {!hidden && state.needsReactivation && (
          <>
            <Txt variant="small">{t('archivedBalance')}</Txt>
            <Money value={state.archivedBalance} />
            <Txt variant="small">{t('archivedWarning')}</Txt>
          </>
        )}
      </View>
      <View style={{ marginTop: 15 }}>
        {!snapshot.accounts.length && <Empty>{t('noAccounts')}</Empty>}
        {[...snapshot.accounts]
          .sort(
            (a, b) =>
              Number(Boolean(a.archivedAt)) - Number(Boolean(b.archivedAt)),
          )
          .map((account) => {
            const balance =
              state.accounts.find((item) => item.accountId === account.id)
                ?.balance ?? 0;
            const subtitle = [
              account.archivedAt ? t('archived') : t('account'),
              !hidden && balance < 0 ? t('negative') : '',
            ]
              .filter(Boolean)
              .join(' · ');
            return (
              <ManagementRow
                key={account.id}
                icon={accountGlyph(snapshot.settings, account.id)}
                title={account.name}
                subtitle={subtitle}
                onPress={() => select(account)}
                testID={`account-${account.id}`}
                trailing={
                  <Money
                    value={balance}
                    color={!hidden && balance < 0 ? p.red : undefined}
                    style={{
                      maxWidth: '54%',
                      textAlign: 'right',
                      fontSize: 12,
                    }}
                  />
                }
              />
            );
          })}
      </View>
      <View style={{ marginTop: 'auto' }}>
        <Btn
          title={t('addAccount')}
          icon="plus"
          mode="primary"
          style={managementAction}
          onPress={() => select()}
          testID="add-account"
        />
      </View>
    </View>
  );
}

export function AccountForm({
  account,
  close,
}: {
  account?: Account;
  close: () => void;
}) {
  const { t, locale } = useLabels();
  const p = usePalette();
  const { snapshot, today, submit, generation } = useFlow();
  const [startedGeneration] = useState(generation);
  const [name, setName] = useState(account?.name ?? '');
  const [openedOn, setOpenedOn] = useState(account?.openedOn ?? today);
  const [openingBalance, setOpening] = useState('0');
  const [icon, setIcon] = useState<(typeof accountIcons)[number]>();
  const balance =
    balances(snapshot, today).accounts.find(
      (value) => value.accountId === account?.id,
    )?.balance ?? 0;
  const hidden = useUi((state) => state.hidden);
  const [target, setTarget] = useState(
    hidden ? '' : formatBalanceInput(String(balance)),
  );
  const [note, setNote] = useState('');
  const [view, setView] = useState<'details' | 'adjust' | 'archive' | 'icon'>(
    'details',
  );
  const action = useAction();
  const run = (fn: () => Promise<void>) =>
    void action.run(async () => {
      await fn();
      close();
    });
  const changeView = (next: typeof view) => {
    action.setError(undefined);
    setView(next);
  };
  const available = account && !account.archivedAt;
  const accountDecoration =
    icon ??
    accountIcons.find(
      (option) =>
        option.icon === accountGlyph(snapshot.settings, account?.id ?? ''),
    ) ??
    accountIcons[0];
  if (view === 'icon')
    return (
      <FlowStage title={t('accountIcon')} close={() => changeView('details')}>
        <IconGrid
          options={accountIcons}
          selected={accountDecoration.icon}
          onSelect={(option) => {
            setIcon(option);
            changeView('details');
          }}
          testID="account-icon"
        />
      </FlowStage>
    );
  if (view === 'archive' && account)
    return (
      <Sheet
        title={t('archiveAccount')}
        close={() => changeView('details')}
        blocked={action.busy}
      >
        <Txt>{t('archiveAccountHelp')}</Txt>
        {balance !== 0 && <InlineError message={t('nonzero')} />}
        <InlineError message={action.message} />
        <Btn
          title={t('archiveAccount')}
          disabled={action.busy || balance !== 0}
          onPress={() =>
            run(() =>
              submit(
                { type: 'account.archive', id: account.id },
                startedGeneration,
              ),
            )
          }
          testID="confirm-archive-account"
          danger
        />
        <Btn
          title={t('cancel')}
          onPress={() => changeView('details')}
          disabled={action.busy}
        />
      </Sheet>
    );
  if (view === 'adjust' && account)
    return (
      <FlowStage
        title={t('adjust')}
        close={() => changeView('details')}
        blocked={action.busy}
        footer={
          <>
            <InlineError message={action.message} />
            <Btn
              title={t('save')}
              mode="primary"
              testID="save-adjustment"
              disabled={action.busy}
              onPress={() =>
                run(() =>
                  submit(
                    {
                      type: 'account.adjust',
                      id: account.id,
                      target: moneyInput(target, true),
                      note,
                    },
                    startedGeneration,
                  ),
                )
              }
            />
          </>
        }
      >
        <Txt variant="small">{t('adjustmentHelp')}</Txt>
        <BalanceField
          label={t('target')}
          value={target}
          onChange={setTarget}
          testID="adjustment-target"
        />
        <Field
          filled
          label={`${t('note')} · ${t('optional')}`}
          value={note}
          onChangeText={setNote}
          testID="adjustment-note"
          maxLength={1000}
        />
      </FlowStage>
    );
  return (
    <FlowStage
      title={t(account ? 'accountEdit' : 'newAccount')}
      close={close}
      blocked={action.busy}
      footer={
        <>
          <InlineError message={action.message} />
          <Btn
            title={t('saveAccount')}
            mode="primary"
            style={managementAction}
            testID="save-account"
            disabled={action.busy}
            onPress={() =>
              run(() =>
                account
                  ? submit(
                      {
                        type: 'account.edit',
                        id: account.id,
                        changes: { name, ...(icon && { icon: icon.icon }) },
                      },
                      startedGeneration,
                    )
                  : submit(
                      {
                        type: 'account.create',
                        account: {
                          name,
                          openedOn,
                          openingBalance: moneyInput(openingBalance, true),
                          icon: accountDecoration.icon,
                        },
                      },
                      startedGeneration,
                    ),
              )
            }
          />
          {available && (
            <Btn
              title={t('archiveAccount')}
              mode="pale"
              style={{ ...managementAction, minHeight: 48 }}
              onPress={() => changeView('archive')}
              disabled={action.busy}
              testID="archive-account"
            />
          )}
        </>
      }
    >
      <Field
        filled
        label={t('accountName')}
        value={name}
        onChangeText={setName}
        testID="account-name"
        maxLength={150}
      />
      <PickerField
        label={t('accountIcon')}
        value={t(accountDecoration.label)}
        icon={accountDecoration.icon}
        disabled={action.busy}
        onPress={() => changeView('icon')}
        testID="account-icon-picker"
      />
      {account ? (
        <>
          <ManagementValue
            label={t('currentBalance')}
            onPress={available ? () => changeView('adjust') : undefined}
            testID="adjust-account"
            disabled={action.busy}
          >
            <Money
              value={balance}
              color={!hidden && balance < 0 ? p.red : p.ink}
            />
            {available && (
              <Txt variant="small" color={p.accent}>
                {t('adjust')}
              </Txt>
            )}
          </ManagementValue>
          {!hidden && balance < 0 && (
            <Txt variant="small" color={p.red}>
              {t('negative')}
            </Txt>
          )}
          <Txt variant="small">
            {t('openingDate')}: {dateTitle(account.openedOn, locale)}
          </Txt>
          {available && <Txt variant="small">{t('adjustmentHelp')}</Txt>}
          {!available && (
            <Btn
              title={t('reactivate')}
              icon="archive"
              onPress={() =>
                run(() =>
                  submit(
                    { type: 'account.reactivate', id: account.id },
                    startedGeneration,
                  ),
                )
              }
              testID="reactivate-account"
              disabled={action.busy}
            />
          )}
        </>
      ) : (
        <>
          <BalanceField
            label={t('initialBalance')}
            value={openingBalance}
            onChange={setOpening}
            selectTextOnFocus
            testID="account-opening-balance"
          />
          <DateField
            title={t('openingDate')}
            value={openedOn}
            onChange={setOpenedOn}
            today={today}
            max={today}
            testID="account-opening-date"
          />
        </>
      )}
    </FlowStage>
  );
}

export function Categories({
  select,
}: {
  select: (category?: Category, parent?: Category) => void;
}) {
  const { snapshot } = useFlow();
  const { t } = useLabels();
  const parents = snapshot.categories.filter((item) => item.parentId === null);
  return (
    <View style={{ flexGrow: 1, gap: 24 }}>
      <View>
        {!parents.length && <Empty>{t('categoryDetail')}</Empty>}
        {parents.map((parent) => (
          <ManagementRow
            key={parent.id}
            {...categoryVisual(parent)}
            title={categoryName(parent, t)}
            subtitle={
              parent.archivedAt
                ? t('archived')
                : t('childCount', {
                    count: snapshot.categories.filter(
                      (item) => item.parentId === parent.id,
                    ).length,
                  })
            }
            spacious
            onPress={() => select(parent)}
            testID={`edit-category-${parent.id}`}
          />
        ))}
      </View>
      <View style={{ marginTop: 'auto' }}>
        <Btn
          title={t('addCategory')}
          icon="plus"
          mode="primary"
          style={managementAction}
          onPress={() => select()}
          testID="add-category"
        />
      </View>
    </View>
  );
}

export function CategoryForm({
  category,
  parent,
  close,
}: {
  category?: Category;
  parent?: Category;
  close: () => void;
}) {
  const { snapshot, submit, generation } = useFlow();
  const [startedGeneration] = useState(generation);
  const { t } = useLabels();
  const [initialName] = useState(category ? categoryName(category, t) : '');
  const [name, setName] = useState(initialName);
  const [kind, setKind] = useState<Kind>(
    category?.kind ?? parent?.kind ?? 'expense',
  );
  const [destination, setDestination] = useState('');
  const [decoration, setDecoration] = useState<CategoryIconOption>();
  const [childEditor, setChildEditor] = useState<{ child?: Category }>();
  const [view, setView] = useState<'form' | 'archive' | 'reassign' | 'icon'>(
    'form',
  );
  const action = useAction();
  const keyboardVisible = useKeyboardVisible();
  const canSave = !!name.trim() && !action.busy;
  const run = (fn: () => Promise<void>) =>
    void action.run(async () => {
      await fn();
      close();
    });
  const used = category
    ? snapshot.transactions.some((entry) => entry.categoryId === category.id)
    : false;
  const reopen = () => {
    action.setError(undefined);
    setView('form');
  };
  const currentVisual =
    decoration ??
    categoryVisual(category?.icon ? category : (parent ?? category));
  const currentDecoration =
    decoration ?? categoryIconOption(currentVisual.icon);
  const selectedIcon = currentDecoration?.icon ?? currentVisual.icon;
  if (view === 'icon')
    return (
      <FlowStage
        back
        title={t('chooseCategoryIcon')}
        close={() => setView('form')}
        gap={20}
      >
        <CategoryIconPicker
          selected={selectedIcon}
          onSelect={(option) => {
            setDecoration(option);
            setView('form');
          }}
        />
      </FlowStage>
    );
  if (childEditor && category)
    return (
      <CategoryForm
        key={childEditor.child?.id ?? 'new-child'}
        category={childEditor.child}
        parent={category}
        close={() => setChildEditor(undefined)}
      />
    );
  if (view === 'archive' && category)
    return (
      <Sheet title={t('archiveCategory')} close={reopen} blocked={action.busy}>
        <Txt>{t('archiveCategoryHelp')}</Txt>
        <InlineError message={action.message} />
        <Btn
          title={t('archive')}
          danger
          disabled={action.busy}
          testID="confirm-archive-category"
          onPress={() =>
            run(() =>
              submit(
                { type: 'category.archive', id: category.id },
                startedGeneration,
              ),
            )
          }
        />
        <Btn title={t('cancel')} onPress={reopen} disabled={action.busy} />
      </Sheet>
    );
  if (view === 'reassign' && category)
    return (
      <Sheet title={t('reassign')} close={reopen} blocked={action.busy}>
        <Txt>{t('reassignHelp')}</Txt>
        <Choice
          filled
          icon="layers"
          title={t('category')}
          value={destination}
          onChange={setDestination}
          testID="reassign-category-destination"
          options={snapshot.categories
            .filter(
              (item) =>
                item.id !== category.id &&
                item.kind === category.kind &&
                activeCategory(snapshot, item.id),
            )
            .map((item) => ({
              value: item.id,
              title: categoryPath(snapshot, item.id, t),
              ...categoryPickerVisual(snapshot, item.id),
            }))}
        />
        <InlineError message={action.message} />
        <Btn
          title={t('reassign')}
          mode="primary"
          disabled={action.busy || !destination}
          testID="confirm-reassign-category"
          onPress={() =>
            run(() =>
              submit(
                {
                  type: 'category.reassign',
                  fromId: category.id,
                  toId: destination,
                },
                startedGeneration,
              ),
            )
          }
        />
      </Sheet>
    );
  return (
    <FlowStage
      back
      title={t(category ? 'editCategory' : parent ? 'newChild' : 'addCategory')}
      close={close}
      blocked={action.busy}
      gap={24}
      pinFooter={!keyboardVisible}
      footer={
        <>
          <InlineError message={action.message} />
          <FlowButton
            title={t('saveCategory')}
            tone={canSave ? 'primary' : 'surface'}
            align="center"
            style={{ minHeight: 52 }}
            testID="save-category"
            disabled={!canSave}
            onPress={() =>
              run(() =>
                category
                  ? submit(
                      {
                        type: 'category.edit',
                        id: category.id,
                        changes: {
                          name: name === initialName ? category.name : name,
                          ...(decoration && {
                            icon: decoration.icon,
                            color: decoration.tone,
                          }),
                        },
                      },
                      startedGeneration,
                    )
                  : submit(
                      {
                        type: 'category.create',
                        category: {
                          name,
                          kind,
                          parentId: parent?.id ?? null,
                          icon: decoration?.icon ?? parent?.icon ?? 'layers',
                          color: decoration?.tone ?? parent?.color ?? 'cash',
                        },
                      },
                      startedGeneration,
                    ),
              )
            }
          />
        </>
      }
    >
      <Field
        filled
        label={t(parent ? 'childName' : 'categoryName')}
        placeholder={category || parent ? undefined : t('categoryNameExample')}
        testID="category-name"
        value={name}
        onChangeText={(value) => {
          setName(value);
          action.setError(undefined);
        }}
        maxLength={60}
        editable={!action.busy}
        returnKeyType="done"
      />
      {category || parent ? (
        <ManagementValue label={t('categoryType')}>
          <Txt>
            {t(kind)}
            {category?.archivedAt ? ` · ${t('archived')}` : ''}
          </Txt>
          {parent && <Txt variant="small">{categoryName(parent, t)}</Txt>}
        </ManagementValue>
      ) : (
        <CategoryKindControl
          value={kind}
          onChange={setKind}
          disabled={action.busy}
        />
      )}
      <CategoryIconControl
        selected={selectedIcon}
        label={currentDecoration ? t(currentDecoration.label) : t('custom')}
        icon={currentVisual.icon}
        tone={currentVisual.tone}
        suggestions={suggestCategoryIcons(kind, name, t)}
        disabled={action.busy}
        onSelect={(option) => {
          Keyboard.dismiss();
          setDecoration(option);
        }}
        onBrowse={() => {
          Keyboard.dismiss();
          setView('icon');
        }}
      />
      {category && !parent && (
        <View style={{ gap: 8, marginTop: 16 }}>
          <Txt variant="section">{t('childCategories')}</Txt>
          {snapshot.categories
            .filter((item) => item.parentId === category.id)
            .map((child) => (
              <PickerField
                key={child.id}
                label={t('childName')}
                value={`${categoryName(child, t)}${child.archivedAt ? ` · ${t('archived')}` : ''}`}
                {...categoryPickerVisual(snapshot, child.id)}
                onPress={() => setChildEditor({ child })}
                testID={`edit-category-${child.id}`}
                disabled={action.busy}
              />
            ))}
          {!category.archivedAt && (
            <Btn
              title={t('newChild')}
              icon="plus"
              mode="pale"
              style={managementAction}
              onPress={() => setChildEditor({})}
              testID={`add-child-${category.id}`}
              disabled={action.busy}
            />
          )}
        </View>
      )}
      {category && <Txt variant="small">{t('categoryDetail')}</Txt>}
      {category && used && (
        <Btn
          title={t('reassign')}
          onPress={() => {
            action.setError(undefined);
            setView('reassign');
          }}
          testID="reassign-category"
        />
      )}
      {category?.archivedAt === null && (
        <Btn
          title={t('archiveCategory')}
          icon="archive"
          danger
          onPress={() => {
            action.setError(undefined);
            setView('archive');
          }}
          testID="archive-category"
        />
      )}
    </FlowStage>
  );
}

const reasons: Record<RecurringIssue['reason'], Label> = {
  'unavailable-account': 'issueAccount',
  'unavailable-category': 'issueCategory',
  'before-opening': 'issueOpening',
  overflow: 'issueOverflow',
};

function recurringIssue(
  snapshot: Snapshot,
  rule: RecurringRule,
  today: string,
  issues: RecurringIssue[],
) {
  const recorded = issues.find((issue) => issue.ruleId === rule.id);
  if (recorded) return recorded;
  if (
    rule.status !== 'paused' ||
    rule.nextDueOn > today ||
    (rule.endsOn && rule.nextDueOn > rule.endsOn)
  )
    return undefined;
  const account = snapshot.accounts.find((item) => item.id === rule.accountId);
  const reason =
    account?.archivedAt !== null
      ? 'unavailable-account'
      : !activeCategory(snapshot, rule.categoryId)
        ? 'unavailable-category'
        : rule.nextDueOn < account.openedOn
          ? 'before-opening'
          : undefined;
  return reason
    ? ({
        ruleId: rule.id,
        dueOn: rule.nextDueOn,
        reason,
      } satisfies RecurringIssue)
    : undefined;
}

export function Recurring({
  select,
  go,
  hideAdd = false,
}: {
  select: (rule?: RecurringRule) => void;
  go: (to: 'budget') => void;
  hideAdd?: boolean;
}) {
  const { snapshot, today, issues, catchUp, catchUpFailed } = useFlow();
  const action = useAction();
  const { locale, t } = useLabels();
  const p = usePalette();
  const recovery = snapshot.recurringRules
    .map((rule) => recurringIssue(snapshot, rule, today, issues))
    .filter((issue) => issue !== undefined);
  let monthlyAmount: number | null = null;
  try {
    monthlyAmount = checkedSum(
      snapshot.recurringRules
        .filter(
          (rule) =>
            rule.status === 'active' &&
            rule.kind === 'expense' &&
            (!rule.endsOn || rule.nextDueOn <= rule.endsOn),
        )
        .map((rule) => rule.amount),
    );
  } catch {
    /* Rules are still editable if their summary cannot be displayed. */
  }
  return (
    <>
      <OverviewTabs
        variant="plan"
        selected="plan-recurring"
        items={[
          { id: 'plan-budgets', title: t('budget') },
          { id: 'plan-recurring', title: t('recurring') },
        ]}
        onChange={(id) => {
          if (id === 'plan-budgets') go('budget');
        }}
      />
      {!hideAdd && (
        <Btn
          title={t('add')}
          icon="plus"
          mode="ghost"
          style={{ alignSelf: 'flex-end' }}
          onPress={() => select()}
          testID="add-recurring"
        />
      )}
      <View
        style={{
          gap: 6,
          borderRadius: 18,
          minHeight: 120,
          padding: 16,
          backgroundColor: p.soft,
          marginBottom: 16,
        }}
      >
        <Txt variant="eyebrow" color={p.mutedOnTint}>
          {t('monthlyRecurring')}
        </Txt>
        {monthlyAmount !== null ? (
          <Money value={monthlyAmount} big style={{ fontSize: 25 }} />
        ) : (
          <Txt variant="small" onTint>
            {t('overflow')}
          </Txt>
        )}
        <Txt variant="small" onTint>
          {t('recurringSummaryHelp')}
        </Txt>
      </View>
      {(recovery.length > 0 || catchUpFailed) && (
        <Pane style={{ gap: 5 }}>
          <Txt variant="section">{t('issues')}</Txt>
          <Txt variant="small">{t('issueHelp')}</Txt>
          {recovery.map((issue) => {
            const rule = snapshot.recurringRules.find(
              (item) => item.id === issue.ruleId,
            );
            return (
              rule && (
                <Item
                  key={rule.id}
                  title={
                    rule.name || categoryPath(snapshot, rule.categoryId, t)
                  }
                  subtitle={`${t(reasons[issue.reason])} · ${dateTitle(issue.dueOn, locale)}`}
                  onPress={() => select(rule)}
                  icon="repeat"
                  testID={`recurring-issue-${rule.id}`}
                />
              )
            );
          })}
          {catchUpFailed && (
            <Btn
              title={t('retry')}
              onPress={() => void action.run(catchUp)}
              disabled={action.busy}
              testID="recurring-catch-up-retry"
            />
          )}
          <InlineError message={action.message} />
        </Pane>
      )}
      <View>
        {!snapshot.recurringRules.length && <Empty>{t('noRules')}</Empty>}
        {snapshot.recurringRules.map((rule) => {
          const status =
            rule.status === 'archived'
              ? 'archived'
              : rule.endsOn &&
                  rule.endsOn < today &&
                  rule.nextDueOn > rule.endsOn
                ? 'ended'
                : rule.status;
          const due =
            rule.status !== 'archived' && status !== 'ended'
              ? ` · ${t('due')} ${dateTitle(rule.nextDueOn, locale)}`
              : '';
          return (
            <ManagementRow
              key={rule.id}
              {...categoryPickerVisual(snapshot, rule.categoryId)}
              title={rule.name || categoryPath(snapshot, rule.categoryId, t)}
              subtitle={`${t('recurringDay', { day: rule.anchorDay })} · ${t(status)}${due}`}
              onPress={() => select(rule)}
              testID={`recurring-${rule.id}`}
              trailing={
                <Money
                  value={rule.amount}
                  color={rule.kind === 'income' ? p.green : p.ink}
                  signed={rule.kind === 'income' ? '+' : '−'}
                  style={{ maxWidth: '54%', textAlign: 'right', fontSize: 12 }}
                />
              }
            />
          );
        })}
      </View>
    </>
  );
}

export function RecurringForm({
  rule,
  close,
}: {
  rule?: RecurringRule;
  close: () => void;
}) {
  const { snapshot, today, generation, submit, issues, catchUp } = useFlow();
  const [startedGeneration] = useState(generation);
  const { t, locale } = useLabels();
  const p = usePalette();
  const hidden = useUi((state) => state.hidden);
  const kinds = useKindOptions();
  const [kind, setKind] = useState<Kind>(rule?.kind ?? 'expense');
  const [account, setAccount] = useState(
    rule?.accountId ??
      (snapshot.accounts.filter((item) => item.archivedAt === null).length === 1
        ? (snapshot.accounts.find((item) => item.archivedAt === null)?.id ?? '')
        : ''),
  );
  const [category, setCategory] = useState(rule?.categoryId ?? '');
  const [amount, setAmount] = useState(
    rule ? displayInput(String(rule.amount)) : '',
  );
  const [showAmount, setShowAmount] = useState(false);
  const [anchorDay, setAnchor] = useState(
    String(rule?.anchorDay ?? Number(today.slice(8))),
  );
  const [startsOn, setStarts] = useState(rule?.startsOn ?? today);
  const [endsOn, setEnds] = useState(rule?.endsOn ?? '');
  const [name, setName] = useState(rule?.name ?? '');
  const [note, setNote] = useState(rule?.note ?? '');
  const [archiveAsk, setArchiveAsk] = useState(false);
  const action = useAction();
  const issue = rule
    ? recurringIssue(snapshot, rule, today, issues)
    : undefined;
  const output = () =>
    ({
      name,
      note,
      kind,
      accountId: account,
      categoryId: category,
      amount: moneyInput(amount),
      anchorDay: moneyInput(anchorDay),
      startsOn,
      endsOn: endsOn || null,
    }) satisfies RecurringInput;
  const save = () =>
    void action.run(async () => {
      await submit(
        rule
          ? { type: 'recurring.edit', id: rule.id, rule: output() }
          : { type: 'recurring.create', rule: output() },
        startedGeneration,
      );
      close();
      await catchUp().catch(() => undefined);
    });
  if (rule?.status === 'archived')
    return (
      <FlowStage title={t('editRule')} close={close}>
        <Txt variant="section">
          {rule.name || categoryPath(snapshot, rule.categoryId, t)}
        </Txt>
        <Txt variant="small">{t('archived')}</Txt>
        <Money value={rule.amount} />
      </FlowStage>
    );
  if (archiveAsk && rule)
    return (
      <Sheet
        title={t('archiveRule')}
        close={() => setArchiveAsk(false)}
        blocked={action.busy}
      >
        <Txt>{t('archiveRuleHelp')}</Txt>
        <InlineError message={action.message} />
        <Btn
          title={t('archiveRule')}
          danger
          disabled={action.busy}
          onPress={() =>
            void action.run(async () => {
              await submit(
                { type: 'recurring.archive', id: rule.id },
                startedGeneration,
              );
              close();
            })
          }
          testID="confirm-archive-recurring"
        />
        <Btn
          title={t('cancel')}
          disabled={action.busy}
          onPress={() => setArchiveAsk(false)}
        />
      </Sheet>
    );
  return (
    <FlowStage
      title={t(rule ? 'editRule' : 'newRule')}
      close={close}
      blocked={action.busy}
      footer={
        <>
          <InlineError message={action.message} />
          <Btn
            title={t('saveSchedule')}
            mode="primary"
            style={managementAction}
            disabled={action.busy}
            onPress={save}
            testID="save-recurring"
          />
        </>
      }
    >
      {issue && (
        <InlineError
          message={`${t(reasons[issue.reason])} ${t('issueHelp')}`}
        />
      )}
      <Field
        filled
        label={t('scheduleName')}
        testID="recurring-name"
        value={name}
        onChangeText={setName}
        maxLength={150}
      />
      <Choice
        filled
        icon="layers"
        title={t('categoryType')}
        options={kinds}
        value={kind}
        onChange={(value) => {
          if (value !== kind && (value === 'expense' || value === 'income')) {
            setKind(value);
            setCategory('');
          }
        }}
        testID="recurring-kind"
      />
      {hidden && rule && !showAmount ? (
        <ManagementValue
          label={t('amount')}
          onPress={() => setShowAmount(true)}
          testID="recurring-reveal-amount"
          disabled={action.busy}
        >
          <Money value={rule.amount} />
          <Txt variant="small" color={p.accent}>
            {t('show')}
          </Txt>
        </ManagementValue>
      ) : (
        <Field
          filled
          label={t('amount')}
          testID="recurring-amount"
          value={amount}
          onChangeText={(value) => setAmount(displayInput(value))}
          keyboardType="number-pad"
        />
      )}
      <Field
        filled
        label={t('anchor')}
        testID="recurring-day"
        value={anchorDay}
        onChangeText={setAnchor}
        keyboardType="number-pad"
        maxLength={2}
      />
      <Choice
        filled
        icon="wallet"
        title={t('account')}
        testID="recurring-account"
        value={account}
        onChange={setAccount}
        options={snapshot.accounts
          .filter(
            (item) => item.archivedAt === null || item.id === rule?.accountId,
          )
          .map((item) => ({
            value: item.id,
            title: item.name + (item.archivedAt ? ` · ${t('archived')}` : ''),
            icon: accountGlyph(snapshot.settings, item.id),
          }))}
      />
      <Choice
        filled
        icon="layers"
        title={t('category')}
        testID="recurring-category"
        value={category}
        onChange={setCategory}
        options={snapshot.categories
          .filter(
            (item) =>
              item.kind === kind &&
              (activeCategory(snapshot, item.id) ||
                item.id === rule?.categoryId),
          )
          .map((item) => ({
            value: item.id,
            title:
              categoryPath(snapshot, item.id, t) +
              (activeCategory(snapshot, item.id) ? '' : ` · ${t('archived')}`),
            ...categoryPickerVisual(snapshot, item.id),
          }))}
      />
      {rule && (
        <>
          <Txt variant="small" style={{ marginTop: 8 }}>
            {t(rule.status)} · {t('due')} {dateTitle(rule.nextDueOn, locale)}
          </Txt>
          <Btn
            title={t(rule.status === 'paused' ? 'resume' : 'pause')}
            mode="pale"
            style={{ ...managementAction, minHeight: 48 }}
            testID={
              rule.status === 'paused' ? 'resume-recurring' : 'pause-recurring'
            }
            onPress={() =>
              void action.run(async () => {
                await submit(
                  {
                    type:
                      rule.status === 'paused'
                        ? 'recurring.resume'
                        : 'recurring.pause',
                    id: rule.id,
                  },
                  startedGeneration,
                );
                close();
                if (rule.status === 'paused')
                  await catchUp().catch(() => undefined);
              })
            }
            disabled={action.busy}
          />
        </>
      )}
      <Txt variant="small">{t('recurringHelp')}</Txt>
      <DateField
        title={t('starts')}
        testID="recurring-start"
        value={startsOn}
        onChange={setStarts}
        today={today}
      />
      <DateField
        title={t('ends')}
        testID="recurring-end"
        value={endsOn}
        onChange={setEnds}
        today={today}
        min={startsOn}
      />
      <Txt variant="small">{t('shortMonth')}</Txt>
      <Field
        filled
        label={`${t('note')} · ${t('optional')}`}
        testID="recurring-note"
        value={note}
        onChangeText={setNote}
        maxLength={1000}
      />
      {rule && (
        <Btn
          title={t('archiveRule')}
          danger
          onPress={() => setArchiveAsk(true)}
          testID="archive-recurring"
          disabled={action.busy}
        />
      )}
    </FlowStage>
  );
}
