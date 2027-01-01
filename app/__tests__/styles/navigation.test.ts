import { makeNavigationStyles, makeTabBarScale } from "../../styles/navigation";
import { darkColors } from "../../theme/colors";

describe("makeNavigationStyles().sceneContainer.backgroundColor", () => {
  it("uses the theme's background color when no background is active", () => {
    expect(makeNavigationStyles(darkColors, false).sceneContainer.backgroundColor).toBe(darkColors.background);
  });

  it("becomes transparent when a background is active, so BackgroundLayer shows through", () => {
    expect(makeNavigationStyles(darkColors, true).sceneContainer.backgroundColor).toBe("transparent");
  });
});

describe("makeTabBarScale", () => {
  it("leaves the bar alone at normal size", () => {
    expect(makeTabBarScale(1, 24)).toEqual({ bar: {}, label: {} });
  });

  it("grows label and bar together, and stops where the longest label still fits", () => {
    expect(makeTabBarScale(1.3, 24)).toEqual({ bar: { height: 77 }, label: { fontSize: 13 } });
    expect(makeTabBarScale(2, 0)).toEqual({ bar: { height: 57 }, label: { fontSize: 16 } });
  });
});
