import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { usePalette } from './theme';
import { Icon, Tile, Txt } from './ui';

export const managementAction = {
  minHeight: 52,
  borderRadius: 14,
  justifyContent: 'flex-start',
  paddingHorizontal: 15,
} as const;

export function ManagementRow({
  title,
  subtitle,
  icon,
  tone,
  trailing,
  onPress,
  testID,
  spacious,
}: {
  title: string;
  subtitle?: string;
  icon: string;
  tone?: string | null;
  trailing?: ReactNode;
  onPress: () => void;
  testID: string;
  spacious?: boolean;
}) {
  const p = usePalette();
  return (
    <Pressable
      accessibilityRole="button"
      testID={testID}
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: 18,
        paddingLeft: 4,
        paddingBottom: spacious ? 21 : 11,
        opacity: pressed ? 0.67 : 1,
      })}
    >
      <Tile icon={icon} tone={tone} size={36} />
      <View
        style={{
          flex: 1,
          minWidth: 0,
          minHeight: 62,
          paddingVertical: 8,
          paddingRight: 4,
          borderBottomWidth: 1,
          borderBottomColor: p.line,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 8,
        }}
      >
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <Txt variant="label">{title}</Txt>
          {!!subtitle && (
            <Txt variant="small" style={{ fontSize: 11, lineHeight: 16 }}>
              {subtitle}
            </Txt>
          )}
        </View>
        {trailing ?? <Icon name="right" color={p.ink} size={15} />}
      </View>
    </Pressable>
  );
}

export function ManagementValue({
  label,
  children,
  onPress,
  testID,
  disabled,
}: {
  label: string;
  children: ReactNode;
  onPress?: () => void;
  testID?: string;
  disabled?: boolean;
}) {
  const p = usePalette();
  const style = {
    minHeight: 58,
    paddingHorizontal: 14,
    paddingVertical: 8,
    justifyContent: 'center',
    borderRadius: 14,
    backgroundColor: p.paper,
    gap: 1,
  } as const;
  const content = (
    <>
      <Txt variant="small" style={{ fontSize: 11, fontWeight: '600' }}>
        {label}
      </Txt>
      {children}
    </>
  );
  return onPress ? (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      testID={testID}
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        style,
        { opacity: pressed || disabled ? 0.67 : 1 },
      ]}
    >
      {content}
    </Pressable>
  ) : (
    <View style={style}>{content}</View>
  );
}
