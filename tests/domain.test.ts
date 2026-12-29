import { buildMap, channel, compare } from '../src/map/map.service';
import { blocked, edit, step } from '../src/plan/geometry.service';
import { transformAt, unproject } from '../src/map/camera.service';
import {
  defaultFilter,
  emptyPlan,
  defaultSettings,
} from '../src/domain/model.config';
import { csv, demo } from '../src/analysis/report.service';
import { restore, save, load } from '../src/storage/store.service';
import { detector } from '../src/survey/motion.service';
import { local, throughput } from '../src/network/network.service';
import type { Series } from '../src/domain/model.types';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('react-native-sensors', () => require('react-native-sensors/mock'));
jest.mock('react-native-udp', () => ({}));
jest.mock('@react-native-community/netinfo', () => ({}));

const example = demo().series[0];
const sample = example.samples[0];

it('проём разрешает интерполяцию через стену только в пределах двери', () => {
  const wall = edit(
    emptyPlan,
    'Стена',
    { x: 3, y: 0 },
    { x: 3, y: 8 },
    '',
    'Кирпич',
  );
  const door = edit(
    wall,
    'Дверь',
    { x: 3, y: 2 },
    { x: 3, y: 3 },
    '',
    'Дерево',
  );
  expect(blocked(wall, { x: 2, y: 2.5 }, { x: 4, y: 2.5 })).toBe(true);
  expect(blocked(door, { x: 2, y: 2.5 }, { x: 4, y: 2.5 })).toBe(false);
  expect(blocked(door, { x: 2, y: 1 }, { x: 4, y: 1 })).toBe(true);
});

it('сохраняет точку под пальцами после поворота и масштабирования', () => {
  const initial = { scale: 10, angle: 0, x: 20, y: 30 };
  const camera = transformAt(
    initial,
    { x: 40, y: 60 },
    { x: 50, y: 80 },
    30,
    90,
  );
  const point = unproject({ x: 50, y: 80 }, camera);
  expect(point.x).toBeCloseTo(2);
  expect(point.y).toBeCloseTo(3);
});

it('ограничивает шаг границей помещения и увеличивает оценку ошибки', () => {
  const next = step(emptyPlan, { ...sample, x: 9.9 }, 90, 0.75);
  expect(next.x).toBe(10);
  expect(next.error).toBeGreaterThan(sample.error);
  expect(next.steps).toBe(sample.steps + 1);
});

it('не считает повторные колебания за второй шаг', () => {
  const detect = detector();
  expect(
    [1, 1.3, 1, 1.3, 1, 1, 1.3, 1]
      .map((value, index) => detect(value, 1000 + 100 * index))
      .filter(Boolean),
  ).toHaveLength(2);
});

it('отделяет замеры от IDW и исключает далёкие ячейки из покрытия', () => {
  const series: Series = {
    ...example,
    plan: emptyPlan,
    samples: [
      { ...sample, x: 0.25, y: 0.25, rssi: -50 },
      { ...sample, x: 1.25, y: 0.25, rssi: -70 },
    ],
  };
  const result = buildMap(series, defaultFilter);
  expect(result.cells[1].value).toBe(-60);
  expect(result.cells[1].source).toBe('IDW');
  expect(result.cells.at(-1)?.value).toBeNull();
  expect(result.covered).toBe((2 / 320) * 100);
  expect(result.mean).toBe(-60);
  expect(compare(result, result)[1].value).toBeNull();
  expect(compare(result, result)[0].value).toBe(0);
});

it('не выдаёт отсутствующую задержку за нулевую', () => {
  const result = buildMap(example, { ...defaultFilter, layer: 'Задержка' });
  expect(result.cells.every(cell => cell.value === null)).toBe(true);
});

it('показывает диапазоны по частоте и исключает неподходящие сети', () => {
  expect([2412, 2484, 5180, 5935, 5955].map(channel)).toEqual([
    1, 14, 36, 2, 1,
  ]);
  expect(
    buildMap(example, { ...defaultFilter, band: '5' }).samples,
  ).toHaveLength(0);
});

it('сохраняет обе серии, восстанавливает копию и отклоняет неверную версию', async () => {
  const project = demo();
  await save([project], defaultSettings);
  expect((await load()).projects).toEqual([project]);
  const restored = restore(
    JSON.stringify({ version: 1, project, settings: defaultSettings }),
  );
  expect(restored.project.id).not.toBe(project.id);
  expect(restored.project.series).toEqual(project.series);
  expect(() =>
    restore(JSON.stringify({ version: 2, project, settings: defaultSettings })),
  ).toThrow();
});

it('экранирует SSID с формулой в CSV', () => {
  expect(csv([{ ...sample, ssid: '=1+"test"' }])).toContain('"\'=1+""test"""');
});

it('проверяет локальный адрес и не рассчитывает скорость по одному пакету', () => {
  expect(local('192.168.1.10')).toBe(true);
  expect(local('172.32.0.1')).toBe(false);
  expect(local('192.168.1.300')).toBe(false);
  expect(throughput([1])).toBeNull();
  expect(throughput([1, 9])).toBeCloseTo(1.024);
});
