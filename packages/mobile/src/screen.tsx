import {
  hasFutureActuals,
  type Account,
  type Category,
  type Kind,
  type RecurringRule,
  type Transaction,
} from '@flow/core';
import { useNavigation, useRouter } from 'expo-router';
import {
  type ComponentRef,
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import {
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import {
  SafeAreaView,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';
import { Wordmark } from './brand';
import { EntryForm } from './entry';
import { RevealAmounts } from './entry-surfaces';
import { useAction, useFlow } from './flow';
import { FlowTabBar, isMainTab, mainTabHref } from './flow-tab-bar';
import { History } from './history';
import { type Label, useLabels } from './i18n';
import {
  Accounts,
  AccountForm,
  Categories,
  CategoryForm,
  Recurring,
  RecurringForm,
} from './manage';
import { BudgetForm, Budgets, Home, Reports } from './overview';
import {
  type DataAction,
  DataForm,
  DataOverview,
  OnboardingForm,
  Settings,
  Welcome,
} from './settings';
import { usePalette, useUi } from './theme';
import { Btn, InlineError, Row, Txt } from './ui';

const meta = {
  home: 'home',
  history: 'history',
  budget: 'plan',
  accounts: 'accounts',
  reports: 'reports',
  recurring: 'plan',
  categories: 'categories',
  review: 'review',
  settings: 'management',
  data: 'yourData',
  welcome: 'welcome',
} as const satisfies Record<string, Label>;

export type Section = keyof typeof meta;
export function isSection(value: unknown): value is Section {
  return typeof value === 'string' && Object.hasOwn(meta, value);
}

type Overlay =
  | { view: 'entry'; transaction?: Transaction; kind?: Kind }
  | { view: 'reveal-entry'; kind: Kind }
  | { view: 'account'; account?: Account }
  | { view: 'category'; category?: Category; parent?: Category }
  | { view: 'recurring'; rule?: RecurringRule }
  | { view: 'budget'; id?: string }
  | { view: 'data'; mode: DataAction }
  | { view: 'onboarding'; mode: 'balance' | Kind };

const headerTarget = { minWidth: 48, minHeight: 48 };
const styles = StyleSheet.create({ hideBar: { display: 'none' } });

export function FlowScreen({ requested }: { requested: Section }) {
  const { snapshot, today, submit, catchUpFailed, catchUp } = useFlow();
  const router = useRouter();
  const navigation = useNavigation();
  const { t, lang } = useLabels();
  const p = usePalette();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const narrow = width - insets.left - insets.right < 350;
  const action = useAction();
  const recurringRecovery = useAction();
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const [overlay, setOverlay] = useState<Overlay>();
  const [reportDetail, setReportDetail] = useState(false);
  const onReportDetailChange = useCallback((detail: boolean) => {
    setReportDetail(detail);
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  }, []);
  const onboarded =
    snapshot.settings.onboarded === true || snapshot.accounts.length > 0;
  const section = onboarded ? requested : 'welcome';
  const mainTab = isMainTab(section) || section === 'recurring';
  const inReportDetail =
    reportDetail && (section === 'reports' || section === 'review');
  const showTabs = onboarded && mainTab && !inReportDetail;
  useLayoutEffect(() => {
    if (requested === 'reports')
      navigation.setOptions({
        tabBarStyle: inReportDetail ? styles.hideBar : undefined,
      });
  }, [inReportDetail, navigation, requested]);
  const fillContent =
    section === 'accounts' ||
    section === 'categories' ||
    section === 'settings';
  const close = () => setOverlay(undefined);
  const go = (target: Section) => {
    if (section === target) return;
    close();
    if (isMainTab(target)) {
      const href = mainTabHref(target);
      if (isMainTab(requested)) router.navigate(href);
      else router.dismissTo(href);
    } else router.push({ pathname: '/[section]', params: { section: target } });
  };
  const closeSection = () => {
    if (router.canGoBack()) router.back();
    else go('home');
  };
  const selectEntry = (transaction: Transaction) =>
    setOverlay({ view: 'entry', transaction });
  const selectAccount = (account?: Account) =>
    setOverlay({ view: 'account', account });
  const selectBudget = (id?: string) => setOverlay({ view: 'budget', id });
  const openData = (mode: DataAction) => setOverlay({ view: 'data', mode });
  const openEntry = (kind = useUi.getState().entryKind) => {
    const { hidden } = useUi.getState();
    setOverlay({ view: hidden ? 'reveal-entry' : 'entry', kind });
  };
  const completeRestore = () => {
    close();
    if (requested !== 'home') {
      if (isMainTab(requested)) router.navigate('/');
      else router.dismissTo('/');
    }
  };
  const headerButtons = (
    <>
      <Btn
        title={t('language')}
        mode="round"
        testID="quick-language"
        onPress={() =>
          void action.run(() =>
            submit({
              type: 'settings.update',
              settings: { locale: lang === 'en' ? 'vi' : 'en' },
            }),
          )
        }
        disabled={action.busy}
        style={headerTarget}
        displayTitle={lang.toUpperCase()}
      />
      <Btn
        title={t('theme')}
        mode="round"
        icon="moon"
        iconOnly
        style={headerTarget}
        testID="quick-theme"
        onPress={() =>
          void action.run(() =>
            submit({
              type: 'settings.update',
              settings: { theme: p.dark ? 'light' : 'dark' },
            }),
          )
        }
        disabled={action.busy}
      />
    </>
  );
  return (
    <SafeAreaView
      testID={`screen-${section}`}
      edges={['top', 'left', 'right']}
      style={{ flex: 1, backgroundColor: p.bg }}
    >
      <ScrollView
        ref={scrollRef}
        style={{ flex: 1 }}
        automaticallyAdjustKeyboardInsets={section === 'history' && !overlay}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          flexGrow: fillContent ? 1 : undefined,
          paddingBottom: showTabs ? 20 : Math.max(20, insets.bottom + 8),
        }}
      >
        <View
          style={{
            width: '100%',
            alignSelf: 'center',
            maxWidth: 640,
            flexGrow: fillContent ? 1 : undefined,
            paddingTop: section === 'home' ? 4 : 8,
            paddingHorizontal: narrow ? 12 : 22,
            gap: section === 'home' ? 8 : 16,
          }}
        >
          {section !== 'history' &&
            section !== 'reports' &&
            !inReportDetail && (
              <View style={{ gap: 3 }}>
                {section === 'home' ? (
                  <Row style={narrow ? undefined : { marginHorizontal: -2 }}>
                    <Wordmark />
                    <Btn
                      title={t('management')}
                      mode="round"
                      icon="gear"
                      iconSize={24}
                      iconOnly
                      style={headerTarget}
                      onPress={() => go('settings')}
                      testID="quick-settings"
                    />
                  </Row>
                ) : section === 'welcome' ? (
                  <Row style={{ justifyContent: 'flex-end', gap: 4 }}>
                    {headerButtons}
                  </Row>
                ) : (
                  <Row
                    style={{
                      justifyContent: 'flex-start',
                      gap: 13,
                      minHeight: 44,
                    }}
                  >
                    <Txt
                      variant="title"
                      style={{
                        flex: 1,
                        fontSize: mainTab ? 24 : 22,
                        lineHeight: mainTab ? 31 : 28,
                        fontWeight: section === 'recurring' ? '700' : '600',
                      }}
                    >
                      {t(meta[section])}
                    </Txt>
                    {!mainTab && (
                      <Btn
                        title={t('close')}
                        mode="round"
                        icon="close"
                        iconOnly
                        onPress={closeSection}
                        style={headerTarget}
                        testID="section-close"
                      />
                    )}
                    {section === 'recurring' && (
                      <Btn
                        title={t('add')}
                        icon="plus"
                        mode="ghost"
                        onPress={() => setOverlay({ view: 'recurring' })}
                        testID="add-recurring"
                      />
                    )}
                  </Row>
                )}
                <InlineError message={action.message} />
              </View>
            )}
          {onboarded && hasFutureActuals(snapshot, today) && (
            <Txt variant="small" color={p.red}>
              {t('futureActuals')}
            </Txt>
          )}
          {onboarded && catchUpFailed && section !== 'recurring' && (
            <View accessibilityLiveRegion="polite">
              <Row>
                <Txt variant="small" color={p.red} style={{ flex: 1 }}>
                  {t('catchUpPending')}
                </Txt>
                <Btn
                  title={t('retry')}
                  mode="ghost"
                  disabled={recurringRecovery.busy}
                  onPress={() => void recurringRecovery.run(catchUp)}
                  testID="retry-recurring-recovery"
                />
              </Row>
              <InlineError message={recurringRecovery.message} />
            </View>
          )}
          {section === 'welcome' && (
            <Welcome
              readonly={onboarded}
              begin={(mode) => setOverlay({ view: 'onboarding', mode })}
              onRestore={() => openData('restore')}
              done={() => go('home')}
              startCash={() => {
                useUi.setState({ entryKind: 'expense' });
                openEntry('expense');
              }}
            />
          )}
          {section === 'home' && (
            <Home
              go={go}
              selectEntry={selectEntry}
              selectAccount={selectAccount}
              selectBudget={selectBudget}
              log={() => openEntry()}
            />
          )}
          {section === 'history' && <History select={selectEntry} />}
          {section === 'accounts' && <Accounts select={selectAccount} />}
          {section === 'budget' && <Budgets edit={selectBudget} go={go} />}
          {section === 'categories' && (
            <Categories
              select={(category, parent) =>
                setOverlay({ view: 'category', category, parent })
              }
            />
          )}
          {section === 'recurring' && (
            <Recurring
              go={go}
              hideAdd
              select={(rule) => setOverlay({ view: 'recurring', rule })}
            />
          )}
          {section === 'reports' && (
            <Reports
              go={go}
              log={() => openEntry()}
              onSelectEntry={selectEntry}
              onDetailChange={onReportDetailChange}
            />
          )}
          {section === 'review' && (
            <Reports
              review
              go={go}
              onSelectEntry={selectEntry}
              onDetailChange={onReportDetailChange}
            />
          )}
          {section === 'settings' && <Settings go={go} />}
          {section === 'data' && <DataOverview onData={openData} />}
        </View>
      </ScrollView>
      {section === 'recurring' && (
        <FlowTabBar active="budget" onTab={go} onAdd={() => openEntry()} />
      )}
      {overlay?.view === 'reveal-entry' && (
        <RevealAmounts
          close={close}
          reveal={() => setOverlay({ view: 'entry', kind: overlay.kind })}
        />
      )}
      {overlay?.view === 'entry' && (
        <EntryForm
          original={overlay.transaction}
          kind={overlay.kind}
          close={close}
        />
      )}
      {overlay?.view === 'account' && (
        <AccountForm account={overlay.account} close={close} />
      )}
      {overlay?.view === 'category' && (
        <CategoryForm
          category={overlay.category}
          parent={overlay.parent}
          close={close}
        />
      )}
      {overlay?.view === 'recurring' && (
        <RecurringForm rule={overlay.rule} close={close} />
      )}
      {overlay?.view === 'budget' && (
        <BudgetForm id={overlay.id} close={close} />
      )}
      {overlay?.view === 'data' && (
        <DataForm
          mode={overlay.mode}
          close={close}
          restored={completeRestore}
        />
      )}
      {overlay?.view === 'onboarding' && (
        <OnboardingForm
          mode={overlay.mode}
          close={close}
          done={(kind) => {
            close();
            if (kind) {
              useUi.setState({ entryKind: kind });
              openEntry(kind);
            }
          }}
        />
      )}
    </SafeAreaView>
  );
}
