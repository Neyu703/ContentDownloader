import { EventEmitter } from "node:events";
import net from "node:net";

import { canReach, whenOnline } from "../../server/connection.js";

const URL_OF_VIDEO = "https://www.youtube.com/watch?v=a";

let connect: jest.SpyInstance;

/** Answers the next connection attempts one after the other, the last answer from then on. */
function answer(...events: ("connect" | "timeout" | "error")[]): void {
  connect.mockImplementation(() => {
    const socket = Object.assign(new EventEmitter(), { destroy: jest.fn() });
    const event = events.length > 1 ? events.shift()! : events[0];
    process.nextTick(() => socket.emit(event, new Error("offline")));
    return socket;
  });
}

beforeEach(() => {
  connect = jest.spyOn(net, "connect");
});

afterEach(() => {
  jest.useRealTimers();
  connect.mockRestore();
});

describe("canReach", () => {
  it.each([
    ["connect", true],
    ["timeout", false],
    ["error", false],
  ] as const)("on %s says %s", async (event, isReachable) => {
    answer(event);
    await expect(canReach(URL_OF_VIDEO)).resolves.toBe(isReachable);
    expect(connect).toHaveBeenCalledWith(expect.objectContaining({ host: "www.youtube.com", port: 443 }));
  });

  it.each([
    ["http://a.example/x", 80],
    ["https://a.example:8443/x", 8443],
  ])("asks %s on port %i", async (url, port) => {
    answer("connect");
    await canReach(url);
    expect(connect.mock.calls).toEqual([[expect.objectContaining({ host: "a.example", port })]]);
  });

  it("is online when only the site does not answer", async () => {
    answer("error", "connect");
    await expect(canReach(URL_OF_VIDEO)).resolves.toBe(true);
    expect(connect).toHaveBeenLastCalledWith(expect.objectContaining({ host: "github.com", port: 443 }));
  });
});

describe("whenOnline", () => {
  const useClock = () => jest.useFakeTimers({ doNotFake: ["nextTick"] });

  it("passes on a result without asking for the connection", async () => {
    await expect(whenOnline(URL_OF_VIDEO, async () => "done", jest.fn())).resolves.toBe("done");
    expect(connect).not.toHaveBeenCalled();
  });

  it("passes on a failure that has nothing to do with the connection", async () => {
    answer("connect");
    const onWaiting = jest.fn();
    await expect(whenOnline(URL_OF_VIDEO, () => Promise.reject(new Error("gone")), onWaiting)).rejects.toThrow("gone");
    expect(onWaiting).not.toHaveBeenCalled();
  });

  it("does not wait for a site that is down while the computer is online", async () => {
    connect.mockImplementation(({ host }: { host: string }) => {
      const socket = Object.assign(new EventEmitter(), { destroy: jest.fn() });
      process.nextTick(() => socket.emit(host === "github.com" ? "connect" : "error", new Error("down")));
      return socket;
    });
    const onWaiting = jest.fn();

    await expect(whenOnline(URL_OF_VIDEO, () => Promise.reject(new Error("site down")), onWaiting)).rejects.toThrow("site down");

    expect(onWaiting).not.toHaveBeenCalled();
    expect(connect).toHaveBeenCalledWith(expect.objectContaining({ host: "github.com", port: 443 }));
  });

  it("waits until the site can be reached and tries again", async () => {
    useClock();
    answer("error", "error", "error", "error", "connect");
    const attempt = jest.fn().mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce("done");
    const onWaiting = jest.fn();

    const result = whenOnline(URL_OF_VIDEO, attempt, onWaiting);
    await jest.advanceTimersByTimeAsync(5000);
    expect(attempt).toHaveBeenCalledTimes(1);
    await jest.advanceTimersByTimeAsync(5000);

    await expect(result).resolves.toBe("done");
    expect(onWaiting).toHaveBeenCalledTimes(1);
  });

  it("ends the waiting when it is aborted", async () => {
    useClock();
    answer("error");
    const controller = new AbortController();
    const result = whenOnline(URL_OF_VIDEO, () => Promise.reject(new Error("offline")), jest.fn(), controller.signal);
    const assertion = expect(result).rejects.toThrow("stop");
    await jest.advanceTimersByTimeAsync(1000);

    controller.abort(new Error("stop"));

    await assertion;
  });

  it("does not wait for something that was aborted anyway", async () => {
    const attempt = () => Promise.reject(new Error("killed"));
    await expect(whenOnline(URL_OF_VIDEO, attempt, jest.fn(), AbortSignal.abort())).rejects.toThrow("killed");
    expect(connect).not.toHaveBeenCalled();
  });
});
