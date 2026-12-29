export type Point = { x: number; y: number };
export type Wall = {
  a: Point;
  b: Point;
  material: string;
  kind: 'Стена' | 'Перегородка' | 'Дверь';
};
export type Room = { a: Point; b: Point; name: string };
export type Device = Point & { kind: string; name: string };
export type Plan = {
  width: number;
  height: number;
  rooms: Room[];
  walls: Wall[];
  devices: Device[];
  image?: string;
  snap: boolean;
};
export type Access = {
  ssid: string;
  bssid: string;
  frequency: number;
  channel: number;
  rssi: number;
  width: number;
  standard: string;
  security: string;
};
export type Radio = Access & {
  link: number;
  tx: number;
  rx: number;
  neighbors: Access[];
  scanAge: number;
  scanStatus: string;
  time: number;
  input?: boolean;
};
export type Fix = Point & {
  heading: number;
  error: number;
  steps: number;
  manual: boolean;
  anchor: boolean;
};
export type Probe = {
  latency: number | null;
  loss: number | null;
  jitter: number | null;
  upload: number | null;
  download: number | null;
  target: string;
};
export type Sample = Radio & Fix & { probe?: Probe };
export type Series = {
  id: string;
  name: string;
  plan: Plan;
  samples: Sample[];
  route: Fix[];
  demo: boolean;
  finished: boolean;
};
export type Project = {
  id: string;
  name: string;
  plan: Plan;
  series: Series[];
  demo: boolean;
};
export type Layer =
  | 'Сигнал'
  | 'Связь'
  | 'Задержка'
  | 'Потери'
  | 'Стабильность'
  | 'Перекрытие'
  | 'Соседи'
  | 'Плотность'
  | 'Погрешность';
export type Filter = {
  band: string;
  ssid: string;
  bssid: string;
  layer: Layer;
};
export type Cell = Point & {
  value: number | null;
  count: number;
  source: 'Замер' | 'IDW' | 'Нет данных';
  nearest?: Sample;
};
export type MapResult = {
  cells: Cell[];
  samples: Sample[];
  size: number;
  covered: number;
  mean: number | null;
  min: number | null;
  max: number | null;
  weak: number;
  good: number;
  dead: number;
  switches: number;
  deviation: number | null;
};
export type Page =
  | 'Проекты'
  | 'План'
  | 'Исследование'
  | 'Карта'
  | 'Аналитика'
  | 'История'
  | 'Сравнение'
  | 'Настройки';
export type Settings = {
  theme: string;
  stride: number;
  opacity: number;
  peer: string;
};
export type Tool =
  | 'Комната'
  | Wall['kind']
  | 'Роутер'
  | 'Репитер'
  | 'Точка доступа'
  | 'Удалить'
  | 'Обзор';
