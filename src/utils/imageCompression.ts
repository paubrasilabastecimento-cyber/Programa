const MAX_DATA_URL_LENGTH = 340_000;
const PHOTO_DATA_URL_REGEX =
  /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/;

function loadImageFromFile(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Não foi possível ler a imagem selecionada.'));
    };
    img.src = objectUrl;
  });
}

function renderCompressedDataUrl(
  img: HTMLImageElement,
  maxDimension: number,
  quality: number,
): string {
  const naturalWidth = img.naturalWidth || img.width || 1;
  const naturalHeight = img.naturalHeight || img.height || 1;
  const scale = Math.min(1, maxDimension / Math.max(naturalWidth, naturalHeight));
  const targetWidth = Math.max(1, Math.round(naturalWidth * scale));
  const targetHeight = Math.max(1, Math.round(naturalHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Navegador sem suporte para processamento de imagem.');
  }

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, targetWidth, targetHeight);
  ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

  return canvas.toDataURL('image/jpeg', quality);
}

export async function compressImageToDataUrl(file: File): Promise<string> {
  const img = await loadImageFromFile(file);

  const attempts: Array<{maxDim: number; quality: number}> = [
    {maxDim: 960, quality: 0.72},
    {maxDim: 960, quality: 0.56},
    {maxDim: 760, quality: 0.55},
    {maxDim: 600, quality: 0.48},
  ];

  for (const {maxDim, quality} of attempts) {
    const dataUrl = renderCompressedDataUrl(img, maxDim, quality);
    if (
      dataUrl.length <= MAX_DATA_URL_LENGTH &&
      PHOTO_DATA_URL_REGEX.test(dataUrl)
    ) {
      return dataUrl;
    }
  }

  throw new Error(
    'A imagem excede o limite permitido mesmo após compressão. Tente outra foto.',
  );
}
