/**
 * Готовый скрипт для сохранения ВСЕХ отправленных рисунков в ваши Google Таблицы и Google Диск.
 *
 * Как подключить (бесплатно, 2 минуты):
 * 1. Создайте новую Google Таблицу (https://sheets.new).
 * 2. Откройте: Расширения -> Apps Script.
 * 3. Удалите шаблонный код и вставьте весь этот файл. Нажмите Ctrl+S.
 * 4. Нажмите «Начать развёртывание» -> «Новое развёртывание» -> Тип: «Веб-приложение».
 *    - Выполнять от имени: Меня (ваш Google-аккаунт)
 *    - У кого есть доступ: Все
 * 5. Подтвердите разрешения Google и скопируйте итоговый URL вида:
 *    https://script.google.com/macros/s/.../exec
 * 6. Вставьте этот URL в index.html в переменную GOOGLE_ARCHIVE_URL (или пришлите мне — я впишу).
 */

const FOLDER_NAME = 'ArtMatrix Архив рисунков';

function getOrCreateFolder(name) {
  const it = DriveApp.getFoldersByName(name);
  return it.hasNext() ? it.next() : DriveApp.createFolder(name);
}

function frameHexToSvg(hex384) {
  const parts = [
    '<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160" viewBox="0 0 80 80">',
    '<rect width="80" height="80" fill="#181818"/>'
  ];
  for (let i = 0; i < 64; i++) {
    const r = Math.floor(i / 8);
    const c = i % 8;
    const color = hex384.slice(i * 6, i * 6 + 6) || '000000';
    parts.push('<rect x="' + (c * 10 + 1) + '" y="' + (r * 10 + 1) + '" width="8" height="8" rx="1" fill="#' + color + '"/>');
  }
  parts.push('</svg>');
  return parts.join('');
}

function doPost(e) {
  const data = JSON.parse(e.postData.contents);
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getActiveSheet();

  if (sheet.getLastRow() === 0) {
    sheet.appendRow([
      'Дата и время',
      'Пользователь',
      'TG @username',
      'TG ID',
      'Матрица',
      'Код матрицы',
      'Кадров',
      'Яркость',
      'Файл в Google Диске'
    ]);
  }

  const folder = getOrCreateFolder(FOLDER_NAME);
  const ts = data.ts || Date.now();
  const stamp = Utilities.formatDate(new Date(ts), Session.getScriptTimeZone(), 'yyyy-MM-dd_HH-mm-ss');
  const safeUser = String(data.tgUsername || data.author || 'anon').replace(/[^a-zA-Z0-9_@.-]/g, '_');

  const svg = frameHexToSvg(String(data.p || ''));
  const svgFile = folder.createFile(stamp + '_' + safeUser + '.svg', svg, 'image/svg+xml');
  if (Array.isArray(data.frames) && data.frames.length > 1) {
    folder.createFile(stamp + '_' + safeUser + '_anim.json', JSON.stringify(data), 'application/json');
  }

  sheet.appendRow([
    data.localTime || data.isoTime || new Date(ts).toISOString(),
    data.author || '',
    data.tgUsername || '',
    data.tgId || '',
    data.boardName || '',
    data.boardCode || '',
    data.framesCount || 1,
    data.bri || 128,
    svgFile.getUrl()
  ]);

  return ContentService
    .createTextOutput(JSON.stringify({ ok: true }))
    .setMimeType(ContentService.MimeType.JSON);
}
