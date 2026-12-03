/**
 * Готовый скрипт для сохранения ВСЕХ отправленных рисунков в Google Таблицу и Google Диск,
 * а также для постоянного подсчёта уникальных пользователей (не зависит от перезагрузок MQTT-брокера).
 *
 * Как обновить уже созданный скрипт (URL останется тем же!):
 * 1. Откройте вашу Google Таблицу -> Расширения -> Apps Script.
 * 2. Замените код на этот файл и нажмите Ctrl+S.
 * 3. Нажмите «Начать развёртывание» -> «Управление развёртываниями».
 * 4. Нажмите значок карандаша (Изменить), выберите Версия: «Новая версия» -> «Развернуть».
 */

const FOLDER_NAME = 'ArtMatrix Архив рисунков';
const USERS_PROP_KEY = 'artmatrix_unique_users_v1';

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

function loadUniqueUsers_(sheet) {
  const props = PropertiesService.getScriptProperties();
  const raw = props.getProperty(USERS_PROP_KEY);
  if (raw) {
    try {
      const arr = JSON.parse(raw);
      if (Array.isArray(arr)) return arr;
    } catch (e) {}
  }

  // Первичное заполнение из уже накопленных строк таблицы
  const seen = {};
  const list = [];
  const lastRow = sheet.getLastRow();
  if (lastRow >= 2) {
    const rows = sheet.getRange(2, 2, lastRow - 1, 3).getValues(); // Пользователь, @username, TG ID
    for (let i = 0; i < rows.length; i++) {
      const author = String(rows[i][0] || '').trim();
      const uname = String(rows[i][1] || '').trim().toLowerCase();
      const tgId = String(rows[i][2] || '').trim();
      const key = tgId ? ('tg:' + tgId) : (uname ? ('un:' + uname) : (author ? ('au:' + author) : ''));
      if (key && !seen[key]) {
        seen[key] = true;
        list.push(key);
      }
    }
  }
  props.setProperty(USERS_PROP_KEY, JSON.stringify(list));
  return list;
}

function recordUniqueUser_(sheet, data) {
  const tgId = String(data.tgId || '').trim();
  const uname = String(data.tgUsername || '').trim().toLowerCase();
  const author = String(data.author || '').trim();
  const uid = String(data.uid || '').trim();
  const key = tgId ? ('tg:' + tgId) : (uname ? ('un:' + uname) : (uid || (author ? ('au:' + author) : '')));
  if (!key) return;

  const list = loadUniqueUsers_(sheet);
  if (list.indexOf(key) === -1) {
    list.push(key);
    PropertiesService.getScriptProperties().setProperty(USERS_PROP_KEY, JSON.stringify(list));
  }
}

function doGet() {
  const lock = LockService.getScriptLock();
  lock.waitLock(5000);
  try {
    const sheet = SpreadsheetApp.getActiveSpreadsheet().getActiveSheet();
    const list = loadUniqueUsers_(sheet);
    return ContentService
      .createTextOutput(JSON.stringify({ ok: true, count: list.length }))
      .setMimeType(ContentService.MimeType.JSON);
  } finally {
    lock.releaseLock();
  }
}

function doPost(e) {
  const data = JSON.parse(e.postData.contents);
  const lock = LockService.getScriptLock();
  lock.waitLock(5000);
  try {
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

    recordUniqueUser_(sheet, data);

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
  } finally {
    lock.releaseLock();
  }
}
