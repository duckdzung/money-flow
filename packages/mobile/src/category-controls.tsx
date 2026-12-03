import type { Kind } from '@flow/core';
import { View } from 'react-native';
import { FlowButton } from './entry-surfaces';
import { useLabels } from './i18n';
import { IconGrid } from './picker-fields';
import { categoryIconGroups, type CategoryIconOption } from './picker-icons';
import { usePalette } from './theme';
import { Row, Tile, Txt } from './ui';

export function CategoryKindControl({
  value,
  onChange,
  disabled,
}: {
  value: Kind;
  onChange: (value: Kind) => void;
  disabled: boolean;
}) {
  const p = usePalette();
  const { t } = useLabels();
  return (
    <View style={{ gap: 8 }}>
      <Txt variant="label">{t('categoryType')}</Txt>
      <Row style={{ alignItems: 'stretch' }}>
        {(['expense', 'income'] as const).map((kind) => {
          const selected = value === kind;
          return (
            <FlowButton
              key={kind}
              title={t(kind)}
              tone={selected ? 'ghost' : 'surface'}
              align="center"
              selected={selected}
              disabled={disabled}
              onPress={() => onChange(kind)}
              testID={`category-kind-${kind}`}
              style={{
                flex: 1,
                backgroundColor: selected ? p.soft : p.surface,
                borderWidth: 1,
                borderColor: selected ? p.accent : p.line,
              }}
            />
          );
        })}
      </Row>
    </View>
  );
}

type IconSelection = {
  selected: string;
  onSelect: (option: CategoryIconOption) => void;
};

export function CategoryIconPicker({ selected, onSelect }: IconSelection) {
  const { t } = useLabels();
  return categoryIconGroups.map(({ label, options }) => (
    <View key={label} style={{ gap: 12 }}>
      <Txt variant="label" style={{ fontSize: 14 }}>
        {t(label)}
      </Txt>
      <IconGrid
        compact
        options={options}
        selected={selected}
        onSelect={onSelect}
        testID="category-icon"
      />
    </View>
  ));
}

export function CategoryIconControl({
  selected,
  icon,
  label,
  tone,
  suggestions,
  onSelect,
  onBrowse,
  disabled,
}: IconSelection & {
  icon: string;
  label: string;
  tone?: string | null;
  suggestions: readonly CategoryIconOption[];
  onBrowse: () => void;
  disabled: boolean;
}) {
  const { t } = useLabels();
  const p = usePalette();
  return (
    <View style={{ gap: 12 }}>
      <Row>
        <Txt variant="label" style={{ flex: 1 }}>
          {t('categoryIcon')}
        </Txt>
        <FlowButton
          title={t('allCategoryIcons')}
          label={t('chooseCategoryIcon')}
          tone="ghost"
          trailing="right"
          onPress={onBrowse}
          disabled={disabled}
          testID="category-icon-picker"
          style={{ minHeight: 44, paddingHorizontal: 0, maxWidth: '62%' }}
        />
      </Row>
      <Row
        style={{
          justifyContent: 'flex-start',
          minHeight: 62,
          backgroundColor: p.surface,
          padding: 12,
          gap: 12,
          borderRadius: 14,
        }}
      >
        <Tile
          icon={icon === 'layers' ? 'journal' : icon}
          tone={icon === 'layers' ? 'learn' : tone}
          size={38}
          artSize={36}
          glyphSize={24}
        />
        <View style={{ flex: 1 }}>
          <Txt variant="small" style={{ fontSize: 11, fontWeight: '600' }}>
            {t('currentCategoryIcon')}
          </Txt>
          <Txt variant="label">{label}</Txt>
        </View>
      </Row>
      <Txt variant="small" style={{ fontSize: 12, fontWeight: '600' }}>
        {t('suggestedCategoryIcons')}
      </Txt>
      <IconGrid
        compact
        options={suggestions}
        selected={selected}
        onSelect={onSelect}
        disabled={disabled}
        testID="category-icon-suggestion"
      />
    </View>
  );
}
