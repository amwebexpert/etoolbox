import { CopyOutlined, DisconnectOutlined, DownloadOutlined, LinkOutlined } from "@ant-design/icons";
import { Button, Space, Tag, Tooltip } from "antd";

import { ScreenToolbar } from "~/components/ui/screen-toolbar";
import { useResponsive } from "~/hooks/use-responsive";

import { useDictaphoneStore } from "../dictaphone.store";
import { getConnectionStatusColor, getConnectionStatusLabel, isSessionOpen } from "../dictaphone.utils";
import { useTranscriptExport } from "../hooks/use-transcript-export";
import { DictaphoneSyncControls } from "./dictaphone-sync-controls";

export const DictaphoneToolbar = () => {
  const { isMobile } = useResponsive();
  const { status, connect, disconnect } = useDictaphoneStore();
  const { hasTranscript, copyTranscript, downloadTranscript } = useTranscriptExport();

  const isConnecting = status === "connecting";
  const isUnsupported = status === "unsupported";

  return (
    <ScreenToolbar
      leading={
        <Space size="small" wrap>
          <Tooltip title="Pick your phone in the Bluetooth chooser">
            <Button
              type="primary"
              aria-label="Connect to phone"
              icon={<LinkOutlined />}
              disabled={isUnsupported || isSessionOpen(status)}
              loading={isConnecting}
              onClick={connect}
            >
              {!isMobile && <>Connect to phone</>}
            </Button>
          </Tooltip>

          {isSessionOpen(status) && (
            <Button aria-label="Disconnect" icon={<DisconnectOutlined />} onClick={disconnect}>
              {!isMobile && <>Disconnect</>}
            </Button>
          )}

          <Tag color={getConnectionStatusColor(status)}>{getConnectionStatusLabel(status)}</Tag>

          {isSessionOpen(status) && <DictaphoneSyncControls />}
        </Space>
      }
      actions={
        <Space size="small" wrap>
          <Tooltip title="Copy transcript to clipboard">
            <Button
              aria-label="Copy"
              icon={<CopyOutlined />}
              disabled={!hasTranscript}
              onClick={() => void copyTranscript()}
            >
              {!isMobile && <>Copy</>}
            </Button>
          </Tooltip>

          <Tooltip title="Download transcript as .txt">
            <Button
              aria-label="Download"
              icon={<DownloadOutlined />}
              disabled={!hasTranscript}
              onClick={() => void downloadTranscript()}
            >
              {!isMobile && <>Download</>}
            </Button>
          </Tooltip>
        </Space>
      }
    />
  );
};
