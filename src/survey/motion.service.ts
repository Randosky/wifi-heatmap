import { Platform } from 'react-native';
import {
  accelerometer,
  orientation,
  setUpdateIntervalForType,
} from 'react-native-sensors';
import { step } from '../plan/geometry.service';
import type { Plan, Fix } from '../domain/model.types';

/** Находит шаг по превышению порога и последующему возврату к среднему.
 *
 * @returns {(magnitude:number,time:number)=>boolean} Детектор шага.
 */
export const detector = () => {
  let gravity = 1;
  let peak = false;
  let last = 0;
  return (magnitude: number, time: number) => {
    gravity = gravity * 0.94 + magnitude * 0.06;
    const amplitude = magnitude - gravity;

    /** Отсекаем повторные пики одного шага. */
    if (amplitude > 0.12 && time - last > 320) peak = true;

    /** Следующий шаг возможен после возвращения к средней амплитуде. */
    if (!peak || amplitude > 0) return false;

    peak = false;
    last = time;
    return true;
  };
};

/** Привязывает относительный поворот телефона к направлению на плане.
 *
 * @param {Plan} plan Границы.
 * @param {Fix} initial Начальная точка.
 * @param {number} stride Длина шага.
 * @param {(fix:Fix)=>void} update Новое положение.
 * @param {()=>void} unavailable Датчик недоступен.
 * @returns {()=>void} Остановка наблюдения.
 */
export const track = (
  plan: Plan,
  initial: Fix,
  stride: number,
  update: (fix: Fix) => void,
  unavailable: () => void,
) => {
  let origin: number | undefined;
  let fix = initial;
  const detect = detector();
  const direction = Platform.OS === 'ios' ? -1 : 1;
  const ready = new Set<string>();
  const timeout = setTimeout(() => {
    /** Некоторые устройства регистрируют датчик без отправки показаний. */
    if (ready.size !== 2) unavailable();
  }, 3000);
  setUpdateIntervalForType('orientation', 100);
  setUpdateIntervalForType('accelerometer', 40);
  const heading = orientation.subscribe({
    next: ({ yaw }) => {
      ready.add('orientation');
      origin ??= yaw;
      fix = {
        ...fix,
        heading:
          (initial.heading +
            (direction * (yaw - origin) * 180) / Math.PI +
            720) %
          360,
      };
      update(fix);
    },
    error: unavailable,
  });
  const movement = accelerometer.subscribe({
    next: ({ x, y, z, timestamp }) => {
      ready.add('accelerometer');
      const magnitude =
        Math.hypot(x, y, z) / (Platform.OS === 'ios' ? 1 : 9.80665);

      /** Пока нет ориентации, направление шага неизвестно. */
      if (origin === undefined || !detect(magnitude, timestamp)) return;

      fix = step(plan, fix, fix.heading, stride);
      update(fix);
    },
    error: unavailable,
  });
  return () => {
    clearTimeout(timeout);
    heading.unsubscribe();
    movement.unsubscribe();
  };
};
