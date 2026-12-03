import { type ReactNode, useState } from 'react';
import {
  Image,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Pressable,
  Text,
  type TextInputProps,
  TextInput,
  type TextStyle,
  useWindowDimensions,
  View,
  type ViewStyle,
} from 'react-native';
import Animated, { FadeInDown, ReduceMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { categoryAssets, darkGlyphAssets, glyphAssets } from './brand-assets';
import { FormScroll } from './form-scroll';
import {
  heroFill,
  heroInk,
  heroLine,
  heroMuted,
  type,
  useFontStyle,
  usePalette,
  useUi,
} from './theme';
import { useLabels } from './i18n';
import { formatMoney } from './model';

const paths = {
  home: 'M3 10 12 3l9 7v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z M9 21v-7h6v7',
  list: 'M4 6h16 M4 12h16 M4 18h16',
  plus: 'M12 5v14 M5 12h14',
  wallet:
    'M20 8V5H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h16V8H4 M20 12h-5a2 2 0 0 0 0 4h5',
  pie: 'M12 3v9h9 A9 9 0 1 1 12 3 M16 3a7 7 0 0 1 5 5h-5z',
  chart: 'M3 3v18h18 M7 15l4-4 4 3 5-8',
  repeat: 'M4 7h15l-3-3 M19 7l-3 3 M20 17H5l3-3 M5 17l3 3',
  layers: 'm12 3 9 5-9 5-9-5z M3 12l9 5 9-5 M3 16l9 5 9-5',
  settings:
    'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8 M12 2v3 M12 19v3 M2 12h3 M19 12h3 M5 5l2 2 M17 17l2 2 M5 19l2-2 M17 7l2-2',
  coffee:
    'M4 5h13v8a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z M17 7h2a3 3 0 0 1 0 6h-2 M3 21h18',
  book: 'M12 6c-4-3-7-3-10-2v15c4-1 7 0 10 2 3-2 6-3 10-2V4c-3-1-6-1-10 2z M12 6v15',
  food: 'M4 3v7a3 3 0 0 0 6 0V3 M7 3v18 M18 3c-3 3-4 7-4 10h4 M18 3v18',
  car: 'M3 16v-5l3-6h12l3 6v5z M5 16v3 M19 16v3 M3 11h18 M7 13h1 M16 13h1',
  bag: 'M4 8h16l1 13H3z M8 8V6a4 4 0 0 1 8 0v2',
  bank: 'M3 9h18L12 3z M5 11v7 M10 11v7 M14 11v7 M19 11v7 M3 21h18',
  cash: 'M3 6h18v12H3z M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6 M5 12h1 M18 12h1',
  phone:
    'M7 3h10a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2 M11 18h2',
  search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14 M16 16l5 5',
  filter: 'M4 6h16 M7 12h10 M10 18h4',
  left: 'm15 5-7 7 7 7',
  right: 'm9 5 7 7-7 7',
  down: 'm6 9 6 6 6-6',
  chevronUp: 'm6 15 6-6 6 6',
  close: 'm6 6 12 12 M18 6 6 18',
  edit: 'm4 16-1 5 5-1L20 8l-4-4z M14 6l4 4',
  calendar: 'M4 5h16v16H4z M4 10h16 M8 3v4 M16 3v4',
  moon: 'M20 15A9 9 0 0 1 9 4a9 9 0 1 0 11 11',
  sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 1 0 0-8 M12 2v2 M12 20v2 M2 12h2 M20 12h2 M5 5l1.5 1.5m11 11L19 19 M19 5l-1.5 1.5m-11 11L5 19',
  globe:
    'M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18 M3 12h18 M12 3c-5 5-5 13 0 18 5-5 5-13 0-18',
  device: 'M7 3h10v18H7z M11 17h2',
  sort: 'M5 6h14 M5 12h10 M5 18h6',
  eyeoff:
    'M3 3l18 18 M10 10a3 3 0 0 0 4 4 M9 5a12 12 0 0 1 3 0c6 0 10 7 10 7a18 18 0 0 1-4 4 M6 6a18 18 0 0 0-4 6s4 7 10 7a12 12 0 0 0 4-1',
  eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12 M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6',
  leaf: 'M12 21v-9 M12 15C3 15 3 6 3 6c8 0 9 5 9 9 M12 12c0-7 9-9 9-9s0 9-9 9',
  up: 'M7 17 17 7 M7 7h10v10',
  in: 'M17 7 7 17 M7 7v10h10',
  check: 'm4 12 5 5L20 6',
  archive: 'M3 4h18v5H3z M5 9v12h14V9 M10 13h4',
  download: 'M12 3v12 M7 10l5 5 5-5 M4 17v4h16v-4',
  more: 'M5 12h.01 M12 12h.01 M19 12h.01',
} as const;

type AssetGlyph = keyof typeof glyphAssets;
export type Glyph = keyof typeof paths | AssetGlyph;
const glyphAliases: Partial<Record<string, AssetGlyph>> = {
  list: 'journal',
  plus: 'add',
  pie: 'budget',
  chart: 'reports',
  book: 'books',
  car: 'transport',
  bag: 'shop',
  right: 'chevron',
};

export function Icon({
  name,
  color,
  size = 21,
}: {
  name: string;
  color?: string;
  size?: number;
}) {
  const tone = usePalette();
  const glyph = Object.hasOwn(glyphAssets, name)
    ? (name as AssetGlyph)
    : Object.hasOwn(glyphAliases, name)
      ? glyphAliases[name]
      : undefined;
  if (glyph) {
    return (
      <Image
        source={
          (tone.dark ? darkGlyphAssets[glyph] : undefined) ?? glyphAssets[glyph]
        }
        resizeMode="contain"
        style={{ width: size, height: size, tintColor: color ?? tone.ink }}
        accessible={false}
      />
    );
  }
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" accessible={false}>
      <Path
        d={
          Object.hasOwn(paths, name)
            ? paths[name as keyof typeof paths]
            : paths.layers
        }
        stroke={color ?? tone.ink}
        fill="none"
        strokeWidth={1.7}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

const tileColors: Record<string, [string, string]> = {
  food: ['#e4ebde', '#496848'],
  learn: ['#eae3f2', '#70518b'],
  move: ['#e4e9f4', '#425f94'],
  shop: ['#f4e2e8', '#954362'],
  house: ['#f4e2e8', '#954362'],
  travel: ['#dfeef0', '#392932'],
};
export function Tile({
  icon,
  tone,
  size = 36,
  artSize = Math.max(1, size - 8),
  glyphSize = size < 34 ? 17 : 21,
}: {
  icon: string;
  tone?: string | null;
  size?: number;
  artSize?: number;
  glyphSize?: number;
}) {
  const p = usePalette();
  const category =
    icon === 'home' && tone === 'house'
      ? 'housing'
      : icon === 'wallet' && tone === 'salary'
        ? 'salary'
        : Object.hasOwn(glyphAliases, icon)
          ? (glyphAliases[icon] ?? icon)
          : icon;
  const asset = Object.hasOwn(categoryAssets, category)
    ? categoryAssets[category as keyof typeof categoryAssets]
    : null;
  const scale = artSize / 48;
  const offset = (size - artSize) / 2;
  const [backgroundColor, foreground] = (tone && Object.hasOwn(tileColors, tone)
    ? tileColors[tone]
    : undefined) ?? [p.soft, p.green];
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size * 0.39,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: asset?.[1] ?? backgroundColor,
      }}
    >
      {asset ? (
        <Image
          source={asset[0]}
          accessible={false}
          resizeMode="contain"
          style={{
            position: 'absolute',
            left: offset + asset[2] * scale,
            top: offset + asset[3] * scale,
            width: asset[4] * scale,
            height: asset[5] * scale,
          }}
        />
      ) : (
        <Icon name={icon} color={foreground} size={glyphSize} />
      )}
    </View>
  );
}

export function Txt({
  children,
  variant = 'body',
  color,
  style,
  lines,
  onTint,
}: {
  children: ReactNode;
  variant?: 'body' | 'small' | 'eyebrow' | 'title' | 'section' | 'label';
  color?: string;
  style?: TextStyle;
  lines?: number;
  onTint?: boolean;
}) {
  const p = usePalette();
  const variants: Record<typeof variant, TextStyle> = {
    body: type.body,
    small: { ...type.small, color: p.muted },
    eyebrow: {
      fontSize: 11,
      letterSpacing: 1.4,
      lineHeight: 16,
      fontWeight: '700',
      textTransform: 'uppercase',
      color: p.mutedOnTint,
    },
    title: type.title,
    section: type.section,
    label: type.label,
  };
  const face = useFontStyle(style?.fontWeight ?? variants[variant].fontWeight);
  return (
    <Text
      accessibilityRole={
        variant === 'title' || variant === 'section' ? 'header' : undefined
      }
      numberOfLines={lines}
      style={[
        { color: p.ink },
        variants[variant],
        color ? { color } : onTint ? { color: p.mutedOnTint } : null,
        style,
        !style?.fontFamily && face,
      ]}
    >
      {children}
    </Text>
  );
}

export function Money({
  value,
  big,
  color,
  signed,
  style,
}: {
  value: number;
  big?: boolean;
  color?: string;
  signed?: '+' | '−';
  style?: TextStyle;
}) {
  const hidden = useUi((s) => s.hidden);
  const p = usePalette();
  const { t } = useLabels();
  const face = useFontStyle(style?.fontWeight ?? (big ? '700' : '600'));
  const amount = `${signed ?? ''}${formatMoney(value)} ₫`;
  return (
    <Text
      accessibilityLabel={hidden ? t('hiddenAmount') : amount}
      style={[
        {
          color: color ?? p.ink,
          fontSize: big ? type.amount.fontSize : 14,
          fontWeight: big ? '700' : '600',
          letterSpacing: big ? -0.3 : 0,
          fontVariant: ['tabular-nums'],
        },
        style,
        !style?.fontFamily && face,
      ]}
    >
      {hidden ? '••••••' : amount}
    </Text>
  );
}

export function Row({
  children,
  style,
}: {
  children: ReactNode;
  style?: ViewStyle;
}) {
  return (
    <View
      style={[
        {
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}

export function Pane({
  children,
  hero = false,
  style,
}: {
  children: ReactNode;
  hero?: boolean;
  style?: ViewStyle;
}) {
  const p = usePalette();
  const { width } = useWindowDimensions();
  const { left, right } = useSafeAreaInsets();
  const narrow = width - left - right < 380;
  return (
    <View
      style={[
        {
          backgroundColor: hero ? p.forest : p.paper,
          padding: narrow ? (hero ? 15 : 13) : hero ? 20 : 16,
          borderRadius: hero ? 20 : 16,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}

export function Reveal({
  children,
  delay = 0,
}: {
  children: ReactNode;
  delay?: number;
}) {
  return (
    <Animated.View
      entering={FadeInDown.duration(220)
        .delay(delay)
        .reduceMotion(ReduceMotion.System)}
    >
      {children}
    </Animated.View>
  );
}

type ButtonMode =
  | 'primary'
  | 'secondary'
  | 'ghost'
  | 'round'
  | 'chip'
  | 'tab'
  | 'hero'
  | 'pale';
export function Btn({
  title,
  onPress,
  icon,
  trailing,
  mode = 'secondary',
  disabled,
  selected,
  testID,
  style,
  danger,
  iconOnly,
  displayTitle,
  iconSize,
  expanded,
}: {
  title: string;
  onPress: () => void;
  icon?: Glyph;
  trailing?: Glyph;
  mode?: ButtonMode;
  disabled?: boolean;
  selected?: boolean;
  testID?: string;
  style?: ViewStyle;
  danger?: boolean;
  iconOnly?: boolean;
  displayTitle?: string;
  iconSize?: number;
  expanded?: boolean;
}) {
  const p = usePalette();
  const round = mode === 'round';
  const solid = mode === 'primary';
  const color = danger
    ? solid
      ? heroInk
      : p.red
    : solid
      ? p.onAccent
      : mode === 'hero'
        ? heroInk
        : mode === 'tab' && !selected
          ? p.mutedOnTint
          : mode === 'secondary' || (mode === 'chip' && !selected)
            ? p.ink
            : round
              ? p.ink
              : p.rose;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{
        disabled: !!disabled,
        ...(expanded === undefined ? {} : { expanded }),
        ...(selected === undefined ? {} : { selected }),
      }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        {
          minHeight: 44,
          minWidth: round || iconOnly ? 44 : undefined,
          flexShrink: 1,
          borderRadius: round
            ? 15
            : mode === 'chip'
              ? 30
              : mode === 'tab'
                ? 9
                : 12,
          flexDirection: 'row',
          justifyContent: 'center',
          alignItems: 'center',
          gap: 5,
          paddingHorizontal: round
            ? 0
            : mode === 'tab'
              ? 7
              : mode === 'ghost' || mode === 'hero'
                ? 3
                : 12,
          paddingVertical: 5,
          opacity: disabled ? 0.48 : pressed ? 0.72 : 1,
          backgroundColor: solid
            ? danger
              ? p.forest
              : p.accent
            : round || mode === 'pale' || (mode === 'chip' && selected)
              ? p.soft
              : mode === 'ghost' ||
                  mode === 'hero' ||
                  (mode === 'tab' && !selected)
                ? 'transparent'
                : p.paper,
          borderWidth: mode === 'secondary' || mode === 'chip' ? 1 : 0,
          borderColor: selected ? p.rose : p.line,
        },
        style,
      ]}
    >
      {icon && (
        <Icon name={icon} color={color} size={iconSize ?? (round ? 20 : 17)} />
      )}
      {!iconOnly && (
        <Txt
          variant="label"
          color={color}
          style={{
            textAlign: 'center',
            flexShrink: 1,
            fontSize: displayTitle
              ? 12
              : mode === 'tab' || mode === 'chip'
                ? 13
                : 14,
          }}
        >
          {displayTitle ?? title}
        </Txt>
      )}
      {trailing && <Icon name={trailing} color={color} size={16} />}
    </Pressable>
  );
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  testID,
}: {
  options: readonly { value: T; title: string; icon?: Glyph }[];
  value: T;
  onChange: (value: T) => void;
  testID: string;
}) {
  const p = usePalette();
  return (
    <Row
      style={{ padding: 3, backgroundColor: p.soft, borderRadius: 12, gap: 3 }}
    >
      {options.map((item) => (
        <Btn
          key={item.value}
          mode="tab"
          title={item.title}
          selected={item.value === value}
          icon={item.icon}
          onPress={() => onChange(item.value)}
          style={{ flex: 1 }}
          testID={`${testID}-${item.value}`}
        />
      ))}
    </Row>
  );
}

export function Field({
  label,
  inputStyle,
  icon,
  filled,
  ...props
}: TextInputProps & {
  label?: string;
  inputStyle?: TextStyle;
  icon?: Glyph;
  filled?: boolean;
}) {
  const p = usePalette();
  const [focused, setFocused] = useState(false);
  const face = useFontStyle(inputStyle?.fontWeight ?? (filled ? '500' : '400'));
  return (
    <View style={{ gap: 5, minWidth: 0 }}>
      {label && !filled && <Txt variant="small">{label}</Txt>}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 7,
          minHeight: filled ? 58 : 46,
          borderWidth: 1,
          borderRadius: filled ? 14 : 11,
          borderColor: focused ? p.rose : filled ? 'transparent' : p.line,
          backgroundColor: p.paper,
          paddingHorizontal: filled ? 13 : 10,
        }}
      >
        {icon && <Icon name={icon} color={p.muted} size={18} />}
        <TextInput
          {...props}
          accessibilityLabel={
            props.accessibilityLabel ?? label ?? props.placeholder
          }
          onFocus={(event) => {
            setFocused(true);
            props.onFocus?.(event);
          }}
          onBlur={(event) => {
            setFocused(false);
            props.onBlur?.(event);
          }}
          placeholderTextColor={p.muted}
          selectionColor={p.rose}
          style={[
            {
              flex: 1,
              minWidth: 0,
              minHeight: filled ? 56 : 44,
              paddingVertical: 8,
              paddingTop: filled && label ? 23 : 8,
              fontSize: filled ? 14 : 16,
              color: p.ink,
            },
            inputStyle,
            !inputStyle?.fontFamily && face,
          ]}
        />
        {filled && label && (
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              top: 7,
              left: icon ? 38 : 13,
              right: 13,
            }}
          >
            <Txt
              variant="small"
              lines={1}
              style={{ ...type.caption, fontWeight: '600' }}
            >
              {label}
            </Txt>
          </View>
        )}
      </View>
    </View>
  );
}

export function Choice({
  title,
  value,
  options,
  onChange,
  testID,
  placeholder,
  disabled,
  compact,
  filled,
  icon,
}: {
  title: string;
  value: string;
  options: readonly {
    value: string;
    title: string;
    icon: string;
    tone?: string | null;
  }[];
  onChange: (value: string) => void;
  testID: string;
  placeholder?: string;
  disabled?: boolean;
  compact?: boolean;
  filled?: boolean;
  icon: string;
}) {
  const p = usePalette();
  const { t } = useLabels();
  const [open, setOpen] = useState(false);
  const option = options.find((item) => item.value === value);
  const optionTitle = option?.title ?? placeholder ?? t('select');
  return (
    <View style={{ gap: 5 }}>
      {!compact && !filled && <Txt variant="small">{title}</Txt>}
      <Pressable
        testID={testID}
        accessibilityRole="button"
        accessibilityState={{ expanded: open, disabled: !!disabled }}
        disabled={disabled}
        accessibilityLabel={`${title}: ${optionTitle}`}
        onPress={() => setOpen(!open)}
        style={{
          minHeight: filled ? 58 : compact ? 48 : 46,
          paddingVertical: filled ? 8 : 10,
          paddingHorizontal: filled ? 13 : 10,
          justifyContent: 'space-between',
          flexDirection: 'row',
          alignItems: 'center',
          gap: 8,
          borderRadius: filled ? 14 : 11,
          borderWidth: 1,
          borderColor: open ? p.rose : filled ? 'transparent' : p.line,
          backgroundColor: filled ? p.surface : undefined,
        }}
      >
        <Tile icon={option?.icon ?? icon} tone={option?.tone} size={30} />
        {filled ? (
          <View style={{ flex: 1, gap: 3 }}>
            <Txt variant="small" style={{ ...type.caption, fontWeight: '600' }}>
              {title}
            </Txt>
            <Txt style={{ fontSize: 14, lineHeight: 19, fontWeight: '500' }}>
              {optionTitle}
            </Txt>
          </View>
        ) : (
          <>
            {compact && (
              <Txt variant="label" style={{ flexShrink: 1, maxWidth: '40%' }}>
                {title}
              </Txt>
            )}
            <Txt style={{ flex: 1, textAlign: compact ? 'right' : 'left' }}>
              {optionTitle}
            </Txt>
          </>
        )}
        <Icon name="down" size={17} />
      </Pressable>
      {open && (
        <View
          style={{
            paddingHorizontal: 10,
            borderRadius: 11,
            borderWidth: 1,
            borderColor: p.line,
          }}
        >
          {options.map((item) => (
            <Item
              key={item.value}
              title={item.title}
              icon={item.icon}
              tone={item.tone}
              onPress={() => {
                onChange(item.value);
                setOpen(false);
              }}
              trailing={
                value === item.value ? (
                  <Icon name="check" size={17} />
                ) : undefined
              }
              testID={`${testID}-option-${item.value || 'all'}`}
              selected={value === item.value}
            />
          ))}
          {!options.length && (
            <Txt variant="small" style={{ marginVertical: 10 }}>
              {t('unavailable')}
            </Txt>
          )}
        </View>
      )}
    </View>
  );
}

export function Item({
  title,
  subtitle,
  icon,
  tone,
  trailing,
  onPress,
  testID,
  selected,
}: {
  title: string;
  subtitle?: string;
  icon?: string;
  tone?: string | null;
  trailing?: ReactNode;
  onPress?: () => void;
  testID?: string;
  selected?: boolean;
}) {
  const p = usePalette();
  const children = (
    <>
      {icon && <Tile icon={icon} tone={tone} />}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Txt variant="label">{title}</Txt>
        {!!subtitle && (
          <Txt variant="small" style={{ fontSize: 12 }}>
            {subtitle}
          </Txt>
        )}
      </View>
      {trailing ??
        (onPress ? <Icon name="right" color={p.muted} size={17} /> : null)}
    </>
  );
  const style: ViewStyle = {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: onPress ? 48 : 44,
    gap: 9,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: p.line,
  };
  return onPress ? (
    <Pressable
      style={({ pressed }) => [style, { opacity: pressed ? 0.67 : 1 }]}
      accessibilityRole="button"
      accessibilityState={selected === undefined ? undefined : { selected }}
      onPress={onPress}
      testID={testID}
    >
      {children}
    </Pressable>
  ) : (
    <View style={style} testID={testID}>
      {children}
    </View>
  );
}

export function Progress({
  ratio,
  hero,
  danger,
}: {
  ratio: number;
  hero?: boolean;
  danger?: boolean;
}) {
  const p = usePalette();
  const hidden = useUi((s) => s.hidden);
  return (
    <View
      accessible={false}
      style={{
        height: 7,
        backgroundColor: hero ? heroLine : p.line,
        marginTop: 10,
        marginBottom: 5,
        borderRadius: 20,
        overflow: 'hidden',
      }}
    >
      {!hidden && (
        <View
          style={{
            height: '100%',
            width: `${(Number.isNaN(ratio) ? 0 : Math.min(1, Math.max(ratio, 0))) * 100}%`,
            borderRadius: 20,
            backgroundColor: hero ? heroFill : danger ? p.red : p.sage,
          }}
        />
      )}
    </View>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return (
    <Txt
      variant="small"
      style={{ textAlign: 'center', paddingVertical: 23, paddingHorizontal: 5 }}
    >
      {children}
    </Txt>
  );
}

export function InlineError({ message }: { message?: string | null }) {
  const p = usePalette();
  const face = useFontStyle();
  if (!message) return null;
  return (
    <Text
      testID="form-error"
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      style={[{ fontSize: 14, lineHeight: 20, color: p.red }, face]}
    >
      {message}
    </Text>
  );
}

export function Sheet({
  title,
  close,
  children,
  footer,
  blocked,
  entry,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
  footer?: ReactNode;
  blocked?: boolean;
  entry?: boolean;
}) {
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const { t } = useLabels();
  return (
    <Modal
      visible
      transparent
      animationType="none"
      onRequestClose={() => {
        if (Keyboard.isVisible()) Keyboard.dismiss();
        else if (!blocked) close();
      }}
      statusBarTranslucent
      navigationBarTranslucent
    >
      <KeyboardAvoidingView
        behavior="padding"
        style={{ flex: 1, backgroundColor: '#21191f65' }}
      >
        <View
          style={{
            flex: 1,
            justifyContent: entry ? 'flex-end' : 'center',
            paddingTop: Math.max(insets.top, 12),
            paddingBottom: entry
              ? Math.max(insets.bottom, 6)
              : Math.max(insets.bottom, 12),
            paddingHorizontal: Math.max(insets.left, insets.right, 13),
          }}
        >
          <Animated.View
            accessibilityViewIsModal
            entering={FadeInDown.duration(175).reduceMotion(
              ReduceMotion.System,
            )}
            style={{
              width: '100%',
              maxWidth: entry ? 560 : 480,
              alignSelf: 'center',
              maxHeight: '100%',
              flexShrink: 1,
              backgroundColor: p.paper,
              borderColor: p.line,
              borderWidth: 1,
              borderRadius: 24,
              paddingHorizontal: entry ? 13 : 16,
              paddingTop: 10,
              paddingBottom: 12,
            }}
          >
            <Row style={{ marginBottom: entry ? 3 : 9 }}>
              <Txt variant="section" style={{ flex: 1 }}>
                {title}
              </Txt>
              <Btn
                icon="close"
                iconOnly
                title={t('close')}
                mode="round"
                disabled={blocked}
                onPress={close}
                testID="modal-close"
              />
            </Row>
            <FormScroll
              style={{ flexGrow: 0, flexShrink: 1 }}
              contentContainerStyle={{ gap: entry ? 6 : 11, paddingBottom: 8 }}
            >
              {children}
            </FormScroll>
            {footer && (
              <View
                style={{
                  paddingTop: 8,
                  gap: 7,
                  borderTopWidth: 1,
                  borderColor: p.line,
                }}
              >
                {footer}
              </View>
            )}
          </Animated.View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export function HeroCopy({
  children,
  eyebrow,
}: {
  children: ReactNode;
  eyebrow?: boolean;
}) {
  return (
    <Txt variant={eyebrow ? 'eyebrow' : 'small'} color={heroMuted}>
      {children}
    </Txt>
  );
}
