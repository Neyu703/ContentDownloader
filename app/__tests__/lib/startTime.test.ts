import { describeStart, nextStartAt, parseTimeOfDay, timeOfDay } from "../../lib/startTime";

const at = (day: number, hours: number, minutes = 0) => new Date(2027, 0, day, hours, minutes).getTime();

it.each([
  ["3", 3, 0],
  ["03:00", 3, 0],
  [" 3.05 ", 3, 5],
  ["2359", 23, 59],
  ["7h30", 7, 30],
])("reads %s", (text, hours, minutes) => expect(parseTimeOfDay(text)).toEqual({ hours, minutes }));

it.each(["", "24:00", "12:60", "abc", "1:2", "123456"])("refuses %s", (text) => {
  expect(parseTimeOfDay(text)).toBeNull();
  expect(nextStartAt(text)).toBeNull();
});

it("takes the next time the clock shows it", () => {
  expect(nextStartAt("23:00", at(1, 20))).toBe(at(1, 23));
  expect(nextStartAt("03:00", at(1, 20))).toBe(at(2, 3));
  expect(nextStartAt("20:00", at(1, 20))).toBe(at(2, 20));
});

it("names the day", () => {
  const translate = (key: string, params: Record<string, string>) => `${key} ${params.time}`;
  const now = at(1, 20);
  expect(timeOfDay(at(1, 3, 5))).toBe("03:05");
  expect(describeStart(at(1, 23), "de", translate, now)).toBe("schedule.today 23:00");
  expect(describeStart(at(2, 3), "de", translate, now)).toBe("schedule.tomorrow 03:00");
  expect(describeStart(at(9, 3), "de", translate, now)).toBe("schedule.onDate 03:00");
  expect(describeStart(Date.now(), "de", translate)).toMatch("schedule.today");
});
