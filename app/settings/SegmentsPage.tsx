import { useTranslation } from "react-i18next";
import { ListGroup, SwitchRow } from "@neyu703/react-lib/native";
import { SEGMENT_KINDS, saveDownloadOptions, useDownloadOptions, type SegmentKind } from "../downloader/downloadOptions";

export function SegmentsPage() {
  const { t: translate } = useTranslation();
  const options = useDownloadOptions();
  const { isSkippingSegments, segmentKinds } = options;

  function toggleKind(kind: SegmentKind, isOn: boolean) {
    const others = segmentKinds.filter((id) => id !== kind);
    void saveDownloadOptions({ ...options, segmentKinds: isOn ? [...others, kind] : others });
  }

  return (
    <>
      <ListGroup footer={translate("segments.footer")}>
        <SwitchRow
          label={translate("segments.title")}
          checked={isSkippingSegments}
          onChange={(isOn) => void saveDownloadOptions({ ...options, isSkippingSegments: isOn })}
        />
      </ListGroup>
      {isSkippingSegments && (
        <ListGroup title={translate("segments.kinds")}>
          {SEGMENT_KINDS.map((kind) => (
            <SwitchRow
              key={kind}
              label={translate(`segments.kind.${kind}`)}
              checked={segmentKinds.includes(kind)}
              onChange={(isOn) => toggleKind(kind, isOn)}
            />
          ))}
        </ListGroup>
      )}
    </>
  );
}
