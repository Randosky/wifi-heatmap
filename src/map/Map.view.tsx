import React from 'react';
import { useTheme } from 'react-native-paper';
import Svg, {
  G,
  Path,
  Rect,
  Circle,
  Image,
  Text as Label,
  Polyline,
} from 'react-native-svg';
import type { SceneProps } from './Map.types';
import { grid } from '../domain/model.config';
import { shade } from './map.service';

/** Отображает план, измерения, маршрут и текущую позицию. */
export const Scene = ({
  plan,
  width,
  height,
  transform,
  cells = [],
  layer = 'Сигнал',
  size = grid,
  opacity,
  route = [],
  position,
  goal,
  selected,
  preview,
  demo,
  showLabels = true,
  delta,
}: SceneProps) => {
  const { colors } = useTheme();
  const { scale, angle, x, y } = transform;
  const line = 1 / scale;
  const gridLines =
    Array.from(
      { length: Math.floor(plan.width / grid) },
      (_, i) => 'M' + i * grid + ' 0V' + plan.height,
    ).join('') +
    Array.from(
      { length: Math.floor(plan.height / grid) },
      (_, i) => 'M0 ' + i * grid + 'H' + plan.width,
    ).join('');
  const paths = new Map<string, string[]>();

  for (const cell of cells) {
    /** Непокрытая область остаётся видимой под сеткой. */
    if (cell.value === null) continue;

    const color = shade(layer, cell.value, delta);
    const key = color + (cell.source === 'IDW' ? 'i' : 'm');
    const left = Math.floor(cell.x / size) * size;
    const top = Math.floor(cell.y / size) * size;
    const shapes = paths.get(key) ?? [];
    shapes.push(
      'M' +
        left +
        ' ' +
        top +
        'h' +
        Math.min(size, plan.width - left) +
        'v' +
        Math.min(size, plan.height - top) +
        'H' +
        left +
        'Z',
    );
    paths.set(key, shapes);
  }

  return (
    <Svg width={width} height={height}>
      <G
        transform={
          'translate(' +
          x +
          ' ' +
          y +
          ') rotate(' +
          angle +
          ') scale(' +
          scale +
          ')'
        }
      >
        <Rect
          width={plan.width}
          height={plan.height}
          fill={colors.surface}
          stroke={colors.outline}
          strokeWidth={line}
        />
        {plan.image && (
          <Image
            href={{ uri: plan.image }}
            width={plan.width}
            height={plan.height}
            preserveAspectRatio="none"
            opacity={0.75}
          />
        )}
        {plan.rooms.map(({ a, b, name }, i) => {
          const roomWidth = Math.abs(b.x - a.x);
          const fontSize = Math.min(0.46, 14 * line);
          const limit = Math.floor(roomWidth / (fontSize * 0.68));
          const label =
            name.length > limit ? name.slice(0, limit - 1) + '…' : name;
          return (
            <G key={i}>
              <Rect
                x={Math.min(a.x, b.x)}
                y={Math.min(a.y, b.y)}
                width={Math.abs(b.x - a.x)}
                height={Math.abs(b.y - a.y)}
                stroke={colors.outline}
                strokeWidth={line}
                fill={colors.surfaceVariant}
                fillOpacity={0.28}
              />
              {showLabels && limit >= 4 && (
                <Label
                  x={(a.x + b.x) / 2}
                  y={(a.y + b.y) / 2}
                  textAnchor="middle"
                  fill={colors.onSurface}
                  fontSize={fontSize}
                >
                  {label}
                </Label>
              )}
            </G>
          );
        })}
        <Path
          d={gridLines}
          stroke={colors.outline}
          strokeOpacity={0.27}
          strokeWidth={line}
        />
        {Array.from(paths, ([key, shapes]) => (
          <Path
            key={key}
            d={shapes.join('')}
            fill={key.slice(0, 7)}
            fillOpacity={key.endsWith('i') ? opacity * 0.48 : opacity}
          />
        ))}
        {plan.walls
          .slice()
          .sort(
            (a, b) => Number(a.kind === 'Дверь') - Number(b.kind === 'Дверь'),
          )
          .map(({ a, b, kind }, i) => (
            <Path
              key={i}
              d={'M' + a.x + ' ' + a.y + 'L' + b.x + ' ' + b.y}
              stroke={kind === 'Дверь' ? colors.surface : colors.onSurface}
              strokeWidth={line * (kind === 'Перегородка' ? 3 : 6)}
              strokeDasharray={kind === 'Перегородка' ? [0.2, 0.1] : undefined}
            />
          ))}
        {route.length > 1 && (
          <Polyline
            points={route.map(fix => fix.x + ',' + fix.y).join(' ')}
            stroke={colors.primary}
            strokeWidth={line * 2}
            fill="none"
          />
        )}
        <Path
          d={cells
            .filter(cell => cell.count)
            .map(
              cell => 'M' + cell.nearest?.x + ' ' + cell.nearest?.y + 'h0.001',
            )
            .join('')}
          stroke={colors.onSurface}
          strokeWidth={line * 4}
          strokeLinecap="round"
        />
        {route
          .filter(fix => fix.anchor)
          .map((fix, i) => (
            <Circle
              key={i}
              cx={fix.x}
              cy={fix.y}
              r={line * 5}
              stroke={colors.primary}
              strokeWidth={line * 2}
              fill={colors.surface}
            />
          ))}
        {plan.devices.map((device, i) => (
          <G key={i} transform={'translate(' + device.x + ' ' + device.y + ')'}>
            <Circle
              r={line * 12}
              fill={colors.primary}
              stroke={colors.surface}
              strokeWidth={line * 2}
            />
            <Path
              d={
                'M' +
                -7 * line +
                ' 0Q0 ' +
                -8 * line +
                ' ' +
                7 * line +
                ' 0M' +
                -4 * line +
                ' ' +
                3 * line +
                'Q0 ' +
                -2 * line +
                ' ' +
                4 * line +
                ' ' +
                3 * line
              }
              stroke={colors.onPrimary}
              fill="none"
              strokeWidth={line * 1.6}
            />
            <Circle cy={6 * line} r={line * 1.5} fill={colors.onPrimary} />
            {showLabels && (
              <Label
                y={25 * line}
                textAnchor="middle"
                fontSize={11 * line}
                fill={colors.onSurface}
              >
                {device.name}
              </Label>
            )}
          </G>
        ))}
        {preview && (
          <Path
            d={
              'M' +
              preview[0].x +
              ' ' +
              preview[0].y +
              'L' +
              preview[1].x +
              ' ' +
              preview[1].y
            }
            stroke={colors.primary}
            strokeWidth={line * 4}
          />
        )}
        {goal && (
          <Circle
            cx={goal.x}
            cy={goal.y}
            r={line * 9}
            stroke={colors.primary}
            strokeWidth={line * 2}
            fill="none"
            strokeDasharray={[4 * line, 3 * line]}
          />
        )}
        {selected && (
          <Circle
            cx={selected.x}
            cy={selected.y}
            r={line * 9}
            stroke={colors.onSurface}
            strokeWidth={line * 2}
            fill="none"
          />
        )}
        {position && (
          <G
            transform={
              'translate(' +
              position.x +
              ' ' +
              position.y +
              ') rotate(' +
              position.heading +
              ') scale(' +
              line +
              ')'
            }
          >
            <Circle
              r={13}
              fill={colors.primary}
              stroke={colors.surface}
              strokeWidth={2}
            />
            <Path d="M0 -9L6 7L0 4L-6 7Z" fill={colors.onPrimary} />
          </G>
        )}
      </G>
      {demo && (
        <Label
          x={12}
          y={22}
          fill={colors.onSurface}
          fontSize={12}
          fontWeight="bold"
        >
          ДЕМО
        </Label>
      )}
    </Svg>
  );
};
