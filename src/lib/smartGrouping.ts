/**
 * Deterministic smart grouping and equivalence engine for "Produtos procurados"
 * (Angolan Portuguese). Never mixes distinct specs (e.g. 64GB vs 128GB, 125cc vs 150cc).
 */

const STOP_WORDS = new Set([
  'de', 'da', 'do', 'das', 'dos', 'com', 'para', 'por', 'em', 'na', 'no', 'nas', 'nos',
  'um', 'uma', 'uns', 'umas', 'o', 'a', 'os', 'as', 'e', 'ou', 'que', 'novo', 'nova',
  'original', 'barato', 'preco', 'precos', 'comprar', 'procurar', 'angola', 'luanda',
]);

const BRAND_ALIASES: Record<string, string> = {
  samsung: 'Samsung',
  galaxy: 'Samsung',
  iphone: 'Apple',
  apple: 'Apple',
  redmi: 'Xiaomi',
  xiaomi: 'Xiaomi',
  poco: 'Xiaomi',
  tecno: 'Tecno',
  infinix: 'Infinix',
  itel: 'Itel',
  hp: 'HP',
  dell: 'Dell',
  lenovo: 'Lenovo',
  lg: 'LG',
  sony: 'Sony',
  hisense: 'Hisense',
  tcl: 'TCL',
  honda: 'Honda',
  yamaha: 'Yamaha',
  suzuki: 'Suzuki',
  bajaj: 'Bajaj',
  tvs: 'TVS',
  haojue: 'Haojue',
  boxer: 'Bajaj',
  midea: 'Midea',
  bosch: 'Bosch',
  toyota: 'Toyota',
};

const BRAND_IMPLIED_SERIES: Record<string, string> = {
  galaxy: 'galaxy',
  iphone: 'iphone',
  redmi: 'redmi',
  poco: 'poco',
};

function stripAccents(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

function normalizeUnits(text: string): string {
  return text
    .replace(/(\d+)\s*(gigas?|gbyte|gb)\b/gi, '$1gb')
    .replace(/(\d+)\s*(teras?|tb)\b/gi, '$1tb')
    .replace(/(\d+)\s*(megas?|mb)\b/gi, '$1mb')
    .replace(/(\d+)\s*(quilos?|kilos?|kgs?)\b/gi, '$1kg')
    .replace(/(\d+)\s*(gramas?|grs?|g)\b/gi, '$1g')
    .replace(/(\d+)\s*(litros?|lts?|l)\b/gi, '$1l')
    .replace(/(\d+)\s*(ml|mililitros?)\b/gi, '$1ml')
    .replace(/(\d+)\s*(cc|cilindradas?)\b/gi, '$1cc')
    .replace(/(\d+)\s*(btus?)\b/gi, '$1btu')
    .replace(/(\d+)\s*(watts?|w)\b/gi, '$1w')
    .replace(/(\d+)\s*(volts?|v)\b/gi, '$1v')
    .replace(/(\d+)\s*(pol(?:egadas?)?|"|''|inch)\b/gi, '$1pol');
}

function safeSlug(raw: string, maxLen = 120): string {
  return stripAccents(raw)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, maxLen);
}

function hashShort(str: string): string {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

export interface ParsedSearchQuery {
  groupKey: string;
  soughtId: string;
  displayName: string;
  brand?: string;
  model?: string;
  sizeOrCapacity?: string;
  characteristics?: string;
  categoryId?: string;
  province?: string;
  municipality?: string;
  tokens: string[];
}

export function detectCategoryFromQuery(normalizedText: string): string | undefined {
  if (
    /\b(samsung|galaxy|iphone|apple|xiaomi|redmi|poco|tecno|infinix|itel|telemovel|smartphone|celular|portatil|laptop|tablet|tv|televisor|colunas|auscultadores|carregador|\d+gb|\d+tb|\d+pol)\b/.test(
      normalizedText
    )
  ) {
    return 'eletronica';
  }
  if (
    /\b(arroz|oleo|fuba|farinha|acucar|feijao|massa|leite|agua|sumo|cerveja|cesta|azeite|sal|sabao|\d+kg|\d+l|\d+ml)\b/.test(
      normalizedText
    )
  ) {
    return 'alimentacao';
  }
  if (
    /\b(motorizada|moto|motor|honda|yamaha|bajaj|tvs|haojue|boxer|suzuki|pneu|travoes|travao|embraiagem|corrente|vela|cg\s*\d+|\d+cc)\b/.test(
      normalizedText
    )
  ) {
    return 'motorizadas-pecas';
  }
  if (
    /\b(frigorifico|congelador|arca|fogao|forno|microondas|micro-ondas|ar condicionado|ac|gerador|maquina de lavar|ventoinha|ferro|liquidificador|\d+btu|\d+w|\d+v)\b/.test(
      normalizedText
    )
  ) {
    return 'eletrodomesticos';
  }
  return undefined;
}

const SPEC_TOKEN_REGEX = /^\d+(gb|tb|mb|kg|g|l|ml|cc|btu|w|v|pol)$/;

/**
 * Parses a free-text product search query into a normalized equivalence signature.
 * Examples that produce the exact same groupKey:
 * - "Samsung Galaxy A15 128 GB"
 * - "Galaxy A15 de 128GB"
 * - "Samsung A15 128 gigas"
 * Examples that NEVER merge:
 * - "Samsung Galaxy A15 128 GB" vs "Samsung Galaxy A15 256 GB"
 * - "Motor 125cc" vs "Motor 150cc"
 */
export function parseSearchForGrouping(params: {
  query: string;
  categoryId?: string;
  province?: string;
  municipality?: string;
}): ParsedSearchQuery {
  const cleanedDisplay = params.query.trim().replace(/\s+/g, ' ').slice(0, 160);
  const normalized = normalizeUnits(stripAccents(cleanedDisplay))
    .replace(/[^a-z0-9\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const rawTokens = normalized.split(' ').filter((t) => t.length > 0 && !STOP_WORDS.has(t));

  let detectedBrand: string | undefined;
  const specTokens: string[] = [];
  const coreTokens: string[] = [];
  const seen = new Set<string>();

  for (const tok of rawTokens) {
    if (SPEC_TOKEN_REGEX.test(tok)) {
      if (!seen.has(tok)) {
        specTokens.push(tok);
        seen.add(tok);
      }
      continue;
    }

    if (!detectedBrand && BRAND_ALIASES[tok]) {
      detectedBrand = BRAND_ALIASES[tok];
    }

    // Ignore redundant implied series tokens like "galaxy" when brand is Samsung
    // so "Samsung A15 128GB" matches "Galaxy A15 128GB" and "Samsung Galaxy A15 128GB".
    if (BRAND_IMPLIED_SERIES[tok]) {
      if (!detectedBrand) {
        detectedBrand = BRAND_ALIASES[tok];
      }
      continue;
    }

    if (detectedBrand && tok === detectedBrand.toLowerCase()) {
      continue;
    }

    if (!seen.has(tok)) {
      coreTokens.push(tok);
      seen.add(tok);
    }
  }

  specTokens.sort();
  coreTokens.sort();

  const keyParts: string[] = [];
  if (detectedBrand) keyParts.push(safeSlug(detectedBrand, 32));
  keyParts.push(...coreTokens);
  keyParts.push(...specTokens);

  const rawKey = keyParts.filter(Boolean).join('-') || safeSlug(cleanedDisplay, 80) || 'produto';
  const groupKey = rawKey.slice(0, 120).replace(/-+$/, '') || 'produto';

  const provNorm =
    params.province && params.province !== 'all' ? params.province.trim() : '';
  const munNorm =
    params.municipality && params.municipality !== 'all' ? params.municipality.trim() : '';
  const locSlug = safeSlug(`${provNorm}-${munNorm}` || 'angola', 40) || 'angola';
  const soughtId = `sp_${hashShort(`${groupKey}__${locSlug}`)}_${groupKey.slice(0, 42)}`;

  const modelGuess = coreTokens.length > 0 ? coreTokens.map((t) => t.toUpperCase()).join(' ') : undefined;
  const sizeGuess = specTokens.length > 0 ? specTokens.join(' ').toUpperCase() : undefined;
  const detectedCat =
    params.categoryId && params.categoryId !== 'all'
      ? params.categoryId
      : detectCategoryFromQuery(normalized);

  return {
    groupKey,
    soughtId,
    displayName: cleanedDisplay,
    brand: detectedBrand,
    model: modelGuess,
    sizeOrCapacity: sizeGuess,
    characteristics: specTokens.length > 0 ? specTokens.join(', ').toUpperCase() : undefined,
    categoryId: detectedCat,
    province: provNorm || undefined,
    municipality: munNorm || undefined,
    tokens: [...(detectedBrand ? [detectedBrand.toLowerCase()] : []), ...coreTokens, ...specTokens],
  };
}

/**
 * Checks whether a newly published, AVAILABLE product satisfies a SoughtProduct entry.
 * Strict on numeric specs (128gb != 256gb, 25kg != 5kg, 125cc != 150cc).
 */
export function doesProductMatchSought(
  sought: {
    groupKey: string;
    displayName: string;
    brand?: string;
    sizeOrCapacity?: string;
    province?: string;
    municipality?: string;
  },
  product: {
    name: string;
    brand: string;
    model: string;
    sizeOrCapacity?: string;
    referenceCode?: string;
    province?: string;
    municipality?: string;
  }
): boolean {
  // Location compatibility: if sought specifies a province/municipality, product must match it
  if (sought.province && product.province && sought.province.toLowerCase() !== product.province.toLowerCase()) {
    return false;
  }
  if (
    sought.municipality &&
    product.municipality &&
    sought.municipality.toLowerCase() !== product.municipality.toLowerCase()
  ) {
    return false;
  }

  const parsedProduct = parseSearchForGrouping({
    query: `${product.brand} ${product.model} ${product.sizeOrCapacity || ''} ${product.referenceCode || ''}`,
  });
  const parsedSought = parseSearchForGrouping({ query: sought.displayName });

  // Fast exact groupKey match
  if (sought.groupKey === parsedProduct.groupKey) {
    return true;
  }

  // Extract strict unit tokens from both sides; if sought requires specific capacity/size, product must carry it
  const soughtSpecs = parsedSought.tokens.filter((t) => SPEC_TOKEN_REGEX.test(t));
  const prodSpecs = parsedProduct.tokens.filter((t) => SPEC_TOKEN_REGEX.test(t));
  if (soughtSpecs.length > 0 && !soughtSpecs.every((s) => prodSpecs.includes(s))) {
    return false;
  }

  // Also check core token overlap (>= 75% of sought tokens present in product tokens)
  const fullProdText = normalizeUnits(
    stripAccents(`${product.name} ${product.brand} ${product.model} ${product.sizeOrCapacity || ''} ${product.referenceCode || ''}`)
  );
  const fullProdParsed = parseSearchForGrouping({ query: fullProdText });
  const prodSet = new Set(fullProdParsed.tokens);

  if (parsedSought.tokens.length === 0) return false;
  let hits = 0;
  for (const tok of parsedSought.tokens) {
    if (prodSet.has(tok)) hits++;
  }
  return hits / parsedSought.tokens.length >= 0.75;
}
