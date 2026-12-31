import { useClipboardCopy } from "~/hooks/use-clipboard-copy";
import { useSavedFileToast } from "~/hooks/use-saved-file-toast";
import { saveTextWithPicker } from "~/utils/save-file.utils";

import { useDictaphoneStore } from "../dictaphone.store";
import { buildTranscriptFileName } from "../dictaphone.utils";

export const useTranscriptExport = () => {
  const text = useDictaphoneStore((state) => state.transcript.text);
  const { copyTextToClipboard } = useClipboardCopy();
  const { notifySavedFile } = useSavedFileToast();

  const copyTranscript = () => copyTextToClipboard({ text, successMessage: "Transcript copied to clipboard!" });

  const downloadTranscript = async () => {
    const result = await saveTextWithPicker({
      content: text,
      fileName: buildTranscriptFileName(new Date()),
      mimeType: "text/plain;charset=utf-8",
    });
    notifySavedFile(result);
  };

  return { hasTranscript: text.length > 0, copyTranscript, downloadTranscript };
};
