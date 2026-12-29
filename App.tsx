import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  View,
  StatusBar,
  useColorScheme,
  BackHandler,
  Platform,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import {
  Button,
  Text,
  TextInput,
  PaperProvider,
  MD3DarkTheme,
  MD3LightTheme,
  IconButton,
  Snackbar,
  ActivityIndicator,
  List,
  Icon,
} from 'react-native-paper';
import { Choice, Navigation, Panel, Stat, styles } from './src/ui/controls';
import { Projects } from './src/projects/Projects.container';
import { PlanMap } from './src/map/Map.container';
import { Editor } from './src/editor/Editor.container';
import { Analysis } from './src/analysis/Analysis.container';
import { Survey } from './src/survey/Survey.container';
import { Responder } from './src/network/Responder.container';
import {
  colors,
  defaultFilter,
  defaultSettings,
  emptyPlan,
} from './src/domain/model.config';
import { buildMap, compare, mean } from './src/map/map.service';
import { format } from './src/analysis/report.service';
import { save, load, restore } from './src/storage/store.service';
import { readFile, writeFile } from './src/storage/files.service';
import type { Project, Series, Page, Settings } from './src/domain/model.types';

/** Объединяет проекты, историю и настройки приложения. */
const App = () => {
  const system = useColorScheme();
  const queue = useRef(Promise.resolve());
  const [projects, setProjects] = useState<Project[]>();
  const [projectId, setProjectId] = useState('');
  const [seriesId, setSeriesId] = useState('');
  const [previousId, setPreviousId] = useState('');
  const [page, setPage] = useState<Page>('Проекты');
  const [settings, setSettings] = useState<Settings>(defaultSettings);
  const [stride, setStride] = useState(String(settings.stride));
  const [filter, setFilter] = useState(defaultFilter);
  const [full, setFull] = useState(false);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const project = projects?.find(item => item.id === projectId);
  const series =
    project?.series.find(item => item.id === seriesId) ?? project?.series[0];
  const previous =
    project?.series.find(item => item.id === previousId && item !== series) ??
    project?.series.find(item => item !== series);
  const dark =
    settings.theme === 'Система'
      ? system === 'dark'
      : settings.theme === 'Тёмная';
  const palette = dark ? colors.dark : colors.light;
  const base = dark ? MD3DarkTheme : MD3LightTheme;
  const theme = {
    ...base,
    colors: {
      ...base.colors,
      background: palette.background,
      surface: palette.surface,
      onSurface: palette.ink,
      outline: palette.muted,
      outlineVariant: palette.border,
      primary: palette.accent,
      onPrimary: palette.onAccent,
      secondaryContainer: palette.tint,
      onSecondaryContainer: palette.ink,
      surfaceVariant: palette.background,
      onSurfaceVariant: palette.muted,
    },
  };
  const map = useMemo(
    () =>
      series && ['Карта', 'Аналитика', 'Сравнение'].includes(page)
        ? buildMap(series, page === 'Сравнение' ? defaultFilter : filter)
        : undefined,
    [series, filter, page],
  );
  const before = useMemo(
    () =>
      previous && page === 'Сравнение'
        ? buildMap(previous, defaultFilter)
        : undefined,
    [previous, page],
  );
  const delta = before && map ? compare(before, map) : [];
  const tabs: Page[] = project
    ? ['Проекты', 'План', 'Карта', 'История']
    : ['Проекты', 'Настройки'];
  const more: Page[] = project ? ['Аналитика', 'Сравнение', 'Настройки'] : [];

  /** Заменяет только активную серию, сохраняя актуальные данные остальных проектов.
   *
   * @param {Series} next Новая версия.
   * @returns {void} Обновление проекта.
   */
  const saveSeries = useCallback(
    (next: Series) => {
      setProjects(list =>
        list?.map(item =>
          item.id === projectId
            ? {
                ...item,
                series: [
                  next,
                  ...item.series.filter(entry => entry.id !== next.id),
                ],
              }
            : item,
        ),
      );
      setSeriesId(next.id);
      setFilter(defaultFilter);
    },
    [projectId],
  );

  /** Восстанавливает проекты перед открытием редактора. */
  useEffect(() => {
    let alive = true;
    load()
      .then(result => {
        /** После размонтирования экран больше не принимает данные. */
        if (!alive) return;

        setProjects(result.projects);
        setSettings(result.settings);
        setStride(String(result.settings.stride));
      })
      .catch(() => setError('Не удалось прочитать локальные данные.'));
    return () => {
      alive = false;
    };
  }, []);

  /** Сериализует записи, чтобы более ранний замер не затёр новый. */
  useEffect(() => {
    /** При ошибке загрузки сохраняем исходное содержимое базы. */
    if (!projects) return;

    queue.current = queue.current
      .then(() => save(projects, settings))
      .catch(() => setMessage('Ошибка сохранения. Проверьте свободное место.'));
  }, [projects, settings]);

  /** Обрабатывает системную кнопку назад во время исследования. */
  useEffect(() => {
    const listener = BackHandler.addEventListener('hardwareBackPress', () => {
      /** Закрываем полноэкранную карту без остановки измерений. */
      if (full) {
        setFull(false);
        return true;
      }

      /** Завершение исследования доступно через соответствующую кнопку. */
      if (page === 'Исследование') return true;

      /** Корневой экран передаёт управление Android. */
      if (page === 'Проекты') return false;

      setPage('Проекты');
      return true;
    });
    return () => listener.remove();
  }, [full, page]);

  /** Открывает проект с последней серией.
   *
   * @param {Project} next Проект.
   * @param {Page} screen Раздел.
   * @returns {void} Выбор проекта.
   */
  const open = (next: Project, screen: Page) => {
    setProjectId(next.id);
    setSeriesId(next.series[0]?.id ?? '');
    setPreviousId('');
    setFilter(defaultFilter);
    setPage(screen);
  };

  /** Обновляет текущий проект.
   *
   * @param {Project} next Новая версия.
   * @returns {void} Обновление списка.
   */
  const update = (next: Project) =>
    setProjects(list => list?.map(item => (item.id === next.id ? next : item)));

  /** Показывает результат операций с файлами.
   *
   * @param {()=>Promise<void>} task Операция.
   * @returns {Promise<void>} Завершение.
   */
  const run = async (task: () => Promise<void>) => {
    /** Одновременно разрешён один системный диалог. */
    if (busy) return;

    setBusy(true);
    try {
      await task();
      setMessage('Готово');
    } catch (reason) {
      setMessage(
        reason instanceof Error && reason.message.length < 160
          ? reason.message
          : 'Проверьте формат файла и доступ к хранилищу.',
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaProvider>
      <PaperProvider theme={theme}>
        <SafeAreaView
          style={[styles.grow, { backgroundColor: palette.background }]}
        >
          <StatusBar
            barStyle={dark ? 'light-content' : 'dark-content'}
            hidden={full}
          />
          <View style={styles.content}>
            {!full && (
              <View style={[styles.row, styles.heading]}>
                {page === 'Проекты' && (
                  <View
                    style={[styles.brand, { backgroundColor: palette.accent }]}
                  >
                    <Icon source="wifi" size={23} color={palette.onAccent} />
                  </View>
                )}
                <View style={styles.headerCopy}>
                  <Text
                    variant="labelMedium"
                    style={{ color: palette.muted }}
                    numberOfLines={1}
                  >
                    {page === 'Проекты'
                      ? 'ПРОЕКТЫ'
                      : project?.name || 'Wi‑Fi Heatmap'}
                  </Text>
                  <Text
                    accessibilityRole="header"
                    variant="headlineSmall"
                    style={styles.title}
                  >
                    {page === 'Проекты'
                      ? 'Wi‑Fi Heatmap'
                      : page === 'Карта'
                      ? 'Тепловая карта'
                      : page === 'План'
                      ? 'Редактор плана'
                      : page}
                  </Text>
                </View>
                {project && page !== 'Исследование' && page !== 'Проекты' && (
                  <IconButton
                    icon="wifi"
                    mode="contained"
                    accessibilityLabel="Начать исследование"
                    onPress={() => setPage('Исследование')}
                  />
                )}
                {busy && <ActivityIndicator />}
              </View>
            )}
            {!projects && (
              <View style={styles.loading}>
                {!error && <ActivityIndicator />}
                <Text>{error || 'Загрузка проектов…'}</Text>
              </View>
            )}
            {projects && page === 'Проекты' && (
              <Projects
                projects={projects}
                open={item => open(item, item.series.length ? 'Карта' : 'План')}
                create={name => {
                  const next = {
                    id: String(Date.now()),
                    name: name.trim() || 'Помещение ' + projects.length,
                    plan: emptyPlan,
                    demo: false,
                    series: [],
                  };
                  setProjects(list => [next, ...(list ?? [])]);
                  open(next, 'План');
                }}
                restore={() =>
                  run(async () => {
                    const result = restore(await readFile(false));
                    setSettings(result.settings);
                    setStride(String(result.settings.stride));
                    setProjects(list => [result.project, ...(list ?? [])]);
                    open(result.project, 'История');
                  })
                }
              />
            )}
            {project && page === 'План' && (
              <Editor
                plan={project.plan}
                change={plan => update({ ...project, plan })}
                run={run}
              />
            )}
            {project && page === 'Исследование' && (
              <Survey
                project={project}
                settings={settings}
                full={full}
                setFull={setFull}
                exit={() => {
                  setFull(false);
                  setPage('История');
                }}
                save={saveSeries}
              />
            )}
            {project && page === 'История' && (
              <Panel>
                <Button
                  mode="contained"
                  icon="wifi"
                  onPress={() => setPage('Исследование')}
                >
                  Начать исследование
                </Button>
                {project.series.map(item => (
                  <List.Item
                    key={item.id}
                    title={item.name}
                    description={
                      (item.demo ? 'Демо · ' : '') +
                      item.samples.length +
                      ' зам. · ' +
                      (item.finished ? 'Завершено' : 'Черновик')
                    }
                    onPress={() => {
                      setSeriesId(item.id);
                      setFilter(defaultFilter);
                      setPage('Карта');
                    }}
                    right={arrowIcon}
                  />
                ))}
                <Button
                  icon="content-save-outline"
                  onPress={() =>
                    run(() =>
                      writeFile(
                        'project.json',
                        'application/json',
                        JSON.stringify({ version: 1, project, settings }),
                      ),
                    )
                  }
                >
                  Сохранить проект
                </Button>
              </Panel>
            )}
            {series && map && ['Карта', 'Аналитика'].includes(page) && (
              <Analysis
                key={page + series.id}
                series={series}
                filter={filter}
                setFilter={setFilter}
                opacity={settings.opacity}
                map={map}
                page={page}
                run={run}
              />
            )}
            {project &&
              page === 'Сравнение' &&
              before &&
              map &&
              series &&
              previous && (
                <View style={styles.split}>
                  <Choice
                    items={project.series.map(item => item.name)}
                    active={previous.name}
                    select={value =>
                      setPreviousId(
                        project.series.find(item => item.name === value)?.id ??
                          '',
                      )
                    }
                  />
                  <View style={[styles.row, styles.grow]}>
                    <PlanMap
                      plan={previous.plan}
                      cells={before.cells}
                      size={before.size}
                      opacity={settings.opacity}
                      demo={previous.demo}
                      controls={false}
                      pan
                    />
                    <PlanMap
                      plan={series.plan}
                      cells={map.cells}
                      size={map.size}
                      opacity={settings.opacity}
                      demo={series.demo}
                      controls={false}
                      pan
                    />
                  </View>
                  <Text>
                    {previous.name} → {series.name}
                  </Text>
                  <Stat>
                    {format(before.mean)} → {format(map.mean, 'dBm')} ·{' '}
                    {format(before.covered)} → {format(map.covered, '%')}
                  </Stat>
                  <Text>
                    Разница ·{' '}
                    {format(
                      mean(
                        delta.flatMap(cell =>
                          cell.value === null ? [] : [cell.value],
                        ),
                      ),
                      'dB',
                    )}{' '}
                    · {delta.filter(cell => cell.count).length} общих ячеек
                  </Text>
                  <PlanMap
                    plan={series.plan}
                    cells={delta}
                    size={map.size}
                    opacity={settings.opacity}
                    delta
                    demo={series.demo}
                  />
                </View>
              )}
            {project &&
              ['Карта', 'Аналитика', 'Сравнение'].includes(page) &&
              (!series || (page === 'Сравнение' && !previous)) && (
                <Panel>
                  <Text>
                    {page === 'Сравнение'
                      ? 'Для сравнения нужны две серии.'
                      : 'В этом проекте пока нет замеров.'}
                  </Text>
                  <Button
                    mode="contained"
                    onPress={() => setPage('Исследование')}
                  >
                    Начать исследование
                  </Button>
                </Panel>
              )}
            {page === 'Настройки' && (
              <Panel>
                <Text variant="titleMedium">Тема</Text>
                <Choice
                  items={['Система', 'Светлая', 'Тёмная']}
                  active={settings.theme}
                  select={value => setSettings({ ...settings, theme: value })}
                />
                <Text variant="titleMedium">Насыщенность карты</Text>
                <Choice
                  items={['25%', '50%', '75%', '100%']}
                  active={Math.round(settings.opacity * 100) + '%'}
                  select={value =>
                    setSettings({
                      ...settings,
                      opacity: parseInt(value, 10) / 100,
                    })
                  }
                />
                <TextInput
                  mode="outlined"
                  label="Длина шага, м"
                  keyboardType="decimal-pad"
                  value={stride}
                  onChangeText={setStride}
                />
                <Button
                  onPress={() => {
                    const value = Number(stride.replace(',', '.'));
                    /** Ограничиваем длину шага диапазоном калибровки. */
                    if (value >= 0.2 && value <= 1.5)
                      setSettings({ ...settings, stride: value });
                    else setMessage('Длина шага от 0,2 до 1,5 м.');
                  }}
                >
                  Сохранить шаг
                </Button>
                <Text>
                  Для калибровки разделите длину пройденного отрезка на число
                  шагов. Положение рассчитывается приблизительно.
                </Text>
                <Text>Платформа · {Platform.OS} · Локальное хранение</Text>
                {Platform.OS !== 'windows' && <Responder />}
              </Panel>
            )}
            {page !== 'Исследование' && (
              <View style={styles.bottom}>
                <Navigation
                  items={tabs}
                  more={more}
                  active={page}
                  select={setPage}
                />
              </View>
            )}
          </View>
          <Snackbar visible={!!message} onDismiss={() => setMessage('')}>
            {message}
          </Snackbar>
        </SafeAreaView>
      </PaperProvider>
    </SafeAreaProvider>
  );
};

const arrowIcon = () => <List.Icon icon="chevron-right" />;

export default App;
