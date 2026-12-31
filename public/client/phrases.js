import { say } from './lang.js';

// Ready words for the chat. They travel as they stand here, and everybody reads them in their own language.
const PHRASES = ['Привет!', 'Все готовы?', 'Подождите минуту', 'Поехали!', 'Отличная гонка!', 'Ещё раз?', 'Давайте другую трассу', 'Мне пора, пока!', 'Я в приложении и вижу только готовые фразы'];

export const phrases = () => PHRASES.map(t => [say(t), t]);
// The words in the language of the reader, null for a text somebody has written.
export const phrase = t => PHRASES.includes(t) ? say(t) : null;
// What goes to the others for the words in the field.
export const words = t => PHRASES.find(p => say(p) === t) ?? t;
