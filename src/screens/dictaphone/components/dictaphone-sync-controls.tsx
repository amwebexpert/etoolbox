import { ReloadOutlined } from "@ant-design/icons";
import { Badge, Button, Space, Switch, Tooltip } from "antd";

import { useResponsive } from "~/hooks/use-responsive";

import { useDictaphoneStore, useHasNewerTranscript } from "../dictaphone.store";

export const DictaphoneSyncControls = () => {
  const { isMobile } = useResponsive();
  const { status, isFetching, isAutoFollow, refresh, setAutoFollow } = useDictaphoneStore();
  const hasNewerTranscript = useHasNewerTranscript();

  const isStreaming = status === "streaming";

  return (
    <Space size="small" wrap>
      <Tooltip title="Download every new version of the transcript as soon as the phone reports a change">
        <Switch
          checked={isAutoFollow}
          onChange={setAutoFollow}
          checkedChildren="Auto follow"
          unCheckedChildren="Auto follow"
          aria-label="Auto follow"
        />
      </Tooltip>

      <Tooltip title={hasNewerTranscript ? "A newer version is available on the phone" : "Download the latest version"}>
        <Badge dot={hasNewerTranscript && !isAutoFollow}>
          <Button
            aria-label="Refresh"
            icon={<ReloadOutlined />}
            disabled={!isStreaming}
            loading={isFetching}
            onClick={() => void refresh()}
          >
            {!isMobile && <>Refresh</>}
          </Button>
        </Badge>
      </Tooltip>
    </Space>
  );
};
