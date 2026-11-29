// Clean, light-hearted built-in jokes per country, used when the Humor API has no key, no quota or no result.
const JOKES: Record<string, string[]> = {
  IN: ["I asked my Indian friend how spicy “mild” is. He said, “Mild is when you only cry a little.”",
       "Why was the samosa so confident? It had all three corners covered.",
       "In India, “five minutes for chai” means “come back in half an hour”, and it’s always worth the wait."],
  CN: ["Why did the dumpling go to therapy? It was tired of being wrapped up in everyone else’s problems.",
       "I’d tell you a chopstick joke, but it’s hard to pick up.",
       "Tea handles stress best: it just keeps steeping."],
  PK: ["Biryani in Pakistan isn’t just food, it’s a personality, and a group-chat argument about whose city makes it best.",
       "A Pakistani wedding invitation says 7 pm. The food arrives at 11. Nobody minds.",
       "Pakistani cricket fans have two modes: “We’re winning!” and “There’s always the next match.”"],
  EG: ["Why don’t pyramids ever get lonely? They’ve got great angles on everything.",
       "Koshari proves rice, pasta, lentils and chickpeas can share a bowl peacefully. World leaders, take notes.",
       "Why was the mummy so good at his job? He always kept everything wrapped up on time."],
  DE: ["In Germany even the sausage has a Wurst-case scenario plan.", "Germans don’t queue-jump; they queue-plan."],
  FR: ["Why do the French only eat one egg for breakfast? Because one egg is un œuf.", "In France, a quick lunch is only two hours long."],
  IT: ["Why did the pasta get invited to every party? It really knew how to bring everyone together, al dente.", "In Italy, “just a small coffee” is a full social event."],
  ES: ["In Spain dinner at 7 pm is a snack. Dinner at 10 pm is “early”.", "Why did the paella feel so special? Everyone gathered around it."],
  GB: ["In Britain, talking about the weather counts as a deep conversation.", "A Brit’s favourite exercise: queuing."],
  US: ["Americans measure everything in cups, even their feelings.", "In the USA, “small” coffee is the size of a bucket anywhere else."],
  JP: ["Why did the sushi chef get promoted? He really knew how to roll.", "In Japan, even the vending machines are more polite than most meetings."],
  KR: ["Why did the kimchi win the argument? It always has a strong opinion.", "In Korea, “let’s grab a quick bite” somehow means three rounds."],
  BR: ["Brazilians don’t arrive late, the party just starts when they get there.", "Why is football in Brazil so good? Everyone practices on the way to lunch."],
  MX: ["Why did the taco go to the party? It heard everyone would be wrapped up in the fun.", "In Mexico, “not spicy” is a matter of opinion."],
  TR: ["How many Turkish teas does it take to solve a problem? One more, always one more.", "In Turkey you don’t finish your tea, you just get a refill."],
  NL: ["Dutch people don’t get stuck in the rain. They call it “cycling weather”.", "Why are Dutch people so tall? They’re reaching for the next stroopwafel."],
  BE: ["Belgium has fries, waffles and chocolate. Honestly, the rest is a bonus.", "Why was the Belgian waffle so relaxed? It had great grid-ance."],
  TH: ["In Thailand, “a little spicy” will make your ancestors sweat.", "Why did the pad thai win? It had the best noodle game."],
};
const GENERIC = [
  "I’m on a seafood diet. I see food and I eat it.",
  "Why did the traveler bring a ladder? He heard the trip was a real step up.",
  "The best part of any trip is the food you can’t pronounce but still order twice.",
  "Why don’t secrets travel well? Because the suitcase always spills the beans.",
];
export function builtInJoke(code: string): string {
  const pool = [...(JOKES[code.toUpperCase()] ?? []), ...(JOKES[code.toUpperCase()] ? [] : GENERIC)];
  return pool[Math.floor(Math.random() * pool.length)];
}
