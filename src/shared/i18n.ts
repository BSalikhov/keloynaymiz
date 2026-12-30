import { useLocales } from 'expo-localization';

import { useSettings, type Settings } from './settings';

export const en = {
  appName: 'Keloynaymiz',
  back: 'Back',
  home: 'Home',
  resume: 'Resume',
  wins: 'Wins',
  played: 'Played',
  best: 'Best',
  gameNotFound: 'There is no such game.',
  settings: 'Settings',
  theme: 'Theme',
  themeSystem: 'As on phone',
  themeLight: 'Light',
  themeDark: 'Dark',
  language: 'Language',
  languageSystem: 'As on phone',
  sound: 'Sound',
  vibration: 'Vibration',
  help: 'How to play',
  statistics: 'Statistics',
  newGame: 'New game',
  newGameAsk: 'Give up this game and start a new one?',
  startOver: 'Start over',
  keepPlaying: 'Keep playing',
  installTitle: 'Keep Keloynaymiz on your phone',
  installText: 'Tap Share, then “Add to Home Screen”. Open it there once with internet. After that it works without internet, and your games stay saved.',
  close: 'Close',
  checkers: 'Checkers',
  checkersHelp:
    'Men move one square forward along the dark squares. They capture forward and backward by jumping over a piece to the free square behind it.\n\nCapturing is mandatory. If you can go on capturing with the same piece, you must. When there are several captures, choose any of them.\n\nA man that reaches the far row becomes a king. Kings move and capture along the whole diagonal.\n\nYou win when your opponent has no pieces or no moves. The game is a draw if a position repeats three times, or after 15 moves each with only kings moving and nothing captured.\n\nStatistics count games against the computer.',
  opponent: 'Opponent',
  computer: 'Computer',
  friend: 'Friend on this phone',
  level: 'Level',
  easy: 'Easy',
  medium: 'Medium',
  hard: 'Hard',
  yourSide: 'Your pieces',
  white: 'White',
  black: 'Black',
  start: 'Play',
  yourTurn: 'Your move',
  mustCapture: 'You must capture',
  thinking: 'Computer is thinking…',
  whiteTurn: 'White to move',
  blackTurn: 'Black to move',
  whiteCapture: 'White must capture',
  blackCapture: 'Black must capture',
  youWon: 'You won!',
  youLost: 'You lost',
  draw: 'Draw',
  whiteWon: 'White won',
  blackWon: 'Black won',
};

export type TextKey = keyof typeof en;

export const ru: Record<TextKey, string> = {
  appName: 'Keloynaymiz',
  back: 'Назад',
  home: 'На главную',
  resume: 'Продолжить',
  wins: 'Победы',
  played: 'Сыграно',
  best: 'Рекорд',
  gameNotFound: 'Такой игры нет.',
  settings: 'Настройки',
  theme: 'Тема',
  themeSystem: 'Как на телефоне',
  themeLight: 'Светлая',
  themeDark: 'Тёмная',
  language: 'Язык',
  languageSystem: 'Как на телефоне',
  sound: 'Звук',
  vibration: 'Вибрация',
  help: 'Как играть',
  statistics: 'Статистика',
  newGame: 'Новая игра',
  newGameAsk: 'Закончить эту партию и начать новую?',
  startOver: 'Начать заново',
  keepPlaying: 'Играть дальше',
  installTitle: 'Сохраните Keloynaymiz на телефоне',
  installText:
    'Нажмите «Поделиться», затем «На экран „Домой“». Один раз откройте игру оттуда с интернетом. Дальше она работает без интернета, а партии не пропадут.',
  close: 'Закрыть',
  checkers: 'Шашки',
  checkersHelp:
    'Простые шашки ходят вперёд на одно поле по тёмным клеткам. Бьют вперёд и назад: перепрыгивают через шашку соперника на свободное поле за ней.\n\nБить обязательно. Если той же шашкой можно бить дальше, нужно продолжать. Если есть несколько вариантов боя, выбирайте любой.\n\nШашка, дошедшая до последнего ряда, становится дамкой. Дамка ходит и бьёт по всей диагонали.\n\nВы побеждаете, когда у соперника не осталось шашек или ходов. Ничья — если позиция повторилась трижды или если по 15 ходов подряд ходили только дамки и никто не бил.\n\nВ статистике учитываются партии с компьютером.',
  opponent: 'Соперник',
  computer: 'Компьютер',
  friend: 'Друг на этом телефоне',
  level: 'Уровень',
  easy: 'Лёгкий',
  medium: 'Средний',
  hard: 'Сложный',
  yourSide: 'Ваши шашки',
  white: 'Белые',
  black: 'Чёрные',
  start: 'Играть',
  yourTurn: 'Ваш ход',
  mustCapture: 'Нужно бить',
  thinking: 'Компьютер думает…',
  whiteTurn: 'Ход белых',
  blackTurn: 'Ход чёрных',
  whiteCapture: 'Белые должны бить',
  blackCapture: 'Чёрные должны бить',
  youWon: 'Вы победили!',
  youLost: 'Вы проиграли',
  draw: 'Ничья',
  whiteWon: 'Белые победили',
  blackWon: 'Чёрные победили',
};

export const uz: Record<TextKey, string> = {
  appName: 'Keloynaymiz',
  back: 'Orqaga',
  home: 'Bosh sahifaga',
  resume: 'Davom ettirish',
  wins: 'G‘alabalar',
  played: 'O‘yinlar',
  best: 'Rekord',
  gameNotFound: 'Bunday o‘yin yo‘q.',
  settings: 'Sozlamalar',
  theme: 'Mavzu',
  themeSystem: 'Avtomatik',
  themeLight: 'Yorug‘',
  themeDark: 'Qorong‘i',
  language: 'Til',
  languageSystem: 'Avtomatik',
  sound: 'Ovoz',
  vibration: 'Tebranish',
  help: 'Qanday o‘ynaladi',
  statistics: 'Statistika',
  newGame: 'Yangi o‘yin',
  newGameAsk: 'Bu o‘yinni to‘xtatib, yangisini boshlaysizmi?',
  startOver: 'Yangidan boshlash',
  keepPlaying: 'Davom etish',
  installTitle: 'Keloynaymiz telefoningizda qolsin',
  installText:
    'Ulashish (Share) tugmasini bosing, so‘ng “Bosh ekranga qo‘shish” (Add to Home Screen) ni tanlang. O‘yinni o‘sha yerdan bir marta internet bilan oching. Keyin u internetsiz ishlaydi va o‘yinlaringiz saqlanib qoladi.',
  close: 'Yopish',
  checkers: 'Shashka',
  checkersHelp:
    'Oddiy donalar qora kataklar bo‘ylab bir katak oldinga yuradi. Ular oldinga ham, orqaga ham uradi: raqib donasi ustidan sakrab, uning orqasidagi bo‘sh katakka tushadi.\n\nUrish majburiy. Agar o‘sha dona bilan yana urish mumkin bo‘lsa, davom etish shart. Urishning bir necha yo‘li bo‘lsa, istaganingizni tanlang.\n\nOxirgi qatorga yetgan dona damkaga aylanadi. Damka butun diagonal bo‘ylab yuradi va uradi.\n\nRaqibning donalari yoki yurishlari qolmasa, siz yutasiz. Bir xil holat uch marta takrorlansa yoki har ikki tomon 15 yurish davomida faqat damka bilan yurib, hech narsa urmasa, durang bo‘ladi.\n\nStatistikada faqat kompyuterga qarshi o‘yinlar hisoblanadi.',
  opponent: 'Raqib',
  computer: 'Kompyuter',
  friend: 'Shu telefonda do‘st bilan',
  level: 'Daraja',
  easy: 'Oson',
  medium: 'O‘rta',
  hard: 'Qiyin',
  yourSide: 'Sizning donalaringiz',
  white: 'Oq',
  black: 'Qora',
  start: 'O‘ynash',
  yourTurn: 'Sizning yurishingiz',
  mustCapture: 'Urishingiz shart',
  thinking: 'Kompyuter o‘ylayapti…',
  whiteTurn: 'Oqlar yuradi',
  blackTurn: 'Qoralar yuradi',
  whiteCapture: 'Oqlar urishi shart',
  blackCapture: 'Qoralar urishi shart',
  youWon: 'Siz yutdingiz!',
  youLost: 'Siz yutqazdingiz',
  draw: 'Durang',
  whiteWon: 'Oqlar yutdi',
  blackWon: 'Qoralar yutdi',
};

const tables = { en, ru, uz };
export type Language = keyof typeof tables;

export function resolveLanguage(setting: Settings['language'], deviceCodes: (string | null)[]): Language {
  if (setting !== 'system') return setting;
  return deviceCodes.find((c): c is Language => c !== null && Object.hasOwn(tables, c)) ?? 'en';
}

export function useLanguage(): Language {
  const locales = useLocales();
  const { settings } = useSettings();
  return resolveLanguage(settings.language, locales.map((l) => l.languageCode));
}

export function useText(): (key: TextKey) => string {
  const table = tables[useLanguage()];
  return (key) => table[key];
}

/** 12480 -> "12 480", with a non-breaking space. */
export const formatNumber = (n: number): string => String(n).replace(/\B(?=(\d{3})+$)/g, '\u00a0');
