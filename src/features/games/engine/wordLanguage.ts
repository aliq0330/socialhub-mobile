/** The words of the word games (and the questions of Trivia) exist in Turkish and English: whoever reads the app in another language plays with the English ones. */
export const wordLanguage = (language: string): 'tr' | 'en' => (language === 'tr' ? 'tr' : 'en');
