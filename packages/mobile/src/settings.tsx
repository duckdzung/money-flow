import type { Kind } from '@flow/core';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { BrandMark, Illustration } from './brand';
import { DateField } from './calendar';
import type { PreparedBackup } from './data';
import { FlowStage } from './entry-surfaces';
import { useAction, useFlow } from './flow';
import { useLabels } from './i18n';
import { managementAction } from './manage-presentation';
import { moneyInput, seedCategories } from './model';
import { BalanceField } from './picker-fields';
import { readPreferences } from './recovery';
import { usePalette } from './theme';
import { Btn, Field, type Glyph, Icon, InlineError, Row, Txt } from './ui';

export type DataAction = 'csv' | 'backup' | 'restore';
type SetupAction = 'balance' | Kind;
const themeIcons = { light: 'sun', dark: 'moon', system: 'device' } as const;
type SettingRoute =
  | 'accounts'
  | 'reports'
  | 'recurring'
  | 'categories'
  | 'review'
  | 'welcome'
  | 'data';

function SettingsRow({
  title,
  icon,
  onPress,
  testID,
  checked,
  disabled,
  expanded,
}: {
  title: string;
  icon: Glyph;
  onPress: () => void;
  testID: string;
  checked?: boolean;
  disabled?: boolean;
  expanded?: boolean;
}) {
  const p = usePalette();
  return (
    <Pressable
      accessibilityRole={checked === undefined ? 'button' : 'switch'}
      accessibilityState={{ checked, disabled, expanded }}
      onPress={onPress}
      disabled={disabled}
      testID={testID}
      style={({ pressed }) => ({
        backgroundColor: p.paper,
        flexDirection: 'row',
        alignItems: 'center',
        minHeight: 58,
        borderRadius: 14,
        paddingHorizontal: 16,
        paddingVertical: 9,
        gap: 16,
        opacity: pressed || disabled ? 0.7 : 1,
      })}
    >
      <Icon name={icon} color={p.ink} size={20} />
      <Txt style={{ flex: 1 }}>{title}</Txt>
      <Icon
        name={
          checked
            ? 'check'
            : expanded === undefined
              ? 'right'
              : expanded
                ? 'chevronUp'
                : 'down'
        }
        color={p.ink}
        size={19}
      />
    </Pressable>
  );
}

export function Settings({ go }: { go: (route: SettingRoute) => void }) {
  const { snapshot, submit } = useFlow();
  const { t } = useLabels();
  const action = useAction();
  const { theme, locale, privacy } = readPreferences(snapshot.settings);
  const [openTheme, setOpenTheme] = useState(false);
  const [openLanguage, setOpenLanguage] = useState(false);
  const setting = (
    key: 'locale' | 'theme' | 'privacy',
    value: string | boolean,
  ) =>
    void action.run(() =>
      submit({ type: 'settings.update', settings: { [key]: value } }),
    );
  return (
    <View style={{ flexGrow: 1, gap: 22 }}>
      <View style={{ gap: 7 }}>
        <SettingsRow
          title={t('accounts')}
          icon="wallet"
          onPress={() => go('accounts')}
          testID="tab-accounts"
        />
        <SettingsRow
          title={t('categories')}
          icon="pie"
          onPress={() => go('categories')}
          testID="settings-categories"
        />
        <SettingsRow
          title={t('recurringTitle')}
          icon="repeat"
          onPress={() => go('recurring')}
          testID="settings-recurring"
        />
        <SettingsRow
          title={t('review')}
          icon="chart"
          onPress={() => go('review')}
          testID="settings-review"
        />
        <SettingsRow
          icon={privacy ? 'eyeoff' : 'eye'}
          title={t('privacy')}
          onPress={() => setting('privacy', !privacy)}
          checked={privacy}
          testID="settings-privacy"
          disabled={action.busy}
        />
        <SettingsRow
          title={t('theme')}
          icon={themeIcons[theme]}
          onPress={() => setOpenTheme(!openTheme)}
          expanded={openTheme}
          testID="settings-theme"
          disabled={action.busy}
        />
        {openTheme && (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7 }}>
            {(['light', 'dark', 'system'] as const).map((value) => (
              <Btn
                key={value}
                title={t(value)}
                icon={themeIcons[value]}
                mode="chip"
                selected={theme === value}
                onPress={() => setting('theme', value)}
                disabled={action.busy}
                testID={`settings-theme-option-${value}`}
              />
            ))}
          </View>
        )}
        <SettingsRow
          title={t('dataMenu')}
          icon="download"
          onPress={() => go('data')}
          testID="settings-data"
        />
        <SettingsRow
          title={t('welcomeScreen')}
          icon="home"
          onPress={() => go('welcome')}
          testID="settings-welcome"
        />
        <InlineError message={action.message} />
      </View>
      <View style={{ marginTop: 'auto' }}>
        <Row style={{ justifyContent: 'flex-start', flexWrap: 'wrap' }}>
          <Btn
            title={t('language')}
            icon="globe"
            trailing={openLanguage ? 'chevronUp' : 'down'}
            expanded={openLanguage}
            mode="ghost"
            onPress={() => setOpenLanguage(!openLanguage)}
            testID="settings-language-expand"
            disabled={action.busy}
          />
          <Btn
            title={t('reports')}
            mode="ghost"
            onPress={() => go('reports')}
            testID="settings-reports"
          />
        </Row>
        {openLanguage && (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7 }}>
            {[
              { value: 'vi', title: 'Tiếng Việt' },
              { value: 'en', title: 'English' },
            ].map(({ value, title }) => (
              <Btn
                key={value}
                title={title}
                icon="globe"
                mode="chip"
                selected={locale === value}
                onPress={() => setting('locale', value)}
                testID={`settings-language-option-${value}`}
                disabled={action.busy}
              />
            ))}
          </View>
        )}
        <Txt variant="small">{t('offlineOwnership')}</Txt>
      </View>
    </View>
  );
}

export function DataOverview({
  onData,
}: {
  onData: (mode: DataAction) => void;
}) {
  const { t } = useLabels();
  return (
    <View style={{ gap: 16 }}>
      <View style={{ alignItems: 'center', marginBottom: 10 }}>
        <Illustration name="start" width={200} />
      </View>
      <View style={{ gap: 7, marginBottom: 20 }}>
        <Txt variant="title" style={{ fontSize: 22, lineHeight: 28 }}>
          {t('dataOnDevice')}
        </Txt>
        <Txt variant="small">{t('dataOverviewHelp')}</Txt>
      </View>
      <Btn
        title={t('csv')}
        mode="primary"
        style={managementAction}
        onPress={() => onData('csv')}
        testID="settings-export-csv"
      />
      <Btn
        title={t('backup')}
        mode="pale"
        style={managementAction}
        onPress={() => onData('backup')}
        testID="settings-backup"
      />
      <Btn
        title={t('restore')}
        mode="pale"
        style={managementAction}
        onPress={() => onData('restore')}
        testID="settings-restore"
      />
      <Txt variant="small">{t('privacyHelp')}</Txt>
    </View>
  );
}

export function DataForm({
  mode,
  close,
  restored,
}: {
  mode: DataAction;
  close: () => void;
  restored: () => void;
}) {
  const { service, reload, notify } = useFlow();
  const { t } = useLabels();
  const action = useAction();
  const [backup, setBackup] = useState<PreparedBackup | null>(null);
  const [shared, setShared] = useState(false);
  if (shared)
    return (
      <FlowStage
        title={t('yourData')}
        close={close}
        footer={
          <Btn
            title={t('done')}
            mode="primary"
            style={managementAction}
            onPress={close}
            testID="data-action-done"
          />
        }
      >
        <View style={{ alignItems: 'center', marginTop: 32, marginBottom: 24 }}>
          <Illustration name="budget" />
        </View>
        <Txt variant="title">{t('shareComplete')}</Txt>
        <Txt variant="small">{t('shareCompleteHelp')}</Txt>
      </FlowStage>
    );
  return (
    <FlowStage
      title={t(mode)}
      close={close}
      blocked={action.busy}
      footer={
        <Btn
          title={t('cancel')}
          mode="pale"
          style={managementAction}
          onPress={close}
          disabled={action.busy}
          testID="cancel-data-action"
        />
      }
    >
      {mode === 'restore' && (
        <Txt variant="title" style={{ marginTop: 30 }}>
          {t('restoreQuestion')}
        </Txt>
      )}
      <Txt>{t(mode === 'restore' ? 'restoreHelp' : 'sharingWarning')}</Txt>
      {backup && (
        <View style={{ gap: 5 }}>
          <Txt variant="label">{t('reviewedFile')}</Txt>
          <Txt variant="small">
            {t('backupAccounts', { count: backup.preview.accountCount })} ·{' '}
            {t('countEntries', { count: backup.preview.transactionCount })}
          </Txt>
        </View>
      )}
      <InlineError message={action.message} />
      {mode === 'restore' ? (
        <>
          <Btn
            title={t('pickFile')}
            mode={backup ? 'pale' : 'primary'}
            style={{ ...managementAction, marginTop: 24 }}
            onPress={() =>
              void action.run(async () => {
                setBackup(null);
                setBackup(await service.pickBackup());
              }, 'restoreFailed')
            }
            disabled={action.busy}
            testID="restore-pick-file"
          />
          {backup && (
            <Btn
              title={t('restore')}
              danger
              style={managementAction}
              onPress={() =>
                void action.run(async () => {
                  try {
                    await service.restoreBackup(backup);
                  } catch {
                    action.setError('restoreFailed');
                    return;
                  }
                  await reload();
                  notify('restored');
                  restored();
                })
              }
              disabled={action.busy}
              testID="confirm-restore-backup"
            />
          )}
        </>
      ) : (
        <Btn
          title={t('share')}
          mode="primary"
          style={{ ...managementAction, marginTop: 24 }}
          onPress={() =>
            void action.run(async () => {
              if (mode === 'backup') await service.shareBackup();
              else await service.shareTransactionsCsv();
              setShared(true);
            })
          }
          disabled={action.busy}
          testID={
            mode === 'backup' ? 'confirm-share-backup' : 'confirm-export-csv'
          }
        />
      )}
    </FlowStage>
  );
}

export function Welcome({
  readonly,
  begin,
  onRestore,
  done,
  startCash,
}: {
  readonly: boolean;
  begin: (mode: SetupAction) => void;
  onRestore: () => void;
  done: () => void;
  startCash: () => void;
}) {
  const { t } = useLabels();
  const { snapshot, today, generation, submit } = useFlow();
  const action = useAction();
  const seedCash = (next: () => void) =>
    void action.run(async () => {
      await submit(
        {
          type: 'onboard',
          account: {
            name: t('cash'),
            openingBalance: 0,
            openedOn: today,
          },
          settings: readPreferences(snapshot.settings),
          categories: seedCategories.map((item) => ({ ...item })),
        },
        generation,
      );
      next();
    });
  const secondaryAction = { ...managementAction, minHeight: 48 };
  return (
    <View style={{ gap: 12 }}>
      <View style={{ alignItems: 'center', marginBottom: 10 }}>
        <BrandMark size={120} />
      </View>
      <View style={{ gap: 10, marginBottom: 6 }}>
        <Txt variant="title" style={{ fontSize: 36, lineHeight: 44 }}>
          money flow.
        </Txt>
        <Txt variant="section" style={{ fontSize: 24, lineHeight: 30 }}>
          {t('welcomeTagline')}
        </Txt>
      </View>
      <View style={{ alignItems: 'center' }}>
        <Illustration name="start" />
      </View>
      <View style={{ gap: 10 }}>
        {readonly ? (
          <Btn
            title={t('gotIt')}
            mode="primary"
            style={managementAction}
            onPress={done}
            testID="welcome-overview"
          />
        ) : (
          <>
            <Btn
              title={t('firstExpense')}
              mode="primary"
              style={managementAction}
              disabled={action.busy}
              onPress={() => seedCash(startCash)}
              testID="onboard-start-cash"
            />
            <Btn
              title={t('firstIncome')}
              mode="pale"
              style={secondaryAction}
              onPress={() => begin('income')}
              disabled={action.busy}
              testID="onboard-income"
            />
            <InlineError message={action.message} />
            <Btn
              title={t('setBalance')}
              mode="pale"
              onPress={() => begin('balance')}
              testID="onboard-balance"
              disabled={action.busy}
              style={secondaryAction}
            />
          </>
        )}
        <Btn
          title={t('restoreBackup')}
          mode="pale"
          onPress={onRestore}
          testID="onboard-restore"
          disabled={action.busy}
          style={secondaryAction}
        />
        {!readonly && (
          <Btn
            title={t('startEmpty')}
            mode="ghost"
            onPress={() => seedCash(done)}
            disabled={action.busy}
            testID="onboard-start-empty"
            style={{ alignSelf: 'flex-start', paddingHorizontal: 15 }}
          />
        )}
      </View>
      <Txt variant="small">{t('welcomeOffline')}</Txt>
    </View>
  );
}

export function OnboardingForm({
  mode,
  done,
  close,
}: {
  mode: SetupAction;
  done: (kind?: Kind) => void;
  close: () => void;
}) {
  const { snapshot, today, generation, submit } = useFlow();
  const [startedGeneration] = useState(generation);
  const { t } = useLabels();
  const [name, setName] = useState(t('cash'));
  const [balance, setBalance] = useState('0');
  const [date, setDate] = useState(today);
  const action = useAction();
  const flags = readPreferences(snapshot.settings);
  return (
    <FlowStage
      title={t('newAccount')}
      close={close}
      blocked={action.busy}
      footer={
        <>
          <InlineError message={action.message} />
          <Btn
            title={t(mode === 'balance' ? 'save' : 'continue')}
            mode="primary"
            style={managementAction}
            onPress={() =>
              void action.run(async () => {
                await submit(
                  {
                    type: 'onboard',
                    account: {
                      name,
                      openingBalance: moneyInput(balance, true),
                      openedOn: date,
                    },
                    settings: flags,
                    categories: seedCategories.map((item) => ({ ...item })),
                  },
                  startedGeneration,
                );
                done(mode === 'balance' ? undefined : mode);
              })
            }
            disabled={action.busy}
            testID="finish-onboarding"
          />
        </>
      }
    >
      <Txt variant="small">{t('startingAccountHelp')}</Txt>
      <Field
        filled
        label={t('accountName')}
        value={name}
        onChangeText={setName}
        testID="onboard-account-name"
        maxLength={150}
      />
      <BalanceField
        label={t('initialBalance')}
        value={balance}
        onChange={setBalance}
        selectTextOnFocus
        testID="onboard-opening-balance"
      />
      <DateField
        title={t('openingDate')}
        value={date}
        onChange={setDate}
        today={today}
        max={today}
        testID="onboard-opening-date"
      />
    </FlowStage>
  );
}
