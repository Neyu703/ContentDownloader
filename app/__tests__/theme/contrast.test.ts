import { contrast, mix, withContrast } from "../../theme/contrast";

describe("mix", () => {
  it("blends channel by channel and accepts short hex", () => {
    expect(mix("#000", "#ffffff", 0.5)).toBe("#808080");
    expect(mix("#0a0b0c", "#ffffff", 0)).toBe("#0a0b0c");
  });
});

describe("contrast", () => {
  it("is 21 for black on white in either order and 1 for equal colours", () => {
    expect(contrast("#000000", "#ffffff")).toBeCloseTo(21);
    expect(contrast("#ffffff", "#000000")).toBeCloseTo(21);
    expect(contrast("#123456", "#123456")).toBe(1);
  });
});

describe("withContrast", () => {
  it("leaves a colour alone that already reaches the ratio", () => {
    expect(withContrast("#000000", ["#ffffff"], 4.5, "#ffffff")).toBe("#000000");
  });

  it("moves a weak colour until it reaches the ratio against every ground", () => {
    const result = withContrast("#999999", ["#ffffff", "#eeeeee"], 4.5, "#000000");
    expect(contrast(result, "#eeeeee")).toBeGreaterThanOrEqual(4.5);
    expect(result).not.toBe("#000000");
  });

  it("ends at the target colour when the ratio cannot be reached", () => {
    expect(withContrast("#777777", ["#808080"], 21, "#000000")).toBe("#000000");
  });
});
