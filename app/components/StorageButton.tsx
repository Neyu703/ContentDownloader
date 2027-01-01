import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@neyu703/react-lib/native";
import { StorageSheet } from "./StorageSheet";

/** Opens the storage overview, for where the space has run out. */
export function StorageButton() {
  const { t: translate } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);
  return (
    <>
      <Button variant="plain" icon="pie-chart-outline" onClick={() => setIsOpen(true)}>
        {translate("home.showStorage")}
      </Button>
      <StorageSheet isOpen={isOpen} onClose={() => setIsOpen(false)} />
    </>
  );
}
