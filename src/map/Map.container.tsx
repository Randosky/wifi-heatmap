import React, { useState, useRef } from 'react';
import { View, StyleSheet } from 'react-native';
import type { GestureResponderEvent } from 'react-native';
import { useTheme, IconButton, Text } from 'react-native-paper';
import { Scene } from './Map.view';
import { distance, bound } from '../plan/geometry.service';
import { unproject, transformAt } from './camera.service';
import type { Gesture, MapProps, Transform } from './Map.types';
import type { Point } from '../domain/model.types';

/** Обрабатывает касания в общей системе координат редактора и исследования. */
export const PlanMap = (props: MapProps) => {
  const { plan, pan, onDraw, onTap, capture, controls = true } = props;
  const { colors } = useTheme();
  const gesture = useRef<Gesture | null>(null);
  const [dimensions, setDimensions] = useState({ width: 0, height: 0 });
  const [camera, setCamera] = useState<Transform>();
  const [moving, setMoving] = useState(false);
  const [preview, setPreview] = useState<[Point, Point]>();
  const { width, height } = dimensions;
  const scale = Math.min(
    (width - 36) / plan.width,
    (height - 44) / plan.height,
  );
  const center = { x: width / 2, y: height / 2 };
  const fit = {
    scale,
    angle: 0,
    x: center.x - (scale * plan.width) / 2,
    y: center.y - (scale * plan.height) / 2,
  };
  const transform = camera ?? fit;

  /** Измеряет положение пальцев относительно неподвижного контейнера.
   *
   * @param {GestureResponderEvent} event Событие.
   * @returns {object} Параметры жеста.
   */
  const touch = ({ nativeEvent }: GestureResponderEvent) => {
    const [first, second] = nativeEvent.touches;
    const a = first ?? nativeEvent;
    const b = second ?? a;
    const dx = b.locationX - a.locationX;
    const dy = b.locationY - a.locationY;
    return {
      start: { x: a.locationX + dx / 2, y: a.locationY + dy / 2 },
      distance: Math.hypot(dx, dy),
      angle: (Math.atan2(dy, dx) * 180) / Math.PI,
      multi: !!second,
    };
  };

  /** Фиксирует исходную камеру.
   *
   * @param {GestureResponderEvent} event Событие.
   * @returns {void} Начало жеста.
   */
  const start = (event: GestureResponderEvent) => {
    gesture.current = { ...touch(event), transform };
  };

  /** Поворачивает и масштабирует план относительно середины жеста.
   *
   * @param {GestureResponderEvent} event Событие.
   * @returns {void} Обновление камеры или черновика.
   */
  const move = (event: GestureResponderEvent) => {
    const current = gesture.current;
    const next = touch(event);

    /** При отмене жеста состояние уже очищено. */
    if (!current) return;

    /** Переход на два пальца отменяет рисование. */
    if (next.multi && !current.multi) {
      setPreview(undefined);
      start(event);
      return;
    }

    /** После отпускания одного пальца ждём завершения жеста. */
    if (current.multi && !next.multi) return;

    /** Масштаб ограничен для сохранения читаемости плана. */
    if (current.multi || pan || moving) {
      const zoom =
        current.multi && current.distance > 0
          ? next.distance / current.distance
          : 1;
      const angle = current.multi ? next.angle - current.angle : 0;
      setCamera(
        transformAt(
          current.transform,
          current.start,
          next.start,
          Math.max(
            scale * 0.6,
            Math.min(scale * 10, current.transform.scale * zoom),
          ),
          current.transform.angle + angle,
        ),
      );
    } else if (onDraw) {
      setPreview([
        bound(plan, unproject(current.start, transform), plan.snap),
        bound(plan, unproject(next.start, transform), plan.snap),
      ]);
    }
  };

  /** Завершает рисование или выбирает точку на плане.
   *
   * @param {GestureResponderEvent} event Событие.
   * @returns {void} Действие пользователя.
   */
  const finish = ({ nativeEvent }: GestureResponderEvent) => {
    const current = gesture.current;
    const end = { x: nativeEvent.locationX, y: nativeEvent.locationY };
    setPreview(undefined);
    gesture.current = null;

    /** Масштабирование не должно добавлять объекты. */
    if (!current || current.multi || pan || moving) return;

    const point = unproject(end, transform);

    /** Касание за пределами помещения не является замером. */
    if (onDraw)
      onDraw(
        bound(plan, unproject(current.start, transform), plan.snap),
        bound(plan, point, plan.snap),
      );
    else if (
      distance(current.start, end) < 12 &&
      point.x >= 0 &&
      point.y >= 0 &&
      point.x <= plan.width &&
      point.y <= plan.height
    )
      onTap?.(point);
  };

  return (
    <View
      style={[
        styles.root,
        {
          backgroundColor: colors.surfaceVariant,
          borderColor: colors.outlineVariant,
        },
      ]}
    >
      <View
        ref={capture}
        collapsable={false}
        style={styles.stage}
        onLayout={({ nativeEvent }) => {
          setDimensions(nativeEvent.layout);
          setCamera(undefined);
        }}
        onStartShouldSetResponder={() => true}
        onResponderGrant={start}
        onResponderMove={move}
        onResponderRelease={finish}
        onResponderTerminate={() => {
          gesture.current = null;
          setPreview(undefined);
        }}
      >
        {scale > 0 && (
          <View pointerEvents="none">
            <Scene
              {...props}
              width={width}
              height={height}
              transform={transform}
              preview={preview}
            />
          </View>
        )}
      </View>
      {controls && (
        <View
          style={[
            styles.controls,
            {
              backgroundColor: colors.surface,
              borderColor: colors.outlineVariant,
            },
          ]}
        >
          <Text
            variant="labelMedium"
            style={[styles.dimensions, { color: colors.onSurfaceVariant }]}
          >
            {plan.width} × {plan.height} м
          </Text>
          {!pan && (
            <IconButton
              mode={moving ? 'contained' : 'outlined'}
              size={18}
              style={styles.control}
              icon="hand-back-right-outline"
              accessibilityLabel="Перемещать карту"
              onPress={() => setMoving(!moving)}
            />
          )}
          <IconButton
            mode="contained-tonal"
            size={18}
            style={styles.control}
            icon="plus"
            accessibilityLabel="Приблизить"
            onPress={() =>
              setCamera(
                transformAt(
                  transform,
                  center,
                  center,
                  Math.min(scale * 10, transform.scale * 1.35),
                  transform.angle,
                ),
              )
            }
          />
          <IconButton
            mode="contained-tonal"
            size={18}
            style={styles.control}
            icon="rotate-right"
            accessibilityLabel="Повернуть"
            onPress={() =>
              setCamera(
                transformAt(
                  transform,
                  center,
                  center,
                  transform.scale,
                  transform.angle + 90,
                ),
              )
            }
          />
          <IconButton
            mode="contained-tonal"
            size={18}
            style={styles.control}
            icon="fit-to-screen-outline"
            accessibilityLabel="Весь план"
            onPress={() => {
              setMoving(false);
              setCamera(undefined);
            }}
          />
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
    minHeight: 140,
    overflow: 'hidden',
    borderRadius: 22,
    borderWidth: 1,
  },
  stage: { flex: 1 },
  controls: {
    flexDirection: 'row',
    alignItems: 'center',
    borderTopWidth: 1,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  dimensions: { flex: 1, paddingLeft: 8 },
  control: { margin: 3 },
});
