import { useTranslation } from "react-i18next";
import { ListGroup, ListRow, Sheet } from "@neyu703/react-lib/native";
import { PLATFORM_HOSTS, type PlatformId } from "../lib/platformDetection";

export function SupportedSitesSheet({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  const { t: translate } = useTranslation();
  return (
    <Sheet open={isOpen} onClose={onClose} title={translate("settings.supportedSites")}>
      <ListGroup footer={translate("settings.supportedSitesHint")}>
        {(Object.keys(PLATFORM_HOSTS) as PlatformId[]).map((id) => (
          <ListRow key={id} label={translate(`platforms.${id}`)} />
        ))}
      </ListGroup>
    </Sheet>
  );
}
