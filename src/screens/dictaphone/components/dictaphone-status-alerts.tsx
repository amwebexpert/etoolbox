import { isNotBlank } from "@lichens-innovation/ts-common";
import { Alert, Flex } from "antd";

import { MAX_RECONNECT_ATTEMPTS } from "../dictaphone.constants";
import { useDictaphoneStore } from "../dictaphone.store";
import { isProtocolVersionMismatch } from "../dictaphone.utils";
import { LIVE_TRANSCRIPT_PROTOCOL_VERSION } from "../protocol/live-transcript.protocol";

export const DictaphoneStatusAlerts = () => {
  const { status, deviceInfo, reconnectAttempt, errorMessage, clearError } = useDictaphoneStore();

  return (
    <Flex vertical gap="small">
      {isNotBlank(errorMessage) && <Alert type="error" showIcon closable title={errorMessage} onClose={clearError} />}

      {status === "reconnecting" && (
        <Alert
          type="warning"
          showIcon
          title={`Connection lost, reconnecting… (attempt ${reconnectAttempt}/${MAX_RECONNECT_ATTEMPTS})`}
        />
      )}

      {isProtocolVersionMismatch(deviceInfo) && (
        <Alert
          type="warning"
          showIcon
          title="Protocol version mismatch"
          description={`The phone uses protocol v${deviceInfo?.protocolVersion}, this page expects v${LIVE_TRANSCRIPT_PROTOCOL_VERSION}. Update the app or this page if the transcript looks wrong.`}
        />
      )}
    </Flex>
  );
};
