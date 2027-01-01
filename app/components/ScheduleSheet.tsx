import { useState } from "react";
import { View } from "react-native";
import { useTranslation } from "react-i18next";
import { Button, Sheet } from "@neyu703/react-lib/native";
import { nextStartAt, timeOfDay } from "../lib/startTime";
import { useStyles } from "../styles/useStyles";
import { StartTimeField } from "./StartTimeField";

/** Changes when a scheduled download starts. Mounted while it is open, so that it begins with the current time. */
export function ScheduleSheet({ startAt, onSave, onClose }: { startAt: number; onSave: (startAt: number) => void; onClose: () => void }) {
  const styles = useStyles();
  const { t: translate } = useTranslation();
  const [time, setTime] = useState(() => timeOfDay(startAt));
  const next = nextStartAt(time);

  return (
    <Sheet open onClose={onClose} title={translate("schedule.changeTitle")} closeLabel={translate("schedule.close")}>
      <StartTimeField value={time} onChange={setTime} />
      <View style={styles.jobActions}>
        <Button
          variant="primary"
          icon="checkmark"
          disabled={next === null}
          onClick={() => {
            onSave(next!);
            onClose();
          }}
        >
          {translate("schedule.save")}
        </Button>
      </View>
    </Sheet>
  );
}
