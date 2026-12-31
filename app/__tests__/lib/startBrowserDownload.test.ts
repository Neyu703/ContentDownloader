import { startBrowserDownload } from "../../lib/startBrowserDownload.web";

it("loads the file in a hidden frame that goes away again", () => {
  jest.useFakeTimers();
  const frame = { style: { display: "" }, src: "", remove: jest.fn() };
  const appendChild = jest.fn();
  const createElement = jest.fn(() => frame);
  Object.assign(globalThis, { document: { createElement, body: { appendChild } } });

  startBrowserDownload("http://localhost:3001/api/download/r1");

  expect(createElement).toHaveBeenCalledWith("iframe");
  expect(frame).toMatchObject({ src: "http://localhost:3001/api/download/r1", style: { display: "none" } });
  expect(appendChild).toHaveBeenCalledWith(frame);
  jest.advanceTimersByTime(60_000);
  expect(frame.remove).toHaveBeenCalled();
  jest.useRealTimers();
});
