import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { EntryForm } from './entry';
import { RevealAmounts } from './entry-surfaces';
import { useFlow } from './flow';
import { useKeyboardVisible } from './form-scroll';
import { type Label, useLabels } from './i18n';
import { usePalette, useUi } from './theme';
import { type Glyph, Icon, Row, Txt } from './ui';

const destinations = {
  home: { title: 'home', icon: 'home', route: 'index', href: '/' },
  history: {
    title: 'history',
    icon: 'journal',
    route: 'history',
    href: '/history',
  },
  budget: { title: 'plan', icon: 'budget', route: 'budget', href: '/budget' },
  reports: {
    title: 'reports',
    icon: 'reports',
    route: 'reports',
    href: '/reports',
  },
} as const satisfies Record<
  string,
  { title: Label; icon: Glyph; route: string; href: `/${string}` }
>;

export type MainTab = keyof typeof destinations;

export function isMainTab(value: string): value is MainTab {
  return Object.hasOwn(destinations, value);
}

export function mainTabHref(tab: MainTab) {
  return destinations[tab].href;
}

const tabOrder = ['home', 'history', 'add', 'budget', 'reports'] as const;

export function FlowTabBar({
  active,
  onTab,
  onAdd,
}: {
  active?: MainTab;
  onTab: (tab: MainTab) => void;
  onAdd: () => void;
}) {
  const { t } = useLabels();
  const p = usePalette();
  const insets = useSafeAreaInsets();
  return (
    <View
      style={{
        backgroundColor: p.surface,
        paddingBottom: Math.max(8, insets.bottom),
        paddingLeft: insets.left,
        paddingRight: insets.right,
      }}
    >
      <Row
        style={{
          alignSelf: 'center',
          alignItems: 'stretch',
          maxWidth: 640,
          width: '100%',
          gap: 0,
        }}
      >
        {tabOrder.map((tab) => {
          const add = tab === 'add';
          const selected = active === tab;
          const label = t(add ? 'logShort' : destinations[tab].title);
          return (
            <Pressable
              key={tab}
              accessibilityRole={add ? 'button' : 'tab'}
              accessibilityLabel={add ? t('addEntry') : label}
              accessibilityState={add ? undefined : { selected }}
              testID={add ? 'add-transaction' : `tab-${tab}`}
              onPress={add ? onAdd : () => onTab(tab)}
              style={({ pressed }) => ({
                flex: 1,
                minHeight: 70,
                paddingTop: add ? 6 : 15,
                paddingHorizontal: 1,
                alignItems: 'center',
                gap: add ? 4 : 7,
                opacity: pressed ? 0.7 : 1,
              })}
            >
              {add ? (
                <View
                  style={{
                    width: 46,
                    height: 46,
                    borderRadius: 19,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: p.accent,
                  }}
                >
                  <Icon name="add" color={p.onAccent} size={18} />
                </View>
              ) : (
                <Icon
                  name={destinations[tab].icon}
                  color={selected ? p.rose : p.ink}
                  size={20}
                />
              )}
              <Txt
                variant="small"
                color={add || selected ? p.rose : p.muted}
                style={{
                  fontSize: 11,
                  lineHeight: 14,
                  textAlign: 'center',
                  fontWeight: '500',
                }}
              >
                {label}
              </Txt>
            </Pressable>
          );
        })}
      </Row>
    </View>
  );
}

export function FlowNavigatorBar({
  state,
  descriptors,
  emitter,
  navigateToTab,
}: BottomTabBarProps) {
  const { snapshot } = useFlow();
  const keyboardVisible = useKeyboardVisible();
  const [entry, setEntry] = useState<{
    kind: ReturnType<typeof useUi.getState>['entryKind'];
    reveal: boolean;
  }>();
  const onboarded =
    snapshot.settings.onboarded === true || snapshot.accounts.length > 0;
  const route = state.routes[state.index]!;
  const style = StyleSheet.flatten(descriptors[route.key]?.options.tabBarStyle);
  if (!onboarded || style?.display === 'none') return null;
  const active = route.name === 'index' ? 'home' : route.name;
  const close = () => setEntry(undefined);
  return (
    <>
      {!(active === 'history' && keyboardVisible) && (
        <FlowTabBar
          active={isMainTab(active) ? active : undefined}
          onTab={(tab) => {
            const name = destinations[tab].route;
            const target = state.routes.find((item) => item.name === name);
            if (!target) return;
            const event = emitter.emit({
              type: 'tabPress',
              target: target.key,
              canPreventDefault: true,
            });
            if (route.key !== target.key && !event.defaultPrevented)
              navigateToTab(target.key);
          }}
          onAdd={() => {
            const { entryKind, hidden } = useUi.getState();
            setEntry({ kind: entryKind, reveal: hidden });
          }}
        />
      )}
      {entry &&
        (entry.reveal ? (
          <RevealAmounts
            close={close}
            reveal={() => setEntry({ ...entry, reveal: false })}
          />
        ) : (
          <EntryForm kind={entry.kind} close={close} />
        ))}
    </>
  );
}
