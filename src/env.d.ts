declare global {
  interface Window {
    gtag?: (...args: unknown[]) => void
    googlefc?: {
      callbackQueue: Array<(() => void) | { CONSENT_API_READY: () => void }>
      showRevocationMessage?: () => void
    }
    __tcfapi?: (
      command: "addEventListener",
      version: 2,
      callback: (data: { gdprApplies?: boolean }, success: boolean) => void
    ) => void
  }
}

export {}
