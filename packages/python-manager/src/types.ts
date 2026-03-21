
export interface PythonVersion {
  version: string;
  isLts: boolean;
  url: string;
}

export interface InstalledPython {
  name : string;
  version: string;
  path: string;
}

export interface UvConfig {
  rootDir: string;
  baseUrl?: string;
  indexUrl?: string;
}