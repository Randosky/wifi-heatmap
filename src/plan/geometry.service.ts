import type { Fix, Plan, Point, Room, Tool, Wall } from '../domain/model.types';
import { grid } from '../domain/model.config';

/** Расстояние на плане в метрах.
 *
 * @param {Point} a Начало.
 * @param {Point} b Конец.
 * @returns {number} Длина.
 */
export const distance = (a: Point, b: Point) =>
  Math.hypot(a.x - b.x, a.y - b.y);

/** Ограничивает координаты размером помещения.
 *
 * @param {Plan} plan Границы.
 * @param {Point} point Координаты.
 * @param {boolean} snap Привязка.
 * @returns {Point} Точка в помещении.
 */
export const bound = (plan: Plan, point: Point, snap = false) => {
  const limit = (v: number, max: number) =>
    Math.max(0, Math.min(max, snap ? Math.round(v / grid) * grid : v));
  return { x: limit(point.x, plan.width), y: limit(point.y, plan.height) };
};

/** Проверяет принадлежность прямоугольной комнате.
 *
 * @param {Room} room Углы.
 * @param {Point} point Координаты.
 * @returns {boolean} Включая границу.
 */
export const inside = ({ a, b }: Room, point: Point) =>
  point.x >= Math.min(a.x, b.x) &&
  point.x <= Math.max(a.x, b.x) &&
  point.y >= Math.min(a.y, b.y) &&
  point.y <= Math.max(a.y, b.y);

/** Расстояние до ближайшей точки отрезка.
 *
 * @param {Point} point Координаты.
 * @param {Wall} wall Отрезок.
 * @returns {number} Метры.
 */
export const separation = (point: Point, { a, b }: Wall) => {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const fraction = Math.min(
    1,
    Math.max(0, ((point.x - a.x) * dx + (point.y - a.y) * dy) / (dx * dx + dy)),
  );
  return distance(point, { x: a.x + dx * fraction, y: a.y + dy * fraction });
};

/** Учитывает пересечение стен и расположенные на них проёмы.
 *
 * @param {Plan} plan Геометрия.
 * @param {Point} a Начало.
 * @param {Point} b Конец.
 * @returns {boolean} Есть преграда.
 */
export const blocked = (plan: Plan, a: Point, b: Point) =>
  plan.walls.some(wall => {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const wx = wall.b.x - wall.a.x;
    const wy = wall.b.y - wall.a.y;
    const determinant = dx * wy - dy * wx;

    /** Параллельные линии и проёмы сами по себе не блокируют путь. */
    if (!determinant || wall.kind === 'Дверь') return false;

    const x = wall.a.x - a.x;
    const y = wall.a.y - a.y;
    const t = (x * wy - y * wx) / determinant;
    const u = (x * dy - y * dx) / determinant;

    /** Пересечение продолжений отрезков находится вне стены или пути. */
    if (t <= 0 || t >= 1 || u < 0 || u > 1) return false;

    const crossing = { x: a.x + t * dx, y: a.y + t * dy };
    return !plan.walls.some(
      door => door.kind === 'Дверь' && separation(crossing, door) < 0.08,
    );
  });

/** Применяет инструмент редактора к одной паре точек.
 *
 * @param {Plan} plan Исходная геометрия.
 * @param {Tool} tool Инструмент.
 * @param {Point} a Начало.
 * @param {Point} b Конец.
 * @param {string} name Подпись.
 * @param {string} material Материал.
 * @returns {Plan} Новая версия.
 */
export const edit = (
  plan: Plan,
  tool: Tool,
  a: Point,
  b: Point,
  name: string,
  material: string,
): Plan => {
  /** Удаляем один объект, отдавая приоритет оборудованию и проёмам. */
  if (tool === 'Удалить') {
    const device = plan.devices.find(item => distance(a, item) < 0.45);
    const wall = plan.walls
      .slice()
      .reverse()
      .find(item => separation(a, item) < 0.25);
    const room = plan.rooms.find(item => inside(item, a));

    /** Оборудование может лежать поверх стены. */
    if (device)
      return { ...plan, devices: plan.devices.filter(item => item !== device) };

    /** При совпадении проёма и стены выбирается последний добавленный отрезок. */
    if (wall)
      return { ...plan, walls: plan.walls.filter(item => item !== wall) };

    return { ...plan, rooms: plan.rooms.filter(item => item !== room) };
  }

  /** Комната должна иметь ненулевую площадь. */
  if (tool === 'Комната')
    return a.x === b.x || a.y === b.y
      ? plan
      : {
          ...plan,
          rooms: [
            ...plan.rooms,
            { a, b, name: name || 'Комната ' + (plan.rooms.length + 1) },
          ],
        };

  /** Для линейных объектов нужны разные концы. */
  if (tool === 'Стена' || tool === 'Перегородка' || tool === 'Дверь')
    return distance(a, b) < 0.05
      ? plan
      : { ...plan, walls: [...plan.walls, { a, b, kind: tool, material }] };

  return tool === 'Обзор'
    ? plan
    : {
        ...plan,
        devices: [...plan.devices, { ...a, kind: tool, name: name || tool }],
      };
};

/** Учитывает привязку начального курса и оценку дрейфа на каждом шаге.
 *
 * @param {Plan} plan Границы.
 * @param {Fix} fix Предыдущее положение.
 * @param {number} heading Курс по часовой стрелке от верха.
 * @param {number} stride Длина шага.
 * @returns {Fix} Новое положение.
 */
export const step = (
  plan: Plan,
  fix: Fix,
  heading: number,
  stride: number,
): Fix => {
  const angle = (heading * Math.PI) / 180;
  const next = bound(plan, {
    x: fix.x + stride * Math.sin(angle),
    y: fix.y - stride * Math.cos(angle),
  });
  return {
    ...fix,
    ...next,
    heading,
    steps: fix.steps + 1,
    error: fix.error + stride * 0.15 + distance(fix, next) * 0.05,
    anchor: false,
    manual: false,
  };
};
