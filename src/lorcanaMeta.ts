export type RawDeck = { gameId: string | number | null; cards: string[] };
export type FetchDecksResult = {
  value: RawDeck[];
  message: string;
  errorCount: number;
};

const CARD_API_URL = "https://api.lorcana-api.com/cards/all";
const CARD_INDEX_TTL = 24 * 60 * 60 * 1000; // 24h

// Everything the graphics need about a card, keyed by its full display name
// ("Elsa - Trusted Sister") — the same string Carde puts on a deck entry.
export type CardInfo = {
  color: string;
  cost: number | null;
  type: string;
  image: string;
};
export type CardIndex = Record<string, CardInfo>;

// Card index, fetched from lorcana-api.com and cached in chrome.storage.local
// (24h TTL). Works from any extension context — the service worker warms it on
// startup, and the popup can fall back to calling it directly when the worker is
// asleep or running an older build. If the API is unavailable but a cache exists
// (even stale), it is reused.
// The storage key is versioned: the previous release cached a plain
// name -> color map under `cardInk`, and reading that back here would hand every
// caller strings where objects are expected.
// Bump whenever the rules that build the index change: a cache written by an older build is
// 24h of wrong answers otherwise, and the fix would look like it did nothing.
// 2: names normalised, and the standard printing kept over reprints and alternate art.
const CARD_INDEX_VERSION = 2;

export async function getCardIndex(): Promise<CardIndex> {
  const { cardIndex, cardIndexAt, cardIndexVersion } =
    await chrome.storage.local.get(["cardIndex", "cardIndexAt", "cardIndexVersion"]);
  const isCurrent = cardIndexVersion === CARD_INDEX_VERSION;
  const isFresh =
    isCurrent && cardIndex && cardIndexAt && Date.now() - cardIndexAt < CARD_INDEX_TTL;
  if (isFresh) return cardIndex;

  try {
    const index = await fetchCardIndex();
    await chrome.storage.local.set({
      cardIndex: index,
      cardIndexAt: Date.now(),
      cardIndexVersion: CARD_INDEX_VERSION,
    });
    return index;
  } catch (e) {
    // A stale cache still beats no cards at all — but only if this build wrote it.
    if (isCurrent && cardIndex) return cardIndex;
    throw e;
  }
}

// Kept so the meta extraction, which only ever wanted the colors, is untouched.
export async function getCardInk(): Promise<Record<string, string>> {
  const index = await getCardIndex();
  const map: Record<string, string> = {};
  for (const name of Object.keys(index)) {
    if (index[name].color) map[name] = index[name].color;
  }
  return map;
}

// Carde writes card names with a typographic apostrophe (U+2019), lorcana-api with the ASCII one:
// 212 cards carry an apostrophe and not one of them matches across the two. Both sides go through
// this, or a card like "Ursula's Shell Necklace" is silently dropped from the join.
export function normalizeCardName(name: string): string {
  return (name || "").replace(/[‘’]/g, "'").trim();
}

// A name can cover several printings: a reprint in a later set (Fabled is a whole set of them)
// and the Enchanted or Iconic treatments, which are alternate art. Keeping whichever came last in
// the response picked the wrong one for half of them, so the choice is made explicitly here —
// a normal rarity first, then the earliest set, which is the printing people recognise.
const SPECIAL_RARITIES = ["Enchanted", "Iconic"];
function isBetterPrinting(candidate: any, current: any): boolean {
  const candidateSpecial = SPECIAL_RARITIES.includes(candidate.Rarity);
  const currentSpecial = SPECIAL_RARITIES.includes(current.Rarity);
  if (candidateSpecial !== currentSpecial) return !candidateSpecial;
  const candidateSet = candidate.Set_Num ?? 99;
  const currentSet = current.Set_Num ?? 99;
  if (candidateSet !== currentSet) return candidateSet < currentSet;
  return (candidate.Card_Num ?? 999) < (current.Card_Num ?? 999);
}

async function fetchCardIndex(): Promise<CardIndex> {
  const response = await fetch(CARD_API_URL);
  if (!response.ok) {
    throw new Error(`lorcana-api error: ${response.status}`);
  }
  const cards = await response.json();
  const best: Record<string, any> = {};
  for (const card of cards) {
    if (!card.Name) continue;
    const key = normalizeCardName(card.Name);
    if (!best[key] || isBetterPrinting(card, best[key])) best[key] = card;
  }
  const index: CardIndex = {};
  for (const key of Object.keys(best)) {
    const card = best[key];
    index[key] = {
      color: card.Color ?? "",
      // A cost of 0 is a real value, so only a missing field becomes null.
      cost: typeof card.Cost === "number" ? card.Cost : null,
      type: card.Type ?? "",
      image: card.Image ?? "",
    };
  }
  return index;
}

// Christopher Robin - Hunny Sage is the only card in the pool that lets a deck hold cards outside
// its ink pair ("You can have other Hunny characters in your deck regardless of ink type"), so the
// six Hunny characters printed outside Amethyst/Sapphire say nothing about the deck's inks: count
// them and a genuine Amethyst/Sapphire list reads as four. Only when the enabler is actually in the
// deck, because an Amber deck may play Kanga inside its own pair and dropping her could cost it
// Amber entirely. The other ten Hunny cards are Amethyst or Sapphire — their ink *is* the pair —
// so they are not listed, the enabler itself included. A future set printing Hunny cards in
// another ink means adding them here.
const OFF_INK_ENABLER = "christopher robin - hunny sage";
const OFF_INK_CARDS = [
  "rabbit - hunny paladin", // Amber
  "kanga - hunny bard", // Amber
  "gopher - hunny cook", // Emerald
  "roo - hunny rogue", // Emerald
  "tigger - hunny barbarian", // Ruby
  "owl - hunny ranger", // Steel
];

// Lowercased names whose ink must not count towards this deck's pair.
function getOffInkNames(cardNames: string[]): Set<string> {
  const names = cardNames.map((name) => normalizeCardName(name).toLowerCase());
  if (!names.includes(OFF_INK_ENABLER)) return new Set();
  return new Set(OFF_INK_CARDS);
}

// Lorcana archetype = unique inks (colors) across the cards that constrain the pair, sorted, joined
// with "/". Kept in step with `deckInks` in PurpleFox's StreamDecklist, which has to reach the same
// answer from the pasted TSV.
export function getLorcanaArchetype(
  cardNames: string[],
  map: Record<string, string>
): string {
  const offInk = getOffInkNames(cardNames);
  const counted = cardNames.filter(
    (name) => !offInk.has(normalizeCardName(name).toLowerCase())
  );
  return [
    ...new Set(
      // Normalised on the way in: the map is keyed that way, and Carde's apostrophes are not
      // lorcana-api's. Those cards used to fall through here too, which could cost an ink.
      counted.map((name) => map[normalizeCardName(name)]?.split(", ")).flat()
    ),
  ]
    .filter(Boolean)
    .sort()
    .join("/");
}

// Raw decks -> TSV `gameId\tarchetype` (one player per line).
export function buildMetaTsv(
  decks: RawDeck[],
  map: Record<string, string>
): string {
  return decks
    .filter((d) => d.gameId)
    .map((d) => `${d.gameId}\t${getLorcanaArchetype(d.cards || [], map)}`)
    .join("\n");
}

export type DeckCard = { name: string; quantity: number };
export type DeckPlayer = { id: string | number; name: string; deckId: string | number };

const DECKLIST_HEADER = ["Quantity", "Name", "Cost", "Type", "Color", "Image", "IgnoreInk"].join(
  "\t"
);

// Deck -> TSV, one line per distinct card. Cost, Type, Color and Image all come from
// lorcana-api (Carde serves no card art of its own), joined on the display name. They are
// written out rather than left for PurpleFox to look up, because the index is already
// cached here: emitting it costs nothing and saves the app a request per card on paste.
// Blanks are fine — PurpleFox resolves any missing cell from the name, which is also what
// makes a line typed by hand in a sheet work.
// The order is Carde's: PurpleFox sorts, since it has to sort hand-edited rows anyway.
// `IgnoreInk` is the one column the index has no say in: it depends on the deck, not on the card
// (the same Kanga counts in an Amber deck and not in a Hunny one), so it is written on every line,
// blank cells included. It is also the way out when a set prints an off-ink card this build does
// not know about — flip it to TRUE in the sheet and the hexagons are right again without shipping
// anything. Written as a word so a sheet shows it as TRUE/FALSE rather than as a bare 1.
export function buildDecklistTsv(cards: DeckCard[], index: CardIndex): string {
  const offInk = getOffInkNames(cards.map((card) => card.name));
  const rows = cards.map((card) => {
    const name = normalizeCardName(card.name);
    const info = index[name];
    return [
      card.quantity,
      card.name,
      info?.cost ?? "",
      info?.type ?? "",
      info?.color ?? "",
      info?.image ?? "",
      offInk.has(name.toLowerCase()) ? "TRUE" : "FALSE",
    ].join("\t");
  });
  return [DECKLIST_HEADER, ...rows].join("\n");
}

// Injected into the carde.io page: the registered players of the current event and the id of
// the deck each one submitted, so the popup can offer a picker. One request — the deck itself
// is only fetched once a player is picked, which is what keeps this off the minute-long path
// the meta extraction takes.
// IMPORTANT: self-contained — must not reference any module variable.
export async function fetchCardeRegistrations(token: string) {
  const [, eventId] = window.location.pathname.match(/\/events\/(\d+)/) || [];
  if (!eventId) {
    return { value: null, message: "Open an event page on Carde first", errorCount: 1 };
  }

  const url = `https://api.admin.carde.io/api/v2/organize/events/${eventId}/registrations-slim?avoid_cache=true&page=1&include_deaths=true&page_size=5000`;
  const response = await fetch(url, {
    method: "GET",
    headers: { Authorization: `Token ${token}` },
    credentials: "include",
  });
  if (!response.ok) {
    return {
      value: null,
      message: `Error fetching registrations: ${response.statusText}`,
      errorCount: 1,
    };
  }
  const { results: registrations } = await response.json();
  const active = (registrations || []).filter(
    (r: any) =>
      r.registration_status === "COMPLETE" || r.registration_status === "ELIMINATED"
  );

  const players = active
    .map((r: any) => ({
      id: r.user?.id,
      name: r.user?.last_first,
      deckId: r.deck_submission?.deck_id ?? r.deck_id ?? r.deck?.id ?? null,
    }))
    .filter((p: any) => p.id && p.deckId)
    .sort((a: any, b: any) => String(a.name).localeCompare(String(b.name)));

  if (players.length === 0) {
    // Diagnostic: surface the actual object shape rather than an empty picker.
    const sampleKeys = active[0] ? Object.keys(active[0]).join(", ") : "none";
    return {
      value: null,
      message: `No submitted deck found. Registration keys: ${sampleKeys}`,
      errorCount: 1,
    };
  }

  const withoutDeck = active.length - players.length;
  return {
    value: { players },
    message: withoutDeck
      ? `${players.length} players, ${withoutDeck} without a decklist`
      : `${players.length} players`,
    errorCount: 0,
  };
}

// Injected into the carde.io page: the cards of one deck, as [{ name, quantity }].
// IMPORTANT: self-contained — must not reference any module variable.
export async function fetchCardeDeck(token: string, deckId: string | number) {
  const url = `https://api.admin.carde.io/api/v2/organize/decks/printing/?deck_ids=${deckId}`;
  const response = await fetch(encodeURI(url), {
    method: "GET",
    headers: { Authorization: `Token ${token}` },
    credentials: "include",
  });
  if (!response.ok) {
    return { value: null, message: `Error fetching deck: ${response.statusText}`, errorCount: 1 };
  }
  const data = await response.json();
  const deck = (data.decks || [])[0];
  if (!deck) {
    return { value: null, message: "Carde returned no deck for this player", errorCount: 1 };
  }

  // Which section holds the main deck is not documented, and a Lorcana deck has no sideboard,
  // so the biggest one is it. Guessing sections[0] would silently export a 2-card side section.
  const sections = deck.sections || [];
  const section = sections.reduce(
    (biggest: any, current: any) =>
      (current?.cards?.length || 0) > (biggest?.cards?.length || 0) ? current : biggest,
    sections[0]
  );
  const entries = section?.cards || [];
  if (entries.length === 0) {
    return { value: null, message: "That deck came back empty", errorCount: 1 };
  }

  // Carde's field for the number of copies is not documented either. Probe the plausible names
  // on a real entry; if none of them is a number, the list repeats an entry per copy instead,
  // and counting duplicates gives the same answer. Same approach as the score in the history.
  const QUANTITY_FIELDS = ["quantity", "count", "qty", "amount", "number", "card_count"];
  const quantityField = QUANTITY_FIELDS.find((field) =>
    entries.some((entry: any) => typeof entry?.[field] === "number")
  );

  const cards: any[] = [];
  const indexByName: Record<string, number> = {};
  entries.forEach((entry: any) => {
    const name = entry?.card?.display_name;
    if (!name) return;
    const quantity = quantityField ? entry[quantityField] || 1 : 1;
    // Merge either way: a repeated entry adds up, and a card split across two lines of the same
    // section would otherwise render as two tiles.
    if (indexByName[name] === undefined) {
      indexByName[name] = cards.length;
      cards.push({ name, quantity });
    } else {
      cards[indexByName[name]].quantity += quantity;
    }
  });

  if (cards.length === 0) {
    const sampleKeys = entries[0] ? Object.keys(entries[0]).join(", ") : "none";
    return {
      value: null,
      message: `No card name found. Entry keys: ${sampleKeys}`,
      errorCount: 1,
    };
  }

  const total = cards.reduce((sum, card) => sum + card.quantity, 0);
  return {
    value: { cards },
    // The total is the tell that the quantity probe worked: a Lorcana deck is 60 cards, so 20
    // here means the copies were read as 1 each.
    message: `${total} cards, ${cards.length} different${quantityField ? "" : " (counted duplicates)"}`,
    errorCount: 0,
  };
}

// Injected into the carde.io page (via chrome.scripting.executeScript): for the
// current event, fetches the deck list (deck_ids via registrations-slim) then their
// cards (decks/printing, paginated by 50). Returns raw [{ gameId, cards }].
// IMPORTANT: self-contained — must not reference any module variable (it is
// serialized and executed in the page context).
export async function fetchLorcanaDecksCarde(
  token: string
): Promise<FetchDecksResult> {
  const [, eventId] = window.location.pathname.match(/\/events\/(\d+)/) || [];

  // 1. Registrations -> deck_ids
  const regUrl = `https://api.admin.carde.io/api/v2/organize/events/${eventId}/registrations-slim?avoid_cache=true&page=1&include_deaths=true&page_size=5000`;
  const regResponse = await fetch(regUrl, {
    method: "GET",
    headers: {
      Authorization: `Token ${token}`,
    },
    credentials: "include",
  });
  if (!regResponse.ok) {
    return {
      value: [],
      message: `Error fetching registrations: ${regResponse.statusText}`,
      errorCount: 1,
    };
  }
  const { results: registrations } = await regResponse.json();
  const active = registrations.filter(
    (r: any) =>
      r.registration_status === "COMPLETE" ||
      r.registration_status === "ELIMINATED"
  );
  const deckIds = active
    .map((r: any) => r.deck_submission?.deck_id ?? r.deck_id ?? r.deck?.id ?? null)
    .filter(Boolean);

  if (deckIds.length === 0) {
    // Diagnostic: no deck_id found -> surface the actual object shape
    const sampleKeys = active[0] ? Object.keys(active[0]).join(", ") : "none";
    return {
      value: [],
      message: `No deck_id found. Registration keys: ${sampleKeys}`,
      errorCount: 1,
    };
  }

  // 2. decks/printing paginated by 50 -> cards per player
  const DECK_PER_PAGE = 50;
  let result: RawDeck[] = [];
  for (let page = 0; page * DECK_PER_PAGE < deckIds.length; page++) {
    const ids = deckIds
      .slice(page * DECK_PER_PAGE, (page + 1) * DECK_PER_PAGE)
      .join(",");
    const url = encodeURI(
      `https://api.admin.carde.io/api/v2/organize/decks/printing/?deck_ids=${ids}`
    );
    const response = await fetch(url, {
      method: "GET",
      headers: {
        Authorization: `Token ${token}`,
      },
      credentials: "include",
    });
    if (!response.ok) {
      return {
        value: [],
        message: `Error fetching decks: ${response.statusText}`,
        errorCount: 1,
      };
    }
    const data = await response.json();
    result = result.concat(
      (data.decks || []).map((d: any) => ({
        gameId: d.user?.id,
        cards: (d.sections?.[0]?.cards || []).map(
          (c: any) => c.card?.display_name
        ),
      }))
    );
  }

  return { value: result, message: "", errorCount: 0 };
}
