// code, country, cuisine, primary, secondary, accent, greeting
const RAW: [string, string, string, string, string, string, string][] = [
  ["IN", "India", "Indian", "#FF9933", "#138808", "#000080", "Namaste"],
  ["CN", "China", "Chinese", "#DE2910", "#FFDE00", "#8B0000", "你好"],
  ["PK", "Pakistan", "Pakistani", "#01411C", "#2E8B57", "#0b2e17", "Assalam-o-Alaikum"],
  ["EG", "Egypt", "Egyptian", "#CE1126", "#C09300", "#222222", "Ahlan"],
  ["DE", "Germany", "German", "#DD0000", "#FFCE00", "#222222", "Hallo"],
  ["FR", "France", "French", "#0055A4", "#EF4135", "#1B1B3A", "Bonjour"],
  ["IT", "Italy", "Italian", "#009246", "#CE2B37", "#14532d", "Ciao"],
  ["ES", "Spain", "Spanish", "#AA151B", "#F1BF00", "#5c0a0e", "Hola"],
  ["GB", "United Kingdom", "British", "#012169", "#C8102E", "#00183f", "Hello"],
  ["US", "United States", "American", "#B22234", "#3C3B6E", "#0A3161", "Howdy"],
  ["CA", "Canada", "Canadian", "#D80621", "#8a0000", "#333333", "Hello"],
  ["MX", "Mexico", "Mexican", "#006847", "#CE1126", "#3d2b1f", "Hola"],
  ["BR", "Brazil", "Brazilian", "#009C3B", "#E0B800", "#002776", "Olá"],
  ["AR", "Argentina", "Argentinian", "#3b86c8", "#E0A100", "#1d4e89", "Hola"],
  ["PE", "Peru", "Peruvian", "#D91023", "#7f0a15", "#333333", "Hola"],
  ["JP", "Japan", "Japanese", "#BC002D", "#444444", "#1a1a1a", "Konnichiwa"],
  ["KR", "South Korea", "Korean", "#CD2E3A", "#0047A0", "#111111", "Annyeong"],
  ["TH", "Thailand", "Thai", "#A51931", "#2D2A4A", "#1E3A8A", "Sawasdee"],
  ["VN", "Vietnam", "Vietnamese", "#DA251D", "#E0B000", "#7f1d1d", "Xin chào"],
  ["ID", "Indonesia", "Indonesian", "#CE1126", "#9b111e", "#444444", "Halo"],
  ["PH", "Philippines", "Filipino", "#0038A8", "#CE1126", "#B8860B", "Kumusta"],
  ["MY", "Malaysia", "Malaysian", "#010066", "#CC0001", "#B38F00", "Hai"],
  ["SG", "Singapore", "Singaporean", "#ED2939", "#8a1621", "#333333", "Hello"],
  ["BD", "Bangladesh", "Bangladeshi", "#006A4E", "#F42A41", "#00402e", "Salaam"],
  ["LK", "Sri Lanka", "Sri Lankan", "#8D153A", "#E0A000", "#00534E", "Ayubowan"],
  ["NP", "Nepal", "Nepali", "#DC143C", "#003893", "#7f0d22", "Namaste"],
  ["IR", "Iran", "Iranian", "#239F40", "#DA0000", "#0f5a22", "Salaam"],
  ["TR", "Turkey", "Turkish", "#E30A17", "#7f0a10", "#333333", "Merhaba"],
  ["SA", "Saudi Arabia", "Saudi", "#006C35", "#00391b", "#333333", "Marhaba"],
  ["AE", "UAE", "Emirati", "#00732F", "#FF0000", "#111111", "Marhaba"],
  ["LB", "Lebanon", "Lebanese", "#ED1C24", "#00A651", "#7a0c10", "Marhaba"],
  ["MA", "Morocco", "Moroccan", "#C1272D", "#006233", "#7a1519", "Marhaba"],
  ["NG", "Nigeria", "Nigerian", "#008751", "#004d2e", "#333333", "Sannu"],
  ["ET", "Ethiopia", "Ethiopian", "#078930", "#E0C000", "#DA121A", "Selam"],
  ["KE", "Kenya", "Kenyan", "#006600", "#BB0000", "#111111", "Jambo"],
  ["ZA", "South Africa", "South African", "#007749", "#E0A000", "#DE3831", "Sawubona"],
  ["GR", "Greece", "Greek", "#0D5EAF", "#08376b", "#333333", "Yassou"],
  ["NL", "Netherlands", "Dutch", "#AE1C28", "#21468B", "#FF6600", "Hoi"],
  ["BE", "Belgium", "Belgian", "#222222", "#E0C000", "#ED2939", "Hallo"],
  ["PL", "Poland", "Polish", "#DC143C", "#8c0d27", "#333333", "Cześć"],
  ["RU", "Russia", "Russian", "#0039A6", "#D52B1E", "#001f5c", "Privet"],
  ["UA", "Ukraine", "Ukrainian", "#0057B7", "#E0B800", "#003a7a", "Pryvit"],
  ["AU", "Australia", "Australian", "#00008B", "#E4002B", "#012169", "G'day"],
];

export type Theme = {
  code: string; country: string; flag: string; cuisine: string; greeting: string;
  primary: string; secondary: string; accent: string; motif: string[];
};

export const COUNTRIES = RAW.map(([code, country, cuisine]) => ({ code, country, cuisine })).sort((a, b) => a.country.localeCompare(b.country));
export const cuisineFor = (code: string) => RAW.find((r) => r[0] === code)?.[2] ?? "";

const MOTIFS: Record<string, string[]> = {
  IN: ["🪔", "🌶️", "🍛", "🪷", "🐘"], CN: ["🏮", "🥟", "🐉", "🥢", "🍜"],
  PK: ["🌙", "⭐", "🍢", "🕌", "🍚"], EG: ["🔺", "🐪", "🏺", "🥙", "☀️"],
};
const DEFAULT_MOTIF = ["🎉", "🍽️", "✨", "🧳", "🎲"];

export const flagEmoji = (code: string) =>
  /^[A-Z]{2}$/.test(code) ? String.fromCodePoint(...[...code].map((c) => 127397 + c.charCodeAt(0))) : "🌍";

export function themeFor(nationality: string): Theme {
  const code = nationality.toUpperCase();
  const r = RAW.find((x) => x[0] === code);
  return {
    code, country: r?.[1] ?? "the world", flag: flagEmoji(code), cuisine: r?.[2] ?? "",
    greeting: r?.[6] ?? "Hello", primary: r?.[3] ?? "#6D28D9", secondary: r?.[4] ?? "#F59E0B",
    accent: r?.[5] ?? "#1f1147", motif: MOTIFS[code] ?? DEFAULT_MOTIF,
  };
}
