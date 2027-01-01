import { AccessibilityInfo } from "react-native";
import { announce, prepareAnnouncements } from "../../lib/announce";
import * as web from "../../lib/announce.web";

it("has Android's screen reader say it", () => {
  const say = jest.spyOn(AccessibilityInfo, "announceForAccessibility").mockImplementation(() => {});
  prepareAnnouncements();
  announce("Fertig");
  expect(say).toHaveBeenCalledWith("Fertig");
});

it("puts it into one live region of the page for a while", () => {
  jest.useFakeTimers();
  const makeElement = () => ({ setAttribute: jest.fn(), style: {}, textContent: "", appendChild: jest.fn(), remove: jest.fn() });
  const elements: ReturnType<typeof makeElement>[] = [];
  const createElement = jest.fn(() => elements[elements.push(makeElement()) - 1]);
  const appendChild = jest.fn();
  Object.assign(globalThis, { document: { createElement, body: { appendChild } } });

  web.prepareAnnouncements();
  web.announce("Gestartet");
  web.announce("Fertig");

  const [region, first, second] = elements;
  expect(appendChild.mock.calls).toEqual([[region]]);
  expect(region.setAttribute).toHaveBeenCalledWith("aria-live", "polite");
  expect(region.appendChild.mock.calls).toEqual([[first], [second]]);
  expect(second.textContent).toBe("Fertig");
  jest.advanceTimersByTime(10_000);
  expect(first.remove).toHaveBeenCalled();
  Reflect.deleteProperty(globalThis, "document");
  jest.useRealTimers();
});
