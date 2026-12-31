import { useQuery } from "@tanstack/react-query";

import { generateQRCodeDataUrl } from "~/screens/poker-planning/poker-planning.utils";

import { ANDROID_APP_DOWNLOAD_URL, DictaphoneQueryKey } from "../dictaphone.constants";

export const useAndroidAppQRCode = () => {
  const { data, isLoading } = useQuery({
    queryKey: DictaphoneQueryKey.qrcode(ANDROID_APP_DOWNLOAD_URL),
    queryFn: () => generateQRCodeDataUrl({ data: ANDROID_APP_DOWNLOAD_URL, width: 160 }),
    staleTime: Infinity,
  });

  return { qrCodeDataUrl: data ?? null, isLoadingQRCode: isLoading };
};
