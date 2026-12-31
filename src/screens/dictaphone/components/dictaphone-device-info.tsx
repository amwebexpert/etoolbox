import { AudioOutlined, MobileOutlined } from "@ant-design/icons";
import { Space, Tag, Typography } from "antd";

import { useDictaphoneStore } from "../dictaphone.store";

export const DictaphoneDeviceInfo = () => {
  const { deviceInfo, transcript } = useDictaphoneStore();

  if (!deviceInfo) return null;

  return (
    <Space size="small" wrap>
      <MobileOutlined />
      <Typography.Text strong>{deviceInfo.deviceName}</Typography.Text>
      <Typography.Text type="secondary">app v{deviceInfo.appVersion}</Typography.Text>
      {transcript.isRecording ? (
        <Tag color="red" icon={<AudioOutlined />}>
          Recording
        </Tag>
      ) : (
        <Tag>Paused</Tag>
      )}
    </Space>
  );
};
