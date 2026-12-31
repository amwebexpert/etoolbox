import { FileMarkdownOutlined } from "@ant-design/icons";
import { MarkdownComposer } from "@lichens-innovation/react-markdown-composer";
import { isNullish } from "@lichens-innovation/ts-common";
import { Space } from "antd";
import { createStyles } from "antd-style";
import { useState } from "react";

import { ScreenContainer } from "~/components/ui/screen-container";
import { ScreenHeader } from "~/components/ui/screen-header";

import { MarkdownImportExportToolbar } from "../shared/markdown-import-export-toolbar";
import { getRenderTemplate } from "./composer.renderers";
import { useMarkdownComposerStore } from "./composer.store";
import { parseJsonDataText } from "./composer.utils";
import { MarkdownComposerSettings } from "./composer-settings";

export const MarkdownComposerScreen = () => {
  const { styles } = useStyles();

  const { markdown, jsonDataText, engine, setMarkdown } = useMarkdownComposerStore();
  const templateRenderer = getRenderTemplate(engine);

  const parseResult = parseJsonDataText(jsonDataText);
  const jsonErrorMessage = parseResult.errorMessage;

  const [trackedJsonDataText, setTrackedJsonDataText] = useState(jsonDataText);
  const [lastValidData, setLastValidData] = useState<unknown>(() =>
    isNullish(parseResult.errorMessage) ? parseResult.data : undefined
  );

  if (trackedJsonDataText !== jsonDataText) {
    setTrackedJsonDataText(jsonDataText);
    if (isNullish(parseResult.errorMessage)) {
      setLastValidData(parseResult.data);
    }
  }

  const inputData = isNullish(jsonErrorMessage) ? parseResult.data : lastValidData;

  return (
    <ScreenContainer className={styles.screen}>
      <Space orientation="vertical" size="middle" className={styles.fullWidth}>
        <ScreenHeader
          icon={<FileMarkdownOutlined />}
          title="Markdown Composer"
          description="Compose markdown templates with a live JSON data preview"
        />

        <MarkdownComposerSettings jsonErrorMessage={jsonErrorMessage} />

        <MarkdownImportExportToolbar markdown={markdown} onImport={setMarkdown} />

        <div className={styles.composerContainer}>
          <MarkdownComposer
            inputData={inputData}
            markdown={markdown}
            onMarkdownChange={setMarkdown}
            renderTemplate={templateRenderer}
          />
        </div>
      </Space>
    </ScreenContainer>
  );
};

const useStyles = createStyles(() => ({
  screen: {
    maxWidth: "none",
  },
  fullWidth: {
    width: "100%",
  },
  composerContainer: {
    width: "100%",
    height: 600,
  },
}));
