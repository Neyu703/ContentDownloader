import { listSubtitles } from "../../lib/subtitles";

const written = (tag: string) => ({ tag, language: tag, isAutomatic: false });

it.each([
  ["nothing", {}, []],
  ["written ones, without what is no language", { subtitles: ["de", "live_chat", "pt-BR"] }, [written("de"), written("pt-BR")]],
  ["the generated original", { subtitles: ["de"], automaticCaptions: ["de", "en", "en-orig"] }, [written("de"), { tag: "en-orig", language: "en", isAutomatic: true }]],
  ["the generated one in the spoken language", { automaticCaptions: ["de", "fr"], language: "fr" }, [{ tag: "fr", language: "fr", isAutomatic: true }]],
  ["no generated one beside a written one", { subtitles: ["en"], automaticCaptions: ["en-orig"] }, [written("en")]],
  ["no translations", { automaticCaptions: ["de", "fr"], language: null }, []],
])("offers %s", (_name, info, choices) => {
  expect(listSubtitles(info)).toEqual(choices);
});
