import type {
  Cell,
  Filter,
  Layer,
  MapResult,
  Point,
  Sample,
  Series,
  Plan,
} from '../domain/model.types';
import {
  breaks,
  deltaColors,
  grid,
  radius,
  signalColors,
} from '../domain/model.config';
import { blocked, distance, inside } from '../plan/geometry.service';

/** Частотный диапазон подключённой точки.
 *
 * @param {number} mhz Частота.
 * @returns {string} Диапазон.
 */
export const band = (mhz: number) =>
  mhz >= 5925 && mhz <= 7125
    ? '6'
    : mhz >= 4900 && mhz < 5925
    ? '5'
    : mhz >= 2400 && mhz < 2500
    ? '2,4'
    : '—';

/** Номер канала по центральной частоте.
 *
 * @param {number} mhz Частота.
 * @returns {number} Канал или -1.
 */
export const channel = (mhz: number) => {
  /** У каналов 14 и 2 нестандартная частота. */
  if (mhz === 2484) return 14;

  /** Специальный канал 6 ГГц. */
  if (mhz === 5935) return 2;

  const base =
    mhz >= 5955
      ? 5950
      : mhz >= 5000
      ? 5000
      : mhz >= 2412 && mhz <= 2472
      ? 2407
      : 0;
  return base && (mhz - base) % 5 === 0 && band(mhz) !== '—'
    ? (mhz - base) / 5
    : -1;
};

/** Среднее по доступным значениям.
 *
 * @param {number[]} values Выборка.
 * @returns {number|null} Среднее.
 */
export const mean = (values: number[]) =>
  values.length
    ? values.reduce((sum, value) => sum + value, 0) / values.length
    : null;

/** Разброс сигнала в пределах одной точки доступа.
 *
 * @param {number[]} values RSSI.
 * @returns {number|null} Стандартное отклонение.
 */
export const deviation = (values: number[]) => {
  const average = mean(values);

  /** Одно наблюдение не позволяет оценить устойчивость. */
  if (average === null || values.length < 2) return null;

  return Math.sqrt(
    values.reduce((sum, value) => sum + (value - average) ** 2, 0) /
      values.length,
  );
};

/** Выделяет соседей с совпадающими или близкими каналами.
 *
 * @param {Sample} sample Подключение.
 * @returns {Access[]} Потенциальные источники помех.
 */
export const competing = (sample: Sample) =>
  sample.neighbors.filter(
    other =>
      sample.frequency > 0 && Math.abs(other.frequency - sample.frequency) < 20,
  );

/** Значение слоя в исходной точке.
 *
 * @param {Sample} sample Замер.
 * @param {Layer} layer Показатель.
 * @returns {number|null} Значение при наличии данных.
 */
export const metric = (sample: Sample, layer: Layer) => {
  switch (layer) {
    case 'Сигнал':
      return sample.rssi;
    case 'Связь':
      return sample.link > 0 ? sample.link : null;
    case 'Задержка':
      return sample.probe?.latency ?? null;
    case 'Потери':
      return sample.probe?.loss ?? null;
    case 'Погрешность':
      return sample.error;
    case 'Соседи':
      return sample.scanAge >= 0 && sample.frequency > 0
        ? competing(sample).length
        : null;
    case 'Перекрытие':
      return sample.scanAge >= 0
        ? new Set(
            [sample, ...sample.neighbors]
              .filter(other => other.rssi >= -75 && other.bssid)
              .map(other => other.bssid),
          ).size
        : null;
    default:
      return null;
  }
};

/** Вычисляет значение в обследованной ячейке.
 *
 * @param {Sample[]} samples Измерения ячейки.
 * @param {Layer} layer Слой.
 * @returns {number|null} Значение.
 */
export const aggregate = (samples: Sample[], layer: Layer) => {
  /** Плотность учитывает каждый замер. */
  if (layer === 'Плотность') return samples.length;

  /** Смена точки доступа влияет на разброс независимо от качества каждой точки. */
  if (layer === 'Стабильность') {
    const ids = Array.from(
      new Set(samples.map(sample => sample.bssid).filter(Boolean)),
    );
    return mean(
      ids
        .map(id =>
          deviation(
            samples
              .filter(sample => sample.bssid === id)
              .map(sample => sample.rssi),
          ),
        )
        .filter((value): value is number => value !== null),
    );
  }

  return mean(
    samples
      .map(sample => metric(sample, layer))
      .filter((value): value is number => value !== null),
  );
};

/** Определяет доступные для расчёта ячейки и интерполирует только между близкими измерениями.
 *
 * @param {Series} series Исследование.
 * @param {Filter} filter Ограничения.
 * @returns {MapResult} Карта и статистика.
 */
export const buildMap = (
  { plan, samples: all }: Series,
  filter: Filter,
): MapResult => {
  const samples = all.filter(
    sample =>
      (filter.band === 'Все' || filter.band === band(sample.frequency)) &&
      (filter.ssid === 'Все' || filter.ssid === sample.ssid) &&
      (filter.bssid === 'Все' || filter.bssid === sample.bssid),
  );
  const size = Math.max(
    grid,
    Math.ceil(Math.max(plan.width, plan.height) / 60 / grid) * grid,
  );
  const columns = Math.ceil(plan.width / size);
  const rows = Math.ceil(plan.height / size);
  const cells: Cell[] = [];
  const buckets = new Map<number, Sample[]>();
  const key = (point: Point) =>
    Math.min(rows - 1, Math.floor(point.y / size)) * columns +
    Math.min(columns - 1, Math.floor(point.x / size));
  const values = samples.map(sample => sample.rssi);
  const switches = samples.filter(
    (sample, i) =>
      i > 0 &&
      sample.bssid &&
      samples[i - 1].bssid &&
      sample.bssid !== samples[i - 1].bssid,
  ).length;

  for (const sample of samples) {
    const index = key(sample);
    const group = buckets.get(index) ?? [];
    group.push(sample);
    buckets.set(index, group);
  }

  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const point = {
        x: column * size + Math.min(size, plan.width - column * size) / 2,
        y: row * size + Math.min(size, plan.height - row * size) / 2,
      };
      const group = buckets.get(row * columns + column) ?? [];

      /** При заданных комнатах исключаем внешнюю площадь. */
      if (
        plan.rooms.length &&
        !plan.rooms.some(room => inside(room, point)) &&
        !group.length
      )
        continue;

      cells.push({
        ...point,
        count: group.length,
        value: aggregate(group, filter.layer),
        source: group.length ? 'Замер' : 'Нет данных',
        nearest: group.at(-1),
      });
    }
  }

  const measured = new Map(
    cells
      .filter(cell => cell.count && cell.value !== null)
      .map(cell => [key(cell), cell]),
  );
  const area = (cell: Cell) =>
    Math.min(size, plan.width - Math.floor(cell.x / size) * size) *
    Math.min(size, plan.height - Math.floor(cell.y / size) * size);
  const totalArea = cells.reduce((sum, cell) => sum + area(cell), 0);
  const covered = cells
    .filter(cell => cell.count)
    .reduce((sum, cell) => sum + area(cell), 0);
  const weak = values.filter(value => value < -75).length;
  const dead = values.filter(value => value < -85).length;
  const good = values.filter(value => value >= -67).length;

  for (const cell of cells) {
    /** Плотность и ошибки позиционирования существуют только в точках наблюдений. */
    if (
      cell.count ||
      ['Плотность', 'Погрешность', 'Стабильность'].includes(filter.layer)
    )
      continue;

    const nearby: Cell[] = [];
    const range = Math.ceil(radius / size);
    const column = Math.floor(cell.x / size);
    const row = Math.floor(cell.y / size);
    for (
      let y = Math.max(0, row - range);
      y <= Math.min(row + range, rows - 1);
      y++
    ) {
      for (
        let x = Math.max(0, column - range);
        x <= Math.min(column + range, columns - 1);
        x++
      ) {
        const item = measured.get(y * columns + x);
        /** Дальние ячейки исключаются до проверки пересечения стен. */
        if (
          item &&
          distance(item, cell) <= radius &&
          !blocked(plan, cell, item)
        )
          nearby.push(item);
      }
    }

    /** Единственный замер не даёт оснований оценивать соседнюю ячейку. */
    if (nearby.length < 2) continue;

    const weights = nearby.map(item => 1 / distance(item, cell) ** 2);
    cell.value =
      nearby.reduce((sum, item, i) => sum + (item.value ?? 0) * weights[i], 0) /
      weights.reduce((sum, weight) => sum + weight, 0);
    cell.source = 'IDW';
    cell.nearest = nearby.reduce((best, item) =>
      distance(item, cell) < distance(best, cell) ? item : best,
    ).nearest;
  }

  return {
    cells,
    samples,
    size,
    covered: totalArea ? (covered / totalArea) * 100 : 0,
    mean: mean(values),
    min: values.length ? Math.min(...values) : null,
    max: values.length ? Math.max(...values) : null,
    weak,
    good,
    dead,
    switches,
    deviation: aggregate(samples, 'Стабильность'),
  };
};

/** Сравнивает только совпадающие измеренные ячейки.
 *
 * @param {MapResult} before Базовая карта.
 * @param {MapResult} after Повторное исследование.
 * @returns {Cell[]} Изменение RSSI.
 */
export const compare = (before: MapResult, after: MapResult): Cell[] => {
  const index = new Map(
    before.cells.map(cell => [cell.x + ':' + cell.y, cell]),
  );
  return after.cells.map(cell => {
    const previous = index.get(cell.x + ':' + cell.y);

    /** Разница двух интерполяций не является измеренной динамикой. */
    if (
      !previous?.count ||
      !cell.count ||
      previous.value === null ||
      cell.value === null ||
      before.size !== after.size
    )
      return {
        ...cell,
        source: 'Нет данных',
        value: null,
        count: 0,
        nearest: undefined,
      };

    return { ...cell, value: cell.value - previous.value };
  });
};

/** Подбирает цвет по шкале слоя.
 *
 * @param {Layer} layer Показатель.
 * @param {number} value Значение.
 * @param {boolean} delta Разница.
 * @returns {string} Цвет.
 */
export const shade = (layer: Layer, value: number, delta = false) => {
  const thresholds = delta ? [-10, -3, 3, 10] : breaks[layer];
  const index = thresholds.filter(limit =>
    thresholds[0] < thresholds[1] ? value >= limit : value <= limit,
  ).length;
  return (delta ? deltaColors : signalColors)[index];
};

/** Ближайший необследованный участок.
 *
 * @param {MapResult} map Карта.
 * @param {Plan} plan План.
 * @param {Point} position Положение.
 * @returns {Cell|undefined} Следующая цель.
 */
export const target = (map: MapResult, plan: Plan, position: Point) =>
  map.cells
    .filter(cell => !cell.count && !blocked(plan, position, cell))
    .sort((a, b) => distance(a, position) - distance(b, position))[0];
