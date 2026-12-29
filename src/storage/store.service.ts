import AsyncStorage from '@react-native-async-storage/async-storage';
import { z } from 'zod';
import type { Project, Settings } from '../domain/model.types';
import { defaultSettings } from '../domain/model.config';
import { demo } from '../analysis/report.service';

const coordinate = z.number().finite().min(0).max(100);
const point = z.object({ x: coordinate, y: coordinate });
const segment = { a: point, b: point };
const name = z.string().max(120);
const plan = z.object({
  width: coordinate.min(1),
  height: coordinate.min(1),
  snap: z.boolean(),
  image: z
    .string()
    .regex(/^data:image\/(png|jpeg);base64,[a-zA-Z0-9+/=]+$/)
    .optional(),
  rooms: z.array(z.object({ ...segment, name })).max(150),
  walls: z
    .array(
      z.object({
        ...segment,
        material: name,
        kind: z.enum(['Стена', 'Дверь', 'Перегородка']),
      }),
    )
    .max(300),
  devices: z.array(point.extend({ name, kind: name })).max(100),
});
const fix = point.extend({
  heading: z.number().finite(),
  error: z.number().finite().min(0),
  steps: z.number().int().min(0),
  manual: z.boolean(),
  anchor: z.boolean(),
});
const numeric = z.number().finite();
const access = z.object({
  ssid: name,
  bssid: name,
  frequency: numeric,
  channel: numeric,
  rssi: numeric.min(-126).max(0),
  width: numeric,
  standard: name,
  security: z.string().max(2048),
});
const sample = fix.merge(access).extend({
  input: z.boolean().optional(),
  time: numeric.min(0).max(8640000000000000),
  link: numeric,
  tx: numeric,
  rx: numeric,
  scanAge: numeric,
  scanStatus: name,
  neighbors: z.array(access).max(500),
  probe: z
    .object({
      target: name,
      latency: numeric.nullable(),
      loss: numeric.nullable(),
      jitter: numeric.nullable(),
      upload: numeric.nullable(),
      download: numeric.nullable(),
    })
    .optional(),
});
const project = z.object({
  name,
  id: name,
  plan,
  demo: z.boolean(),
  series: z
    .array(
      z.object({
        id: name,
        name,
        plan,
        finished: z.boolean(),
        demo: z.boolean(),
        route: z.array(fix).max(30000),
        samples: z.array(sample).max(30000),
      }),
    )
    .max(200),
});
const preferences = z.object({
  theme: name,
  opacity: numeric.min(0).max(1),
  stride: numeric.min(0.2).max(1.5),
  peer: name,
});
const backup = z.object({
  version: z.literal(1),
  project,
  settings: preferences,
});
const key = 'wifi-v1';

/** Проверяет формат резервной копии и создаёт независимый проект.
 *
 * @param {string} source Содержимое файла.
 * @returns {object} Проверенный проект и настройки.
 */
export const restore = (source: string) => {
  const result = backup.parse(JSON.parse(source));
  return {
    ...result,
    project: {
      ...result.project,
      id: String(Date.now()),
      name: result.project.name.slice(0, 110) + ' · копия',
    },
  };
};

/** Читает локальные данные по частям для ограничения размера строки SQLite.
 *
 * @returns {Promise<object>} Проекты и настройки.
 */
export const load = async () => {
  const header = await AsyncStorage.getItem(key);

  /** Первый запуск создаёт только учебный проект. */
  if (!header) return { projects: [demo()], settings: defaultSettings };

  const index = z
    .object({ parts: z.array(z.string()), settings: preferences })
    .parse(JSON.parse(header));
  const chunks = await AsyncStorage.multiGet(index.parts);
  const projects = z
    .array(project)
    .parse(JSON.parse(chunks.map(([, text]) => text).join('')));
  return { projects, settings: index.settings };
};

/** Публикует индекс только после записи всех частей проекта.
 *
 * @param {Project[]} projects Проекты.
 * @param {Settings} settings Настройки.
 * @returns {Promise<void>} Завершение записи.
 */
export const save = async (projects: Project[], settings: Settings) => {
  const header = await AsyncStorage.getItem(key);
  const previous = header
    ? z.object({ parts: z.array(z.string()) }).parse(JSON.parse(header)).parts
    : [];
  const serialized = JSON.stringify(projects);
  const parts: [string, string][] = [];
  const prefix = key + '-' + Date.now() + '-';
  for (let offset = 0; offset < serialized.length; offset += 250000)
    parts.push([prefix + offset, serialized.slice(offset, offset + 250000)]);
  await AsyncStorage.multiSet(parts);
  await AsyncStorage.setItem(
    key,
    JSON.stringify({ settings, parts: parts.map(([id]) => id) }),
  );

  /** Старые части больше не нужны после смены индекса. */
  if (previous.length) await AsyncStorage.multiRemove(previous);
};
