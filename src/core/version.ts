export const VCC_VERSION = '0.2.2';
export const GND_SPEC_VERSION = '0.1';
export const VCC_REPO_URL = 'https://github.com/bowen-xu/vibe-coding-compiler';

export interface VccVersionInfo {
  vccVersion: string;
  gndSpecVersion: string;
  repository: string;
}

export function getVccVersionInfo(): VccVersionInfo {
  return {
    vccVersion: VCC_VERSION,
    gndSpecVersion: GND_SPEC_VERSION,
    repository: VCC_REPO_URL,
  };
}
