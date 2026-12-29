import React, { useState } from 'react';
import { View, useWindowDimensions } from 'react-native';
import {
  Text,
  TextInput,
  Button,
  Switch,
  HelperText,
  useTheme,
} from 'react-native-paper';
import { PlanMap } from '../map/Map.container';
import { Choice, Panel, styles } from '../ui/controls';
import { edit } from '../plan/geometry.service';
import { tools, materials } from '../domain/model.config';
import { readFile } from '../storage/files.service';
import type { EditorProps } from '../ui/controls.types';
import type { Plan, Tool } from '../domain/model.types';

/** Редактор плана с историей действий в текущем сеансе. */
export const Editor = ({ plan, change, run }: EditorProps) => {
  const { width, height } = useWindowDimensions();
  const { colors } = useTheme();
  const [tool, setTool] = useState<Tool>('Комната');
  const [material, setMaterial] = useState(materials[0]);
  const [name, setName] = useState('');
  const [history, setHistory] = useState<Plan[]>([]);
  const [size, setSize] = useState({
    width: String(plan.width),
    height: String(plan.height),
  });
  const [error, setError] = useState('');
  const linear = ['Стена', 'Дверь', 'Перегородка'].includes(tool);
  const device = ['Роутер', 'Репитер', 'Точка доступа'].includes(tool);

  /** Сохраняет предыдущую геометрию для отмены.
   *
   * @param {Plan} next Обновлённый план.
   * @returns {void} Новая версия.
   */
  const commit = (next: Plan) => {
    /** Короткое касание не создаёт стену нулевой длины. */
    if (next === plan) return;

    setHistory([...history.slice(-39), plan]);
    change(next);
    setError('');
  };

  /** Изменяет размер плана, сохраняя метрические координаты объектов.
   *
   * @returns {void} Размер помещения.
   */
  const resize = () => {
    const w = Number(size.width.replace(',', '.'));
    const h = Number(size.height.replace(',', '.'));
    const points = [...plan.walls, ...plan.rooms]
      .flatMap(item => [item.a, item.b])
      .concat(plan.devices);

    /** Нельзя обрезать существующие объекты при уменьшении плана. */
    if (
      !(w >= 1 && h >= 1 && w <= 100 && h <= 100) ||
      points.some(item => item.x > w || item.y > h)
    ) {
      setError('Введите размер от 1 до 100 м. Все объекты должны поместиться.');
      return;
    }

    commit({ ...plan, width: w, height: h });
  };

  return (
    <View
      style={[styles.split, width >= 600 && width > height && styles.landscape]}
    >
      <View style={styles.map}>
        <PlanMap
          key={plan.width + '-' + plan.height}
          plan={plan}
          opacity={1}
          pan={tool === 'Обзор'}
          onDraw={(a, b) => commit(edit(plan, tool, a, b, name, material))}
        />
      </View>
      <Panel>
        <Choice items={tools} active={tool} select={setTool} />
        <Text variant="bodyMedium" style={{ color: colors.onSurfaceVariant }}>
          {linear || tool === 'Комната'
            ? 'Проведите от начала до конца.'
            : tool === 'Обзор'
            ? 'Перемещайте план одним пальцем.'
            : 'Нажмите на нужную точку.'}{' '}
          Два пальца меняют масштаб и поворот.
        </Text>
        {linear && (
          <Choice items={materials} active={material} select={setMaterial} />
        )}
        {(device || tool === 'Комната') && (
          <TextInput
            mode="outlined"
            label={device ? 'Название точки' : 'Название комнаты'}
            maxLength={80}
            value={name}
            onChangeText={setName}
          />
        )}
        <View style={styles.wrap}>
          <Button
            mode="outlined"
            disabled={!history.length}
            onPress={() => {
              const previous = history[history.length - 1];
              change(previous);
              setSize({
                width: String(previous.width),
                height: String(previous.height),
              });
              setHistory(history.slice(0, -1));
            }}
          >
            Отменить
          </Button>
          <View style={styles.row}>
            <Text variant="labelLarge">Привязка · 0,5 м</Text>
            <Switch
              accessibilityLabel="Привязка к сетке"
              value={plan.snap}
              onValueChange={snap => commit({ ...plan, snap })}
            />
          </View>
        </View>
        <Text variant="titleSmall">Размер помещения</Text>
        <View style={styles.row}>
          <TextInput
            style={styles.input}
            mode="outlined"
            label="Ширина, м"
            keyboardType="decimal-pad"
            value={size.width}
            onChangeText={value => setSize({ ...size, width: value })}
          />
          <TextInput
            style={styles.input}
            mode="outlined"
            label="Длина, м"
            keyboardType="decimal-pad"
            value={size.height}
            onChangeText={value => setSize({ ...size, height: value })}
          />
        </View>
        <View style={styles.wrap}>
          <Button mode="contained-tonal" onPress={resize}>
            Применить размер
          </Button>
          <Button
            icon="image-outline"
            onPress={() =>
              run(async () => commit({ ...plan, image: await readFile(true) }))
            }
          >
            Загрузить план
          </Button>
          {!!plan.image && (
            <Button onPress={() => commit({ ...plan, image: undefined })}>
              Убрать фон
            </Button>
          )}
        </View>
        {!!error && (
          <HelperText type="error" visible>
            {error}
          </HelperText>
        )}
        {plan.walls.map((wall, index) => (
          <Text key={index}>
            {wall.kind} · {wall.material} ·{' '}
            {Math.hypot(wall.a.x - wall.b.x, wall.a.y - wall.b.y).toFixed(1)} м
          </Text>
        ))}
      </Panel>
    </View>
  );
};
