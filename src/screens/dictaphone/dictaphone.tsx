import { AudioOutlined } from "@ant-design/icons";
import { Flex } from "antd";
import { createStyles } from "antd-style";

import { ScreenContainer } from "~/components/ui/screen-container";
import { ScreenHeader } from "~/components/ui/screen-header";

import { AndroidAppCard } from "./components/android-app-card";
import { DictaphoneDeviceInfo } from "./components/dictaphone-device-info";
import { DictaphoneStatusAlerts } from "./components/dictaphone-status-alerts";
import { DictaphoneToolbar } from "./components/dictaphone-toolbar";
import { DictaphoneTranscript } from "./components/dictaphone-transcript";
import { PairingCodeModal } from "./components/pairing-code-modal";
import { UnsupportedBrowserCard } from "./components/unsupported-browser-card";
import { useDictaphoneStore } from "./dictaphone.store";
import { useDisconnectOnUnmount } from "./hooks/use-disconnect-on-unmount";

export const Dictaphone = () => {
  const { styles } = useStyles();
  const isUnsupported = useDictaphoneStore((state) => state.status === "unsupported");

  useDisconnectOnUnmount();

  return (
    <ScreenContainer>
      <Flex vertical gap="middle" className={styles.container}>
        <ScreenHeader
          icon={<AudioOutlined />}
          title="Dictaphone"
          description="Live phone dictation via Bluetooth: connect to the phone app and watch the transcript in real time"
        />

        {isUnsupported && <UnsupportedBrowserCard />}

        <DictaphoneToolbar />
        <DictaphoneStatusAlerts />
        <DictaphoneDeviceInfo />
        <DictaphoneTranscript />
        <AndroidAppCard />
        <PairingCodeModal />
      </Flex>
    </ScreenContainer>
  );
};

const useStyles = createStyles(() => ({
  container: {
    width: "100%",
  },
}));
