import { useEffect } from "react";

import { useDictaphoneDisconnect } from "../dictaphone.store";

export const useDisconnectOnUnmount = () => {
  const disconnect = useDictaphoneDisconnect();

  useEffect(() => {
    return disconnect;
  }, [disconnect]);
};
