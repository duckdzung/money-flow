import { type ReactNode, useRef, useState } from 'react';
import {
  Keyboard,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  View,
  type ViewStyle,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { useAction, useFlow } from './flow';
import { useLabels } from './i18n';
import { usePalette } from './theme';
import { Icon, InlineError, Row, Txt, type Glyph } from './ui';

export function FlowButton({
  title,
  onPress,
  tone = 'soft',
  align = 'left',
  icon,
  trailing,
  disabled,
  selected,
  testID,
  style,
  label,
}: {
  title: string;
  onPress: () => void;
  tone?: 'soft' | 'primary' | 'danger' | 'plain' | 'surface' | 'ghost';
  align?: 'left' | 'center';
  icon?: Glyph;
  trailing?: Glyph;
  disabled?: boolean;
  selected?: boolean;
  testID?: string;
  style?: ViewStyle;
  label?: string;
}) {
  const p = usePalette();
  const backgroundColor = {
    primary: p.accent,
    danger: p.red,
    soft: p.soft,
    plain: p.soft,
    surface: p.paper,
    ghost: 'transparent',
  }[tone];
  const color =
    tone === 'primary' || tone === 'danger'
      ? p.onAccent
      : tone === 'surface' || tone === 'plain'
        ? p.ink
        : p.accent;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label ?? title}
      accessibilityState={{ disabled, selected }}
      disabled={disabled}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => ({
        minHeight: 48,
        borderRadius: 14,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: align === 'center' ? 'center' : 'flex-start',
        gap: 8,
        paddingHorizontal: 15,
        paddingVertical: 5,
        opacity: disabled ? 0.45 : pressed ? 0.72 : 1,
        backgroundColor,
        ...style,
      })}
    >
      {icon && <Icon name={icon} size={18} color={color} />}
      {!!title && (
        <Txt
          color={color}
          variant="label"
          style={{ flexShrink: 1, textAlign: align }}
        >
          {title}
        </Txt>
      )}
      {trailing && <Icon name={trailing} size={16} color={color} />}
    </Pressable>
  );
}

export function FlowTabs<T extends string>({
  value,
  options,
  onChange,
  testID,
  compact,
}: {
  value: T;
  options: readonly { value: T; title: string }[];
  onChange: (value: T) => void;
  testID: string;
  compact?: boolean;
}) {
  return (
    <Row style={{ gap: 8, alignItems: 'stretch' }}>
      {options.map((item) => (
        <FlowButton
          key={item.value}
          title={item.title}
          tone={item.value === value ? 'primary' : 'soft'}
          align={compact ? 'left' : 'center'}
          selected={item.value === value}
          onPress={() => onChange(item.value)}
          testID={`${testID}-${item.value}`}
          style={{ flex: 1, minHeight: compact ? 44 : 48 }}
        />
      ))}
    </Row>
  );
}

export function FlowFieldRow({
  label,
  value,
  onPress,
  selected,
  testID,
  compact,
  icon,
  trailing = 'right',
  style,
}: {
  label: string;
  value: string;
  onPress?: () => void;
  selected?: boolean;
  testID?: string;
  compact?: boolean;
  icon?: Glyph;
  trailing?: Glyph;
  style?: ViewStyle;
}) {
  const p = usePalette();
  const layout: ViewStyle = {
    minHeight: compact ? 48 : 58,
    backgroundColor: p.paper,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 5,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    ...style,
  };
  const body = (
    <>
      {icon && <Icon name={icon} color={p.accent} size={18} />}
      <View style={{ flex: 1, gap: 1 }}>
        <Txt
          variant="small"
          style={{ fontWeight: '600', fontSize: 11, lineHeight: 15 }}
        >
          {label}
        </Txt>
        <Txt style={{ fontSize: 14, lineHeight: 19 }}>{value}</Txt>
      </View>
      {onPress && <Icon name={trailing} color={p.muted} size={16} />}
    </>
  );
  return onPress ? (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${value}`}
      accessibilityState={{ selected }}
      testID={testID}
      onPress={onPress}
      style={({ pressed }) => ({ ...layout, opacity: pressed ? 0.7 : 1 })}
    >
      {body}
    </Pressable>
  ) : (
    <View style={layout}>{body}</View>
  );
}

export function FlowHeading({
  title,
  close,
  blocked,
  testID = 'modal-close',
}: {
  title: string;
  close?: () => void;
  blocked?: boolean;
  testID?: string;
}) {
  const { t } = useLabels();
  return (
    <Row style={{ gap: 13, minHeight: 44 }}>
      <Txt
        variant="section"
        style={{ flex: 1, fontSize: close ? 22 : 24, lineHeight: 29 }}
      >
        {title}
      </Txt>
      {close && (
        <FlowButton
          tone="plain"
          icon="close"
          title=""
          label={t('close')}
          align="center"
          disabled={blocked}
          onPress={close}
          testID={testID}
          style={{
            paddingHorizontal: 0,
            minHeight: 48,
            width: 48,
            borderRadius: 15,
          }}
        />
      )}
    </Row>
  );
}

export function FlowStage({
  title,
  close,
  blocked,
  children,
  footer,
  gap = 12,
  scrollKey,
}: {
  title?: string;
  close: () => void;
  blocked?: boolean;
  children?: ReactNode;
  footer?: ReactNode;
  gap?: number;
  scrollKey?: string;
}) {
  const p = usePalette();
  const savedScroll = useRef<{ key: string; y: number }>(undefined);
  const dismiss = () => {
    if (blocked) return;
    Keyboard.dismiss();
    close();
  };
  return (
    <Modal
      visible
      onRequestClose={() => {
        if (Keyboard.isVisible()) Keyboard.dismiss();
        else dismiss();
      }}
      animationType="none"
    >
      {/* Android's modal window resizes for the IME. Measure its own safe area. */}
      <SafeAreaProvider>
        <SafeAreaView
          style={{ flex: 1, backgroundColor: p.bg }}
          accessibilityViewIsModal
        >
          <View
            style={{
              flex: 1,
              width: '100%',
              maxWidth: 600,
              alignSelf: 'center',
              paddingHorizontal: 22,
              paddingTop: 5,
            }}
          >
            {title && (
              <FlowHeading title={title} close={dismiss} blocked={blocked} />
            )}
            <StageScroll
              key={scrollKey ?? title}
              initialY={
                scrollKey && savedScroll.current?.key === scrollKey
                  ? savedScroll.current.y
                  : 0
              }
              onScrollY={
                scrollKey
                  ? (y) => {
                      savedScroll.current = { key: scrollKey, y };
                    }
                  : undefined
              }
              gap={gap}
              titled={!!title}
              footer={footer}
            >
              {children}
            </StageScroll>
          </View>
        </SafeAreaView>
      </SafeAreaProvider>
    </Modal>
  );
}

function StageScroll({
  children,
  footer,
  gap,
  initialY,
  onScrollY,
  titled,
}: {
  children: ReactNode;
  footer?: ReactNode;
  gap: number;
  initialY: number;
  onScrollY?: (y: number) => void;
  titled: boolean;
}) {
  const [offset] = useState(() => ({ x: 0, y: initialY }));
  return (
    <ScrollView
      testID="flow-stage-scroll"
      style={{ flex: 1, minHeight: 0 }}
      automaticallyAdjustKeyboardInsets
      keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
      keyboardShouldPersistTaps="handled"
      contentOffset={offset}
      onScroll={
        onScrollY
          ? (event) => onScrollY(Math.max(0, event.nativeEvent.contentOffset.y))
          : undefined
      }
      scrollEventThrottle={onScrollY ? 16 : undefined}
      contentContainerStyle={{
        flexGrow: 1,
        paddingTop: titled ? gap : 0,
        paddingBottom: footer ? 18 : 12,
      }}
    >
      <View style={{ gap }}>{children}</View>
      {footer && (
        <View style={{ marginTop: 'auto', gap: 12, paddingTop: 20 }}>
          {footer}
        </View>
      )}
    </ScrollView>
  );
}

export function RevealAmounts({
  close,
  reveal,
}: {
  close: () => void;
  reveal: () => void;
}) {
  const { t } = useLabels();
  const { submit } = useFlow();
  const action = useAction();
  return (
    <FlowStage
      close={close}
      blocked={action.busy}
      footer={
        <>
          <InlineError message={action.message} />
          <FlowButton
            title={t('show')}
            tone="primary"
            align="center"
            style={{ minHeight: 56 }}
            onPress={() =>
              void action.run(async () => {
                await submit({
                  type: 'settings.update',
                  settings: { privacy: false },
                });
                reveal();
              })
            }
            disabled={action.busy}
            testID="reveal-amounts"
          />
          <FlowButton
            title={t('stayPrivate')}
            align="center"
            onPress={close}
            disabled={action.busy}
            testID="stay-private"
          />
        </>
      }
    >
      <View style={{ alignItems: 'center', marginTop: 136, marginBottom: 39 }}>
        <Icon name="lock" size={27} />
      </View>
      <Txt variant="title">{t('privacyRevealTitle')}</Txt>
      <Txt variant="small">{t('privacyRevealHelp')}</Txt>
    </FlowStage>
  );
}
