import { pickSingle, pickDirectory } from 'react-native-document-picker';
import Blob from 'react-native-blob-util';
import { Buffer } from 'buffer';
import { z } from 'zod';

/** Получает содержимое через Windows FileOpenPicker.
 *
 * @param {boolean} image Формат файла.
 * @returns {Promise<string>} Текст или Base64.
 */
export const read = async (image: boolean) => {
  const options = {
    type: image ? ['.jpg', '.jpeg', '.png'] : ['.json'],
    readContent: true,
  };
  const picked = await pickSingle(options);
  const { content } = z
    .object({ content: z.string().max(image ? 4000000 : 34000000) })
    .parse(picked);
  return image ? content : Buffer.from(content, 'base64').toString('utf8');
};

/** Сохраняет файл в выбранную папку Windows.
 *
 * @param {string} name Имя файла.
 * @param {string} mimeType Тип.
 * @param {string} content Данные.
 * @returns {Promise<void>} Завершение экспорта.
 */
export const write = async (
  name: string,
  mimeType: string,
  content: string,
) => {
  const directory = await pickDirectory();

  /** При отмене не записываем файл в папку по умолчанию. */
  if (!directory?.uri) throw new Error('Сохранение отменено.');

  await Blob.fs.writeFile(
    directory.uri + '\\' + Date.now() + '-' + name,
    content,
    mimeType === 'application/json' || mimeType === 'text/csv'
      ? 'utf8'
      : 'base64',
  );
};
