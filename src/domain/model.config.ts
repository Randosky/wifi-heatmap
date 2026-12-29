import type { Filter, Layer, Plan, Settings, Tool } from './model.types';
import type { Page } from './model.types';

export const icons: Record<Page, string> = {
  Проекты: 'folder-outline',
  План: 'floor-plan',
  История: 'history',
  Карта: 'map-outline',
  Аналитика: 'chart-line',
  Сравнение: 'compare',
  Настройки: 'cog-outline',
  Исследование: 'wifi',
};

export const layers: Layer[] = [
  'Сигнал',
  'Связь',
  'Задержка',
  'Потери',
  'Стабильность',
  'Перекрытие',
  'Соседи',
  'Плотность',
  'Погрешность',
];
export const tools: Tool[] = [
  'Обзор',
  'Комната',
  'Стена',
  'Перегородка',
  'Дверь',
  'Роутер',
  'Репитер',
  'Точка доступа',
  'Удалить',
];
export const materials = [
  'Бетон',
  'Кирпич',
  'Гипсокартон',
  'Дерево',
  'Стекло',
  'Металл',
];
export const defaultFilter: Filter = {
  band: 'Все',
  ssid: 'Все',
  bssid: 'Все',
  layer: 'Сигнал',
};
export const defaultSettings: Settings = {
  theme: 'Система',
  stride: 0.72,
  opacity: 0.75,
  peer: '',
};
export const emptyPlan: Plan = {
  width: 10,
  height: 8,
  rooms: [],
  walls: [],
  devices: [],
  snap: true,
};
export const grid = 0.5;
export const port = 41272;
export const packets = 64;
export const packetSize = 1024;
export const radius = 1.5;
export const signalColors = [
  '#be3153',
  '#ed763b',
  '#f4c655',
  '#6cc787',
  '#008b81',
];
export const deltaColors = [
  '#be3153',
  '#ec9677',
  '#d8dfe6',
  '#73c5bc',
  '#007c85',
];
export const units: Record<Layer, string> = {
  Сигнал: 'dBm',
  Связь: 'Мбит/с',
  Задержка: 'мс',
  Потери: '%',
  Стабильность: 'σ dB',
  Перекрытие: 'AP',
  Соседи: 'AP',
  Плотность: 'зам.',
  Погрешность: 'м',
};
export const breaks: Record<Layer, number[]> = {
  Сигнал: [-85, -75, -67, -55],
  Связь: [10, 30, 100, 300],
  Задержка: [150, 80, 40, 15],
  Потери: [20, 10, 5, 1],
  Стабильность: [12, 8, 5, 2],
  Перекрытие: [1, 2, 3, 4],
  Соседи: [10, 6, 3, 1],
  Плотность: [2, 4, 8, 16],
  Погрешность: [3, 2, 1, 0.5],
};
export const colors = {
  light: {
    background: '#f3f6fa',
    surface: '#ffffff',
    ink: '#142d42',
    muted: '#50677a',
    border: '#d7e1e9',
    accent: '#006d70',
    tint: '#d8f1ed',
    onAccent: '#ffffff',
  },
  dark: {
    background: '#0c1621',
    surface: '#162838',
    ink: '#eff6fc',
    muted: '#afc2d2',
    border: '#304659',
    accent: '#64ded1',
    tint: '#1d464c',
    onAccent: '#082629',
  },
};
