import { darkColors } from "../theme/colors";
import { makeStyles } from "../styles";
import { makeFormStyles } from "../styles/form";
import { makeJobCardStyles } from "../styles/jobCard";

describe("makeFormStyles default scale", () => {
  it("defaults to scale=1 when omitted", () => {
    expect(makeFormStyles(darkColors).linkInput.fontSize).toBe(16);
  });
});

describe("makeJobCardStyles default scale", () => {
  it("defaults to scale=1 when omitted", () => {
    expect(makeJobCardStyles(darkColors).jobTitle.fontSize).toBe(15);
  });
});

describe("makeStyles().home", () => {
  function homeOnPlatform(platform: string, isBackgroundActive: boolean) {
    let home: { userSelect?: string; backgroundColor?: string } = {};
    jest.isolateModules(() => {
      const RN = require("react-native");
      RN.Platform.OS = platform;
      home = require("../styles").makeStyles(darkColors, isBackgroundActive).home;
    });
    return home;
  }

  it("lets a running background show through", () => {
    expect(homeOnPlatform("ios", false).backgroundColor).toBe(darkColors.background);
    expect(homeOnPlatform("ios", true).backgroundColor).toBe("transparent");
  });

  it("turns text selection off only on the web and only over a background", () => {
    expect(homeOnPlatform("web", true).userSelect).toBe("none");
    expect(homeOnPlatform("web", false).userSelect).toBeUndefined();
    expect(homeOnPlatform("ios", true).userSelect).toBeUndefined();
  });
});

describe("makeStyles().debugLine.fontFamily", () => {
  it("uses monospace on web", () => {
    let fontFamily: string | undefined;
    jest.isolateModules(() => {
      const RN = require("react-native");
      RN.Platform.OS = "web";
      const { makeStyles } = require("../styles");
      fontFamily = makeStyles(darkColors).debugLine.fontFamily;
    });
    expect(fontFamily).toBe("monospace");
  });

  it("falls back to the system default off web", () => {
    let fontFamily: string | undefined;
    jest.isolateModules(() => {
      const RN = require("react-native");
      RN.Platform.OS = "ios";
      const { makeStyles } = require("../styles");
      fontFamily = makeStyles(darkColors).debugLine.fontFamily;
    });
    expect(fontFamily).toBeUndefined();
  });
});
