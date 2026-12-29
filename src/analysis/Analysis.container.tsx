import React, { useState, useRef } from 'react';
import { View, ScrollView, useWindowDimensions } from 'react-native';
import { Text, Button, useTheme } from 'react-native-paper';
import Svg, { Polyline, Line, Circle } from 'react-native-svg';
import { PlanMap } from '../map/Map.container';
import { Choice, Stat, styles } from '../ui/controls';
import { layers, units, breaks, signalColors } from '../domain/model.config';
import { capture, writeFile } from '../storage/files.service';
import { csv, format, report } from './report.service';
import { band } from '../map/map.service';
import { distance } from '../plan/geometry.service';
import type { AnalysisProps } from '../ui/controls.types';
import type { Point, Sample } from '../domain/model.types';

/** Отображает историю сигнала и позволяет выбрать отдельный замер. */
export const Analysis = ({
  series,
  map,
  filter,
  setFilter,
  opacity,
  run,
  page,
}: AnalysisProps) => {
  const { width, height } = useWindowDimensions();
  const { colors } = useTheme();
  const image = useRef<View>(null);
  const document = useRef<ScrollView>(null);
  const [selected, setSelected] = useState<Point>();
  const [sample, setSample] = useState<Sample>();
  const { samples, cells, size } = map;
  const cell =
    selected &&
    cells.find(
      item =>
        Math.abs(item.x - selected.x) <= size / 2 &&
        Math.abs(item.y - selected.y) <= size / 2,
    );
  const detail = page === 'Карта' ? cell?.nearest : sample;
  const graphWidth = Math.min(width - 60, 700);
  const points = samples.map((item, i) => ({
    x: 8 + ((graphWidth - 16) * i) / Math.max(1, samples.length - 1),
    y: 8 + Math.min(126, -item.rssi),
  }));
  const ssids = Array.from(
    new Set(series.samples.map(item => item.ssid).filter(Boolean)),
  );
  const bssids = Array.from(
    new Set(series.samples.map(item => item.bssid).filter(Boolean)),
  );

  /** Показывает сведения о ближайшей точке, сохраняя источник значения ячейки.
   *
   * @param {Point} position Координаты плана.
   * @returns {void} Выбор.
   */
  const choose = (position: Point) => {
    const nearby = samples
      .filter(item => distance(item, position) < size / 2)
      .sort((a, b) => distance(a, position) - distance(b, position));
    setSelected(nearby[0] ?? position);
  };

  return (
    <View
      style={[styles.split, width >= 600 && width > height && styles.landscape]}
    >
      {page === 'Карта' && (
        <View style={styles.map}>
          <PlanMap
            plan={series.plan}
            opacity={opacity}
            cells={cells}
            size={size}
            layer={filter.layer}
            route={series.route}
            selected={selected}
            onTap={choose}
            capture={image}
            demo={series.demo}
          />
        </View>
      )}
      <View style={styles.split}>
        <ScrollView
          ref={document}
          style={[
            styles.panel,
            {
              backgroundColor: colors.surface,
              borderColor: colors.outlineVariant,
            },
          ]}
          contentContainerStyle={styles.panelContent}
          keyboardShouldPersistTaps="handled"
        >
          <Text variant="titleMedium">
            {series.name}
            {series.demo ? ' · ДЕМО' : ''}
          </Text>
          <View style={styles.wrap}>
            <Stat>{format(map.mean, 'dBm')}</Stat>
            <Stat>{format(map.covered, '%')} обследовано</Stat>
          </View>
          <Choice
            items={['Все', '2,4', '5', '6']}
            active={filter.band}
            select={value => setFilter({ ...filter, band: value })}
          />
          {!!ssids.length && (
            <Choice
              items={['Все', ...ssids]}
              active={filter.ssid}
              select={ssid => setFilter({ ...filter, ssid })}
            />
          )}
          {!!bssids.length && (
            <Choice
              items={['Все', ...bssids]}
              active={filter.bssid}
              select={bssid => setFilter({ ...filter, bssid })}
            />
          )}
          {page === 'Карта' && (
            <>
              <Choice
                items={layers}
                active={filter.layer}
                select={layer => setFilter({ ...filter, layer })}
              />
              <View style={styles.row}>
                {signalColors.map((color, i) => (
                  <View key={color} style={styles.swatch}>
                    <View style={[styles.bar, { backgroundColor: color }]} />
                    <Text variant="labelSmall">
                      {i === 0 ? 'Хуже' : breaks[filter.layer][i - 1]}
                    </Text>
                  </View>
                ))}
              </View>
              <Text variant="bodySmall">
                {units[filter.layer]} · Точка — замер, бледный цвет — IDW, сетка
                — нет данных.
              </Text>
              {selected && (
                <Stat>
                  {format(selected.x)} × {format(selected.y)} м ·{' '}
                  {cell?.source ?? 'Нет данных'} ·{' '}
                  {format(cell?.value, units[filter.layer])} ·{' '}
                  {cell?.count ?? 0} зам.
                </Stat>
              )}
            </>
          )}
          {page === 'Аналитика' && (
            <>
              <Text variant="titleMedium">Сигнал во времени</Text>
              {!!points.length && (
                <Svg
                  width={graphWidth}
                  height={144}
                  onPress={event => {
                    const x = event.nativeEvent.locationX;
                    const index = Math.max(
                      0,
                      Math.min(
                        samples.length - 1,
                        Math.round(
                          ((x - 8) / (graphWidth - 16)) * (samples.length - 1),
                        ),
                      ),
                    );
                    setSample(samples[index]);
                  }}
                >
                  {[-67, -75, -85].map(value => (
                    <Line
                      key={value}
                      x1={0}
                      x2={graphWidth}
                      y1={8 - value}
                      y2={8 - value}
                      stroke={colors.outline}
                      strokeDasharray="3 4"
                    />
                  ))}
                  <Polyline
                    points={points
                      .map(point => point.x + ',' + point.y)
                      .join(' ')}
                    stroke={colors.primary}
                    strokeWidth={2}
                    fill="none"
                  />
                  {sample && points[samples.indexOf(sample)] && (
                    <Circle
                      cx={points[samples.indexOf(sample)].x}
                      cy={8 - sample.rssi}
                      r={5}
                      fill={colors.primary}
                    />
                  )}
                </Svg>
              )}
              {report(series, map).map((line, i) => (
                <Text
                  key={i}
                  variant={
                    line === 'Что проверить' ? 'titleMedium' : 'bodyMedium'
                  }
                >
                  {line}
                </Text>
              ))}
            </>
          )}
          {detail && (
            <>
              <Text variant="titleMedium">
                {cell?.source === 'IDW' ? 'Ближайший замер' : 'Данные замера'} ·{' '}
                {detail.rssi} dBm
              </Text>
              <Text>
                {new Date(detail.time).toLocaleString()} ·{' '}
                {detail.input ? 'Ручной RSSI' : series.demo ? 'Демо' : 'Wi-Fi'}{' '}
                · {detail.manual ? 'Ручная точка' : 'Датчики'} · ±
                {format(detail.error, 'м')}
              </Text>
              <Text>
                {detail.ssid || 'SSID н/д'} · {detail.bssid || 'BSSID н/д'} ·{' '}
                {band(detail.frequency)} ГГц ·{' '}
                {format(detail.frequency > 0 ? detail.frequency : null, 'МГц')}{' '}
                · Канал {detail.channel > 0 ? detail.channel : 'н/д'}
              </Text>
              <Text>
                Связь {format(detail.link > 0 ? detail.link : null, 'Мбит/с')} ·
                TX {format(detail.tx > 0 ? detail.tx : null)} · RX{' '}
                {format(detail.rx > 0 ? detail.rx : null)}
              </Text>
              <Text>
                Ширина {detail.width > 0 ? detail.width + ' МГц' : 'н/д'} ·{' '}
                {detail.standard || 'Стандарт н/д'} ·{' '}
                {detail.security || 'Защита н/д'}
              </Text>
              <Text>
                Сканирование · {detail.scanStatus} ·{' '}
                {detail.scanAge >= 0
                  ? format(detail.scanAge, 'с назад')
                  : 'н/д'}
              </Text>
              {detail.probe && (
                <Text>
                  UDP · {format(detail.probe.latency, 'мс')} · Потери{' '}
                  {format(detail.probe.loss, '%')} · Jitter{' '}
                  {format(detail.probe.jitter, 'мс')} · TX{' '}
                  {format(detail.probe.upload, 'Мбит/с')} · RX{' '}
                  {format(detail.probe.download, 'Мбит/с')}
                </Text>
              )}
              {detail.neighbors.map((item, i) => (
                <Text key={i}>
                  {item.ssid} · {item.bssid} · {item.rssi} dBm · Канал{' '}
                  {item.channel}
                </Text>
              ))}
            </>
          )}
          <View style={styles.wrap}>
            <Button
              onPress={() =>
                run(() =>
                  capture(
                    page === 'Карта' ? image : document,
                    page === 'Аналитика',
                  ),
                )
              }
            >
              {page === 'Карта' ? 'PNG' : 'PDF'}
            </Button>
            <Button
              onPress={() =>
                run(() =>
                  writeFile('measurements.csv', 'text/csv', csv(samples)),
                )
              }
            >
              CSV
            </Button>
            <Button
              onPress={() =>
                run(() =>
                  writeFile(
                    'measurements.json',
                    'application/json',
                    JSON.stringify({ demo: series.demo, filter, samples }),
                  ),
                )
              }
            >
              JSON
            </Button>
          </View>
        </ScrollView>
      </View>
    </View>
  );
};
