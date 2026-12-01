import {
  balances,
  budgetStatus,
  history,
  monthlyReport,
  type Account,
  type Transaction,
} from '@flow/core';
import { Pressable, View } from 'react-native';
import { Illustration } from './brand';
import { EntryRow } from './entry';
import { useAction, useFlow } from './flow';
import { useLabels } from './i18n';
import { categoryName } from './model';
import { Metric, SectionTitle } from './overview-shared';
import { accountGlyph } from './picker-icons';
import { usePalette, useUi } from './theme';
import {
  Btn,
  Icon,
  InlineError,
  Money,
  Pane,
  Reveal,
  Row,
  Tile,
  Txt,
} from './ui';

export function Home({
  go,
  selectEntry,
  selectAccount,
  selectBudget,
  log,
}: {
  go: (to: 'history' | 'accounts' | 'budget' | 'review' | 'reports') => void;
  selectEntry: (transaction: Transaction) => void;
  selectAccount?: (account: Account) => void;
  selectBudget: (id?: string) => void;
  log: () => void;
}) {
  const { snapshot, today, submit } = useFlow();
  const { t, locale } = useLabels();
  const p = usePalette();
  const hidden = useUi((s) => s.hidden);
  const action = useAction();
  const month = today.slice(0, 7);
  const balance = balances(snapshot, today);
  const report = monthlyReport(snapshot, month, today);
  const budgets = budgetStatus(snapshot, month, today);
  const recent = history(snapshot, { through: today }).slice(0, 3);
  const accountShortcuts = snapshot.accounts
    .filter(
      (account) => account.archivedAt === null && account.openedOn <= today,
    )
    .slice(0, 3);
  if (report.status !== 'actual' || budgets.status !== 'actual') return null;
  const active = budgets.budgets.flatMap((budget) => {
    const category = snapshot.categories.find(
      (item) => item.id === budget.categoryId,
    );
    return budget.dailyPace !== null && category?.archivedAt === null
      ? [{ budget, category, pace: budget.dailyPace }]
      : [];
  });
  const pace =
    active.find(({ category }) => category.icon === 'food') ?? active[0];
  const spendingShare = report.income ? report.expense / report.income : null;
  const spentWidth = Math.min(spendingShare ?? (report.expense ? 1 : 0), 1);
  return (
    <>
      <Reveal>
        <Row style={{ alignItems: 'flex-start' }}>
          <Metric label={t('currentBalance')} value={balance.total} large />
          <Btn
            title={t(hidden ? 'show' : 'privacy')}
            icon={hidden ? 'eyeoff' : 'eye'}
            mode="round"
            iconOnly
            selected={hidden}
            disabled={action.busy}
            onPress={() =>
              void action.run(() =>
                submit({
                  type: 'settings.update',
                  settings: { privacy: !hidden },
                }),
              )
            }
            testID="privacy-toggle"
            style={{ minWidth: 48, minHeight: 48 }}
          />
        </Row>
        {!hidden && balance.total < 0 && (
          <Txt variant="small" color={p.red}>
            {t('negative')}
          </Txt>
        )}
        <Btn
          title={t('accounts')}
          mode="ghost"
          trailing="right"
          onPress={() => go('accounts')}
          style={{
            alignSelf: 'flex-start',
            minHeight: 44,
            paddingHorizontal: 0,
          }}
          testID="home-accounts"
        />
        {selectAccount && accountShortcuts.length > 0 && (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7 }}>
            {accountShortcuts.map((account) => (
              <Pressable
                key={account.id}
                accessibilityRole="button"
                accessibilityLabel={account.name}
                onPress={() => selectAccount(account)}
                testID={`home-account-${account.id}`}
                style={({ pressed }) => ({
                  flexDirection: 'row',
                  alignItems: 'center',
                  minHeight: 44,
                  maxWidth: '100%',
                  borderRadius: 12,
                  backgroundColor: p.paper,
                  paddingLeft: 6,
                  paddingRight: 10,
                  gap: 5,
                  opacity: pressed ? 0.7 : 1,
                })}
              >
                <Tile
                  icon={accountGlyph(snapshot.settings, account.id)}
                  size={27}
                />
                <Txt
                  variant="small"
                  color={p.ink}
                  lines={1}
                  style={{ flexShrink: 1 }}
                >
                  {account.name}
                </Txt>
              </Pressable>
            ))}
          </View>
        )}
        <InlineError message={action.message} />
        {!hidden && balance.needsReactivation && (
          <Btn
            title={t('archivedWarning')}
            mode="ghost"
            onPress={() => go('accounts')}
            testID="home-archived-warning"
          />
        )}
      </Reveal>
      {!recent.length ? (
        <Pane
          style={{
            minHeight: 360,
            justifyContent: 'center',
            padding: 22,
            gap: 14,
          }}
        >
          <View style={{ alignItems: 'center' }}>
            <Illustration name="empty" width={220} />
          </View>
          <Txt variant="section">{t('dashboardStart')}</Txt>
          <Txt variant="small">{t('dashboardStartHelp')}</Txt>
          <Btn
            title={t('addEntry')}
            mode="primary"
            onPress={log}
            testID="home-log"
            style={{ marginTop: 15, minHeight: 52 }}
          />
        </Pane>
      ) : (
        <>
          <Reveal delay={30}>
            <Pane style={{ gap: 9 }}>
              <SectionTitle
                title={t('thisMonth')}
                action={
                  <Btn
                    mode="ghost"
                    title={t('reports')}
                    trailing="right"
                    onPress={() => {
                      useUi.setState({ month });
                      go('reports');
                    }}
                    testID="home-reports"
                  />
                }
              />
              <Row style={{ alignItems: 'flex-start' }}>
                <Metric label={t('income')} value={report.income} income />
                <Metric label={t('expense')} value={report.expense} />
              </Row>
              {!hidden && (
                <View
                  accessible={false}
                  style={{
                    gap: 1,
                    flexDirection: 'row',
                    height: 8,
                    borderRadius: 4,
                    overflow: 'hidden',
                    backgroundColor: p.line,
                    marginVertical: 3,
                  }}
                >
                  {spentWidth > 0 && (
                    <View
                      style={{ flex: spentWidth, backgroundColor: p.roseTrack }}
                    />
                  )}
                  {report.income > 0 && spentWidth < 1 && (
                    <View
                      style={{ flex: 1 - spentWidth, backgroundColor: p.sage }}
                    />
                  )}
                </View>
              )}
              <Row style={{ alignItems: 'flex-start' }}>
                <Txt variant="small" style={{ flex: 1 }}>
                  {hidden
                    ? t('hiddenAmount')
                    : spendingShare === null
                      ? t('net')
                      : t('reportSpentShare', {
                          percent: new Intl.NumberFormat(locale, {
                            style: 'percent',
                          }).format(spendingShare),
                        })}
                </Txt>
                <Money
                  value={Math.abs(report.netIncome)}
                  signed={
                    report.netIncome > 0
                      ? '+'
                      : report.netIncome < 0
                        ? '−'
                        : undefined
                  }
                  color={hidden || report.netIncome >= 0 ? p.green : p.red}
                  style={{ maxWidth: '48%', textAlign: 'right' }}
                />
              </Row>
            </Pane>
          </Reveal>
          <Pressable
            accessibilityRole="button"
            onPress={pace ? () => go('budget') : () => selectBudget()}
            testID={pace ? 'pace-budgets' : 'pace-new-budget'}
            style={({ pressed }) => ({
              minHeight: 74,
              backgroundColor: p.soft,
              borderRadius: 18,
              padding: 15,
              opacity: pressed ? 0.72 : 1,
              justifyContent: 'center',
            })}
          >
            <Row>
              <View style={{ flex: 1, gap: 4 }}>
                <Txt variant="small" onTint>
                  {pace
                    ? `${categoryName(pace.category, t)} · ${t('daysLeft', { count: budgets.daysLeft })}`
                    : t('categoryPace')}
                </Txt>
                {pace ? (
                  <Row
                    style={{ justifyContent: 'flex-start', flexWrap: 'wrap' }}
                  >
                    <Money value={pace.pace} style={{ fontSize: 22 }} />
                    <Txt variant="small" onTint>
                      {t('perDay')}
                    </Txt>
                  </Row>
                ) : (
                  <Txt variant="label">{t('noPace')}</Txt>
                )}
              </View>
              <Icon name="right" color={p.accent} size={18} />
            </Row>
          </Pressable>
          <View>
            <SectionTitle
              title={t('recent')}
              action={
                <Btn
                  mode="ghost"
                  title={t('allItems')}
                  onPress={() => go('history')}
                  testID="home-all-transactions"
                />
              }
            />
            {recent.map((entry) => (
              <EntryRow
                key={entry.id}
                transaction={entry}
                onPress={() => selectEntry(entry)}
              />
            ))}
          </View>
        </>
      )}
    </>
  );
}
