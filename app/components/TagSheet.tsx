import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, Fold, Notice, Sheet } from "@neyu703/react-lib/native";
import { downloader } from "../downloader";
import type { AudioTags, JobState } from "../downloader/types";
import { errorText } from "../lib/errorText";
import { splitTitle } from "../lib/tracks";
import { LabelledInput } from "./LabelledInput";

const FIELDS = [
  ["title", "tags.songTitle"],
  ["artist", "tags.artist"],
  ["album", "tags.album"],
] as const;

/** Corrects what a music player shows and sorts by, in the finished file of an audio download. */
export function TagSheet({ job, isOpen, isSaved, onClose }: { job: JobState; isOpen: boolean; isSaved: boolean; onClose: () => void }) {
  const { t: translate } = useTranslation();
  // null until the file was read.
  const [tags, setTags] = useState<AudioTags | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const suggestion = tags && splitTitle(tags.title);

  useEffect(() => {
    if (!isOpen) return;
    setTags(null);
    setError(null);
    downloader.readTags(job).then(setTags, (err: unknown) => setError(errorText(err)));
  }, [isOpen]);

  async function save(next: AudioTags) {
    setIsSaving(true);
    setError(null);
    try {
      await downloader.writeTags(job, { title: next.title.trim(), artist: next.artist.trim(), album: next.album.trim() });
      onClose();
    } catch (err) {
      setError(errorText(err));
    }
    setIsSaving(false);
  }

  return (
    <Sheet open={isOpen} onClose={onClose} title={translate("tags.title")}>
      {FIELDS.map(([name, labelKey]) => (
        <LabelledInput
          key={name}
          label={translate(labelKey)}
          value={tags?.[name] ?? ""}
          onChangeText={(text) => setTags((current) => current && { ...current, [name]: text })}
          editable={tags !== null}
        />
      ))}
      <Fold isOpen={Boolean(suggestion)}>
        {tags && suggestion && (
          <Notice
            tone="info"
            action={{ label: translate("tags.suggestionAction"), onClick: () => setTags({ ...tags, ...suggestion }) }}
          >
            {translate("tags.suggestion", suggestion)}
          </Notice>
        )}
      </Fold>
      {isSaved && <Notice tone="info">{translate("tags.savedCopyHint")}</Notice>}
      {error && <Notice tone="error">{error}</Notice>}
      <Button variant="primary" onClick={() => void save(tags!)} disabled={tags === null || isSaving} loading={isSaving}>
        {translate("tags.save")}
      </Button>
    </Sheet>
  );
}
