import { takeCodeFromAddress } from "../../lib/addressCode";

const globals = globalThis as unknown as { location?: unknown; history?: unknown };
const { location, history } = globals;
afterEach(() => Object.assign(globals, { location, history }));

it("takes the code out of the address", () => {
  const replaceState = jest.fn();
  Object.assign(globals, { location: { hash: "#code=ABCDEFGH", pathname: "/", search: "?a=1" }, history: { replaceState } });
  expect(takeCodeFromAddress()).toBe("ABCDEFGH");
  expect(replaceState).toHaveBeenCalledWith(null, "", "/?a=1");
});

it("finds none in any other address, or without one", () => {
  globals.location = { hash: "#code=<b>" };
  expect(takeCodeFromAddress()).toBeNull();
  globals.location = undefined;
  expect(takeCodeFromAddress()).toBeNull();
});
