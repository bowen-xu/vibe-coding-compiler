export const VCC_VERSION = '0.2.2';
export const GND_SPEC_VERSION = '0.1';
export const VCC_REPO_URL = 'https://github.com/bowen-xu/vibe-coding-compiler';

                                 
                     
                         
                     
 

export function getVccVersionInfo()                 {
  return {
    vccVersion: VCC_VERSION,
    gndSpecVersion: GND_SPEC_VERSION,
    repository: VCC_REPO_URL,
  };
}
