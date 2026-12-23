export const ID_PATTERN = /^[a-zA-Z0-9_-]+$/;
export const EQUIVALENCE_PATTERN = /^[a-z0-9_-]+$/;

export const BLUEPRINT_LIMITS = {
  userDisplayNameMin: 1,
  userDisplayNameMax: 100,
  userPhoneMax: 32,
  provinceMax: 64,
  municipalityMax: 64,
  favoriteNoteMax: 240,
  searchTermMin: 1,
  searchTermMax: 120,
  requestTitleMin: 2,
  requestTitleMax: 140,
  requestBrandMax: 80,
  requestModelMax: 80,
  requestDetailsMax: 400,
} as const;

export function sanitizeText(value: string, maxLength: number): string {
  return value.trim().slice(0, maxLength);
}

export function isValidFirestoreId(value: string): boolean {
  return value.length >= 1 && value.length <= 128 && ID_PATTERN.test(value);
}

export function validateProfileInput(input: {
  displayName: string;
  phone?: string;
  province?: string;
  municipality?: string;
}): string | null {
  const name = input.displayName.trim();
  if (name.length < BLUEPRINT_LIMITS.userDisplayNameMin) {
    return 'Indique o seu nome.';
  }
  if (name.length > BLUEPRINT_LIMITS.userDisplayNameMax) {
    return `O nome não pode exceder ${BLUEPRINT_LIMITS.userDisplayNameMax} caracteres.`;
  }
  if (input.phone && input.phone.trim().length > BLUEPRINT_LIMITS.userPhoneMax) {
    return 'O número de telefone é demasiado longo.';
  }
  if (input.province && input.province.trim().length > BLUEPRINT_LIMITS.provinceMax) {
    return 'A província selecionada é inválida.';
  }
  if (input.municipality && input.municipality.trim().length > BLUEPRINT_LIMITS.municipalityMax) {
    return 'O município selecionado é inválido.';
  }
  return null;
}

export function validateProductRequestInput(input: {
  title: string;
  categoryId: string;
  brand?: string;
  model?: string;
  details?: string;
}): string | null {
  const title = input.title.trim();
  if (title.length < BLUEPRINT_LIMITS.requestTitleMin) {
    return 'Indique o nome do produto pretendido.';
  }
  if (title.length > BLUEPRINT_LIMITS.requestTitleMax) {
    return `O nome não pode exceder ${BLUEPRINT_LIMITS.requestTitleMax} caracteres.`;
  }
  if (!input.categoryId.trim()) {
    return 'Selecione uma categoria.';
  }
  if (input.brand && input.brand.trim().length > BLUEPRINT_LIMITS.requestBrandMax) {
    return 'A marca excede o limite permitido.';
  }
  if (input.model && input.model.trim().length > BLUEPRINT_LIMITS.requestModelMax) {
    return 'O modelo excede o limite permitido.';
  }
  if (input.details && input.details.trim().length > BLUEPRINT_LIMITS.requestDetailsMax) {
    return 'Os detalhes excedem o limite permitido.';
  }
  return null;
}
