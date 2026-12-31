import { isBlank } from "@lichens-innovation/ts-common";
import { Typography } from "antd";
import { createStyles, keyframes } from "antd-style";

import { useDictaphoneStore } from "../dictaphone.store";
import { splitTextAtRange } from "../dictaphone.utils";
import { useScrollToChange } from "../hooks/use-scroll-to-change";

export const DictaphoneTranscript = () => {
  const { styles, cx } = useStyles();
  const { transcript, lastChange, updateCount } = useDictaphoneStore();
  const { containerRef, markRef } = useScrollToChange(updateCount);

  const { before, highlighted, after } = splitTextAtRange({ text: transcript.text, range: lastChange });
  const isEmpty = isBlank(transcript.text);

  return (
    <div ref={containerRef} className={styles.container} aria-label="Transcript" aria-live="polite">
      {isEmpty ? (
        <Typography.Text type="secondary">The live transcript from your phone will appear here…</Typography.Text>
      ) : (
        <>
          {before}
          {!!lastChange && (
            <mark
              key={updateCount}
              ref={markRef}
              className={cx(styles.highlight, isBlank(highlighted) && styles.caretMarker)}
            >
              {highlighted}
            </mark>
          )}
          {after}
        </>
      )}
    </div>
  );
};

const useStyles = createStyles(({ token }) => {
  const fadeOut = keyframes`
    from { background-color: ${token.colorWarningBg}; }
    to { background-color: transparent; }
  `;

  return {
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
    highlight: {
      padding: 0,
      color: "inherit",
      borderRadius: 2,
      animation: `${fadeOut} 2s ease-out forwards`,
    },
    caretMarker: {
      borderLeft: `2px solid ${token.colorWarning}`,
    },
  };
});
