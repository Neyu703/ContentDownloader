import fs from "node:fs";
import os from "node:os";
import path from "node:path";

jest.mock("../../server/auth.js", () => ({ getServerKey: jest.fn(() => "") }));

import { getServerKey } from "../../server/auth.js";
import { COOKIES_FILE } from "../../server/cookies.js";
import { LOGS_DIR } from "../../server/downloadLog.js";
import { readReport } from "../../server/report.js";

/** Only these files exist, so that the real login and logs stay out of it. */
function withFiles(files: Record<string, string>) {
  jest.spyOn(fs, "existsSync").mockImplementation((file) => String(file) in files);
  jest.spyOn(fs, "readFileSync").mockImplementation((file) => files[String(file)]);
}

const LOG_FILE = path.join(LOGS_DIR, "job-1.log");

afterEach(() => jest.restoreAllMocks());

it("is null once the log is gone", () => {
  withFiles({});
  expect(readReport("job-1")).toBeNull();
});

it("passes the log on as it is without a login or key", () => {
  withFiles({ [LOG_FILE]: "ERROR: 403" });
  expect(readReport("job-1")).toBe("ERROR: 403");
});

it("leaves out the login, the server's key and the user's folder, but no short values", () => {
  jest.mocked(getServerKey).mockReturnValue("server-key-1");
  withFiles({
    [COOKIES_FILE]: "# Netscape HTTP Cookie File\n.x.com\tTRUE\t/\tTRUE\t0\tauth\tsecret-cookie\n.x.com\tTRUE\t/\tTRUE\t0\tlang\ten\n",
    [LOG_FILE]: `${os.homedir()}/cookies.txt auth=secret-cookie lang=en key=server-key-1`,
  });
  expect(readReport("job-1")).toBe("~/cookies.txt auth=[…] lang=en key=[…]");
});
