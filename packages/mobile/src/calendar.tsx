import { daysInMonth } from '@flow/core';
import { useState } from 'react';
import { Keyboard, Pressable, View, useWindowDimensions } from 'react-native';
import { useLabels } from './i18n';
import {
  civilDate,
  dateTitle,
  monthChoices,
  monthTitle,
  shiftMonth,
  validDate,
  validMonth,
} from './model';
import { usePalette } from './theme';
import { Btn, Field, Icon, InlineError, Pane, Row, Txt } from './ui';

export function Calendar({
  month,
  selected,
  onSelect,
  marked,
  max,
  min,
  testID = 'calendar',
  variant,
}: {
  month: string;
  selected?: string;
  onSelect: (value: string) => void;
  marked?: ReadonlySet<string>;
  max?: string;
  min?: string;
  testID?: string;
  variant?: 'flow';
}) {
  const p = usePalette();
  const { locale, t } = useLabels();
  const { width, fontScale } = useWindowDimensions();
  const flow = variant === 'flow';
  const compact = flow && (width < 375 || fontScale > 1.25);
  const offset = (civilDate(month).getDay() + (flow ? 0 : 6)) % 7;
  const count = daysInMonth(month);
  const shortDays = new Intl.DateTimeFormat(locale, { weekday: 'short' });
  return (
    <View style={{ gap: flow ? 8 : 3 }}>
      <Row style={{ gap: flow ? 5 : 2 }}>
        {Array.from({ length: 7 }, (_, i) => (
          <View key={i} style={{ flex: 1, alignItems: 'center' }}>
            <Txt
              variant="small"
              lines={1}
              style={{ fontSize: 11, fontWeight: flow ? '600' : '400' }}
            >
              {shortDays.format(new Date(2024, 0, i + (flow ? 0 : 1), 12))}
            </Txt>
          </View>
        ))}
      </Row>
      {Array.from({ length: Math.ceil((offset + count) / 7) }, (_, week) => (
        <Row key={week} style={{ gap: flow ? 5 : 2 }}>
          {Array.from({ length: 7 }, (_, i) => {
            const day = week * 7 + i - offset + 1;
            if (day < 1 || day > count)
              return <View key={i} style={{ flex: 1 }} />;
            const date = `${month}-${String(day).padStart(2, '0')}`;
            const active = date === selected;
            const has = marked?.has(date);
            const disabled = (!!max && date > max) || (!!min && date < min);
            return (
              <Pressable
                key={date}
                testID={`${testID}-day-${date}`}
                accessibilityLabel={[
                  dateTitle(date, locale),
                  has ? t('hasTransactions') : null,
                  max && date > max ? t('futureDay') : null,
                ]
                  .filter(Boolean)
                  .join(' · ')}
                accessibilityRole="button"
                accessibilityState={{ selected: active, disabled }}
                disabled={disabled}
                onPress={() => onSelect(date)}
                style={({ pressed }) => ({
                  flex: 1,
                  minHeight: 44,
                  borderRadius: 10,
                  justifyContent: 'center',
                  gap: 1,
                  opacity: disabled ? 0.42 : pressed ? 0.68 : 1,
                  backgroundColor: flow
                    ? active || has
                      ? p.soft
                      : p.paper
                    : active
                      ? p.forest
                      : has
                        ? p.soft
                        : 'transparent',
                  borderWidth: flow && active ? 1 : 0,
                  borderColor: p.accent,
                  alignItems: flow && !compact ? 'flex-start' : 'center',
                  paddingLeft: flow && !compact ? 9 : 0,
                })}
              >
                <Txt variant="small" color={active && !flow ? '#fff' : p.ink}>
                  {day}
                </Txt>
                {has && !flow && (
                  <View
                    style={{
                      width: 4,
                      height: 4,
                      borderRadius: 2,
                      backgroundColor: active ? '#fff' : p.green,
                    }}
                  />
                )}
              </Pressable>
            );
          })}
        </Row>
      ))}
    </View>
  );
}

export function MonthNavigation({
  month,
  setMonth,
  max,
  min,
  onPick,
  testID = 'month',
  variant,
}: {
  month: string;
  setMonth: (value: string) => void;
  max?: string;
  min?: string;
  onPick?: () => void;
  testID?: string;
  variant?: 'flow';
}) {
  const { locale, t } = useLabels();
  const prior = shiftMonth(month, -1);
  const next = shiftMonth(month, 1);
  if (variant === 'flow')
    return (
      <Row style={{ gap: 4 }}>
        {onPick ? (
          <Btn
            title={`${t('selectMonth')}: ${monthTitle(month, locale)}`}
            displayTitle={monthTitle(month, locale)}
            icon="calendar"
            trailing="down"
            mode="secondary"
            onPress={onPick}
            testID={`${testID}-select`}
            style={{ flex: 1, justifyContent: 'flex-start', minHeight: 48 }}
          />
        ) : (
          <Txt variant="title" style={{ flex: 1, fontSize: 22 }}>
            {monthTitle(month, locale)}
          </Txt>
        )}
        <Btn
          title={t('previousMonth')}
          icon="back"
          mode="round"
          iconOnly
          onPress={() => setMonth(prior)}
          disabled={prior === month || (!!min && prior < min)}
          testID={`${testID}-previous`}
        />
        <Btn
          title={t('nextMonth')}
          icon="right"
          mode="round"
          iconOnly
          onPress={() => setMonth(next)}
          disabled={next === month || (!!max && next > max)}
          testID={`${testID}-next`}
        />
      </Row>
    );
  return (
    <Row>
      <Btn
        title={t('previousMonth')}
        icon="left"
        mode="round"
        iconOnly
        onPress={() => setMonth(prior)}
        disabled={prior === month || (!!min && prior < min)}
        testID={`${testID}-previous`}
      />
      {onPick ? (
        <Btn
          title={monthTitle(month, locale)}
          icon="calendar"
          trailing="down"
          mode="ghost"
          onPress={onPick}
          testID={`${testID}-select`}
        />
      ) : (
        <Txt variant="label" style={{ flexShrink: 1, textAlign: 'center' }}>
          {monthTitle(month, locale)}
        </Txt>
      )}
      <Btn
        title={t('nextMonth')}
        icon="right"
        mode="round"
        iconOnly
        onPress={() => setMonth(next)}
        disabled={next === month || (!!max && next > max)}
        testID={`${testID}-next`}
      />
    </Row>
  );
}

export function CalendarMonthPicker({
  initial,
  min,
  max,
  onPick,
  testID,
}: {
  initial: string;
  min?: string;
  max: string;
  onPick: (month: string) => void;
  testID: string;
}) {
  const { t, locale } = useLabels();
  const { width, fontScale } = useWindowDimensions();
  const [year, setYear] = useState(initial.slice(0, 4));
  const months = monthChoices(year, min, max);
  const minYear = min?.slice(0, 4) ?? '0001';
  const maxYear = max.slice(0, 4);
  const shortName = new Intl.DateTimeFormat(locale, { month: 'short' });
  return (
    <View style={{ gap: 14 }}>
      <Field
        label={t('year')}
        icon="calendar"
        inputMode="numeric"
        keyboardType="number-pad"
        value={year}
        maxLength={4}
        selectTextOnFocus
        testID={`${testID}-year`}
        onChangeText={(input) => setYear(input.replace(/\D/g, ''))}
      />
      <Txt variant="small">
        {t('yearRange', { min: Number(minYear), max: Number(maxYear) })}
      </Txt>
      <View
        style={{
          flexDirection: 'row',
          flexWrap: 'wrap',
          columnGap: '2%',
          rowGap: 8,
        }}
      >
        {months.map(({ month, disabled }) => (
          <Btn
            key={month}
            title={monthTitle(month, locale)}
            displayTitle={shortName.format(civilDate(month))}
            icon="calendar"
            disabled={disabled}
            selected={month === initial}
            mode={month === initial ? 'primary' : 'secondary'}
            style={{
              width: width < 360 || fontScale > 1.3 ? '49%' : '32%',
              minHeight: 48,
            }}
            testID={`${testID}-${month}`}
            onPress={() => {
              Keyboard.dismiss();
              onPick(month);
            }}
          />
        ))}
      </View>
    </View>
  );
}

export function MonthInput({
  initial,
  max,
  onPick,
}: {
  initial: string;
  max?: string;
  onPick: (month: string) => void;
}) {
  const [text, setText] = useState(initial);
  const [error, setError] = useState(false);
  const { t } = useLabels();
  return (
    <>
      <Field
        label={t('selectMonth')}
        icon="calendar"
        placeholder={t('monthFormat')}
        value={text}
        onChangeText={(value) => {
          setText(value);
          setError(false);
        }}
        testID="month-input"
        maxLength={7}
        autoCapitalize="none"
      />
      <InlineError message={error ? t('monthError') : undefined} />
      <Btn
        title={t('apply')}
        mode="primary"
        testID="month-apply"
        onPress={() => {
          if (!validMonth(text) || (max && text > max)) {
            setError(true);
            return;
          }
          onPick(text);
        }}
      />
    </>
  );
}

export function DateField({
  autoFocus,
  title,
  value,
  onChange,
  today,
  max,
  min,
  testID,
}: {
  autoFocus?: boolean;
  title: string;
  value: string;
  onChange: (value: string) => void;
  today: string;
  max?: string;
  min?: string;
  testID: string;
}) {
  const { t } = useLabels();
  const p = usePalette();
  const [open, setOpen] = useState(false);
  const [month, setMonth] = useState(
    (validDate(value) ? value : today).slice(0, 7),
  );
  return (
    <View style={{ gap: 7 }}>
      <Row style={{ gap: 6, alignItems: 'flex-end' }}>
        <View style={{ flex: 1 }}>
          <Field
            autoFocus={autoFocus}
            label={title}
            placeholder={t('dateFormat')}
            value={value}
            onChangeText={onChange}
            testID={testID}
            maxLength={10}
            autoCapitalize="none"
          />
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: open }}
          accessibilityLabel={`${t('calendar')}: ${title}`}
          testID={`${testID}-calendar`}
          onPress={() => {
            setMonth((validDate(value) ? value : today).slice(0, 7));
            setOpen(!open);
          }}
          style={{
            minHeight: 46,
            minWidth: 46,
            borderRadius: 11,
            backgroundColor: p.soft,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Icon name="calendar" />
        </Pressable>
      </Row>
      {open && (
        <Pane style={{ gap: 7, padding: 8 }}>
          <MonthNavigation
            month={month}
            setMonth={setMonth}
            max={max?.slice(0, 7)}
            min={min?.slice(0, 7)}
            testID={`${testID}-month`}
          />
          <Calendar
            month={month}
            selected={value}
            onSelect={(date) => {
              onChange(date);
              setOpen(false);
            }}
            max={max}
            min={min}
            testID={`${testID}-calendar`}
          />
        </Pane>
      )}
    </View>
  );
}
