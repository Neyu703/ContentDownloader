import { writeAsStringAsync } from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";
import { saveBlob } from "../../lib/saveBlob.web";
import { saveTextFile } from "../../lib/saveTextFile";
import { saveTextFile as saveTextFileWeb } from "../../lib/saveTextFile.web";

jest.mock("expo-file-system/legacy", () => ({ cacheDirectory: "file:///cache/", writeAsStringAsync: jest.fn() }));
jest.mock("expo-sharing", () => ({ shareAsync: jest.fn() }));

it("shares a file from the cache on native", async () => {
  await saveTextFile("history.json", "{}");
  expect(writeAsStringAsync).toHaveBeenCalledWith("file:///cache/history.json", "{}");
  expect(Sharing.shareAsync).toHaveBeenCalledWith("file:///cache/history.json", expect.anything());
});

it("passes the kind of text on", async () => {
  await saveTextFile("log.txt", "x", "text/plain");
  expect(Sharing.shareAsync).toHaveBeenLastCalledWith("file:///cache/log.txt", expect.objectContaining({ mimeType: "text/plain" }));
});

describe("web", () => {
  const link = { href: "", download: "", click: jest.fn() };

  beforeEach(() => {
    Object.assign(global, { document: { createElement: () => link } });
    URL.createObjectURL = jest.fn(() => "blob:x");
    URL.revokeObjectURL = jest.fn();
  });

  afterEach(() => {
    Reflect.deleteProperty(global, "document");
  });

  it("clicks a download link and frees it again", () => {
    saveBlob("a.png", new Blob([]));
    expect(link).toMatchObject({ href: "blob:x", download: "a.png" });
    expect(link.click).toHaveBeenCalled();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:x");
  });

  it("saves text as a file", async () => {
    await saveTextFileWeb("history.json", "{}");
    expect(link.download).toBe("history.json");
    await saveTextFileWeb("log.txt", "x", "text/plain");
    expect(link.download).toBe("log.txt");
  });
});
