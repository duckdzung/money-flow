import {
  Pressable,
  useWindowDimensions,
  View,
  type ViewStyle,
} from 'react-native';
import { toggleBalanceSign, updateBalanceInput } from './balance-input';
import { type Label, useLabels } from './i18n';
import { usePalette } from './theme';
import { Btn, Field, Icon, Tile, Txt } from './ui';

export function PickerField({
  label,
  value,
  icon,
  tone,
  onPress,
  testID,
  compact,
  disabled,
  style,
}: {
  label: string;
  value: string;
  icon: string;
  tone?: string | null;
  onPress?: () => void;
  testID?: string;
  compact?: boolean;
  disabled?: boolean;
  style?: ViewStyle;
}) {
  const p = usePalette();
  const layout: ViewStyle = {
    minHeight: compact ? 48 : 58,
    backgroundColor: p.paper,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 5,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    ...style,
  };
  const body = (
    <>
      <Tile icon={icon} tone={tone} size={compact ? 26 : 30} />
      <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
        <Txt
          variant="small"
          style={{ fontWeight: '600', fontSize: 11, lineHeight: 15 }}
        >
          {label}
        </Txt>
        <Txt style={{ fontSize: 14, lineHeight: 19 }}>{value}</Txt>
      </View>
      {onPress && <Icon name="down" color={p.muted} size={16} />}
    </>
  );
  return onPress ? (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${value}`}
      accessibilityState={{ disabled }}
      disabled={disabled}
      testID={testID}
      onPress={onPress}
      style={({ pressed }) => ({
        ...layout,
        opacity: pressed || disabled ? 0.7 : 1,
      })}
    >
      {body}
    </Pressable>
  ) : (
    <View testID={testID} style={layout}>
      {body}
    </View>
  );
}

export function IconGrid<
  T extends { icon: string; label: Label; tone?: string },
>({
  options,
  selected,
  onSelect,
  testID,
  compact,
  disabled,
}: {
  options: readonly T[];
  selected: string;
  onSelect: (option: T) => void;
  testID: string;
  compact?: boolean;
  disabled?: boolean;
}) {
  const p = usePalette();
  const { t } = useLabels();
  const { width, fontScale } = useWindowDimensions();
  const twoColumns = width < 360 || fontScale > 1.3;
  return (
    <View
      style={{
        flexDirection: 'row',
        flexWrap: 'wrap',
        columnGap: '2%',
        rowGap: 10,
      }}
    >
      {options.map((option) => {
        const active = selected === option.icon;
        return (
          <Pressable
            key={option.icon}
            testID={`${testID}-${option.icon}`}
            accessibilityRole="button"
            accessibilityLabel={t(option.label)}
            accessibilityState={{ selected: active, disabled }}
            disabled={disabled}
            onPress={() => onSelect(option)}
            style={({ pressed }) => ({
              width: twoColumns ? '49%' : compact ? '23.5%' : '32%',
              minHeight: compact ? 72 : 94,
              alignItems: 'center',
              justifyContent: 'center',
              gap: 5,
              paddingHorizontal: 5,
              paddingVertical: 9,
              borderRadius: compact ? 13 : 14,
              borderWidth: 1,
              borderColor: active ? p.accent : compact ? 'transparent' : p.line,
              backgroundColor: active && !compact ? p.soft : p.paper,
              opacity: pressed || disabled ? 0.68 : 1,
            })}
          >
            <Tile
              icon={option.icon}
              tone={option.tone}
              size={compact ? 34 : 40}
              artSize={compact ? 32 : undefined}
              glyphSize={compact ? 24 : undefined}
            />
            <Txt
              variant="small"
              color={p.ink}
              style={{
                textAlign: 'center',
                ...(compact && {
                  fontSize: 11,
                  lineHeight: 15,
                  fontWeight: '600',
                }),
              }}
            >
              {t(option.label)}
            </Txt>
            {active && (
              <View
                style={{
                  position: 'absolute',
                  right: compact ? 3 : 7,
                  top: compact ? 3 : 7,
                }}
              >
                <Icon name="check" size={compact ? 12 : 14} color={p.accent} />
              </View>
            )}
          </Pressable>
        );
      })}
    </View>
  );
}

export function BalanceField({
  label,
  value,
  onChange,
  testID,
  selectTextOnFocus,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  testID: string;
  selectTextOnFocus?: boolean;
}) {
  const { t } = useLabels();
  const negative = value.startsWith('-');
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <View style={{ flex: 1 }}>
        <Field
          filled
          label={label}
          value={value}
          onChangeText={(text) => onChange(updateBalanceInput(value, text))}
          inputMode="numeric"
          keyboardType="number-pad"
          autoCorrect={false}
          selectTextOnFocus={selectTextOnFocus}
          testID={testID}
        />
      </View>
      <Btn
        title={t(negative ? 'makeBalancePositive' : 'makeBalanceNegative')}
        displayTitle={negative ? '+' : '−'}
        mode="secondary"
        selected={negative}
        onPress={() => onChange(toggleBalanceSign(value))}
        style={{ minWidth: 48, minHeight: 48 }}
        testID={`${testID}-sign`}
      />
    </View>
  );
}
