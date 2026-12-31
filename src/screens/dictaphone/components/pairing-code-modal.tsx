import { isNullish } from "@lichens-innovation/ts-common";
import { Alert, Flex, Input, Modal, Typography } from "antd";
import { useState } from "react";

import { useDictaphoneStore } from "../dictaphone.store";
import { MAX_PAIRING_ATTEMPTS, PAIRING_CODE_LENGTH } from "../protocol/live-transcript.protocol";

export const PairingCodeModal = () => {
  const { status, attemptsLeft, deviceInfo, submitPairingCode, disconnect } = useDictaphoneStore();
  const [code, setCode] = useState("");

  const isOpen = ["pairing", "authenticating"].includes(status);
  const isComplete = code.length === PAIRING_CODE_LENGTH;

  const handleSubmit = () => {
    if (!isComplete) return;
    submitPairingCode(code);
    setCode("");
  };

  return (
    <Modal
      open={isOpen}
      title="Enter the pairing code"
      okText="Pair"
      okButtonProps={{ disabled: !isComplete }}
      confirmLoading={status === "authenticating"}
      cancelText="Disconnect"
      onOk={handleSubmit}
      onCancel={disconnect}
      destroyOnHidden
      mask={{ closable: false }}
    >
      <Flex vertical gap="middle" align="center">
        <Typography.Text>
          Type the {PAIRING_CODE_LENGTH}-digit code shown on {deviceInfo?.deviceName ?? "your phone"}.
        </Typography.Text>
        <Input.OTP
          length={PAIRING_CODE_LENGTH}
          value={code}
          onChange={setCode}
          formatter={(value) => value.replaceAll(/\D/g, "")}
          autoFocus
        />
        {!isNullish(attemptsLeft) && (
          <Alert
            type="error"
            showIcon
            title="Wrong code"
            description={`${attemptsLeft} of ${MAX_PAIRING_ATTEMPTS} attempts left before the phone closes the connection.`}
          />
        )}
      </Flex>
    </Modal>
  );
};
