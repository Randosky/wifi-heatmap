import type { Point } from '../domain/model.types';
import type { Transform } from './Map.types';

/** Обратное преобразование точки экрана в метры на плане.
 *
 * @param {Point} point Касание.
 * @param {Transform} transform Положение карты.
 * @returns {Point} Координаты плана.
 */
export const unproject = (point: Point, transform: Transform) => {
  const angle = (transform.angle * Math.PI) / 180;
  const dx = (point.x - transform.x) / transform.scale;
  const dy = (point.y - transform.y) / transform.scale;
  return {
    x: Math.cos(angle) * dx + Math.sin(angle) * dy,
    y: Math.cos(angle) * dy - Math.sin(angle) * dx,
  };
};

/** Удерживает точку под пальцами при изменении масштаба и поворота.
 *
 * @param {Transform} transform Исходная камера.
 * @param {Point} from Начало жеста.
 * @param {Point} to Новая середина.
 * @param {number} scale Масштаб.
 * @param {number} angle Угол.
 * @returns {Transform} Новая камера.
 */
export const transformAt = (
  transform: Transform,
  from: Point,
  to: Point,
  scale: number,
  angle: number,
) => {
  const local = unproject(from, transform);
  const radians = (angle * Math.PI) / 180;
  return {
    scale,
    angle,
    x:
      to.x -
      scale * (local.x * Math.cos(radians) - local.y * Math.sin(radians)),
    y:
      to.y -
      scale * (local.x * Math.sin(radians) + local.y * Math.cos(radians)),
  };
};
