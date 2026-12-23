export interface PreparedAttachment {
  fileName: string;
  mimeType: string;
  dataUrl: string;
  approxBytes: number;
}

/**
 * Comprime imagens no browser para JPEG compacto de forma a manter
 * os anexos privados dentro do plano gratuito Firebase Spark (sem Cloud Storage pago).
 */
export async function compressImageFile(
  file: File,
  maxWidth = 960,
  quality = 0.68,
  maxDataUrlChars = 240_000
): Promise<PreparedAttachment> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Selecione uma fotografia em formato JPG, PNG ou WebP.');
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Não foi possível ler o ficheiro selecionado.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Não foi possível processar a imagem.'));
    image.src = rawDataUrl;
  });

  const ratio = img.width > maxWidth ? maxWidth / img.width : 1;
  const targetWidth = Math.max(1, Math.round(img.width * ratio));
  const targetHeight = Math.max(1, Math.round(img.height * ratio));

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('O navegador não suporta compressão de imagens.');
  }
  ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

  let currentQuality = quality;
  let resultUrl = canvas.toDataURL('image/jpeg', currentQuality);

  while (resultUrl.length > maxDataUrlChars && currentQuality > 0.35) {
    currentQuality -= 0.1;
    resultUrl = canvas.toDataURL('image/jpeg', currentQuality);
  }

  if (resultUrl.length > maxDataUrlChars) {
    const smallCanvas = document.createElement('canvas');
    smallCanvas.width = Math.max(1, Math.round(targetWidth * 0.65));
    smallCanvas.height = Math.max(1, Math.round(targetHeight * 0.65));
    const smallCtx = smallCanvas.getContext('2d');
    if (smallCtx) {
      smallCtx.drawImage(img, 0, 0, smallCanvas.width, smallCanvas.height);
      resultUrl = smallCanvas.toDataURL('image/jpeg', 0.55);
    }
  }

  if (resultUrl.length > maxDataUrlChars) {
    throw new Error('A imagem é demasiado grande mesmo após compressão. Escolha uma foto mais leve.');
  }

  return {
    fileName: file.name.slice(0, 160),
    mimeType: 'image/jpeg',
    dataUrl: resultUrl,
    approxBytes: Math.round((resultUrl.length * 3) / 4),
  };
}

export function buildEquivalenceKey(parts: {
  brand: string;
  model: string;
  sizeOrCapacity?: string;
  referenceCode?: string;
}): string {
  const raw = [parts.brand, parts.model, parts.sizeOrCapacity || '', parts.referenceCode || '']
    .join('-')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 130);
  return raw.length >= 3 ? raw : `produto-${Date.now()}`;
}

export function makeEntityId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 9);
  return `${prefix}-${Date.now()}-${rand}`;
}

export function thirtyDaysFromNow(): Date {
  return new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
}
