// Loads the shipped classic script vendor/qrcodegen/qrcodegen.js into an isolated VM
// context, exactly as a browser would evaluate it, and returns its `qrcodegen`
// namespace. No modification of the vendored file is needed.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

export const VENDOR_JS = fileURLToPath(new URL('../../vendor/qrcodegen/qrcodegen.js', import.meta.url));

export function loadQrcodegen() {
  const context = vm.createContext({});
  vm.runInContext(readFileSync(VENDOR_JS, 'utf8'), context, { filename: 'vendor/qrcodegen/qrcodegen.js' });
  return vm.runInContext('qrcodegen', context);
}
