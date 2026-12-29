import type {
  MapResult,
  Plan,
  Project,
  Sample,
  Series,
} from '../domain/model.types';
import { band, competing, mean } from '../map/map.service';
import { inside } from '../plan/geometry.service';
import { emptyPlan } from '../domain/model.config';

/** Выводит число с явно обозначенным отсутствием данных.
 *
 * @param {number|null|undefined} value Показатель.
 * @param {string} unit Единица.
 * @returns {string} Подпись.
 */
export const format = (value: number | null | undefined, unit = '') =>
  value == null ? 'н/д' : Number(value.toFixed(1)) + (unit ? ' ' + unit : '');

/** Собирает статистику без интерполированных значений.
 *
 * @param {Series} series Исследование.
 * @param {MapResult} map Выборка.
 * @returns {string[]} Строки отчёта.
 */
export const report = (series: Series, map: MapResult) => {
  const {
    samples,
    covered,
    mean: average,
    min,
    max,
    weak,
    good,
    dead,
    switches,
    deviation,
  } = map;
  const lines = [
    series.name + (series.demo ? ' · ДЕМО' : ''),
    'Измерено ' +
      format(covered, '%') +
      ' площади · ' +
      samples.length +
      ' замеров',
    'Средний сигнал ' +
      format(average, 'dBm') +
      ' · мин. ' +
      format(min) +
      ' · макс. ' +
      format(max),
  ];

  /** Пустая выборка не позволяет оценить качество. */
  if (!samples.length)
    return [...lines, 'Уточните фильтр или добавьте замеры.'];

  const points = samples.filter(sample => sample.rssi < -85);
  const groups = Array.from(
    new Set(
      samples.map(
        sample =>
          band(sample.frequency) + ' ГГц · ' + (sample.bssid || 'BSSID н/д'),
      ),
    ),
  );
  const neighbors = Array.from(
    new Set(
      samples.flatMap(sample => sample.neighbors.map(item => item.bssid)),
    ),
  );
  const tests = samples.filter(sample => sample.probe);
  const manual = samples.filter(sample => sample.manual).length;
  const conflicts = samples.filter(
    sample => competing(sample).length > 0,
  ).length;

  lines.push(
    'Хороший ≥ −67 dBm · ' +
      good +
      ' / Средний · ' +
      (samples.length - good - weak) +
      ' / Слабый < −75 · ' +
      weak,
    'Критический < −85 dBm · ' + dead + ' из слабых',
    'Разброс по точкам доступа ' +
      format(deviation, 'dB') +
      ' · смен BSSID ' +
      switches,
    'Ручных координат ' +
      manual +
      ' · средняя оценка ошибки ' +
      format(mean(samples.map(sample => sample.error)), 'м'),
    'Соседние сети · ' +
      (samples.some(sample => sample.scanAge >= 0) ? neighbors.length : 'н/д') +
      ' · совпадения каналов в ' +
      conflicts +
      ' замерах',
    'По диапазонам и точкам доступа',
  );

  for (const key of groups) {
    const group = samples.filter(
      sample =>
        key ===
        band(sample.frequency) + ' ГГц · ' + (sample.bssid || 'BSSID н/д'),
    );
    lines.push(
      key +
        ' · ' +
        format(mean(group.map(sample => sample.rssi)), 'dBm') +
        ' · ' +
        group.length +
        ' зам.',
    );
  }

  for (const room of series.plan.rooms) {
    const group = samples.filter(sample => inside(room, sample));
    lines.push(
      room.name +
        ' · ' +
        format(mean(group.map(sample => sample.rssi)), 'dBm') +
        ' · ' +
        group.length +
        ' зам.',
    );
  }

  for (const sample of points.slice(0, 8))
    lines.push(
      'Критическая точка ' +
        format(sample.x) +
        ' × ' +
        format(sample.y) +
        ' м · ' +
        sample.rssi +
        ' dBm',
    );
  for (const sample of tests)
    lines.push(
      'Тест ' +
        sample.probe?.target +
        ' · ' +
        format(sample.probe?.latency, 'мс') +
        ' · ' +
        format(sample.probe?.loss, '%') +
        ' · jitter ' +
        format(sample.probe?.jitter, 'мс') +
        ' · TX ' +
        format(sample.probe?.upload, 'Мбит/с') +
        ' · RX ' +
        format(sample.probe?.download, 'Мбит/с'),
    );

  lines.push('Что проверить');

  /** Редкая выборка ограничивает выводы о помещении. */
  if (covered < 60)
    lines.push(
      'Мало замеров. Пройдите вдоль стен и в углах, добавьте контрольные точки.',
    );

  /** Проверяем слабые участки повторным проходом после изменения сети. */
  if (weak)
    lines.push(
      'Проверьте сигнал при размещении роутера выше и ближе к центру. Сравните 2,4 и 5 ГГц в слабых зонах.',
    );

  /** Критический сигнал требует проверки альтернативного размещения оборудования. */
  if (dead)
    lines.push(
      'Если слабый сигнал сохраняется, проверьте дополнительную точку доступа или Mesh между роутером и проблемной зоной.',
    );

  /** Соседство каналов само по себе не измеряет загрузку эфира. */
  if (conflicts)
    lines.push(
      'Возможны помехи. Проверьте другой канал с меньшим числом соседей. На 2,4 ГГц сравните ширину 20 МГц с текущей.',
    );

  /** При стабильном сигнале полезно проверить задержку отдельно. */
  if (!weak && !conflicts)
    lines.push(
      'Сравните замеры в часы пик. При хорошем RSSI проверьте задержку и потери отдельно.',
    );

  return lines;
};

/** Экранирует поля CSV и защищает текстовые значения от формул.
 *
 * @param {Sample[]} samples Измерения.
 * @returns {string} CSV.
 */
export const csv = (samples: Sample[]) => {
  const rows = [
    [
      'Время',
      'X м',
      'Y м',
      'Ошибка м',
      'Курс',
      'RSSI dBm',
      'SSID',
      'BSSID',
      'ГГц',
      'МГц',
      'Канал',
      'Мбит/с',
      'TX',
      'RX',
      'Ширина',
      'Стандарт',
      'Защита',
      'Соседи',
      'Задержка',
      'Потери',
      'Jitter',
      'Отдача',
      'Приём',
      'Координаты',
      'Источник RSSI',
    ],
    ...samples.map(sample => [
      new Date(sample.time).toISOString(),
      sample.x,
      sample.y,
      sample.error,
      sample.heading,
      sample.rssi,
      sample.ssid,
      sample.bssid,
      band(sample.frequency),
      sample.frequency,
      sample.channel,
      sample.link,
      sample.tx,
      sample.rx,
      sample.width,
      sample.standard,
      sample.security,
      JSON.stringify(sample.neighbors),
      sample.probe?.latency,
      sample.probe?.loss,
      sample.probe?.jitter,
      sample.probe?.upload,
      sample.probe?.download,
      sample.manual ? 'Ручная точка' : 'Датчики',
      sample.input
        ? 'Ручной ввод'
        : sample.scanStatus === 'Демо'
        ? 'Демо'
        : 'Wi-Fi',
    ]),
  ];
  return (
    '\uFEFF' +
    rows
      .map(row =>
        row
          .map(field => {
            const value =
              typeof field === 'number' && field === -1
                ? ''
                : String(field ?? '');
            const prefix =
              typeof field === 'string' && /^\s*[=+@-]/.test(value) ? "'" : '';
            return '"' + prefix + value.replace(/"/g, '""') + '"';
          })
          .join(';'),
      )
      .join('\r\n')
  );
};

/** Создаёт воспроизводимый учебный пример с двумя сериями.
 *
 * @returns {Project} Демонстрационная квартира.
 */
export const demo = (): Project => {
  const plan: Plan = {
    ...emptyPlan,
    rooms: [
      { name: 'Гостиная', a: { x: 0, y: 0 }, b: { x: 6, y: 5 } },
      { name: 'Спальня', a: { x: 6, y: 0 }, b: { x: 10, y: 5 } },
      { name: 'Кухня', a: { x: 0, y: 5 }, b: { x: 4, y: 8 } },
      { name: 'Прихожая', a: { x: 4, y: 5 }, b: { x: 10, y: 8 } },
    ],
    walls: [
      {
        kind: 'Стена',
        material: 'Бетон',
        a: { x: 6, y: 0 },
        b: { x: 6, y: 5 },
      },
      {
        kind: 'Стена',
        material: 'Кирпич',
        a: { x: 0, y: 5 },
        b: { x: 10, y: 5 },
      },
      {
        kind: 'Перегородка',
        material: 'Гипсокартон',
        a: { x: 4, y: 5 },
        b: { x: 4, y: 8 },
      },
      {
        kind: 'Дверь',
        material: 'Дерево',
        a: { x: 5, y: 5 },
        b: { x: 6, y: 5 },
      },
      {
        kind: 'Дверь',
        material: 'Дерево',
        a: { x: 7, y: 5 },
        b: { x: 8, y: 5 },
      },
      {
        kind: 'Дверь',
        material: 'Дерево',
        a: { x: 4, y: 6 },
        b: { x: 4, y: 7 },
      },
    ],
    devices: [{ kind: 'Роутер', name: 'Home', x: 2, y: 2 }],
  };
  const series = [0, 1].map(version => {
    const snapshot = {
      ...plan,
      devices: [{ ...plan.devices[0], x: 2 + version * 3 }],
    };
    const samples: Sample[] = Array.from({ length: 84 }, (_, index) => {
      const row = Math.floor(index / 12);
      const x = 0.75 + (row % 2 ? 11 - (index % 12) : index % 12) * 0.75;
      const y = 0.75 + row;
      const rssi = Math.round(
        -39 -
          4.8 * Math.hypot(x - snapshot.devices[0].x, y - 2) -
          (x > 6 ? 9 : 0),
      );
      return {
        x,
        y,
        rssi,
        heading: row % 2 ? 270 : 90,
        error: 0.4,
        steps: index,
        manual: false,
        anchor: !index,
        time: Date.UTC(2026, 0, 1 + version) + index * 2000,
        ssid: 'Home · Демо',
        bssid: '02:10:20:30:40:50',
        frequency: 2437,
        channel: 6,
        link: Math.max(6, 250 + (rssi + 45) * 5),
        tx: -1,
        rx: -1,
        width: 20,
        standard: 'Wi-Fi 5',
        security: 'WPA2',
        scanAge: 4,
        scanStatus: 'Демо',
        neighbors: [
          {
            ssid: 'Соседи · Демо',
            bssid: '02:10:20:30:40:60',
            frequency: 2437,
            channel: 6,
            rssi: -70,
            width: 20,
            standard: 'Wi-Fi 4',
            security: 'WPA2',
          },
        ],
      };
    });
    return {
      id: 'demo-' + version,
      name: version ? 'После переноса' : 'До переноса',
      plan: snapshot,
      samples,
      route: samples.map(({ x, y, heading, error, steps, manual, anchor }) => ({
        x,
        y,
        heading,
        error,
        steps,
        manual,
        anchor,
      })),
      finished: true,
      demo: true,
    };
  });
  return { id: 'demo', name: 'Квартира · Демо', plan, series, demo: true };
};
