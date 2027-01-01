import { isBlank } from "@lichens-innovation/ts-common";
import { Typography } from "antd";
import { createStyles } from "antd-style";

import { useDictaphoneStore } from "../dictaphone.store";
import { useStickToBottom } from "../hooks/use-stick-to-bottom";

export const DictaphoneTranscript = () => {
  const { styles } = useStyles();
  const transcript = useDictaphoneStore((state) => state.transcript);
  const containerRef = useStickToBottom(transcript);

  return (
    <div ref={containerRef} className={styles.container} aria-label="Transcript" aria-live="polite">
      {isBlank(transcript) ? (
        <Typography.Text type="secondary">The live transcript from your phone will appear here…</Typography.Text>
      ) : (
        transcript
      )}
    </div>
  );
};

const useStyles = createStyles(({ token }) => ({
  container: {
    position: "relative",
    minHeight: 240,
    maxHeight: "60vh",
    overflowY: "auto",
    padding: token.padding,
    border: `1px solid ${token.colorBorder}`,
    borderRadius: token.borderRadius,
    backgroundColor: token.colorBgContainer,
    fontFamily: token.fontFamilyCode,
    fontSize: token.fontSize,
    lineHeight: 1.7,
    whiteSpace: "pre-wrap",
    wordBreak: "break-word",
  },
}));
