import {
  pick,
  keepLocalCopy,
  saveDocuments,
  types,
} from '@react-native-documents/picker';
import Blob from 'react-native-blob-util';

/** Читает локальную копию из системного диалога.
 *
 * @param {boolean} image Формат файла.
 * @returns {Promise<string>} Текст или Base64.
 */
export const read = async (image: boolean): Promise<string> => {
  const [file] = await pick({ type: [image ? types.images : types.json] });

  /** Ограничиваем объём данных в памяти приложения. */
  if ((file.size ?? 0) > (image ? 3000000 : 25000000))
    throw new Error('Слишком большой файл.');

  const [copy] = await keepLocalCopy({
    files: [{ uri: file.uri, fileName: image ? 'plan' : 'project.json' }],
    destination: 'cachesDirectory',
  });

  /** Ошибка копирования приходит в результате выбора файла. */
  if (copy.status !== 'success') throw new Error('Не удалось прочитать файл.');

  const path = decodeURIComponent(copy.localUri.replace(/^file:\/\//, ''));
  try {
    return await Blob.fs.readFile(path, image ? 'base64' : 'utf8');
  } finally {
    await Blob.fs.unlink(path);
  }
};

/** Передаёт временный файл системному диалогу сохранения.
 *
 * @param {string} name Название.
 * @param {string} mimeType Тип файла.
 * @param {string} content Текст или Base64.
 * @returns {Promise<void>} Завершение экспорта.
 */
export const write = async (
  name: string,
  mimeType: string,
  content: string,
) => {
  const path = Blob.fs.dirs.CacheDir + '/' + name;
  await Blob.fs.writeFile(
    path,
    content,
    mimeType === 'application/json' || mimeType === 'text/csv'
      ? 'utf8'
      : 'base64',
  );
  try {
    const [saved] = await saveDocuments({
      sourceUris: ['file://' + path],
      fileName: name,
      mimeType,
      copy: true,
    });

    /** Отказ провайдера может прийти без исключения. */
    if (saved.error) throw new Error(saved.error);
  } finally {
    await Blob.fs.unlink(path);
  }
};
