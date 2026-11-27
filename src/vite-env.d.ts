/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_LLM_ENDPOINT?: string;
  readonly VITE_LLM_KEY?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
