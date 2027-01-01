import { useRef } from "react";
import { ScrollView, type ScrollViewProps } from "react-native";

export type KeptView = "list" | "advanced";

/** A scroll view that comes back where it was left; `offsets` outlives it. Without a `view` it starts at the top. */
export function KeptScrollView({ view, offsets, ...props }: ScrollViewProps & { view?: KeptView; offsets: Record<KeptView, number> }) {
  const scroll = useRef<ScrollView>(null);
  const pending = useRef(view ? offsets[view] : 0);
  return (
    <ScrollView
      {...props}
      ref={scroll}
      scrollEventThrottle={16}
      onScroll={(event) => {
        if (view) offsets[view] = event.nativeEvent.contentOffset.y;
      }}
      // Only once the content has its size is there something to scroll to.
      onContentSizeChange={() => {
        if (pending.current > 0) scroll.current?.scrollTo({ y: pending.current, animated: false });
        pending.current = 0;
      }}
    />
  );
}
