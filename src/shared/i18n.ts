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

export function resolveLanguage(setting: Settings['language'], deviceCodes: (string | null)[]): 'en' | 'ru' {
  if (setting !== 'system') return setting;
  return deviceCodes.find((c): c is 'en' | 'ru' => c === 'en' || c === 'ru') ?? 'en';
}

export function useText(): (key: TextKey) => string {
  const locales = useLocales();
  const { settings } = useSettings();
  const table = resolveLanguage(settings.language, locales.map((l) => l.languageCode)) === 'ru' ? ru : en;
  return (key) => table[key];
}

/** 12480 -> "12 480", with a non-breaking space. */
export const formatNumber = (n: number): string => String(n).replace(/\B(?=(\d{3})+$)/g, '\u00a0');
