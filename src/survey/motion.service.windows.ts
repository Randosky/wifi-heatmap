import type { Fix, Plan } from '../domain/model.types';

/** На Windows доступна привязка замеров по нажатию на план.
 *
 * @param {Plan} plan Границы.
 * @param {Fix} initial Положение.
 * @param {number} stride Длина шага.
 * @param {(fix:Fix)=>void} update Обновление позиции.
 * @param {()=>void} unavailable Ручной режим.
 * @returns {()=>void} Завершение.
 */
export const track = (
  plan: Plan,
  initial: Fix,
  stride: number,
  update: (fix: Fix) => void,
  unavailable: () => void,
) => {
  unavailable();
  return () => undefined;
};
