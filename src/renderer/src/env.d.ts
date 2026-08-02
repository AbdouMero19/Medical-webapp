/// <reference types="vite/client" />

import type { ClinicApi } from '../../shared/types'

declare global {
  interface Window {
    clinic: ClinicApi
  }
}

export {}
