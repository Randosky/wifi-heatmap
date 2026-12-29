import React, { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import {
  Chip,
  Text,
  useTheme,
  TouchableRipple,
  Icon,
  Menu,
} from 'react-native-paper';
import type {
  ChoiceProps,
  PanelProps,
  NavigationProps,
} from './controls.types';
import { icons } from '../domain/model.config';

/** Нижнее меню с доступными разделами проекта. */
export const Navigation = ({
  items,
  active,
  select,
  more,
}: NavigationProps) => {
  const { colors } = useTheme();
  const [expanded, setExpanded] = useState(false);
  return (
    <View
      style={[
        styles.navigation,
        { backgroundColor: colors.surface, borderColor: colors.outlineVariant },
      ]}
    >
      {items.map(item => (
        <TouchableRipple
          key={item}
          accessibilityRole="tab"
          accessibilityLabel={item}
          accessibilityState={{ selected: item === active }}
          onPress={() => select(item)}
          style={[
            styles.tab,
            item === active && { backgroundColor: colors.secondaryContainer },
          ]}
        >
          <View style={styles.tabContent}>
            <Icon
              source={icons[item]}
              size={23}
              color={item === active ? colors.primary : colors.onSurfaceVariant}
            />
            <Text
              variant="labelSmall"
              style={{
                color:
                  item === active ? colors.primary : colors.onSurfaceVariant,
              }}
            >
              {item}
            </Text>
          </View>
        </TouchableRipple>
      ))}
      {!!more.length && (
        <Menu
          visible={expanded}
          onDismiss={() => setExpanded(false)}
          anchor={
            <TouchableRipple
              accessibilityRole="button"
              accessibilityLabel="Ещё"
              onPress={() => setExpanded(true)}
              style={[
                styles.tab,
                more.includes(active) && {
                  backgroundColor: colors.secondaryContainer,
                },
              ]}
            >
              <View style={styles.tabContent}>
                <Icon
                  source="dots-horizontal"
                  size={23}
                  color={
                    more.includes(active)
                      ? colors.primary
                      : colors.onSurfaceVariant
                  }
                />
                <Text variant="labelSmall">Ещё</Text>
              </View>
            </TouchableRipple>
          }
        >
          {more.map(item => (
            <Menu.Item
              key={item}
              title={item}
              leadingIcon={icons[item]}
              onPress={() => {
                setExpanded(false);
                select(item);
              }}
            />
          ))}
        </Menu>
      )}
    </View>
  );
};

/** Горизонтальный выбор одного значения. */
export const Choice = <T extends string>({
  items,
  active,
  select,
}: ChoiceProps<T>) => (
  <ScrollView
    horizontal
    showsHorizontalScrollIndicator={false}
    style={styles.choices}
    contentContainerStyle={styles.row}
  >
    {items.map(item => (
      <Chip key={item} selected={active === item} onPress={() => select(item)}>
        {item}
      </Chip>
    ))}
  </ScrollView>
);

/** Панель с отдельной прокруткой. */
export const Panel = ({ children }: PanelProps) => {
  const { colors } = useTheme();
  return (
    <ScrollView
      style={[
        styles.panel,
        { backgroundColor: colors.surface, borderColor: colors.outlineVariant },
      ]}
      contentContainerStyle={styles.panelContent}
      keyboardShouldPersistTaps="handled"
    >
      {children}
    </ScrollView>
  );
};

/** Сводка показателя. */
export const Stat = ({ children }: PanelProps) => {
  const { colors } = useTheme();
  return (
    <View style={[styles.stat, { backgroundColor: colors.surfaceVariant }]}>
      <Text variant="titleMedium">{children}</Text>
    </View>
  );
};

export const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  wrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    alignItems: 'center',
  },
  panel: { borderRadius: 22, borderWidth: 1, flex: 1 },
  panelContent: { padding: 16, gap: 12 },
  choices: { flexGrow: 0, minHeight: 36 },
  stat: { padding: 10, borderRadius: 12, flexGrow: 1, flexShrink: 1 },
  input: { flex: 1, minWidth: 0 },
  content: { flex: 1, paddingHorizontal: 14, gap: 10 },
  title: { fontWeight: '700' },
  split: { flex: 1, gap: 10 },
  landscape: { flexDirection: 'row' },
  bottom: { paddingVertical: 4 },
  map: { flex: 1.55, minHeight: 150 },
  grow: { flex: 1 },
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  heading: { paddingVertical: 8, minHeight: 64 },
  brand: {
    height: 46,
    width: 46,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 4,
  },
  headerCopy: { flex: 1, minWidth: 0, gap: 2 },
  swatch: { flex: 1, gap: 3 },
  bar: { height: 9, borderRadius: 6 },
  navigation: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 2,
    padding: 4,
    borderRadius: 20,
    borderWidth: 1,
  },
  tab: {
    flexGrow: 1,
    minWidth: 48,
    paddingHorizontal: 4,
    paddingVertical: 6,
    borderRadius: 14,
  },
  tabContent: { alignItems: 'center', gap: 3 },
});
