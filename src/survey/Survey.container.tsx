import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AppState, Platform, View, useWindowDimensions } from 'react-native';
import { Button, Text, TextInput, IconButton } from 'react-native-paper';
import NetInfo from '@react-native-community/netinfo';
import WifiManager from 'react-native-wifi-reborn';
import { PlanMap } from '../map/Map.container';
import { Choice, Panel, Stat, styles } from '../ui/controls';
import { track } from './motion.service';
import { readRadio, authorize, manualRadio } from './radio.service';
import { probe } from '../network/network.service';
import { buildMap, target } from '../map/map.service';
import { defaultFilter } from '../domain/model.config';
import { distance } from '../plan/geometry.service';
import { format } from '../analysis/report.service';
import type { SurveyProps } from '../ui/controls.types';
import type { Fix, Point, Radio, Series } from '../domain/model.types';

/** Обследование с ручной коррекцией позиции и периодической записью RSSI. */
export const Survey = ({
  project,
  settings,
  save,
  exit,
  full,
  setFull,
}: SurveyProps) => {
  const { width, height } = useWindowDimensions();
  const plan = project.plan;
  const draft = useRef<Series | null>(null);
  const position = useRef<Fix | null>(null);
  const [fix, setFix] = useState<Fix>();
  const [series, setSeries] = useState<Series>();
  const [auto, setAuto] = useState(Platform.OS !== 'windows');
  const [manual, setManual] = useState(Platform.OS !== 'android');
  const [peer, setPeer] = useState(settings.peer);
  const [testing, setTesting] = useState(false);
  const [heading, setHeading] = useState('0');
  const [name, setName] = useState('Обход ' + (project.series.length + 1));
  const [ssid, setSsid] = useState('');
  const [value, setValue] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [tracking, setTracking] = useState<Fix>();
  const [strength, setStrength] = useState<number>();
  const [active, setActive] = useState(AppState.currentState === 'active');
  const [needsAnchor, setNeedsAnchor] = useState(false);
  const map = useMemo(
    () => series && buildMap(series, defaultFilter),
    [series],
  );
  const goal = useMemo(
    () => map && fix && target(map, plan, fix),
    [map, plan, fix],
  );
  const last = series?.samples.at(-1);

  /** Привязывает тест к точке, выбранной при его запуске.
   *
   * @returns {Promise<void>} Результат теста.
   */
  const testNetwork = async () => {
    const current = draft.current;
    const sample = current?.samples.at(-1);

    /** Для теста нужна измеренная точка. */
    if (!current || !sample || testing) return;

    setTesting(true);
    try {
      const result = await probe(peer.trim());
      const latest = draft.current;

      /** Завершённую серию нельзя изменить запоздалым ответом. */
      if (latest?.id !== current.id) return;

      const next = {
        ...latest,
        samples: latest.samples.map(item =>
          item === sample ? { ...item, probe: result } : item,
        ),
      };
      draft.current = next;
      setSeries(next);
      save(next);
      setMessage(
        'Тест завершён · ' +
          format(result.latency, 'мс') +
          ' · ' +
          format(result.loss, '% потерь'),
      );
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Тест недоступен.');
    } finally {
      setTesting(false);
    }
  };

  /** Сохраняет показания с координатами на момент получения данных.
   *
   * @param {Radio} radio Параметры сети.
   * @returns {void} Новая точка серии.
   */
  const record = useCallback(
    (radio: Radio) => {
      const current = draft.current;
      const location = position.current;

      /** Поздний ответ после остановки не относится к новой серии. */
      if (!current || !location || current.finished) return;

      const next = {
        ...current,
        samples: [...current.samples, { ...radio, ...location }],
      };
      draft.current = next;
      setSeries(next);
      save(next);
      setMessage('');
    },
    [save],
  );

  /** Следит за активностью приложения для остановки фонового сбора. */
  useEffect(() => {
    const listener = AppState.addEventListener('change', state => {
      const foreground = state === 'active';
      setActive(foreground);

      /** Перемещение в фоне неизвестно. Возобновляем замеры после привязки. */
      if (!foreground && draft.current) {
        setNeedsAnchor(true);
        setTracking(undefined);
        position.current = null;
        setMessage('Укажите текущее положение на плане для продолжения.');
      }
    });
    return () => listener.remove();
  }, []);

  /** Запускает сбор только на открытом экране исследования. */
  useEffect(() => {
    /** Ручной режим не запрашивает геолокацию. */
    if (!series?.id || !active || manual || needsAnchor) return;

    let alive = true;
    let timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      try {
        const radio = await readRadio();

        /** Переход на другой экран мог произойти во время запроса. */
        if (alive) record(radio);
      } catch (error) {
        /** Ошибка подключения не создаёт фиктивную точку. */
        if (alive)
          setMessage(
            error instanceof Error ? error.message : 'Измерение недоступно.',
          );
      }

      /** Сохраняем один запрос в работе. */
      if (alive) timer = setTimeout(poll, 2000);
    };
    poll();
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [series?.id, active, manual, needsAnchor, record]);

  /** Показывает доступные системные параметры на устройствах без RSSI. */
  useEffect(() => {
    /** Для Android параметры поступают с каждым замером. */
    if (!active || Platform.OS === 'android') return;

    return NetInfo.addEventListener(state => {
      /** Проценты отражают шкалу ОС и не переводятся в dBm. */
      if (state.type === 'wifi') {
        setStrength(state.details.strength ?? undefined);
        setSsid(state.details.ssid ?? '');
      }
    });
  }, [active]);

  /** Привязывает курс к последней контрольной точке. */
  useEffect(() => {
    /** Подписка нужна только при автоматическом движении. */
    if (!tracking || !active || !auto) return;

    return track(
      plan,
      tracking,
      settings.stride,
      next => {
        const current = draft.current;
        const previous = position.current;

        /** Записываем путь по шагам и не дублируем повороты. */
        if (current && previous && previous.steps !== next.steps) {
          const updated = { ...current, route: [...current.route, next] };
          draft.current = updated;
          setSeries(updated);
        }

        position.current = next;
        setFix(next);
      },
      () => {
        setAuto(false);
        setMessage('Датчики недоступны. Указывайте положение на плане.');
      },
    );
  }, [tracking, auto, active, plan, settings.stride]);

  /** Уточняет координаты и обнуляет оценку накопленной ошибки.
   *
   * @param {Point} point Положение.
   * @returns {void} Контрольная точка.
   */
  const anchor = (point: Point) => {
    const course = Number(heading.replace(',', '.'));

    /** Калибровка требует численного курса. */
    if (!Number.isFinite(course) || course < 0 || course > 360) {
      setMessage('Укажите угол от 0 до 360°.');
      return;
    }

    const next = {
      ...point,
      heading: course,
      error: 0.25,
      steps: position.current?.steps ?? draft.current?.route.at(-1)?.steps ?? 0,
      anchor: true,
      manual: true,
    };
    position.current = next;
    setFix(next);
    setNeedsAnchor(false);
    setMessage('');

    /** До старта точка служит только предварительным выбором. */
    if (draft.current) {
      const updated = {
        ...draft.current,
        route: [...draft.current.route, next],
      };
      draft.current = updated;
      setSeries(updated);
      setTracking(next);
      save(updated);
    }
  };

  /** Запрашивает разрешение и создаёт снимок геометрии.
   *
   * @returns {Promise<void>} Запуск.
   */
  const begin = async () => {
    setBusy(true);
    try {
      /** Нужна начальная привязка. */
      if (!fix) throw new Error('Укажите положение на плане.');

      /** Ручной ввод доступен без разрешений. */
      if (!manual) await authorize();

      const initial = { ...fix, heading: Number(heading.replace(',', '.')) };

      /** Ограничиваем курс одним оборотом. */
      if (!(initial.heading >= 0 && initial.heading <= 360))
        throw new Error('Укажите угол от 0 до 360°.');

      const next = {
        id: String(Date.now()),
        name: name.trim() || 'Обход',
        plan,
        demo: false,
        finished: false,
        samples: [],
        route: [initial],
      };
      position.current = initial;
      setFix(initial);
      draft.current = next;
      setSeries(next);
      setTracking(initial);
      setMessage('');
      save(next);
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : 'Нет доступа к Wi-Fi.',
      );
    } finally {
      setBusy(false);
    }
  };

  /** Завершает запись, фиксируя маршрут до последнего шага.
   *
   * @returns {void} Конец исследования.
   */
  const finish = () => {
    /** Завершение до запуска возвращает к проекту. */
    if (draft.current) save({ ...draft.current, finished: true });

    draft.current = null;
    exit();
  };

  return (
    <View
      style={[styles.split, width >= 600 && width > height && styles.landscape]}
    >
      <View style={styles.map}>
        <PlanMap
          plan={plan}
          position={needsAnchor ? undefined : fix}
          goal={goal}
          route={series?.route}
          opacity={settings.opacity}
          cells={map?.cells}
          size={map?.size}
          onTap={anchor}
        />
      </View>
      {full && (
        <View style={styles.row}>
          <Stat>
            {message ||
              (needsAnchor
                ? 'Укажите положение на плане'
                : `${last ? last.rssi + ' dBm' : 'Ожидание'} · ${format(
                    map?.covered,
                    '%',
                  )}`)}
          </Stat>
          <IconButton icon="fullscreen-exit" onPress={() => setFull(false)} />
          <Button mode="contained" onPress={finish}>
            Стоп
          </Button>
        </View>
      )}
      {!full && (
        <View style={styles.split}>
          <Panel>
            {!series && (
              <>
                <TextInput
                  mode="outlined"
                  label="Название серии"
                  value={name}
                  onChangeText={setName}
                  maxLength={100}
                />
                <Text>
                  Коснитесь начальной точки.{' '}
                  {Platform.OS !== 'windows' &&
                    'Держите телефон верхним краем по ходу движения.'}
                </Text>
                {Platform.OS !== 'windows' && (
                  <Choice
                    items={['По датчикам', 'Вручную']}
                    active={auto ? 'По датчикам' : 'Вручную'}
                    select={mode => setAuto(mode === 'По датчикам')}
                  />
                )}
              </>
            )}
            <View style={styles.row}>
              <Stat>
                {fix
                  ? format(fix.x) +
                    ' × ' +
                    format(fix.y) +
                    ' м · ±' +
                    format(fix.error, 'м')
                  : 'Точка не выбрана'}
              </Stat>
              <TextInput
                style={styles.input}
                mode="outlined"
                label="Курс °"
                keyboardType="numeric"
                value={heading}
                onChangeText={setHeading}
              />
            </View>
            <Text>
              0° — вверх, 90° — вправо. Шаг {settings.stride} м.{' '}
              {auto
                ? 'Коснитесь плана для повторной калибровки.'
                : 'Указывайте каждую новую точку на плане.'}
            </Text>
            {Platform.OS === 'android' && (
              <Choice
                items={['Считать Wi-Fi', 'Ввести RSSI']}
                active={manual ? 'Ввести RSSI' : 'Считать Wi-Fi'}
                select={async mode => {
                  try {
                    /** При переходе к автоматическим замерам запрашиваем доступ. */
                    if (series && mode === 'Считать Wi-Fi' && manual)
                      await authorize();

                    setManual(mode === 'Ввести RSSI');
                    setMessage('');
                  } catch (error) {
                    setMessage(
                      error instanceof Error
                        ? error.message
                        : 'Нет доступа к Wi-Fi.',
                    );
                  }
                }}
              />
            )}
            {Platform.OS !== 'android' && (
              <Text>
                Автоматический RSSI недоступен. Введите показание в dBm.{' '}
                {strength !== undefined
                  ? 'Системная шкала ' + strength + '%'
                  : ''}
              </Text>
            )}
            {Platform.OS === 'ios' && (
              <Button
                onPress={() =>
                  WifiManager.getCurrentWifiSSID()
                    .then(setSsid)
                    .catch(() =>
                      setMessage(
                        'Для SSID нужен доступ к геолокации и информации о Wi-Fi.',
                      ),
                    )
                }
              >
                Определить SSID
              </Button>
            )}
            {series && (
              <>
                <View style={styles.wrap}>
                  <Stat>
                    {last ? last.rssi + ' dBm' : 'Ожидание'} ·{' '}
                    {last?.ssid || 'SSID н/д'}
                  </Stat>
                  <Stat>
                    {series.samples.length} зам. · {format(map?.covered, '%')}
                  </Stat>
                </View>
                <Text>
                  {goal && fix
                    ? 'Следующая точка ' +
                      format(goal.x) +
                      ' × ' +
                      format(goal.y) +
                      ' м · ' +
                      format(distance(goal, fix), 'м')
                    : 'Добавьте замеры в других комнатах.'}
                </Text>
                {manual && (
                  <View style={styles.row}>
                    <TextInput
                      style={styles.input}
                      label="SSID"
                      value={ssid}
                      maxLength={80}
                      onChangeText={setSsid}
                    />
                    <TextInput
                      style={styles.input}
                      label="dBm"
                      value={value}
                      onChangeText={setValue}
                      keyboardType="numeric"
                    />
                    <Button
                      disabled={needsAnchor}
                      onPress={() => {
                        const rssi = Number(value);
                        /** RSSI задаётся в отрицательных dBm. */
                        if (rssi >= -126 && rssi < 0) {
                          record(manualRadio(rssi, ssid));
                          setValue('');
                        } else setMessage('Укажите RSSI от −126 до −1 dBm.');
                      }}
                    >
                      Записать
                    </Button>
                  </View>
                )}
                <View style={styles.wrap}>
                  {Platform.OS !== 'windows' && (
                    <Button
                      onPress={() => {
                        setAuto(!auto);
                        setTracking(position.current ?? undefined);
                      }}
                    >
                      {auto ? 'Вручную' : 'По датчикам'}
                    </Button>
                  )}
                </View>
                {last && Platform.OS !== 'windows' && (
                  <View style={styles.row}>
                    <TextInput
                      style={styles.input}
                      mode="outlined"
                      label="IPv4 ответчика"
                      keyboardType="numbers-and-punctuation"
                      value={peer}
                      onChangeText={setPeer}
                    />
                    <Button
                      loading={testing}
                      disabled={testing || needsAnchor}
                      onPress={testNetwork}
                    >
                      Тест UDP
                    </Button>
                  </View>
                )}
              </>
            )}
          </Panel>
          {!!message && <Text variant="bodySmall">{message}</Text>}
          <View style={styles.wrap}>
            {series ? (
              <>
                <Button mode="contained" onPress={finish}>
                  Завершить
                </Button>
                <Button
                  mode="outlined"
                  disabled={manual}
                  icon="fullscreen"
                  onPress={() => setFull(true)}
                >
                  Развернуть карту
                </Button>
              </>
            ) : (
              <>
                <Button
                  mode="contained"
                  disabled={busy || !fix}
                  loading={busy}
                  onPress={begin}
                >
                  Начать исследование
                </Button>
                <Button onPress={exit}>Назад</Button>
              </>
            )}
          </View>
        </View>
      )}
    </View>
  );
};
