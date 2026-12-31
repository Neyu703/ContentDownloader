jest.mock("../../server/utils.js", () => ({ spawnForOutput: jest.fn() }));

import { readResolution } from "../../server/mediaFile.js";
import { spawnForOutput } from "../../server/utils.js";

it.each([
  ["1920,1080\n", 1080],
  ["1080,1920,\n", 1080],
  ["", null],
  ["N/A,N/A", null],
])("reads the shorter side from %j", async (output, resolution) => {
  jest.mocked(spawnForOutput).mockResolvedValueOnce(output);
  await expect(readResolution("a.mp4")).resolves.toBe(resolution);
});

it("does without ffprobe", async () => {
  jest.mocked(spawnForOutput).mockRejectedValueOnce(new Error("ENOENT"));
  await expect(readResolution("a.mp4")).resolves.toBeNull();
});
