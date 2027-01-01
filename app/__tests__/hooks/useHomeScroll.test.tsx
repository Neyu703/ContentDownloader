import { act, renderHook } from "@testing-library/react-native";
import { useHomeScroll } from "../../hooks/useHomeScroll";

async function setUp(isWide: boolean) {
  const { result, rerender } = await renderHook(({ wide }: { wide: boolean }) => useHomeScroll(wide), { initialProps: { wide: isWide } });
  const parts = { page: { scrollTo: jest.fn() }, form: { scrollTo: jest.fn() }, downloads: { scrollTo: jest.fn() } };
  for (const name of ["page", "form", "downloads"] as const) result.current[name].ref.current = parts[name] as never;
  return {
    parts,
    turn: (wide: boolean) => rerender({ wide }),
    scroll: (name: keyof typeof parts, y: number) => act(() => result.current[name].onScroll({ nativeEvent: { contentOffset: { y } } } as never)),
    layOutDownloads: (y: number) => act(() => result.current.downloads.onLayout({ nativeEvent: { layout: { y } } } as never)),
  };
}
const to = (y: number) => ({ y, animated: false });

it("keeps the form in view when turned to landscape", async () => {
  const { parts, turn, scroll, layOutDownloads } = await setUp(false);
  await layOutDownloads(500);
  await scroll("page", 120);
  await turn(true);
  expect(parts.form.scrollTo).toHaveBeenCalledWith(to(120));
  expect(parts.downloads.scrollTo).toHaveBeenCalledWith(to(0));
});

it("keeps the downloads in view when turned to landscape", async () => {
  const { parts, turn, scroll, layOutDownloads } = await setUp(false);
  await layOutDownloads(500);
  await scroll("page", 800);
  await turn(true);
  expect(parts.form.scrollTo).toHaveBeenCalledWith(to(0));
  expect(parts.downloads.scrollTo).toHaveBeenCalledWith(to(300));
});

it("goes back to the downloads once the upright page has its layout", async () => {
  const { parts, turn, scroll, layOutDownloads } = await setUp(true);
  await layOutDownloads(0);
  await scroll("downloads", 200);
  await turn(false);
  expect(parts.page.scrollTo).not.toHaveBeenCalled();
  await layOutDownloads(500);
  expect(parts.page.scrollTo).toHaveBeenCalledWith(to(700));
  await layOutDownloads(600);
  expect(parts.page.scrollTo).toHaveBeenCalledTimes(1);
});

it("goes back to the form if the downloads were at their start", async () => {
  const { parts, turn, scroll } = await setUp(true);
  await scroll("form", 90);
  await turn(false);
  expect(parts.page.scrollTo).toHaveBeenCalledWith(to(90));
});
