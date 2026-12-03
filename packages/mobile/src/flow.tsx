import {
  DomainError,
  type Command,
  type DatasetGeneration,
  type UndoToken,
} from '@flow/core';
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { ActivityIndicator, AppState, View } from 'react-native';
import {
  SafeAreaView,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { useBrandFonts, Wordmark } from './brand';
import { type FlowService, openFlowService } from './data';
import { i18n, type Label, useLabels } from './i18n';
import {
  canRetryUndo,
  observeActivation,
  readPreferences,
  type UndoNotice,
} from './recovery';
import { BrandFontContext, usePalette, useUi } from './theme';
import { Btn, Txt } from './ui';

type Read = Awaited<ReturnType<FlowService['read']>>;
interface Session extends Read {
  service: FlowService;
  submit: (command: Command, generation?: DatasetGeneration) => Promise<void>;
  reload: () => Promise<void>;
  catchUp: () => Promise<void>;
  notify: (label: Label, undo?: UndoToken | null) => void;
}

const FlowContext = createContext<Session | null>(null);

export function errorLabel(error: unknown): Label {
  if (!(error instanceof DomainError)) return 'failed';
  if (error.code === 'conflict') return 'conflict';
  if (error.code === 'nonzero-balance') return 'nonzero';
  if (error.code === 'overflow') return 'overflow';
  if (error.code === 'archived' || error.code === 'not-found')
    return 'unavailable';
  if (['openedOn', 'occurredOn', 'startsOn', 'endsOn'].includes(error.field))
    return 'validEntryDate';
  if (error.field === 'amount' || error.field === 'limitAmount')
    return 'validAmount';
  if (error.field === 'categoryId') return 'selectCategory';
  if (error.field === 'accountId') return 'selectAccount';
  return 'invalid';
}

export function useFlow() {
  const context = useContext(FlowContext);
  if (!context) throw new Error('FlowProvider is required');
  return context;
}

export function FlowProvider({ children }: { children: ReactNode }) {
  const fontsLoaded = useBrandFonts();
  return (
    <BrandFontContext.Provider value={fontsLoaded}>
      <FlowSession>{children}</FlowSession>
    </BrandFontContext.Provider>
  );
}

function FlowSession({ children }: { children: ReactNode }) {
  const [read, setRead] = useState<Read>();
  const [service, setService] = useState<FlowService>();
  const [failed, setFailed] = useState(false);
  const [notice, setNotice] = useState<
    { label: Label } & (UndoNotice | { undo: null })
  >();
  const undoing = useRef(false);
  const readGeneration = useRef<DatasetGeneration>(undefined);
  const p = usePalette();
  const { bottom } = useSafeAreaInsets();
  const { t } = useLabels();

  const publish = useCallback((next: Read) => {
    const { locale, theme, privacy } = readPreferences(next.snapshot.settings);
    const reset =
      readGeneration.current !== undefined &&
      readGeneration.current !== next.generation;
    if (reset) setNotice(undefined);
    readGeneration.current = next.generation;
    useUi.setState({
      theme,
      hidden: privacy,
      ...(reset ? { month: '', prefs: {}, entryKind: 'expense' as const } : {}),
    });
    if (i18n.language !== locale) void i18n.changeLanguage(locale);
    setRead(next);
    setFailed(false);
  }, []);

  const open = useCallback(async () => {
    setFailed(false);
    try {
      const opened = await openFlowService();
      publish(await opened.read());
      setService(opened);
    } catch {
      setFailed(true);
    }
  }, [publish]);

  useEffect(() => {
    void open();
  }, [open]);
  useEffect(() => {
    if (!service) return;
    let disposed = false;
    const resume = async () => {
      await service.catchUp().catch(() => undefined);
      try {
        const next = await service.read();
        if (!disposed) publish(next);
      } catch {
        if (!disposed) setFailed(true);
      }
    };
    const unsubscribe = observeActivation(
      () => AppState.currentState ?? null,
      (listener) => AppState.addEventListener('change', listener),
      () => void resume(),
    );
    return () => {
      disposed = true;
      unsubscribe();
    };
  }, [service, publish]);

  useEffect(() => {
    if (!notice || notice.undo) return;
    const timer = setTimeout(
      () => setNotice((current) => (current === notice ? undefined : current)),
      4500,
    );
    return () => clearTimeout(timer);
  }, [notice]);

  const notify = useCallback((label: Label, undo: UndoToken | null = null) => {
    const generation = readGeneration.current;
    setNotice(
      undo && generation ? { label, undo, generation } : { label, undo: null },
    );
  }, []);

  if (!service || !read || failed) {
    return (
      <SafeAreaView
        style={{
          flex: 1,
          backgroundColor: p.bg,
          alignItems: 'center',
          justifyContent: 'center',
          gap: 12,
          padding: 20,
        }}
      >
        <StatusBar style={p.dark ? 'light' : 'dark'} />
        <Wordmark size={42} />
        {failed ? (
          <>
            <Txt variant="small">{t('loadFailed')}</Txt>
            <Btn
              title={t('retry')}
              onPress={() => void open()}
              testID="startup-retry"
            />
          </>
        ) : (
          <>
            <ActivityIndicator color={p.rose} />
            <Txt variant="small">{t('loading')}</Txt>
          </>
        )}
      </SafeAreaView>
    );
  }
  const reload = async () => {
    try {
      publish(await service.read());
    } catch {
      setFailed(true);
    }
  };
  const submit = async (command: Command, generation = read.generation) => {
    const result = await service.submit(command, generation);
    await reload();
    if (readGeneration.current !== generation) return;
    if (command.type === 'transaction.delete')
      notify('entryDeleted', result.undo);
    else if (
      command.type === 'transaction.edit' ||
      command.type === 'transaction.create'
    )
      notify('entrySaved', result.undo);
    else if (command.type === 'transaction.undo') notify('undone');
    else if (
      command.type === 'category.create' ||
      command.type === 'category.edit'
    )
      notify('categorySaved');
    else if (command.type !== 'settings.update') notify('success');
  };
  const catchUp = async () => {
    try {
      await service.catchUp();
    } finally {
      await reload();
    }
  };
  const undo = async () => {
    if (!notice?.undo || undoing.current) return;
    const attempted = notice;
    if (attempted.generation !== readGeneration.current) {
      setNotice((current) => (current === attempted ? undefined : current));
      return;
    }
    undoing.current = true;
    try {
      await submit(
        { type: 'transaction.undo', token: attempted.undo },
        attempted.generation,
      );
    } catch (error) {
      setNotice((current) => {
        if (current !== attempted) return current;
        if (attempted.generation !== readGeneration.current) return undefined;
        return canRetryUndo(error, attempted.generation, readGeneration.current)
          ? { ...attempted, label: 'undoRetry' }
          : { label: errorLabel(error), undo: null };
      });
    } finally {
      undoing.current = false;
    }
  };
  return (
    <FlowContext.Provider
      value={{ ...read, service, submit, reload, catchUp, notify }}
    >
      <StatusBar style={p.dark ? 'light' : 'dark'} />
      {children}
      {notice && (
        <View
          pointerEvents="box-none"
          style={{
            position: 'absolute',
            bottom: Math.max(8, bottom) + 76,
            alignSelf: 'center',
            width: '100%',
            maxWidth: 480,
            paddingHorizontal: 12,
          }}
        >
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 5,
              borderRadius: 14,
              backgroundColor: p.forest,
              paddingLeft: 13,
              paddingRight: 5,
              minHeight: 46,
            }}
          >
            <Txt color="#fff" style={{ flex: 1 }}>
              {t(notice.label)}
            </Txt>
            {notice.undo && (
              <Btn
                title={t('undo')}
                mode="hero"
                onPress={() => void undo()}
                testID="undo-transaction"
              />
            )}
            <Btn
              title={t('close')}
              icon="close"
              mode="hero"
              iconOnly
              onPress={() => setNotice(undefined)}
              style={{ minWidth: 44 }}
              testID="dismiss-notice"
            />
          </View>
        </View>
      )}
    </FlowContext.Provider>
  );
}

export function useAction() {
  const lock = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Label>();
  const { t } = useLabels();
  return {
    busy,
    message: error ? t(error) : undefined,
    setError,
    run: async (action: () => Promise<void>, failure?: Label) => {
      if (lock.current) return;
      lock.current = true;
      setBusy(true);
      setError(undefined);
      try {
        await action();
      } catch (reason) {
        setError(failure ?? errorLabel(reason));
      } finally {
        lock.current = false;
        setBusy(false);
      }
    },
  };
}
