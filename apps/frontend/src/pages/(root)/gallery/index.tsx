import { useAuthStore } from '~/pages/(auth)/_store';
import { GalleryPage } from './_page';

/** Библиотека: наборы фото, общие для всех вошедших. */
const GalleryRoute = () => {
  const userId = useAuthStore((state) => state.user?.id);

  return userId ? <GalleryPage key={userId} userId={userId} /> : null;
};

export default GalleryRoute;
