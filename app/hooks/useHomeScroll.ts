import { useEffect, useRef } from "react";
import { type LayoutChangeEvent, type NativeScrollEvent, type NativeSyntheticEvent, type ScrollView } from "react-native";

type ScrollEvent = NativeSyntheticEvent<NativeScrollEvent>;

/**
 * Keeps what is in view when a tablet is turned: upright the whole page scrolls, in landscape the form and the
 * downloads scroll on their own.
 */
export function useHomeScroll(isWide: boolean) {
  const page = useRef<ScrollView>(null);
  const form = useRef<ScrollView>(null);
  const downloads = useRef<ScrollView>(null);
  const offsets = useRef({ page: 0, form: 0, downloads: 0 });
  /** Where the downloads begin on the upright page. */
  const downloadsTop = useRef(0);
  /** How far the downloads were scrolled in landscape, until the upright page has its layout. */
  const pending = useRef<number | null>(null);
  const wasWide = useRef(isWide);

  useEffect(() => {
    if (wasWide.current === isWide) return;
    wasWide.current = isWide;
    const { page: pageY, form: formY, downloads: downloadsY } = offsets.current;
    if (isWide) {
      const intoDownloads = pageY - downloadsTop.current;
      form.current?.scrollTo({ y: intoDownloads > 0 ? 0 : pageY, animated: false });
      downloads.current?.scrollTo({ y: Math.max(0, intoDownloads), animated: false });
    } else if (downloadsY > 0) {
      pending.current = downloadsY;
    } else {
      page.current?.scrollTo({ y: formY, animated: false });
    }
  }, [isWide]);

  const follow = (name: keyof typeof offsets.current) => ({ nativeEvent }: ScrollEvent) => {
    offsets.current[name] = nativeEvent.contentOffset.y;
  };

  return {
    page: { ref: page, onScroll: follow("page"), scrollEventThrottle: 100 },
    form: { ref: form, onScroll: follow("form"), scrollEventThrottle: 100 },
    downloads: {
      ref: downloads,
      onScroll: follow("downloads"),
      scrollEventThrottle: 100,
      onLayout: ({ nativeEvent }: LayoutChangeEvent) => {
        if (wasWide.current) return;
        downloadsTop.current = nativeEvent.layout.y;
        if (pending.current === null) return;
        page.current?.scrollTo({ y: downloadsTop.current + pending.current, animated: false });
        pending.current = null;
      },
    },
  };
}
