import { WarningOutlined } from "@ant-design/icons";
import { Card, Typography } from "antd";

export const UnsupportedBrowserCard = () => (
  <Card
    size="small"
    title={
      <>
        <WarningOutlined /> Web Bluetooth is not available
      </>
    }
  >
    <Typography.Paragraph>
      This page talks to your phone over Bluetooth Low Energy using the Web Bluetooth API, which is only available in
      Chromium-based desktop browsers (Google Chrome, Microsoft Edge) over HTTPS or localhost.
    </Typography.Paragraph>
    <ul>
      <li>Firefox and Safari do not support Web Bluetooth.</li>
      <li>
        On Linux, you may need to enable <Typography.Text code>chrome://flags/#enable-web-bluetooth</Typography.Text>{" "}
        (or <Typography.Text code>#enable-experimental-web-platform-features</Typography.Text>).
      </li>
      <li>Make sure Bluetooth is turned on on this computer.</li>
    </ul>
  </Card>
);
