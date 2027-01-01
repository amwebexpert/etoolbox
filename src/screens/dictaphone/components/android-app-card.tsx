import { AndroidOutlined } from "@ant-design/icons";
import { isNotBlank } from "@lichens-innovation/ts-common";
import { Card, Flex, Spin, Typography } from "antd";
import { createStyles } from "antd-style";

import { ANDROID_APP_DOWNLOAD_URL } from "../dictaphone.constants";
import { useAndroidAppQRCode } from "../hooks/use-android-app-qrcode";

export const AndroidAppCard = () => {
  const { styles } = useStyles();
  const { qrCodeDataUrl, isLoadingQRCode } = useAndroidAppQRCode();

  return (
    <Card
      size="small"
      title={
        <>
          <AndroidOutlined /> Phone app
        </>
      }
    >
      <Flex gap="middle" align="center" wrap>
        <Flex vertical gap="small" className={styles.text}>
          <Typography.Text>
            Install the Android app, open the Recorder tab and enable live sharing. A pairing code will be shown on the
            phone.
          </Typography.Text>
          <Typography.Link href={ANDROID_APP_DOWNLOAD_URL} target="_blank" rel="noopener noreferrer">
            Download the Android app
          </Typography.Link>
        </Flex>
        {isLoadingQRCode && <Spin />}
        {isNotBlank(qrCodeDataUrl) && (
          <img src={qrCodeDataUrl} alt="Android app download QR code" className={styles.qrImage} />
        )}
      </Flex>
    </Card>
  );
};

const useStyles = createStyles(({ token }) => ({
  text: {
    flex: 1,
    minWidth: 220,
  },
  qrImage: {
    width: 160,
    height: 160,
    imageRendering: "pixelated",
    borderRadius: token.borderRadius,
  },
}));
