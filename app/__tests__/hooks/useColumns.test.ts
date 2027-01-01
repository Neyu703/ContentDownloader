import { renderHook } from "@testing-library/react-native";
import { useColumns } from "../../hooks/useColumns";

const entries = (ids: string, hidden = "") => Array.from(ids, (id) => ({ id, isVisible: !hidden.includes(id) }));
const names = (columns: { id: string }[][]) => columns.map((column) => column.map(({ id }) => id).join(""));

describe("useColumns", () => {
  it("deals the entries out in turn and keeps their order", async () => {
    const { result } = await renderHook(() => useColumns(entries("abcde"), 2));
    expect(names(result.current)).toEqual(["ace", "bd"]);
  });

  it("leaves every entry in its column and puts a new one where the fewest are", async () => {
    const { result, rerender } = await renderHook(({ list }: { list: ReturnType<typeof entries> }) => useColumns(list, 2), {
      initialProps: { list: entries("abcd") },
    });
    await rerender({ list: entries("nabcd", "bd") });
    expect(names(result.current)).toEqual(["ac", "nbd"]);
    await rerender({ list: entries("nac") });
    expect(names(result.current)).toEqual(["ac", "n"]);
  });

  it("deals out anew when the number of columns changes", async () => {
    const { result, rerender } = await renderHook(({ count }: { count: number }) => useColumns(entries("abc"), count), {
      initialProps: { count: 1 },
    });
    expect(names(result.current)).toEqual(["abc"]);
    await rerender({ count: 2 });
    expect(names(result.current)).toEqual(["ac", "b"]);
  });
});
