export const aboutFeatures = [
  { title: 'Rate what you hear.', body: 'Keep album ratings in one music journal, from a quick score in tenths of a star to a written review and selected tags.' },
  { title: 'Find your next record.', body: 'Explore artists and albums, save discoveries for later, and follow recommendations from friends instead of losing a good find in a chat.' },
  { title: 'See your listening story.', body: 'Revisit listening memories, track and album histories, and recaps when listening data is available.' },
  { title: 'Find your people.', body: 'Compare ratings and music taste with friends, exchange albums, and use small groups to talk about the records you love.' },
] as const;

export function aboutAccessStatus(legalApproved: boolean, providerApproved: boolean): string {
  return legalApproved && providerApproved
    ? 'Account and connected features are subject to your settings and availability.'
    : 'Registration is paused while launch requirements are being completed. Existing account access may be limited.';
}

export const aboutQuestions = [
  { question: 'What is HearMeOut?', answer: 'HearMeOut is an independent music-rating and discovery project. It brings album ratings, reviews, listening memories and social music discovery together in one journal.' },
  { question: 'Is HearMeOut a streaming service?', answer: 'No. HearMeOut is built around discovering and discussing music, not replacing a streaming subscription. Provider-connected listening features depend on availability and permissions.' },
  { question: 'Can I rate music without writing a review?', answer: 'Yes. A score can stand on its own. You can add a written review or tags when you have more to say.' },
  { question: 'Who can see my ratings?', answer: 'The rating editor lets you keep an individual rating private. Profile and visibility settings also affect which information can be shared. Read the current privacy information for details.' },
] as const;
