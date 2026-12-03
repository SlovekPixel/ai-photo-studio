export const readLogoPhotoSize = async (file: File, signal: AbortSignal) => {
  signal.throwIfAborted();
  const image = new Image();
  const url = URL.createObjectURL(file);
  const abort = () => image.removeAttribute('src');
  signal.addEventListener('abort', abort, { once: true });

  try {
    image.src = url;
    await image.decode();
    return { width: image.naturalWidth, height: image.naturalHeight };
  } finally {
    signal.removeEventListener('abort', abort);
    URL.revokeObjectURL(url);
  }
};
