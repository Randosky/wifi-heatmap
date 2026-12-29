import React, { useMemo, useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import {
  Button,
  Icon,
  List,
  Text,
  TextInput,
  TouchableRipple,
  useTheme,
} from 'react-native-paper';
import { defaultFilter } from '../domain/model.config';
import { buildMap } from '../map/map.service';
import { Scene } from '../map/Map.view';
import type { ProjectsProps } from './Projects.types';

/** Показывает планы и даёт сразу открыть пример или создать помещение. */
export const Projects = ({
  projects,
  create,
  open,
  restore,
}: ProjectsProps) => {
  const { colors } = useTheme();
  const { width, fontScale } = useWindowDimensions();
  const [name, setName] = useState('');
  const sample = projects.find(project => project.demo);
  const series = sample?.series[0];
  const preview = useMemo(
    () => series && buildMap(series, defaultFilter),
    [series],
  );
  const rooms = projects.filter(project => !project.demo);
  const showPreview = width >= 360 && fontScale <= 1.2;
  const scale = series
    ? Math.min(96 / series.plan.height, 116 / series.plan.width)
    : 1;

  return (
    <ScrollView
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      <View
        style={[
          styles.card,
          {
            backgroundColor: colors.surface,
            borderColor: colors.outlineVariant,
          },
        ]}
      >
        <View style={styles.heading}>
          <View
            style={[
              styles.icon,
              { backgroundColor: colors.secondaryContainer },
            ]}
          >
            <Icon source="floor-plan" size={24} color={colors.primary} />
          </View>
          <View style={styles.copy}>
            <Text variant="titleLarge">Новое помещение</Text>
            <Text style={{ color: colors.onSurfaceVariant }}>
              Создайте план и измерьте покрытие Wi‑Fi.
            </Text>
          </View>
        </View>
        <TextInput
          label="Название помещения"
          mode="outlined"
          maxLength={100}
          value={name}
          onChangeText={setName}
        />
        <View style={styles.actions}>
          <Button mode="contained" icon="plus" onPress={() => create(name)}>
            Создать план
          </Button>
          <Button mode="outlined" icon="folder-open-outline" onPress={restore}>
            Импорт
          </Button>
        </View>
      </View>
      {!!rooms.length && (
        <View
          style={[
            styles.card,
            {
              backgroundColor: colors.surface,
              borderColor: colors.outlineVariant,
            },
          ]}
        >
          <Text variant="titleMedium">Мои помещения</Text>
          {rooms.map(room => (
            <List.Item
              key={room.id}
              title={room.name}
              titleNumberOfLines={2}
              description={
                room.plan.width +
                ' × ' +
                room.plan.height +
                ' м · Серий ' +
                room.series.length
              }
              left={planIcon}
              right={arrowIcon}
              onPress={() => open(room)}
            />
          ))}
        </View>
      )}
      {sample && (
        <TouchableRipple
          accessibilityRole="button"
          accessibilityLabel="Открыть демо-квартиру"
          onPress={() => open(sample)}
          style={[
            styles.demo,
            {
              backgroundColor: colors.secondaryContainer,
              borderColor: colors.outlineVariant,
            },
          ]}
        >
          <View style={styles.heading}>
            <View style={styles.copy}>
              <Text variant="labelMedium" style={{ color: colors.primary }}>
                УЧЕБНЫЙ ПРОЕКТ
              </Text>
              <Text variant="titleLarge">Квартира</Text>
              <Text style={{ color: colors.onSecondaryContainer }}>
                Сравните покрытие до и после переноса роутера.
              </Text>
              <Text variant="labelLarge" style={{ color: colors.primary }}>
                Открыть демо →
              </Text>
            </View>
            {showPreview && series && preview && (
              <View
                style={[styles.preview, { backgroundColor: colors.surface }]}
              >
                <Scene
                  plan={series.plan}
                  opacity={0.75}
                  cells={preview.cells}
                  size={preview.size}
                  width={132}
                  height={112}
                  showLabels={false}
                  transform={{
                    scale,
                    angle: 0,
                    x: (132 - series.plan.width * scale) / 2,
                    y: (112 - series.plan.height * scale) / 2,
                  }}
                />
              </View>
            )}
          </View>
        </TouchableRipple>
      )}
    </ScrollView>
  );
};

const planIcon = () => <List.Icon icon="floor-plan" />;
const arrowIcon = () => <List.Icon icon="chevron-right" />;

const styles = StyleSheet.create({
  content: { gap: 14, paddingBottom: 16 },
  card: { padding: 16, borderWidth: 1, borderRadius: 22, gap: 12 },
  demo: { padding: 16, borderWidth: 1, borderRadius: 22, overflow: 'hidden' },
  heading: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  icon: {
    width: 46,
    height: 46,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  copy: { flex: 1, minWidth: 0, gap: 4 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  preview: { borderRadius: 14, overflow: 'hidden' },
});
