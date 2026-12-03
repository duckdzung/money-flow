import {
  accountBalance,
  budgetStatus,
  DomainError,
  history,
  normalizeSearch,
  type EntryInput,
  type Kind,
  type Snapshot,
  type Transaction,
} from '@flow/core';
import { type ComponentProps, useRef, useState } from 'react';
import {
  Keyboard,
  Pressable,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { categoryAssets } from './brand-assets';
import {
  Calendar,
  CalendarMonthPicker,
  DateField,
  MonthNavigation,
} from './calendar';
import {
  FlowButton,
  FlowFieldRow,
  FlowStage,
  FlowTabs,
  RevealAmounts,
} from './entry-surfaces';
import { useAction, useFlow } from './flow';
import { useKeyboardVisible } from './form-scroll';
import { useLabels } from './i18n';
import {
  activeCategory,
  categoryMeta,
  categoryName,
  categoryPath,
  civilDate,
  dateInRange,
  dateTitle,
  displayInput,
  type EntryDraft,
  hasEntryDraftChanges,
  moneyInput,
  monthTitle,
  recentEntryCategories,
  validDate,
} from './model';
import { PickerField } from './picker-fields';
import {
  accountGlyph,
  categoryPickerVisual,
  categoryVisual,
} from './picker-icons';
import { usePalette, useUi } from './theme';
import {
  Btn,
  Field,
  Icon,
  InlineError,
  Item,
  Money,
  Row,
  Tile,
  Txt,
} from './ui';

const keypad = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
  ['000', '0', '⌫'],
];

function entryIcon(transaction: Transaction, fallback?: string | null) {
  return ['ca phe', 'coffee'].includes(normalizeSearch(transaction.name))
    ? 'coffee'
    : (fallback ?? 'layers');
}

function categoryArt(icon?: string | null, tone?: string | null) {
  if (icon === 'home' && tone === 'house') return 'housing';
  const aliases: Record<string, string> = {
    book: 'books',
    car: 'transport',
    bag: 'shop',
  };
  return icon && Object.hasOwn(aliases, icon)
    ? aliases[icon]
    : (icon ?? 'layers');
}

export function useKindOptions() {
  const { t } = useLabels();
  return [
    { value: 'expense', title: t('expense'), icon: 'up' },
    { value: 'income', title: t('income'), icon: 'in' },
  ] as const;
}

function accountDisplayBalance(
  snapshot: Snapshot,
  accountId: string,
  today: string,
) {
  try {
    return accountBalance(snapshot, accountId, today);
  } catch (error) {
    if (error instanceof DomainError) return undefined;
    throw error;
  }
}

export function EntryRow({
  transaction,
  onPress,
}: {
  transaction: Transaction;
  onPress: () => void;
}) {
  const { snapshot } = useFlow();
  const p = usePalette();
  const { t } = useLabels();
  const { parent } = categoryMeta(snapshot, transaction.categoryId);
  const visual = categoryPickerVisual(snapshot, transaction.categoryId);
  const account = snapshot.accounts.find(
    (item) => item.id === transaction.accountId,
  );
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      testID={`transaction-${transaction.id}`}
      style={({ pressed }) => ({
        opacity: pressed ? 0.68 : 1,
        minHeight: 66,
        paddingLeft: 4,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 18,
      })}
    >
      <Tile
        icon={entryIcon(transaction, categoryArt(visual.icon, visual.tone))}
        tone={visual.tone}
        size={36}
      />
      <Row
        style={{
          flex: 1,
          minHeight: 66,
          paddingVertical: 9,
          paddingRight: 4,
          borderBottomWidth: 1,
          borderColor: p.line,
          gap: 8,
        }}
      >
        <View style={{ flex: 1, minWidth: 0 }}>
          <Txt variant="label">
            {transaction.name ||
              categoryPath(snapshot, transaction.categoryId, t)}
          </Txt>
          <Txt variant="small" style={{ fontSize: 11, lineHeight: 16 }}>
            {categoryName(parent, t)} · {account?.name ?? t('account')}
          </Txt>
        </View>
        <Money
          value={transaction.amount}
          signed={transaction.kind === 'income' ? '+' : '−'}
          style={{ fontSize: 12, maxWidth: '48%', textAlign: 'right' }}
        />
      </Row>
    </Pressable>
  );
}

function makeDraft(
  snapshot: Snapshot,
  today: string,
  kind: Kind,
  entry?: Transaction,
): EntryDraft {
  if (entry) return { ...entry, amount: String(entry.amount) };
  const active = snapshot.accounts.filter(
    (account) => account.archivedAt === null && account.openedOn <= today,
  );
  const pref = useUi.getState().prefs[kind];
  return {
    kind,
    occurredOn: today,
    amount: '',
    note: '',
    name: '',
    accountId:
      active.find((account) => account.id === pref?.accountId)?.id ??
      (active.length === 1 ? active[0].id : ''),
    categoryId:
      pref?.categoryId && activeCategory(snapshot, pref.categoryId)
        ? pref.categoryId
        : '',
  };
}

function preview(
  snapshot: Snapshot,
  draft: EntryDraft,
  today: string,
  original?: Transaction,
) {
  if (!validDate(draft.occurredOn) || draft.occurredOn > today) return null;
  try {
    const amount = draft.amount ? moneyInput(draft.amount) : 0;
    const tx: Transaction = {
      ...draft,
      amount,
      id: original?.id ?? 'preview',
      revision: original?.revision ?? 1,
      createdAt: '',
      updatedAt: '',
    };
    const projected = {
      ...snapshot,
      transactions: [
        ...snapshot.transactions.filter((item) => item.id !== original?.id),
        tx,
      ],
    };
    const month = draft.occurredOn.slice(0, 7);
    const balances = new Set(
      [draft.accountId, original?.accountId].filter(Boolean),
    );
    const negative = snapshot.accounts.some(
      (account) =>
        balances.has(account.id) &&
        accountBalance(projected, account.id, today) < 0,
    );
    const status = budgetStatus(projected, month, today);
    const parent = categoryMeta(snapshot, draft.categoryId).parent;
    const budget =
      status.status === 'actual' && draft.kind === 'expense'
        ? status.budgets.find(
            (item) =>
              item.categoryId === parent?.id && item.limitAmount !== null,
          )
        : undefined;
    return { budget, month, negative, parent };
  } catch {
    return null;
  }
}

export function EntryForm({
  original,
  kind = 'expense',
  close,
}: {
  original?: Transaction;
  kind?: Kind;
  close: () => void;
}) {
  const { generation, snapshot, submit } = useFlow();
  const [startedGeneration] = useState(generation);
  const { t, locale } = useLabels();
  const hidden = useUi((s) => s.hidden);
  const p = usePalette();
  const action = useAction();
  const [view, setView] = useState<'detail' | 'compose' | 'copy' | 'delete'>(
    original ? 'detail' : 'compose',
  );
  const [revealFor, setRevealFor] = useState<typeof view>();
  const request = (next: typeof view) => {
    if (hidden) setRevealFor(next);
    else setView(next);
  };
  if (revealFor || (hidden && view !== 'detail'))
    return (
      <RevealAmounts
        close={() => {
          setRevealFor(undefined);
          if (original) setView('detail');
          else close();
        }}
        reveal={() => {
          if (revealFor) setView(revealFor);
          setRevealFor(undefined);
        }}
      />
    );
  if (original && (view === 'detail' || view === 'delete')) {
    const visual = categoryPickerVisual(snapshot, original.categoryId);
    const name =
      original.name || categoryPath(snapshot, original.categoryId, t);
    const back = () => {
      action.setError(undefined);
      setView('detail');
    };
    if (view === 'delete')
      return (
        <FlowStage
          title={t('deleteEntry')}
          close={back}
          blocked={action.busy}
          footer={
            <>
              <InlineError message={action.message} />
              <FlowButton
                title={t('deleteEntry')}
                tone="danger"
                onPress={() =>
                  void action.run(async () => {
                    await submit(
                      {
                        type: 'transaction.delete',
                        id: original.id,
                        expectedRevision: original.revision,
                      },
                      startedGeneration,
                    );
                    close();
                  })
                }
                disabled={action.busy}
                testID="confirm-delete-transaction"
                style={{ minHeight: 52 }}
              />
              <FlowButton
                title={t('cancel')}
                onPress={back}
                disabled={action.busy}
                testID="cancel-entry-confirmation"
              />
            </>
          }
        >
          <View style={{ marginTop: 75, gap: 12 }}>
            <Txt variant="title">{t('deleteEntryPrompt')}</Txt>
            <Row
              style={{ justifyContent: 'flex-start', flexWrap: 'wrap', gap: 5 }}
            >
              <Txt variant="small" style={{ fontSize: 17 }}>
                {name} ·
              </Txt>
              <Money
                value={original.amount}
                color={p.muted}
                style={{ fontSize: 17, fontWeight: '500' }}
              />
            </Row>
          </View>
        </FlowStage>
      );
    return (
      <FlowStage title={t('entryDetails')} close={close} gap={12}>
        <View style={{ alignItems: 'center', marginTop: 14, marginBottom: 12 }}>
          <Tile
            icon={entryIcon(original, categoryArt(visual.icon, visual.tone))}
            tone={visual.tone}
            size={72}
            artSize={30}
          />
        </View>
        <View style={{ gap: 8, marginBottom: 18 }}>
          <Txt variant="section" style={{ fontSize: 18 }}>
            {name}
          </Txt>
          <Money
            value={original.amount}
            big
            signed={original.kind === 'income' ? '+' : '−'}
          />
        </View>
        <PickerField
          label={t('category')}
          value={categoryPath(snapshot, original.categoryId, t)}
          {...categoryPickerVisual(snapshot, original.categoryId)}
        />
        <PickerField
          label={t('account')}
          icon={accountGlyph(snapshot.settings, original.accountId)}
          value={
            snapshot.accounts.find(({ id }) => id === original.accountId)
              ?.name ?? t('account')
          }
        />
        <PickerField
          label={t('date')}
          value={transactionDate(original.occurredOn, locale)}
          icon="calendar"
        />
        <FlowFieldRow label={t('note')} value={original.note || t('noNote')} />
        <FlowButton
          title={t('editEntry')}
          tone="primary"
          onPress={() => request('compose')}
          style={{ marginTop: 22, minHeight: 52 }}
          testID="edit-transaction"
        />
        <Row style={{ gap: 8, alignItems: 'stretch' }}>
          <FlowButton
            title={t('copyEntry')}
            onPress={() => request('copy')}
            style={{ flex: 1 }}
            testID="duplicate-transaction"
          />
          <FlowButton
            title={t('deleteEntry')}
            onPress={() => request('delete')}
            style={{ flex: 1 }}
            testID="delete-transaction"
          />
        </Row>
      </FlowStage>
    );
  }
  return (
    <ComposeEntry
      original={original}
      copy={view === 'copy'}
      kind={kind}
      generation={startedGeneration}
      close={close}
      back={original ? () => setView('detail') : close}
    />
  );
}

export function transactionDate(date: string, locale: string) {
  return new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'long',
  }).format(civilDate(date));
}

function ComposeEntry({
  original,
  copy,
  kind,
  generation: startedGeneration,
  close,
  back,
}: {
  original?: Transaction;
  copy: boolean;
  kind: Kind;
  generation: ReturnType<typeof useFlow>['generation'];
  close: () => void;
  back: () => void;
}) {
  const { service, snapshot, submit, today } = useFlow();
  const { locale, t } = useLabels();
  const p = usePalette();
  const kinds = useKindOptions();
  const [initialDraft, setInitialDraft] = useState(() =>
    makeDraft(snapshot, today, kind, original),
  );
  const [draft, setDraft] = useState(initialDraft);
  const editing = copy ? undefined : original;
  const [picker, setPicker] = useState<
    'note' | 'category' | 'date' | 'account'
  >();
  const [dateMonth, setDateMonth] = useState(draft.occurredOn.slice(0, 7));
  const [pickDateMonth, setPickDateMonth] = useState(false);
  const [manualDate, setManualDate] = useState(false);
  const [dateInput, setDateInput] = useState(draft.occurredOn);
  const [addChild, setAddChild] = useState(false);
  const [child, setChild] = useState('');
  const [confirmClose, setConfirmClose] = useState(false);
  const [formVersion, setFormVersion] = useState(0);
  const intent = useRef<string>(undefined);
  const { width, fontScale } = useWindowDimensions();
  const keyboardVisible = useKeyboardVisible();
  const action = useAction();
  const { parent } = categoryMeta(snapshot, draft.categoryId);
  const parents = snapshot.categories.filter(
    (item) =>
      item.parentId === null &&
      item.kind === draft.kind &&
      (item.archivedAt === null || item.id === parent?.id),
  );
  const children = parent
    ? snapshot.categories.filter(
        (item) =>
          item.parentId === parent.id &&
          (item.archivedAt === null || item.id === draft.categoryId),
      )
    : [];
  const pickedAccount = snapshot.accounts.find(
    (account) => account.id === draft.accountId,
  );
  const minDate = pickedAccount?.openedOn;
  const projection = preview(snapshot, draft, today, editing);
  const recentCategories =
    !editing && !draft.categoryId
      ? recentEntryCategories(snapshot, draft.kind, today)
      : [];
  const seen = new Set<string>();
  const suggestions = history(snapshot, { kind: draft.kind, through: today })
    .filter((entry) => {
      const key = normalizeSearch(entry.name);
      if (
        !key ||
        seen.has(key) ||
        !key.includes(normalizeSearch(draft.name)) ||
        !activeCategory(snapshot, entry.categoryId) ||
        !snapshot.accounts.some(
          (account) =>
            account.id === entry.accountId &&
            account.archivedAt === null &&
            account.openedOn <= draft.occurredOn,
        )
      )
        return false;
      if (
        entry.name === draft.name &&
        entry.categoryId === draft.categoryId &&
        entry.accountId === draft.accountId
      )
        return false;
      seen.add(key);
      return true;
    })
    .slice(0, 3);
  function update(next: Partial<EntryDraft>) {
    setDraft((value) => ({ ...value, ...next }));
    action.setError(undefined);
  }
  const openPicker = (next: NonNullable<typeof picker>) => {
    Keyboard.dismiss();
    setPicker(next);
  };
  async function save(again: boolean) {
    await action.run(async () => {
      if (!draft.categoryId) {
        openPicker('category');
        throw new DomainError('invalid', 'categoryId');
      }
      if (!draft.accountId) {
        openPicker('account');
        throw new DomainError('invalid', 'accountId');
      }
      const entry: EntryInput = { ...draft, amount: moneyInput(draft.amount) };
      if (editing)
        await submit(
          {
            type: 'transaction.edit',
            id: editing.id,
            expectedRevision: editing.revision,
            entry,
          },
          startedGeneration,
        );
      else {
        intent.current ??= service.newId();
        await submit(
          { type: 'transaction.create', id: intent.current, entry },
          startedGeneration,
        );
        useUi.setState((state) => ({
          prefs: {
            ...state.prefs,
            [draft.kind]: {
              accountId: draft.accountId,
              categoryId: draft.categoryId,
            },
          },
        }));
      }
      if (!again) close();
      else {
        intent.current = undefined;
        const nextDraft = makeDraft(snapshot, today, draft.kind);
        setInitialDraft(nextDraft);
        setDraft(nextDraft);
        setFormVersion((value) => value + 1);
        setPicker(undefined);
        setAddChild(false);
        Keyboard.dismiss();
      }
    });
  }
  const dismissPicker = () => {
    Keyboard.dismiss();
    setPicker(undefined);
    setPickDateMonth(false);
    setAddChild(false);
  };
  const finish = () => {
    if (picker === 'date' && manualDate) {
      if (!dateInRange(dateInput, minDate, today)) {
        action.setError('dateError');
        return;
      }
      update({ occurredOn: dateInput });
    }
    dismissPicker();
  };
  const dismiss = () => {
    Keyboard.dismiss();
    if (hasEntryDraftChanges(draft, initialDraft)) setConfirmClose(true);
    else back();
  };
  // Pickers share the native modal window and restore the compose scroll.
  const surface = (): ComponentProps<typeof FlowStage> => {
    if (picker) {
      if (picker === 'date' && pickDateMonth)
        return {
          title: t('selectMonth'),
          close: () => {
            Keyboard.dismiss();
            setPickDateMonth(false);
          },
          children: (
            <CalendarMonthPicker
              initial={dateMonth}
              min={minDate}
              max={today}
              testID="transaction-date-jump"
              onPick={(month) => {
                setDateMonth(month);
                setManualDate(false);
                setPickDateMonth(false);
                action.setError(undefined);
              }}
            />
          ),
        };
      const titles = {
        note: 'note',
        date: 'chooseDate',
        account: 'selectAccount',
        category: 'selectCategory',
      } as const;
      const done = (
        <FlowButton
          title={t('done')}
          tone="primary"
          style={{ minHeight: 52 }}
          disabled={action.busy}
          onPress={finish}
          testID={`transaction-${picker}-done`}
        />
      );
      return {
        title: t(titles[picker]),
        close: () => {
          if (picker === 'date') action.setError(undefined);
          dismissPicker();
        },
        blocked: action.busy,
        pinFooter: picker === 'note' || (picker === 'date' && manualDate),
        footer: (
          <>
            <InlineError message={action.message} />
            {picker === 'date' && !manualDate ? (
              <FlowButton
                title={t('today')}
                icon="calendar"
                tone="primary"
                disabled={!dateInRange(today, minDate, today)}
                style={{ minHeight: 52 }}
                onPress={() => {
                  update({ occurredOn: today });
                  dismissPicker();
                }}
                testID="transaction-date-today"
              />
            ) : (
              done
            )}
          </>
        ),
        children: (
          <>
            {picker === 'note' && (
              <TextInput
                autoFocus
                accessibilityLabel={t('note')}
                value={draft.note}
                onChangeText={(note) => update({ note })}
                maxLength={1000}
                multiline
                testID="transaction-note"
                selectionColor={p.accent}
                style={{
                  height: keyboardVisible ? 128 : 170,
                  padding: 14,
                  color: p.ink,
                  backgroundColor: p.paper,
                  borderRadius: 18,
                  fontSize: 15,
                  textAlignVertical: 'top',
                }}
              />
            )}
            {picker === 'account' &&
              snapshot.accounts
                .filter(
                  (account) =>
                    account.archivedAt === null ||
                    editing?.accountId === account.id,
                )
                .map((account) => {
                  const balance = accountDisplayBalance(
                    snapshot,
                    account.id,
                    today,
                  );
                  const outOfRange = account.openedOn > today;
                  return (
                    <Pressable
                      key={account.id}
                      testID={`transaction-account-${account.id}`}
                      accessibilityRole="button"
                      accessibilityState={{
                        selected: account.id === draft.accountId,
                        disabled: outOfRange,
                      }}
                      disabled={outOfRange}
                      onPress={() => update({ accountId: account.id })}
                      style={({ pressed }) => ({
                        gap: 18,
                        opacity: outOfRange || pressed ? 0.7 : 1,
                        flexDirection: 'row',
                        alignItems: 'center',
                        paddingLeft: 4,
                      })}
                    >
                      <Tile
                        icon={accountGlyph(snapshot.settings, account.id)}
                        size={36}
                      />
                      <Row
                        style={{
                          flex: 1,
                          minHeight: 63,
                          paddingVertical: 8,
                          paddingRight: 4,
                          borderBottomWidth: 1,
                          borderColor: p.line,
                        }}
                      >
                        <View style={{ flex: 1, gap: 2 }}>
                          <Txt variant="label">{account.name}</Txt>
                          <Txt variant="small" style={{ fontSize: 11 }}>
                            {t(
                              account.id === draft.accountId
                                ? 'selected'
                                : 'account',
                            )}
                          </Txt>
                        </View>
                        {balance === undefined ? (
                          <Txt variant="small">
                            {t(outOfRange ? 'unavailable' : 'overflow')}
                          </Txt>
                        ) : (
                          <Money
                            value={balance}
                            style={{
                              fontSize: 12,
                              maxWidth: '48%',
                              textAlign: 'right',
                            }}
                          />
                        )}
                      </Row>
                    </Pressable>
                  );
                })}
            {picker === 'date' && (
              <>
                <MonthNavigation
                  month={dateMonth}
                  setMonth={setDateMonth}
                  min={minDate?.slice(0, 7)}
                  max={today.slice(0, 7)}
                  onPick={() => setPickDateMonth(true)}
                  testID="transaction-date-month"
                  variant="flow"
                />
                <Calendar
                  month={dateMonth}
                  selected={manualDate ? dateInput : draft.occurredOn}
                  onSelect={(occurredOn) => {
                    update({ occurredOn });
                    dismissPicker();
                  }}
                  min={minDate}
                  max={today}
                  testID="transaction-date-calendar"
                  variant="flow"
                />
                <Btn
                  title={t(manualDate ? 'hideDateInput' : 'showDateInput')}
                  icon="edit"
                  mode="ghost"
                  onPress={() => {
                    if (manualDate) Keyboard.dismiss();
                    setManualDate(!manualDate);
                    action.setError(undefined);
                  }}
                  testID="transaction-date-manual-toggle"
                  style={{ alignSelf: 'flex-start' }}
                />
                {manualDate && (
                  <DateField
                    autoFocus
                    title={t('date')}
                    value={dateInput}
                    onChange={(value) => {
                      setDateInput(value);
                      if (dateInRange(value, minDate, today))
                        setDateMonth(value.slice(0, 7));
                      action.setError(undefined);
                    }}
                    today={today}
                    min={minDate}
                    max={today}
                    testID="transaction-date"
                  />
                )}
              </>
            )}
            {picker === 'category' && (
              <>
                <Txt variant="section" style={{ fontSize: 18, marginTop: 10 }}>
                  {t(draft.kind)}
                </Txt>
                <View
                  style={{
                    flexDirection: 'row',
                    flexWrap: 'wrap',
                    columnGap: '2%',
                    rowGap: 12,
                  }}
                >
                  {parents.map((item) => {
                    const selected = parent?.id === item.id;
                    const { icon: glyph, tone } = categoryVisual(item);
                    const icon = categoryArt(glyph, tone);
                    const fill = Object.hasOwn(categoryAssets, icon)
                      ? categoryAssets[icon as keyof typeof categoryAssets][1]
                      : undefined;
                    return (
                      <Pressable
                        key={item.id}
                        testID={`transaction-category-${item.id}`}
                        accessibilityRole="button"
                        accessibilityState={{ selected }}
                        onPress={() => {
                          if (!selected) update({ categoryId: item.id });
                          setAddChild(false);
                        }}
                        style={({ pressed }) => ({
                          opacity: pressed ? 0.68 : 1,
                          width: width < 340 || fontScale > 1.4 ? '49%' : '32%',
                          minHeight: 102,
                          borderRadius: 16,
                          backgroundColor: fill ?? p.soft,
                          borderWidth: selected ? 1 : 0,
                          borderColor: p.accent,
                          padding: 10,
                          justifyContent: 'space-between',
                        })}
                      >
                        <View style={{ alignItems: 'center', paddingTop: 4 }}>
                          <Tile
                            icon={icon}
                            tone={item.color}
                            size={42}
                            artSize={30}
                          />
                        </View>
                        <Txt
                          variant="label"
                          color={fill ? '#392932' : p.ink}
                          style={{ fontSize: 12 }}
                        >
                          {categoryName(item, t)}
                        </Txt>
                      </Pressable>
                    );
                  })}
                </View>
                {parent && (
                  <>
                    <Txt
                      variant="section"
                      style={{ fontSize: 18, marginTop: 20 }}
                    >
                      {categoryName(parent, t)} · {t('children')}
                    </Txt>
                    <View
                      style={{
                        flexDirection: 'row',
                        flexWrap: 'wrap',
                        columnGap: '2%',
                        rowGap: 10,
                      }}
                    >
                      {[...children, parent].map((choice) => (
                        <View
                          key={choice.id}
                          style={{
                            width:
                              width < 360 || fontScale > 1.3 ? '100%' : '49%',
                          }}
                        >
                          <Item
                            title={
                              choice.id === parent.id
                                ? t('general')
                                : categoryName(choice, t)
                            }
                            {...categoryPickerVisual(snapshot, choice.id)}
                            selected={choice.id === draft.categoryId}
                            trailing={
                              choice.id === draft.categoryId ? (
                                <Icon name="check" size={15} />
                              ) : undefined
                            }
                            onPress={() => update({ categoryId: choice.id })}
                            testID={`transaction-child-${choice.id}`}
                          />
                        </View>
                      ))}
                    </View>
                    {activeCategory(snapshot, parent.id) && (
                      <FlowButton
                        title={t('addNew')}
                        tone="ghost"
                        icon="plus"
                        onPress={() => setAddChild(!addChild)}
                        testID="transaction-add-child"
                        style={{ alignSelf: 'flex-start' }}
                      />
                    )}
                    {addChild && (
                      <>
                        <Field
                          autoFocus
                          label={t('childName')}
                          value={child}
                          onChangeText={setChild}
                          maxLength={60}
                          testID="transaction-child-name"
                        />
                        <FlowButton
                          title={t('add')}
                          tone="primary"
                          disabled={action.busy}
                          onPress={() =>
                            void action.run(async () => {
                              await submit(
                                {
                                  type: 'category.create',
                                  category: {
                                    parentId: parent.id,
                                    kind: parent.kind,
                                    name: child,
                                  },
                                },
                                startedGeneration,
                              );
                              const latest = (
                                await service.read()
                              ).snapshot.categories.find(
                                (item) =>
                                  item.parentId === parent.id &&
                                  item.name === child.trim() &&
                                  item.archivedAt === null,
                              );
                              if (latest) update({ categoryId: latest.id });
                              setChild('');
                              setAddChild(false);
                            })
                          }
                          testID="transaction-save-child"
                        />
                      </>
                    )}
                  </>
                )}
              </>
            )}
          </>
        ),
      };
    }
    const applyKey = (key: string) => {
      Keyboard.dismiss();
      setDraft((prev) => {
        const digits = prev.amount.replace(/\D/g, '');
        const amount = key === '⌫' ? digits.slice(0, -1) : `${digits}${key}`;
        return { ...prev, amount: displayInput(amount).slice(0, 22) };
      });
      action.setError(undefined);
    };
    const date = draft.occurredOn;
    const emptyAmount = !/[1-9]/.test(draft.amount);
    const cannotSave = action.busy || emptyAmount;
    const showSaveNext = !editing && !emptyAmount;
    const stackActions = fontScale > 1.3;
    return {
      title: t(editing ? 'editEntry' : 'addEntry'),
      close: dismiss,
      blocked: action.busy,
      discardConfirmation: confirmClose
        ? { cancel: () => setConfirmClose(false), discard: back }
        : undefined,
      gap: 8,
      scrollKey: `transaction-compose-${formVersion}`,
      pinFooter: !keyboardVisible,
      footer: (
        <>
          <InlineError message={action.message} />
          <View
            style={{
              flexDirection: stackActions ? 'column' : 'row',
              gap: 6,
            }}
          >
            <FlowButton
              title={t(
                action.busy
                  ? 'saving'
                  : editing
                    ? 'saveEdits'
                    : draft.kind === 'income'
                      ? 'saveIncomeEntry'
                      : 'saveEntry',
              )}
              onPress={() => void save(false)}
              tone="primary"
              align="center"
              style={{ minHeight: 56, flex: stackActions ? undefined : 1 }}
              disabled={cannotSave}
              testID="save-transaction"
            />
            {showSaveNext && (
              <FlowButton
                title={t('saveNext')}
                onPress={() => void save(true)}
                tone="ghost"
                align="center"
                disabled={action.busy}
                testID="save-next-transaction"
                style={{ flex: stackActions ? undefined : 1 }}
              />
            )}
          </View>
        </>
      ),
      children: (
        <>
          <FlowTabs
            options={kinds}
            value={draft.kind}
            onChange={(value) => {
              if (value === draft.kind) return;
              const defaults = makeDraft(snapshot, today, value);
              update({
                kind: value,
                accountId: defaults.accountId,
                categoryId: defaults.categoryId,
              });
            }}
            testID="transaction-kind"
          />
          <View
            style={{
              borderBottomWidth: 1,
              borderColor: p.line,
              paddingBottom: 5,
            }}
          >
            <Txt variant="small" style={{ fontSize: 12, fontWeight: '600' }}>
              {t('amount')}
            </Txt>
            <Row style={{ gap: 12, paddingRight: 16 }}>
              <TextInput
                testID="transaction-amount"
                accessibilityLabel={t('amount')}
                placeholder="0"
                placeholderTextColor={p.ink}
                selectionColor={p.accent}
                keyboardType="number-pad"
                showSoftInputOnFocus={false}
                value={displayInput(draft.amount)}
                onChangeText={(amount) =>
                  update({ amount: displayInput(amount) })
                }
                maxLength={22}
                style={{
                  flex: 1,
                  minWidth: 0,
                  minHeight: 49,
                  padding: 0,
                  color: p.ink,
                  fontSize: draft.amount.length > 14 ? 26 : 36,
                  fontWeight: '700',
                  fontVariant: ['tabular-nums'],
                }}
              />
              <Txt
                color={p.muted}
                style={{ fontSize: 23, fontWeight: '600', paddingTop: 8 }}
              >
                ₫
              </Txt>
            </Row>
          </View>
          <View>
            <Txt
              variant="small"
              style={{ fontSize: 11, lineHeight: 15, fontWeight: '600' }}
            >
              {t('entryName')} ({t('optional').toLocaleLowerCase(locale)})
            </Txt>
            <TextInput
              accessibilityLabel={t('entryName')}
              placeholder={t(
                draft.kind === 'expense' ? 'exampleExpense' : 'exampleIncome',
              )}
              placeholderTextColor={p.muted}
              selectionColor={p.accent}
              value={draft.name}
              onChangeText={(name) => update({ name })}
              testID="transaction-name"
              maxLength={150}
              returnKeyType="done"
              style={{
                paddingVertical: 0,
                minHeight: 48,
                fontSize: 16,
                color: p.ink,
              }}
            />
          </View>
          {suggestions.length > 0 && (
            <View style={{ gap: 4 }}>
              <Txt variant="small">{t('recent')}</Txt>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                {suggestions.map((entry) => (
                  <FlowButton
                    key={entry.id}
                    title={entry.name}
                    titleLines={2}
                    align="center"
                    onPress={() => {
                      Keyboard.dismiss();
                      update({
                        name: entry.name,
                        categoryId: entry.categoryId,
                        accountId: entry.accountId,
                      });
                    }}
                    style={{ flexGrow: 1, flexBasis: 86, paddingHorizontal: 8 }}
                    testID={`transaction-suggestion-${entry.id}`}
                  />
                ))}
              </View>
            </View>
          )}
          <PickerField
            label={t('category')}
            {...categoryPickerVisual(snapshot, draft.categoryId)}
            value={
              draft.categoryId
                ? categoryPath(snapshot, draft.categoryId, t)
                : t('selectCategory')
            }
            compact
            onPress={() => openPicker('category')}
            testID="transaction-category-picker"
          />
          {recentCategories.length > 0 && (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {recentCategories.map((id) => (
                <FlowButton
                  key={id}
                  title={categoryName(
                    snapshot.categories.find((item) => item.id === id),
                    t,
                  )}
                  align="center"
                  tone="surface"
                  icon="layers"
                  titleLines={2}
                  onPress={() => update({ categoryId: id })}
                  style={{ flexGrow: 1, flexBasis: 110, paddingHorizontal: 8 }}
                  testID={`transaction-quick-category-${id}`}
                />
              ))}
            </View>
          )}
          <PickerField
            label={t('account')}
            icon={
              pickedAccount
                ? accountGlyph(snapshot.settings, pickedAccount.id)
                : 'wallet'
            }
            value={pickedAccount?.name ?? t('selectAccount')}
            compact
            onPress={() => openPicker('account')}
            testID="transaction-account"
          />
          <Row style={{ gap: 8, alignItems: 'stretch' }}>
            <PickerField
              label={t('date')}
              icon="calendar"
              value={
                date === today
                  ? t('today')
                  : validDate(date)
                    ? dateTitle(date, locale)
                    : date
              }
              onPress={() => {
                setDateMonth(
                  (dateInRange(date, minDate, today) ? date : today).slice(
                    0,
                    7,
                  ),
                );
                setManualDate(false);
                setDateInput(date);
                openPicker('date');
              }}
              compact
              style={{ flex: 1 }}
              testID="transaction-date-toggle"
            />
            <FlowButton
              title={draft.note ? t('note') : `+ ${t('note')}`}
              icon="edit"
              tone="ghost"
              onPress={() => openPicker('note')}
              style={{ flex: 1 }}
              testID="transaction-note-toggle"
            />
          </Row>
          {!keyboardVisible && (
            <View style={{ gap: 6, marginTop: 2 }} testID="transaction-keypad">
              {keypad.map((row) => (
                <Row key={row[0]} style={{ gap: 8 }}>
                  {row.map((key) => (
                    <Pressable
                      key={key}
                      accessibilityRole="button"
                      accessibilityLabel={key === '⌫' ? t('backspace') : key}
                      accessibilityState={{ disabled: action.busy }}
                      disabled={action.busy}
                      testID={`transaction-key-${key === '⌫' ? 'backspace' : key}`}
                      onPress={() => applyKey(key)}
                      style={({ pressed }) => ({
                        flex: 1,
                        minHeight: 50,
                        alignItems: 'center',
                        justifyContent: 'center',
                        backgroundColor: pressed ? p.soft : p.paper,
                        borderRadius: 11,
                      })}
                    >
                      <Txt variant="label" style={{ fontSize: 18 }}>
                        {key}
                      </Txt>
                    </Pressable>
                  ))}
                </Row>
              ))}
            </View>
          )}
          {(projection?.budget?.remaining != null || projection?.negative) &&
            !emptyAmount && (
              <View
                style={{
                  backgroundColor: p.soft,
                  borderRadius: 14,
                  padding: 10,
                  gap: 5,
                }}
              >
                {projection?.budget?.remaining != null && (
                  <>
                    <Txt variant="small">
                      {t('impact')} · {monthTitle(projection.month, locale)}
                    </Txt>
                    <Row>
                      <Txt variant="label" style={{ flex: 1 }}>
                        {categoryName(projection.parent, t)} ·{' '}
                        {t(
                          projection.budget.remaining < 0
                            ? 'over'
                            : 'remaining',
                        )}
                      </Txt>
                      <Money
                        value={Math.abs(projection.budget.remaining)}
                        color={
                          projection.budget.remaining < 0 ? p.red : p.green
                        }
                      />
                    </Row>
                  </>
                )}
                {projection?.negative && (
                  <Txt variant="small" color={p.red}>
                    {t('negative')}
                  </Txt>
                )}
              </View>
            )}
        </>
      ),
    };
  };
  return <FlowStage {...surface()} />;
}
